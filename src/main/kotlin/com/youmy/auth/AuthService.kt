package com.youmy.auth

import com.youmy.common.ForbiddenException
import com.youmy.common.UnauthorizedException
import com.youmy.common.ValidationException
import com.youmy.config.AuthConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class AuthService(
    private val authConfig: AuthConfig,
    private val userRepository: UserRepository,
    private val passwordHasher: PasswordHasher,
    private val jwtService: JwtService,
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

    suspend fun register(request: RegisterRequest): AuthResponse {
        val username = request.username.trim()
        if (username.length !in 3..32 || !USERNAME_REGEX.matches(username)) {
            throw ValidationException(
                "Username must be 3-32 characters and contain only letters, digits, '.', '_' or '-'",
            )
        }

        val password = request.password
        if (password.length !in 8..72 || password.toByteArray(Charsets.UTF_8).size > 72) {
            throw ValidationException("Password must be 8-72 characters (max 72 UTF-8 bytes)")
        }

        val displayName = request.displayName?.trim()?.takeIf { it.isNotEmpty() } ?: username
        if (displayName.length !in 1..64) {
            throw ValidationException("Display name must be 1-64 characters")
        }

        val email = request.email?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }
        if (email != null && (email.length > 255 || !EMAIL_REGEX.matches(email))) {
            throw ValidationException("Email format is invalid")
        }

        val passwordHash = withContext(Dispatchers.Default) {
            passwordHasher.hash(password)
        }

        val createdUser = userRepository.createUserAtomically(
            username = username,
            displayName = displayName,
            email = email,
            passwordHash = passwordHash,
            allowSubsequentRegistration = authConfig.allowRegistration,
        )

        val issued = jwtService.generateToken(createdUser)
        return AuthResponse(
            accessToken = issued.token,
            expiresIn = issued.expiresIn,
            user = createdUser.toProfileResponse(),
        )
    }

    suspend fun login(request: LoginRequest): AuthResponse {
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
            throw UnauthorizedException(
                message = "Invalid username or password",
                code = "INVALID_CREDENTIALS",
            )
        }

        val passwordMatches = withContext(Dispatchers.Default) {
            passwordHasher.verify(request.password, user.passwordHash)
        }
        if (!passwordMatches) {
            throw UnauthorizedException(
                message = "Invalid username or password",
                code = "INVALID_CREDENTIALS",
            )
        }

        if (!user.isActive) {
            throw ForbiddenException(
                message = "Account is disabled",
                code = "ACCOUNT_DISABLED",
            )
        }

        val issued = jwtService.generateToken(user)
        return AuthResponse(
            accessToken = issued.token,
            expiresIn = issued.expiresIn,
            user = user.toProfileResponse(),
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

    suspend fun listUsers(): UserListResponse = UserListResponse(
        users = userRepository.listAll().map { it.toProfileResponse() },
    )

    companion object {
        private val USERNAME_REGEX = Regex("^[a-zA-Z0-9._-]+$")
        private val EMAIL_REGEX = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
    }
}
