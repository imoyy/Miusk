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

data class User(
    val id: String,
    val username: String,
    val displayName: String,
    val email: String?,
    val passwordHash: String,
    val role: UserRole,
    val isActive: Boolean,
    val createdAt: Long,
    val updatedAt: Long,
)

data class UserPrincipal(
    val userId: String,
    val username: String,
    val role: UserRole,
    val permissions: Set<Permission>,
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
data class UserProfileResponse(
    val id: String,
    val username: String,
    val displayName: String,
    val email: String? = null,
    val role: UserRole,
    val permissions: Set<Permission>,
    val isActive: Boolean,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class AuthResponse(
    val accessToken: String,
    val tokenType: String = "Bearer",
    val expiresIn: Long,
    val user: UserProfileResponse,
)

@Serializable
data class UserListResponse(
    val users: List<UserProfileResponse>,
)

fun User.toProfileResponse(): UserProfileResponse = UserProfileResponse(
    id = id,
    username = username,
    displayName = displayName,
    email = email,
    role = role,
    permissions = role.permissions,
    isActive = isActive,
    createdAt = createdAt,
    updatedAt = updatedAt,
)
