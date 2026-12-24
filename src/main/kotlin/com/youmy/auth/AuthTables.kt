package com.youmy.auth

import org.jetbrains.exposed.v1.core.Table

object UserSessionsTable : Table("user_sessions") {
    val id = varchar("id", 36)
    val userId = varchar("user_id", 36).index()
    val refreshTokenHash = varchar("refresh_token_hash", 64).uniqueIndex()
    val previousRefreshTokenHash = varchar("previous_refresh_token_hash", 64).nullable().index()
    val userAgent = varchar("user_agent", 255).nullable()
    val ipAddress = varchar("ip_address", 64).nullable()
    val createdAt = long("created_at")
    val lastUsedAt = long("last_used_at")
    val expiresAt = long("expires_at")
    val revokedAt = long("revoked_at").nullable()

    override val primaryKey = PrimaryKey(id)
}

object UserApiKeysTable : Table("user_api_keys") {
    val id = varchar("id", 36)
    val userId = varchar("user_id", 36).index()
    val name = varchar("name", 64)
    val keyPrefix = varchar("key_prefix", 16)
    val keyHash = varchar("key_hash", 64).uniqueIndex()
    val createdAt = long("created_at")
    val lastUsedAt = long("last_used_at").nullable()
    val expiresAt = long("expires_at").nullable()
    val revokedAt = long("revoked_at").nullable()

    override val primaryKey = PrimaryKey(id)
}

object AuthAuditLogsTable : Table("auth_audit_logs") {
    val id = varchar("id", 36)
    val eventType = varchar("event_type", 64).index()
    val actorUserId = varchar("actor_user_id", 36).nullable().index()
    val actorUsername = varchar("actor_username", 64).nullable()
    val targetUserId = varchar("target_user_id", 36).nullable().index()
    val targetUsername = varchar("target_username", 64).nullable()
    val ipAddress = varchar("ip_address", 64).nullable()
    val userAgent = varchar("user_agent", 255).nullable()
    val success = bool("success")
    val detail = varchar("detail", 512).nullable()
    val createdAt = long("created_at").index()

    override val primaryKey = PrimaryKey(id)
}
