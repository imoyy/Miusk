package com.youmy.library

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import java.util.UUID

interface ScanJobRepository {
    suspend fun createJob(
        libraryId: String?,
        scanType: ScanType,
        triggerByUserId: String?,
    ): ScanJobRecord

    suspend fun updateProgress(
        jobId: String,
        status: ScanStatus,
        totalFiles: Int,
        scannedFiles: Int,
        addedCount: Int,
        updatedCount: Int,
        unchangedCount: Int,
        missingCount: Int,
        errorCount: Int,
        startedAt: Long? = null,
        finishedAt: Long? = null,
        errorMessage: String? = null,
    )

    suspend fun insertIssues(issues: List<ScanIssueInput>)
    suspend fun findJobById(jobId: String): ScanJobRecord?
    suspend fun listRecentJobs(libraryId: String? = null, limit: Int = 20): List<ScanJobRecord>
    suspend fun listIssuesByJob(jobId: String, limit: Int = 200): List<ScanIssueRecord>
}

class ExposedScanJobRepository(
    private val db: DatabaseManager,
) : ScanJobRepository {
    suspend fun recoverInterruptedJobs() {
        db.dbWrite {
            val unfinished = listOf(ScanStatus.QUEUED.name, ScanStatus.RUNNING.name)
            ScanJobsTable.update({ ScanJobsTable.status inList unfinished }) {
                it[status] = ScanStatus.FAILED.name
                it[finishedAt] = System.currentTimeMillis()
                it[errorMessage] = "Scan interrupted by server restart"
            }
        }
    }

    override suspend fun createJob(
        libraryId: String?,
        scanType: ScanType,
        triggerByUserId: String?,
    ): ScanJobRecord {
        val id = UUID.randomUUID().toString()
        val now = System.currentTimeMillis()
        db.dbWrite {
            ScanJobsTable.insert {
                it[ScanJobsTable.id] = id
                it[ScanJobsTable.libraryId] = libraryId
                it[ScanJobsTable.scanType] = scanType.name
                it[ScanJobsTable.status] = ScanStatus.QUEUED.name
                it[ScanJobsTable.triggerByUserId] = triggerByUserId
                it[startedAt] = now
            }
        }
        return ScanJobRecord(
            id = id,
            libraryId = libraryId,
            scanType = scanType,
            status = ScanStatus.QUEUED,
            triggerByUserId = triggerByUserId,
            totalFiles = 0,
            scannedFiles = 0,
            addedCount = 0,
            updatedCount = 0,
            unchangedCount = 0,
            missingCount = 0,
            errorCount = 0,
            startedAt = now,
            finishedAt = null,
            errorMessage = null,
        )
    }

    override suspend fun updateProgress(
        jobId: String,
        status: ScanStatus,
        totalFiles: Int,
        scannedFiles: Int,
        addedCount: Int,
        updatedCount: Int,
        unchangedCount: Int,
        missingCount: Int,
        errorCount: Int,
        startedAt: Long?,
        finishedAt: Long?,
        errorMessage: String?,
    ) {
        db.dbWrite {
            ScanJobsTable.update({ ScanJobsTable.id eq jobId }) {
                it[ScanJobsTable.status] = status.name
                it[ScanJobsTable.totalFiles] = totalFiles
                it[ScanJobsTable.scannedFiles] = scannedFiles
                it[ScanJobsTable.addedCount] = addedCount
                it[ScanJobsTable.updatedCount] = updatedCount
                it[ScanJobsTable.unchangedCount] = unchangedCount
                it[ScanJobsTable.missingCount] = missingCount
                it[ScanJobsTable.errorCount] = errorCount
                if (startedAt != null) it[ScanJobsTable.startedAt] = startedAt
                if (finishedAt != null) it[ScanJobsTable.finishedAt] = finishedAt
                if (errorMessage != null) it[ScanJobsTable.errorMessage] = errorMessage
            }
        }
    }

    override suspend fun insertIssues(issues: List<ScanIssueInput>) {
        if (issues.isEmpty()) return
        db.dbWrite {
            ScanIssuesTable.batchInsert(issues, shouldReturnGeneratedValues = false) { issue ->
                this[ScanIssuesTable.id] = UUID.randomUUID().toString()
                this[ScanIssuesTable.scanJobId] = issue.scanJobId
                this[ScanIssuesTable.libraryId] = issue.libraryId
                this[ScanIssuesTable.relativePath] = issue.relativePath
                this[ScanIssuesTable.severity] = issue.severity.name
                this[ScanIssuesTable.code] = issue.code
                this[ScanIssuesTable.message] = issue.message
                this[ScanIssuesTable.createdAt] = issue.createdAt
            }
        }
    }

    override suspend fun findJobById(jobId: String): ScanJobRecord? = db.dbRead {
        ScanJobsTable
            .selectAll()
            .where { ScanJobsTable.id eq jobId }
            .firstOrNull()
            ?.toJob()
    }

    override suspend fun listRecentJobs(libraryId: String?, limit: Int): List<ScanJobRecord> = db.dbRead {
        val query = if (libraryId != null) {
            ScanJobsTable.selectAll().where { ScanJobsTable.libraryId eq libraryId }
        } else {
            ScanJobsTable.selectAll()
        }
        query
            .orderBy(ScanJobsTable.startedAt, SortOrder.DESC)
            .limit(limit.coerceIn(1, 200))
            .map { it.toJob() }
    }

    override suspend fun listIssuesByJob(jobId: String, limit: Int): List<ScanIssueRecord> = db.dbRead {
        ScanIssuesTable
            .selectAll()
            .where { ScanIssuesTable.scanJobId eq jobId }
            .orderBy(ScanIssuesTable.createdAt, SortOrder.ASC)
            .limit(limit.coerceIn(1, 1000))
            .map { it.toIssue() }
    }

    private fun ResultRow.toJob(): ScanJobRecord = ScanJobRecord(
        id = this[ScanJobsTable.id],
        libraryId = this[ScanJobsTable.libraryId],
        scanType = runCatching { ScanType.valueOf(this[ScanJobsTable.scanType]) }.getOrDefault(ScanType.INCREMENTAL),
        status = runCatching { ScanStatus.valueOf(this[ScanJobsTable.status]) }.getOrDefault(ScanStatus.QUEUED),
        triggerByUserId = this[ScanJobsTable.triggerByUserId],
        totalFiles = this[ScanJobsTable.totalFiles],
        scannedFiles = this[ScanJobsTable.scannedFiles],
        addedCount = this[ScanJobsTable.addedCount],
        updatedCount = this[ScanJobsTable.updatedCount],
        unchangedCount = this[ScanJobsTable.unchangedCount],
        missingCount = this[ScanJobsTable.missingCount],
        errorCount = this[ScanJobsTable.errorCount],
        startedAt = this[ScanJobsTable.startedAt],
        finishedAt = this[ScanJobsTable.finishedAt],
        errorMessage = this[ScanJobsTable.errorMessage],
    )

    private fun ResultRow.toIssue(): ScanIssueRecord = ScanIssueRecord(
        id = this[ScanIssuesTable.id],
        scanJobId = this[ScanIssuesTable.scanJobId],
        libraryId = this[ScanIssuesTable.libraryId],
        relativePath = this[ScanIssuesTable.relativePath],
        severity = runCatching { ScanIssueSeverity.valueOf(this[ScanIssuesTable.severity]) }
            .getOrDefault(ScanIssueSeverity.WARN),
        code = this[ScanIssuesTable.code],
        message = this[ScanIssuesTable.message],
        createdAt = this[ScanIssuesTable.createdAt],
    )
}
