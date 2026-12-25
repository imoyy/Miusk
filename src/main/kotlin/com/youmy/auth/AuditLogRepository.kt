package com.youmy.auth

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.util.UUID

interface AuditLogRepository {
    suspend fun record(
        eventType: String,
        actorUserId: String? = null,
        actorUsername: String? = null,
        targetUserId: String? = null,
        targetUsername: String? = null,
        context: RequestContext = RequestContext(),
        success: Boolean = true,
        detail: String? = null,
    )

    suspend fun listRecent(limit: Int = 100, includeTokenRefresh: Boolean = true): List<AuthAuditLog>
}

class ExposedAuditLogRepository(
    private val dbManager: DatabaseManager,
) : AuditLogRepository {

    override suspend fun record(
        eventType: String,
        actorUserId: String?,
        actorUsername: String?,
        targetUserId: String?,
        targetUsername: String?,
        context: RequestContext,
        success: Boolean,
        detail: String?,
    ) {
        val now = System.currentTimeMillis()
        dbManager.dbWrite {
            AuthAuditLogsTable.insert {
                it[AuthAuditLogsTable.id] = UUID.randomUUID().toString()
                it[AuthAuditLogsTable.eventType] = eventType.take(64)
                it[AuthAuditLogsTable.actorUserId] = actorUserId?.take(36)
                it[AuthAuditLogsTable.actorUsername] = actorUsername?.take(64)
                it[AuthAuditLogsTable.targetUserId] = targetUserId?.take(36)
                it[AuthAuditLogsTable.targetUsername] = targetUsername?.take(64)
                it[AuthAuditLogsTable.ipAddress] = context.ipAddress?.take(64)
                it[AuthAuditLogsTable.userAgent] = context.userAgent?.take(255)
                it[AuthAuditLogsTable.success] = success
                it[AuthAuditLogsTable.detail] = detail?.take(512)
                it[AuthAuditLogsTable.createdAt] = now
            }
        }
    }

    override suspend fun listRecent(
        limit: Int,
        includeTokenRefresh: Boolean,
    ): List<AuthAuditLog> = dbManager.dbRead {
        val effectiveLimit = limit.coerceIn(1, 200)
        val query = AuthAuditLogsTable.selectAll()
        if (!includeTokenRefresh) {
            query.where { AuthAuditLogsTable.eventType neq "TOKEN_REFRESHED" }
        }
        query
            .orderBy(AuthAuditLogsTable.createdAt to SortOrder.DESC)
            .limit(effectiveLimit)
            .map { it.toAuditLog() }
    }

    private fun ResultRow.toAuditLog(): AuthAuditLog = AuthAuditLog(
        id = this[AuthAuditLogsTable.id],
        eventType = this[AuthAuditLogsTable.eventType],
        actorUserId = this[AuthAuditLogsTable.actorUserId],
        actorUsername = this[AuthAuditLogsTable.actorUsername],
        targetUserId = this[AuthAuditLogsTable.targetUserId],
        targetUsername = this[AuthAuditLogsTable.targetUsername],
        ipAddress = this[AuthAuditLogsTable.ipAddress],
        userAgent = this[AuthAuditLogsTable.userAgent],
        success = this[AuthAuditLogsTable.success],
        detail = this[AuthAuditLogsTable.detail],
        createdAt = this[AuthAuditLogsTable.createdAt],
    )
}
