package com.youmy.auth

import org.jetbrains.exposed.v1.core.Table

object UsersTable : Table("users") {
    val id = varchar("id", 36)
    val username = varchar("username", 64)
    val usernameNormalized = varchar("username_normalized", 64).uniqueIndex()
    val displayName = varchar("display_name", 128)
    val email = varchar("email", 255).nullable().uniqueIndex()
    val passwordHash = varchar("password_hash", 255)
    val role = varchar("role", 32)
    val isActive = bool("is_active").default(true)
    val hasAvatar = bool("has_avatar").default(false)
    val tokenVersion = integer("token_version").default(0)
    val lastLoginAt = long("last_login_at").nullable()
    val subsonicCredentialEnc = varchar("subsonic_credential_enc", 512).nullable()
    val createdAt = long("created_at")
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)
}

// Keep image data out of the user lookup performed on every authenticated request.
object UserAvatarsTable : Table("user_avatars") {
    val userId = varchar("user_id", 36)
    val jpeg = binary("jpeg")
    override val primaryKey = PrimaryKey(userId)
}
