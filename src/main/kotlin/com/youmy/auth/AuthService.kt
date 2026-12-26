package com.youmy.auth

import com.youmy.common.ConflictException
import com.youmy.common.ForbiddenException
import com.youmy.common.NotFoundApiException
import com.youmy.common.UnauthorizedException
import com.youmy.common.ValidationException
import com.youmy.config.AuthConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

class AuthService(
    private val authConfig: AuthConfig,
    private val userRepository: UserRepository,
    private val sessionRepository: SessionRepository,
    private val apiKeyRepository: ApiKeyRepository,
    private val auditLogRepository: AuditLogRepository,
    private val passwordHasher: PasswordHasher,
    private val jwtService: JwtService,
    private val subsonicCrypto: SubsonicCrypto,
) {
    private val dummyHash: String by lazy {
        passwordHasher.hash("miusk-timing-mitigation-dummy")
    }

    suspend fun getStatus(): AuthStatusResponse {
        val initialized = userRepository.count() > 0L
        return AuthStatusResponse(
            initialized = initialized,
            registrationEnabled = !initialized || authConfig.allowRegistration,
        )
    }

    suspend fun register(
        request: RegisterRequest,
        context: RequestContext = RequestContext(),
    ): AuthResponse {
        val username = validateUsername(request.username)
        validatePassword(request.password)
        val displayName = validateDisplayName(request.displayName, username)
        val email = validateEmail(request.email)

        val passwordHash = hashPassword(request.password)
        val createdUser = userRepository.createUserAtomically(
            username = username,
            displayName = displayName,
            email = email,
            passwordHash = passwordHash,
            allowSubsequentRegistration = authConfig.allowRegistration,
        )

        val response = issueSessionAndTokens(createdUser, context)
        auditLogRepository.record(
            eventType = "REGISTER",
            actorUserId = createdUser.id,
            actorUsername = createdUser.username,
            targetUserId = createdUser.id,
            targetUsername = createdUser.username,
            context = context,
            success = true,
            detail = "role=${createdUser.role.name}",
        )
        return response
    }

    suspend fun login(
        request: LoginRequest,
        context: RequestContext = RequestContext(),
    ): AuthResponse {
        val identifier = request.username.trim()
        if (identifier.isEmpty() || request.password.isEmpty()) {
            throw ValidationException("Username and password are required")
        }

        val user = userRepository.findByUsername(identifier)
            ?: if (identifier.contains('@')) userRepository.findByEmail(identifier.lowercase()) else null

        if (user == null) {
            withContext(Dispatchers.Default) {
                passwordHasher.verify(request.password, dummyHash)
            }
            auditLogRepository.record(
                eventType = "LOGIN_FAILED",
                targetUsername = identifier.take(64),
                context = context,
                success = false,
                detail = "user_not_found",
            )
            throw UnauthorizedException(
                message = "Invalid username or password",
                code = "INVALID_CREDENTIALS",
            )
        }

        val passwordMatches = withContext(Dispatchers.Default) {
            passwordHasher.verify(request.password, user.passwordHash)
        }
        if (!passwordMatches) {
            auditLogRepository.record(
                eventType = "LOGIN_FAILED",
                actorUserId = user.id,
                actorUsername = user.username,
                targetUserId = user.id,
                targetUsername = user.username,
                context = context,
                success = false,
                detail = "invalid_password",
            )
            throw UnauthorizedException(
                message = "Invalid username or password",
                code = "INVALID_CREDENTIALS",
            )
        }

        if (!user.isActive) {
            auditLogRepository.record(
                eventType = "LOGIN_FAILED",
                actorUserId = user.id,
                actorUsername = user.username,
                targetUserId = user.id,
                targetUsername = user.username,
                context = context,
                success = false,
                detail = "account_disabled",
            )
            throw ForbiddenException(
                message = "Account is disabled",
                code = "ACCOUNT_DISABLED",
            )
        }

        val response = issueSessionAndTokens(user, context)
        auditLogRepository.record(
            eventType = "LOGIN_SUCCESS",
            actorUserId = user.id,
            actorUsername = user.username,
            targetUserId = user.id,
            targetUsername = user.username,
            context = context,
            success = true,
        )
        return response
    }

    suspend fun refresh(
        request: RefreshTokenRequest,
        context: RequestContext = RequestContext(),
    ): AuthResponse {
        val rawRefresh = request.refreshToken.trim()
        if (rawRefresh.isEmpty()) {
            throw ValidationException("Refresh token is required")
        }

        val hash = TokenCrypto.sha256Hex(rawRefresh)
        val now = System.currentTimeMillis()
        val session = sessionRepository.findByRefreshTokenHash(hash)
        if (session == null) {
            val reusedSession = sessionRepository.findByPreviousRefreshTokenHash(hash)
            if (reusedSession != null) {
                sessionRepository.revokeById(reusedSession.id, reusedSession.userId, now)
                val reusedUser = userRepository.findById(reusedSession.userId)
                auditLogRepository.record(
                    eventType = "TOKEN_REUSE_DETECTED",
                    actorUserId = reusedSession.userId,
                    actorUsername = reusedUser?.username,
                    targetUserId = reusedSession.userId,
                    targetUsername = reusedUser?.username,
                    context = context,
                    success = false,
                    detail = "session=${reusedSession.id}",
                )
            }
            throw UnauthorizedException(
                message = "Invalid or expired refresh token",
                code = "INVALID_REFRESH_TOKEN",
            )
        }

        if (session.revokedAt != null || session.expiresAt <= now) {
            throw UnauthorizedException(
                message = "Invalid or expired refresh token",
                code = "INVALID_REFRESH_TOKEN",
            )
        }

        val user = userRepository.findById(session.userId)
            ?: throw UnauthorizedException(
                message = "User not found",
                code = "UNAUTHORIZED",
            )
        if (!user.isActive) {
            sessionRepository.revokeAllForUser(user.id, now)
            throw ForbiddenException(
                message = "Account is disabled",
                code = "ACCOUNT_DISABLED",
            )
        }

        val newRawRefresh = TokenCrypto.generateSecureToken(32)
        val newExpiresAt = now + authConfig.refreshTokenTtlSeconds * 1000L
        val rotated = sessionRepository.rotateRefreshToken(
            sessionId = session.id,
            expectedOldHash = hash,
            newHash = TokenCrypto.sha256Hex(newRawRefresh),
            ipAddress = context.ipAddress,
            userAgent = context.userAgent,
            now = now,
            newExpiresAt = newExpiresAt,
        ) ?: throw UnauthorizedException(
            message = "Invalid or expired refresh token",
            code = "INVALID_REFRESH_TOKEN",
        )

        val issued = jwtService.generateToken(user, rotated.id)
        auditLogRepository.record(
            eventType = "TOKEN_REFRESHED",
            actorUserId = user.id,
            actorUsername = user.username,
            targetUserId = user.id,
            targetUsername = user.username,
            context = context,
            success = true,
            detail = "session=${rotated.id}",
        )
        return AuthResponse(
            accessToken = issued.token,
            refreshToken = newRawRefresh,
            expiresIn = issued.expiresIn,
            refreshExpiresIn = authConfig.refreshTokenTtlSeconds,
            sessionId = rotated.id,
            user = user.toProfileResponse(),
        )
    }

    suspend fun logout(
        principal: UserPrincipal,
        context: RequestContext = RequestContext(),
    ) {
        sessionRepository.revokeById(
            sessionId = principal.sessionId,
            userId = principal.userId,
            now = System.currentTimeMillis(),
        )
        auditLogRepository.record(
            eventType = "LOGOUT",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = principal.userId,
            targetUsername = principal.username,
            context = context,
            success = true,
            detail = "session=${principal.sessionId}",
        )
    }

    suspend fun getProfile(userId: String): UserProfileResponse {
        val user = userRepository.findById(userId)
            ?: throw UnauthorizedException(
                message = "User not found",
                code = "UNAUTHORIZED",
            )
        if (!user.isActive) {
            throw ForbiddenException(
                message = "Account is disabled",
                code = "ACCOUNT_DISABLED",
            )
        }
        return user.toProfileResponse()
    }

    suspend fun avatar(principal: UserPrincipal, userId: String): ByteArray? {
        if (principal.userId != userId && Permission.USERS_MANAGE !in principal.permissions) {
            throw ForbiddenException()
        }
        val user = userRepository.findById(userId) ?: return null
        if (user.hasAvatar) userRepository.avatar(userId)?.let { return it }
        if (user.email.isNullOrBlank()) return null
        return Avatars.gravatar(user.email)
    }

    suspend fun updateProfile(
        principal: UserPrincipal,
        request: UpdateProfileRequest,
        context: RequestContext = RequestContext(),
    ): UserProfileResponse {
        val normalizedDisplayName = request.displayName?.let { raw ->
            val trimmed = raw.trim()
            if (trimmed.length !in 1..64) {
                throw ValidationException("Display name must be 1-64 characters")
            }
            trimmed
        }

        val clearEmail = request.email != null && request.email.trim().isEmpty()
        val normalizedEmail = if (clearEmail) null else validateEmail(request.email)

        val updated = userRepository.updateProfile(
            userId = principal.userId,
            displayName = normalizedDisplayName,
            email = normalizedEmail,
            clearEmail = clearEmail,
            avatar = request.avatarBase64?.let { Avatars.upload(it) },
        )

        auditLogRepository.record(
            eventType = "PROFILE_UPDATED",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = updated.id,
            targetUsername = updated.username,
            context = context,
            success = true,
        )
        return updated.toProfileResponse()
    }

    suspend fun changePassword(
        principal: UserPrincipal,
        request: ChangePasswordRequest,
        context: RequestContext = RequestContext(),
    ): AuthResponse {
        if (request.currentPassword.isEmpty()) {
            throw ValidationException("Current password is required")
        }
        validatePassword(request.newPassword)

        val user = userRepository.findById(principal.userId)
            ?: throw UnauthorizedException("User not found", "UNAUTHORIZED")

        val matches = withContext(Dispatchers.Default) {
            passwordHasher.verify(request.currentPassword, user.passwordHash)
        }
        if (!matches) {
            auditLogRepository.record(
                eventType = "PASSWORD_CHANGE_FAILED",
                actorUserId = user.id,
                actorUsername = user.username,
                targetUserId = user.id,
                targetUsername = user.username,
                context = context,
                success = false,
                detail = "invalid_current_password",
            )
            throw UnauthorizedException(
                message = "Current password is incorrect",
                code = "INVALID_CREDENTIALS",
            )
        }

        val newHash = hashPassword(request.newPassword)
        val updated = userRepository.updatePasswordAndBumpVersion(
            userId = user.id,
            newPasswordHash = newHash,
            revokeAllSessions = true,
        )

        val response = issueSessionAndTokens(updated, context)
        auditLogRepository.record(
            eventType = "PASSWORD_CHANGED",
            actorUserId = updated.id,
            actorUsername = updated.username,
            targetUserId = updated.id,
            targetUsername = updated.username,
            context = context,
            success = true,
        )
        return response
    }

    suspend fun listSessions(principal: UserPrincipal): SessionListResponse {
        val now = System.currentTimeMillis()
        val sessions = sessionRepository.listActiveByUserId(principal.userId, now)
        return SessionListResponse(
            sessions = sessions.map {
                SessionInfoResponse(
                    id = it.id,
                    ipAddress = it.ipAddress,
                    userAgent = it.userAgent,
                    createdAt = it.createdAt,
                    lastUsedAt = it.lastUsedAt,
                    expiresAt = it.expiresAt,
                    isCurrent = it.id == principal.sessionId,
                )
            },
        )
    }

    suspend fun revokeSession(
        principal: UserPrincipal,
        sessionId: String,
        context: RequestContext = RequestContext(),
    ): MessageResponse {
        val revoked = sessionRepository.revokeById(
            sessionId = sessionId,
            userId = principal.userId,
            now = System.currentTimeMillis(),
        )
        if (!revoked) {
            throw NotFoundApiException("Session not found", "SESSION_NOT_FOUND")
        }
        auditLogRepository.record(
            eventType = "SESSION_REVOKED",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = principal.userId,
            targetUsername = principal.username,
            context = context,
            success = true,
            detail = "session=$sessionId",
        )
        return MessageResponse("Session revoked")
    }

    suspend fun revokeOtherSessions(
        principal: UserPrincipal,
        context: RequestContext = RequestContext(),
    ): RevokeSessionsResponse {
        val count = sessionRepository.revokeOthers(
            userId = principal.userId,
            keepSessionId = principal.sessionId,
            now = System.currentTimeMillis(),
        )
        auditLogRepository.record(
            eventType = "SESSIONS_REVOKED_OTHERS",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = principal.userId,
            targetUsername = principal.username,
            context = context,
            success = true,
            detail = "count=$count",
        )
        return RevokeSessionsResponse(revokedCount = count)
    }

    suspend fun listUsers(): UserListResponse = UserListResponse(
        users = userRepository.listAll().map { it.toProfileResponse() },
    )

    suspend fun createUserByAdmin(
        actor: UserPrincipal,
        request: AdminCreateUserRequest,
        context: RequestContext = RequestContext(),
    ): UserProfileResponse {
        val username = validateUsername(request.username)
        validatePassword(request.password)
        val displayName = validateDisplayName(request.displayName, username)
        val email = validateEmail(request.email)
        val passwordHash = hashPassword(request.password)

        val created = userRepository.createUserByAdmin(
            username = username,
            displayName = displayName,
            email = email,
            passwordHash = passwordHash,
            role = request.role,
            isActive = request.isActive,
        )
        auditLogRepository.record(
            eventType = "ADMIN_USER_CREATED",
            actorUserId = actor.userId,
            actorUsername = actor.username,
            targetUserId = created.id,
            targetUsername = created.username,
            context = context,
            success = true,
            detail = "role=${created.role.name},active=${created.isActive}",
        )
        return created.toProfileResponse()
    }

    suspend fun updateUserByAdmin(
        actor: UserPrincipal,
        targetUserId: String,
        request: AdminUpdateUserRequest,
        context: RequestContext = RequestContext(),
    ): UserProfileResponse {
        val normalizedDisplayName = request.displayName?.let { raw ->
            val trimmed = raw.trim()
            if (trimmed.length !in 1..64) {
                throw ValidationException("Display name must be 1-64 characters")
            }
            trimmed
        }
        val clearEmail = request.email != null && request.email.trim().isEmpty()
        val normalizedEmail = if (clearEmail) null else validateEmail(request.email)

        val updated = userRepository.updateByAdmin(
            targetUserId = targetUserId,
            displayName = normalizedDisplayName,
            email = normalizedEmail,
            clearEmail = clearEmail,
            role = request.role,
            isActive = request.isActive,
        )
        auditLogRepository.record(
            eventType = "ADMIN_USER_UPDATED",
            actorUserId = actor.userId,
            actorUsername = actor.username,
            targetUserId = updated.id,
            targetUsername = updated.username,
            context = context,
            success = true,
            detail = "role=${updated.role.name},active=${updated.isActive}",
        )
        return updated.toProfileResponse()
    }

    suspend fun resetUserPasswordByAdmin(
        actor: UserPrincipal,
        targetUserId: String,
        request: AdminResetPasswordRequest,
        context: RequestContext = RequestContext(),
    ): MessageResponse {
        validatePassword(request.newPassword)
        val newHash = hashPassword(request.newPassword)
        val updated = userRepository.updatePasswordAndBumpVersion(
            userId = targetUserId,
            newPasswordHash = newHash,
            revokeAllSessions = true,
        )
        auditLogRepository.record(
            eventType = "ADMIN_PASSWORD_RESET",
            actorUserId = actor.userId,
            actorUsername = actor.username,
            targetUserId = updated.id,
            targetUsername = updated.username,
            context = context,
            success = true,
        )
        return MessageResponse("Password reset successfully")
    }

    suspend fun deleteUserByAdmin(
        actor: UserPrincipal,
        targetUserId: String,
        context: RequestContext = RequestContext(),
    ): MessageResponse {
        if (targetUserId == actor.userId) {
            throw ConflictException(
                message = "Cannot delete your own account",
                code = "CANNOT_DELETE_SELF",
            )
        }
        val deleted = userRepository.deleteByAdmin(targetUserId)
        auditLogRepository.record(
            eventType = "ADMIN_USER_DELETED",
            actorUserId = actor.userId,
            actorUsername = actor.username,
            targetUserId = deleted.id,
            targetUsername = deleted.username,
            context = context,
            success = true,
        )
        return MessageResponse("User deleted")
    }

    suspend fun listAuditLogs(
        limit: Int = 100,
        includeTokenRefresh: Boolean = true,
    ): AuditLogListResponse = AuditLogListResponse(
        logs = auditLogRepository.listRecent(limit, includeTokenRefresh).map { it.toResponse() },
    )

    suspend fun getSubsonicStatus(principal: UserPrincipal): SubsonicCredentialStatusResponse {
        val user = userRepository.findById(principal.userId)
            ?: throw UnauthorizedException("User not found", "UNAUTHORIZED")
        val activeKeys = apiKeyRepository.countActiveByUserId(user.id, System.currentTimeMillis())
        return SubsonicCredentialStatusResponse(
            hasSubsonicPassword = !user.subsonicCredentialEnc.isNullOrBlank(),
            activeApiKeyCount = activeKeys,
        )
    }

    suspend fun setSubsonicPassword(
        principal: UserPrincipal,
        request: SetSubsonicPasswordRequest,
        context: RequestContext = RequestContext(),
    ): SubsonicPasswordResponse {
        val rawPassword = request.password?.takeIf { it.isNotEmpty() }
            ?: TokenCrypto.generateAlphanumericPassword(20)
        if (rawPassword.length !in 8..64 || rawPassword.any { it.isWhitespace() }) {
            throw ValidationException("Subsonic password must be 8-64 characters without whitespace")
        }

        val encrypted = subsonicCrypto.encrypt(rawPassword)
        val updated = userRepository.updateSubsonicCredential(principal.userId, encrypted)
        auditLogRepository.record(
            eventType = "SUBSONIC_PASSWORD_UPDATED",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = updated.id,
            targetUsername = updated.username,
            context = context,
            success = true,
        )
        return SubsonicPasswordResponse(subsonicPassword = rawPassword)
    }

    suspend fun clearSubsonicPassword(
        principal: UserPrincipal,
        context: RequestContext = RequestContext(),
    ): MessageResponse {
        userRepository.updateSubsonicCredential(principal.userId, null)
        auditLogRepository.record(
            eventType = "SUBSONIC_PASSWORD_CLEARED",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = principal.userId,
            targetUsername = principal.username,
            context = context,
            success = true,
        )
        return MessageResponse("Subsonic password cleared")
    }

    suspend fun listApiKeys(principal: UserPrincipal): ApiKeyListResponse = ApiKeyListResponse(
        apiKeys = apiKeyRepository.listByUserId(principal.userId).map { it.toInfoResponse() },
    )

    suspend fun createApiKey(
        principal: UserPrincipal,
        request: CreateApiKeyRequest,
        context: RequestContext = RequestContext(),
    ): CreatedApiKeyResponse {
        val name = request.name.trim()
        if (name.length !in 1..64) {
            throw ValidationException("API key name must be 1-64 characters")
        }
        val expiresAt = request.expiresInDays?.let { days ->
            if (days !in 1..3650) {
                throw ValidationException("expiresInDays must be between 1 and 3650")
            }
            System.currentTimeMillis() + TimeUnit.DAYS.toMillis(days.toLong())
        }

        val rawKey = "msk_${TokenCrypto.generateSecureToken(24)}"
        val prefix = rawKey.take(12)
        val keyHash = TokenCrypto.sha256Hex(rawKey)
        val created = apiKeyRepository.create(
            userId = principal.userId,
            name = name,
            keyPrefix = prefix,
            keyHash = keyHash,
            expiresAt = expiresAt,
        )

        auditLogRepository.record(
            eventType = "API_KEY_CREATED",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = principal.userId,
            targetUsername = principal.username,
            context = context,
            success = true,
            detail = "keyId=${created.id},name=${created.name}",
        )
        return CreatedApiKeyResponse(
            apiKey = created.toInfoResponse(),
            rawKey = rawKey,
        )
    }

    suspend fun revokeApiKey(
        principal: UserPrincipal,
        keyId: String,
        context: RequestContext = RequestContext(),
    ): MessageResponse {
        val revoked = apiKeyRepository.revokeById(
            id = keyId,
            userId = principal.userId,
            now = System.currentTimeMillis(),
        )
        if (!revoked) {
            throw NotFoundApiException("API key not found", "API_KEY_NOT_FOUND")
        }
        auditLogRepository.record(
            eventType = "API_KEY_REVOKED",
            actorUserId = principal.userId,
            actorUsername = principal.username,
            targetUserId = principal.userId,
            targetUsername = principal.username,
            context = context,
            success = true,
            detail = "keyId=$keyId",
        )
        return MessageResponse("API key revoked")
    }

    private suspend fun issueSessionAndTokens(user: User, context: RequestContext): AuthResponse {
        val now = System.currentTimeMillis()
        val rawRefresh = TokenCrypto.generateSecureToken(32)
        val refreshExpiresAt = now + authConfig.refreshTokenTtlSeconds * 1000L
        val session = sessionRepository.create(
            userId = user.id,
            refreshTokenHash = TokenCrypto.sha256Hex(rawRefresh),
            ipAddress = context.ipAddress,
            userAgent = context.userAgent,
            expiresAt = refreshExpiresAt,
        )
        userRepository.updateLastLoginAt(user.id, now)
        val updatedUser = user.copy(lastLoginAt = now, updatedAt = now)
        val issued = jwtService.generateToken(updatedUser, session.id)
        return AuthResponse(
            accessToken = issued.token,
            refreshToken = rawRefresh,
            expiresIn = issued.expiresIn,
            refreshExpiresIn = authConfig.refreshTokenTtlSeconds,
            sessionId = session.id,
            user = updatedUser.toProfileResponse(),
        )
    }

    private suspend fun hashPassword(rawPassword: String): String =
        withContext(Dispatchers.Default) {
            passwordHasher.hash(rawPassword)
        }

    private fun validateUsername(raw: String): String {
        val username = raw.trim()
        if (username.length !in 3..32 || !USERNAME_REGEX.matches(username)) {
            throw ValidationException(
                "Username must be 3-32 characters and contain only letters, digits, '.', '_' or '-'",
            )
        }
        return username
    }

    private fun validatePassword(password: String) {
        if (password.length !in 8..72 || password.toByteArray(Charsets.UTF_8).size > 72) {
            throw ValidationException("Password must be 8-72 characters (max 72 UTF-8 bytes)")
        }
    }

    private fun validateDisplayName(raw: String?, fallback: String): String {
        val displayName = raw?.trim()?.takeIf { it.isNotEmpty() } ?: fallback
        if (displayName.length !in 1..64) {
            throw ValidationException("Display name must be 1-64 characters")
        }
        return displayName
    }

    private fun validateEmail(raw: String?): String? {
        val email = raw?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }
        if (email != null && (email.length > 255 || !EMAIL_REGEX.matches(email))) {
            throw ValidationException("Email format is invalid")
        }
        return email
    }

    companion object {
        private val USERNAME_REGEX = Regex("^[a-zA-Z0-9._-]+$")
        private val EMAIL_REGEX = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
    }
}
