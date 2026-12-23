package com.youmy.auth

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import java.util.UUID

interface ApiKeyRepository {
    suspend fun create(
        userId: String,
        name: String,
        keyPrefix: String,
        keyHash: String,
        expiresAt: Long?,
    ): UserApiKey

    suspend fun listByUserId(userId: String): List<UserApiKey>
    suspend fun countActiveByUserId(userId: String, now: Long): Int
    suspend fun findActiveByHash(keyHash: String, now: Long): UserApiKey?
    suspend fun touchLastUsed(id: String, now: Long)
    suspend fun revokeById(id: String, userId: String, now: Long): Boolean
}

class ExposedApiKeyRepository(
    private val dbManager: DatabaseManager,
) : ApiKeyRepository {

    override suspend fun create(
        userId: String,
        name: String,
        keyPrefix: String,
        keyHash: String,
        expiresAt: Long?,
    ): UserApiKey = dbManager.dbWrite {
        val now = System.currentTimeMillis()
        val id = UUID.randomUUID().toString()
        UserApiKeysTable.insert {
            it[UserApiKeysTable.id] = id
            it[UserApiKeysTable.userId] = userId
            it[UserApiKeysTable.name] = name.take(64)
            it[UserApiKeysTable.keyPrefix] = keyPrefix.take(16)
            it[UserApiKeysTable.keyHash] = keyHash
            it[UserApiKeysTable.createdAt] = now
            it[UserApiKeysTable.lastUsedAt] = null
            it[UserApiKeysTable.expiresAt] = expiresAt
            it[UserApiKeysTable.revokedAt] = null
        }

        UserApiKey(
            id = id,
            userId = userId,
            name = name.take(64),
            keyPrefix = keyPrefix.take(16),
            keyHash = keyHash,
            createdAt = now,
            lastUsedAt = null,
            expiresAt = expiresAt,
            revokedAt = null,
        )
    }

    override suspend fun listByUserId(userId: String): List<UserApiKey> = dbManager.dbRead {
        UserApiKeysTable.selectAll()
            .where { UserApiKeysTable.userId eq userId }
            .orderBy(UserApiKeysTable.createdAt to SortOrder.DESC)
            .map { it.toApiKey() }
    }

    override suspend fun countActiveByUserId(userId: String, now: Long): Int = dbManager.dbRead {
        UserApiKeysTable.selectAll()
            .where {
                (UserApiKeysTable.userId eq userId) and
                    UserApiKeysTable.revokedAt.isNull() and
                    (UserApiKeysTable.expiresAt.isNull() or (UserApiKeysTable.expiresAt greater now))
            }
            .count()
            .toInt()
    }

    override suspend fun findActiveByHash(keyHash: String, now: Long): UserApiKey? = dbManager.dbRead {
        UserApiKeysTable.selectAll()
            .where {
                (UserApiKeysTable.keyHash eq keyHash) and
                    UserApiKeysTable.revokedAt.isNull() and
                    (UserApiKeysTable.expiresAt.isNull() or (UserApiKeysTable.expiresAt greater now))
            }
            .singleOrNull()
            ?.toApiKey()
    }

    override suspend fun touchLastUsed(id: String, now: Long) {
        dbManager.dbWrite {
            UserApiKeysTable.update({ UserApiKeysTable.id eq id }) {
                it[UserApiKeysTable.lastUsedAt] = now
            }
        }
    }

    override suspend fun revokeById(id: String, userId: String, now: Long): Boolean = dbManager.dbWrite {
        val updated = UserApiKeysTable.update({
            (UserApiKeysTable.id eq id) and
                (UserApiKeysTable.userId eq userId) and
                UserApiKeysTable.revokedAt.isNull()
        }) {
            it[UserApiKeysTable.revokedAt] = now
        }
        updated > 0
    }

    private fun ResultRow.toApiKey(): UserApiKey = UserApiKey(
        id = this[UserApiKeysTable.id],
        userId = this[UserApiKeysTable.userId],
        name = this[UserApiKeysTable.name],
        keyPrefix = this[UserApiKeysTable.keyPrefix],
        keyHash = this[UserApiKeysTable.keyHash],
        createdAt = this[UserApiKeysTable.createdAt],
        lastUsedAt = this[UserApiKeysTable.lastUsedAt],
        expiresAt = this[UserApiKeysTable.expiresAt],
        revokedAt = this[UserApiKeysTable.revokedAt],
    )
}
