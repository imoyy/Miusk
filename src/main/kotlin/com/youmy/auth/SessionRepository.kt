package com.youmy.auth

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import java.util.UUID

interface SessionRepository {
    suspend fun create(
        userId: String,
        refreshTokenHash: String,
        ipAddress: String?,
        userAgent: String?,
        expiresAt: Long,
    ): UserSession

    suspend fun findById(sessionId: String): UserSession?
    suspend fun findByRefreshTokenHash(hash: String): UserSession?
    suspend fun findByPreviousRefreshTokenHash(hash: String): UserSession?
    suspend fun listActiveByUserId(userId: String, now: Long): List<UserSession>
    suspend fun rotateRefreshToken(
        sessionId: String,
        expectedOldHash: String,
        newHash: String,
        ipAddress: String?,
        userAgent: String?,
        now: Long,
        newExpiresAt: Long,
    ): UserSession?

    suspend fun revokeById(sessionId: String, userId: String? = null, now: Long): Boolean
    suspend fun revokeOthers(userId: String, keepSessionId: String, now: Long): Int
    suspend fun revokeAllForUser(userId: String, now: Long): Int
}

class ExposedSessionRepository(
    private val dbManager: DatabaseManager,
) : SessionRepository {

    override suspend fun create(
        userId: String,
        refreshTokenHash: String,
        ipAddress: String?,
        userAgent: String?,
        expiresAt: Long,
    ): UserSession = dbManager.dbWrite {
        val now = System.currentTimeMillis()
        val id = UUID.randomUUID().toString()
        UserSessionsTable.insert {
            it[UserSessionsTable.id] = id
            it[UserSessionsTable.userId] = userId
            it[UserSessionsTable.refreshTokenHash] = refreshTokenHash
            it[UserSessionsTable.ipAddress] = ipAddress?.take(64)
            it[UserSessionsTable.userAgent] = userAgent?.take(255)
            it[UserSessionsTable.createdAt] = now
            it[UserSessionsTable.lastUsedAt] = now
            it[UserSessionsTable.expiresAt] = expiresAt
            it[UserSessionsTable.revokedAt] = null
        }

        UserSession(
            id = id,
            userId = userId,
            refreshTokenHash = refreshTokenHash,
            ipAddress = ipAddress?.take(64),
            userAgent = userAgent?.take(255),
            createdAt = now,
            lastUsedAt = now,
            expiresAt = expiresAt,
            revokedAt = null,
        )
    }

    override suspend fun findById(sessionId: String): UserSession? = dbManager.dbRead {
        UserSessionsTable.selectAll()
            .where { UserSessionsTable.id eq sessionId }
            .singleOrNull()
            ?.toSession()
    }

    override suspend fun findByRefreshTokenHash(hash: String): UserSession? = dbManager.dbRead {
        UserSessionsTable.selectAll()
            .where { UserSessionsTable.refreshTokenHash eq hash }
            .singleOrNull()
            ?.toSession()
    }

    override suspend fun findByPreviousRefreshTokenHash(hash: String): UserSession? = dbManager.dbRead {
        UserSessionsTable.selectAll()
            .where { UserSessionsTable.previousRefreshTokenHash eq hash }
            .firstOrNull()
            ?.toSession()
    }

    override suspend fun listActiveByUserId(userId: String, now: Long): List<UserSession> = dbManager.dbRead {
        UserSessionsTable.selectAll()
            .where {
                (UserSessionsTable.userId eq userId) and
                    UserSessionsTable.revokedAt.isNull() and
                    (UserSessionsTable.expiresAt greater now)
            }
            .orderBy(UserSessionsTable.lastUsedAt to SortOrder.DESC)
            .map { it.toSession() }
    }

    override suspend fun rotateRefreshToken(
        sessionId: String,
        expectedOldHash: String,
        newHash: String,
        ipAddress: String?,
        userAgent: String?,
        now: Long,
        newExpiresAt: Long,
    ): UserSession? = dbManager.dbWrite {
        val existing = UserSessionsTable.selectAll()
            .where {
                (UserSessionsTable.id eq sessionId) and
                    (UserSessionsTable.refreshTokenHash eq expectedOldHash) and
                    UserSessionsTable.revokedAt.isNull() and
                    (UserSessionsTable.expiresAt greater now)
            }
            .singleOrNull()
            ?.toSession()
            ?: return@dbWrite null

        val nextIp = ipAddress?.take(64) ?: existing.ipAddress
        val nextUa = userAgent?.take(255) ?: existing.userAgent
        val updated = UserSessionsTable.update({
            (UserSessionsTable.id eq sessionId) and
                (UserSessionsTable.refreshTokenHash eq expectedOldHash) and
                UserSessionsTable.revokedAt.isNull() and
                (UserSessionsTable.expiresAt greater now)
        }) {
            it[UserSessionsTable.previousRefreshTokenHash] = expectedOldHash
            it[UserSessionsTable.refreshTokenHash] = newHash
            it[UserSessionsTable.ipAddress] = nextIp
            it[UserSessionsTable.userAgent] = nextUa
            it[UserSessionsTable.lastUsedAt] = now
            it[UserSessionsTable.expiresAt] = newExpiresAt
        }
        if (updated != 1) return@dbWrite null

        existing.copy(
            previousRefreshTokenHash = expectedOldHash,
            refreshTokenHash = newHash,
            ipAddress = nextIp,
            userAgent = nextUa,
            lastUsedAt = now,
            expiresAt = newExpiresAt,
        )
    }

    override suspend fun revokeById(sessionId: String, userId: String?, now: Long): Boolean = dbManager.dbWrite {
        val updated = UserSessionsTable.update({
            val base = (UserSessionsTable.id eq sessionId) and UserSessionsTable.revokedAt.isNull()
            if (userId != null) base and (UserSessionsTable.userId eq userId) else base
        }) {
            it[UserSessionsTable.revokedAt] = now
        }
        updated > 0
    }

    override suspend fun revokeOthers(userId: String, keepSessionId: String, now: Long): Int = dbManager.dbWrite {
        UserSessionsTable.update({
            (UserSessionsTable.userId eq userId) and
                (UserSessionsTable.id neq keepSessionId) and
                UserSessionsTable.revokedAt.isNull()
        }) {
            it[UserSessionsTable.revokedAt] = now
        }
    }

    override suspend fun revokeAllForUser(userId: String, now: Long): Int = dbManager.dbWrite {
        UserSessionsTable.update({
            (UserSessionsTable.userId eq userId) and UserSessionsTable.revokedAt.isNull()
        }) {
            it[UserSessionsTable.revokedAt] = now
        }
    }

    private fun ResultRow.toSession(): UserSession = UserSession(
        id = this[UserSessionsTable.id],
        userId = this[UserSessionsTable.userId],
        refreshTokenHash = this[UserSessionsTable.refreshTokenHash],
        previousRefreshTokenHash = this[UserSessionsTable.previousRefreshTokenHash],
        userAgent = this[UserSessionsTable.userAgent],
        ipAddress = this[UserSessionsTable.ipAddress],
        createdAt = this[UserSessionsTable.createdAt],
        lastUsedAt = this[UserSessionsTable.lastUsedAt],
        expiresAt = this[UserSessionsTable.expiresAt],
        revokedAt = this[UserSessionsTable.revokedAt],
    )
}
