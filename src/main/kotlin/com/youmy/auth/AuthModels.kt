package com.youmy.auth

import kotlinx.serialization.Serializable

@Serializable
enum class Permission {
    LIBRARY_READ,
    LIBRARY_SCAN,
    METADATA_EDIT,
    PLUGINS_MANAGE,
    USERS_MANAGE,
    SYSTEM_ADMIN,
}

@Serializable
enum class UserRole(val permissions: Set<Permission>) {
    ADMIN(Permission.entries.toSet()),
    USER(setOf(Permission.LIBRARY_READ)),
}

enum class SubsonicAuthMethod {
    API_KEY,
    TOKEN,
    PASSWORD,
}

data class User(
    val id: String,
    val username: String,
    val displayName: String,
    val email: String?,
    val passwordHash: String,
    val role: UserRole,
    val isActive: Boolean,
    val tokenVersion: Int = 0,
    val lastLoginAt: Long? = null,
    val subsonicCredentialEnc: String? = null,
    val hasAvatar: Boolean = false,
    val createdAt: Long,
    val updatedAt: Long,
)

data class UserPrincipal(
    val userId: String,
    val username: String,
    val role: UserRole,
    val permissions: Set<Permission>,
    val sessionId: String,
)

data class SubsonicPrincipal(
    val userId: String,
    val username: String,
    val role: UserRole,
    val authMethod: SubsonicAuthMethod,
    val apiKeyId: String? = null,
)

data class UserSession(
    val id: String,
    val userId: String,
    val refreshTokenHash: String,
    val previousRefreshTokenHash: String? = null,
    val userAgent: String?,
    val ipAddress: String?,
    val createdAt: Long,
    val lastUsedAt: Long,
    val expiresAt: Long,
    val revokedAt: Long?,
)

data class UserApiKey(
    val id: String,
    val userId: String,
    val name: String,
    val keyPrefix: String,
    val keyHash: String,
    val createdAt: Long,
    val lastUsedAt: Long?,
    val expiresAt: Long?,
    val revokedAt: Long?,
)

data class AuthAuditLog(
    val id: String,
    val eventType: String,
    val actorUserId: String?,
    val actorUsername: String?,
    val targetUserId: String?,
    val targetUsername: String?,
    val ipAddress: String?,
    val userAgent: String?,
    val success: Boolean,
    val detail: String?,
    val createdAt: Long,
)

data class RequestContext(
    val ipAddress: String? = null,
    val userAgent: String? = null,
)

@Serializable
data class MessageResponse(
    val message: String,
)

@Serializable
data class AuthStatusResponse(
    val initialized: Boolean,
    val registrationEnabled: Boolean,
)

@Serializable
data class RegisterRequest(
    val username: String,
    val password: String,
    val displayName: String? = null,
    val email: String? = null,
)

@Serializable
data class LoginRequest(
    val username: String,
    val password: String,
)

@Serializable
data class RefreshTokenRequest(
    val refreshToken: String,
)

@Serializable
data class UpdateProfileRequest(
    val displayName: String? = null,
    val email: String? = null,
    // Omit to keep the current image, send an empty string to remove it.
    val avatarBase64: String? = null,
)

@Serializable
data class ChangePasswordRequest(
    val currentPassword: String,
    val newPassword: String,
)

@Serializable
data class AdminCreateUserRequest(
    val username: String,
    val password: String,
    val displayName: String? = null,
    val email: String? = null,
    val role: UserRole = UserRole.USER,
    val isActive: Boolean = true,
)

@Serializable
data class AdminUpdateUserRequest(
    val displayName: String? = null,
    val email: String? = null,
    val role: UserRole? = null,
    val isActive: Boolean? = null,
)

@Serializable
data class AdminResetPasswordRequest(
    val newPassword: String,
)

@Serializable
data class UserProfileResponse(
    val id: String,
    val username: String,
    val displayName: String,
    val email: String? = null,
    val role: UserRole,
    val permissions: Set<Permission>,
    val isActive: Boolean,
    val lastLoginAt: Long? = null,
    val hasSubsonicPassword: Boolean = false,
    val hasAvatar: Boolean = false,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class AuthResponse(
    val accessToken: String,
    val refreshToken: String,
    val tokenType: String = "Bearer",
    val expiresIn: Long,
    val refreshExpiresIn: Long,
    val sessionId: String,
    val user: UserProfileResponse,
)

@Serializable
data class UserListResponse(
    val users: List<UserProfileResponse>,
)

@Serializable
data class SessionInfoResponse(
    val id: String,
    val ipAddress: String? = null,
    val userAgent: String? = null,
    val createdAt: Long,
    val lastUsedAt: Long,
    val expiresAt: Long,
    val isCurrent: Boolean,
)

@Serializable
data class SessionListResponse(
    val sessions: List<SessionInfoResponse>,
)

@Serializable
data class RevokeSessionsResponse(
    val revokedCount: Int,
)

@Serializable
data class SubsonicCredentialStatusResponse(
    val hasSubsonicPassword: Boolean,
    val activeApiKeyCount: Int,
)

@Serializable
data class SetSubsonicPasswordRequest(
    val password: String? = null,
)

@Serializable
data class SubsonicPasswordResponse(
    val subsonicPassword: String,
)

@Serializable
data class CreateApiKeyRequest(
    val name: String,
    val expiresInDays: Int? = null,
)

@Serializable
data class ApiKeyInfoResponse(
    val id: String,
    val name: String,
    val keyPrefix: String,
    val createdAt: Long,
    val lastUsedAt: Long? = null,
    val expiresAt: Long? = null,
    val revokedAt: Long? = null,
)

@Serializable
data class CreatedApiKeyResponse(
    val apiKey: ApiKeyInfoResponse,
    val rawKey: String,
)

@Serializable
data class ApiKeyListResponse(
    val apiKeys: List<ApiKeyInfoResponse>,
)

@Serializable
data class AuditLogResponse(
    val id: String,
    val eventType: String,
    val actorUserId: String? = null,
    val actorUsername: String? = null,
    val targetUserId: String? = null,
    val targetUsername: String? = null,
    val ipAddress: String? = null,
    val userAgent: String? = null,
    val success: Boolean,
    val detail: String? = null,
    val createdAt: Long,
)

@Serializable
data class AuditLogListResponse(
    val logs: List<AuditLogResponse>,
)

fun User.toProfileResponse(): UserProfileResponse = UserProfileResponse(
    id = id,
    username = username,
    displayName = displayName,
    email = email,
    role = role,
    permissions = role.permissions,
    isActive = isActive,
    lastLoginAt = lastLoginAt,
    hasAvatar = hasAvatar,
    hasSubsonicPassword = !subsonicCredentialEnc.isNullOrBlank(),
    createdAt = createdAt,
    updatedAt = updatedAt,
)

fun UserApiKey.toInfoResponse(): ApiKeyInfoResponse = ApiKeyInfoResponse(
    id = id,
    name = name,
    keyPrefix = keyPrefix,
    createdAt = createdAt,
    lastUsedAt = lastUsedAt,
    expiresAt = expiresAt,
    revokedAt = revokedAt,
)

fun AuthAuditLog.toResponse(): AuditLogResponse = AuditLogResponse(
    id = id,
    eventType = eventType,
    actorUserId = actorUserId,
    actorUsername = actorUsername,
    targetUserId = targetUserId,
    targetUsername = targetUsername,
    ipAddress = ipAddress,
    userAgent = userAgent,
    success = success,
    detail = detail,
    createdAt = createdAt,
)
