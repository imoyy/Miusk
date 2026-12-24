package com.youmy.library

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import java.nio.file.Path
import java.util.UUID

interface LibraryRepository {
    suspend fun ensureDefaultLocalLibrary(musicDir: String): MusicLibrary
    suspend fun findById(id: String): MusicLibrary?
    suspend fun listAll(enabledOnly: Boolean = false): List<MusicLibrary>
    suspend fun create(
        name: String,
        sourceType: LibrarySourceType,
        rootUri: String,
        pluginId: String? = null,
        configJson: String? = null,
        isReadonly: Boolean = false,
        isEnabled: Boolean = true,
    ): MusicLibrary
    suspend fun existsByLocalRootUri(rootUri: String, excludeId: String? = null): Boolean
    suspend fun update(
        id: String,
        name: String? = null,
        rootUri: String? = null,
        isReadonly: Boolean? = null,
        isEnabled: Boolean? = null,
    ): MusicLibrary?
    suspend fun updateLastScannedAt(id: String, timestampMs: Long)
    suspend fun deleteById(id: String): Boolean
}

class ExposedLibraryRepository(
    private val db: DatabaseManager,
) : LibraryRepository {
    override suspend fun ensureDefaultLocalLibrary(musicDir: String): MusicLibrary {
        val normalizedUri = Path.of(musicDir).toAbsolutePath().normalize().toString()
        val existing = db.dbRead {
            MusicLibrariesTable
                .selectAll()
                .where { MusicLibrariesTable.sourceType eq LibrarySourceType.LOCAL_FS.name }
                .orderBy(MusicLibrariesTable.createdAt, SortOrder.ASC)
                .map { it.toLibrary() }
        }
        existing.firstOrNull { it.rootUri == normalizedUri }?.let { return it }
        existing.firstOrNull()?.let { return it }

        return create(
            name = "Default Music Library",
            sourceType = LibrarySourceType.LOCAL_FS,
            rootUri = normalizedUri,
            isReadonly = false,
            isEnabled = true,
        )
    }

    override suspend fun findById(id: String): MusicLibrary? = db.dbRead {
        MusicLibrariesTable
            .selectAll()
            .where { MusicLibrariesTable.id eq id }
            .firstOrNull()
            ?.toLibrary()
    }

    override suspend fun listAll(enabledOnly: Boolean): List<MusicLibrary> = db.dbRead {
        val query = if (enabledOnly) {
            MusicLibrariesTable.selectAll().where { MusicLibrariesTable.isEnabled eq true }
        } else {
            MusicLibrariesTable.selectAll()
        }
        query.orderBy(MusicLibrariesTable.createdAt, SortOrder.ASC).map { it.toLibrary() }
    }

    override suspend fun create(
        name: String,
        sourceType: LibrarySourceType,
        rootUri: String,
        pluginId: String?,
        configJson: String?,
        isReadonly: Boolean,
        isEnabled: Boolean,
    ): MusicLibrary {
        val now = System.currentTimeMillis()
        val id = UUID.randomUUID().toString()
        db.dbWrite {
            MusicLibrariesTable.insert {
                it[MusicLibrariesTable.id] = id
                it[MusicLibrariesTable.name] = name
                it[MusicLibrariesTable.sourceType] = sourceType.name
                it[MusicLibrariesTable.pluginId] = pluginId
                it[MusicLibrariesTable.rootUri] = rootUri
                it[MusicLibrariesTable.configJson] = configJson
                it[MusicLibrariesTable.isReadonly] = isReadonly
                it[MusicLibrariesTable.isEnabled] = isEnabled
                it[MusicLibrariesTable.lastScannedAt] = null
                it[MusicLibrariesTable.createdAt] = now
                it[MusicLibrariesTable.updatedAt] = now
            }
        }
        return MusicLibrary(
            id = id,
            name = name,
            sourceType = sourceType,
            pluginId = pluginId,
            rootUri = rootUri,
            configJson = configJson,
            isReadonly = isReadonly,
            isEnabled = isEnabled,
            lastScannedAt = null,
            createdAt = now,
            updatedAt = now,
        )
    }

    override suspend fun existsByLocalRootUri(rootUri: String, excludeId: String?): Boolean = db.dbRead {
        val base = (MusicLibrariesTable.sourceType eq LibrarySourceType.LOCAL_FS.name) and
            (MusicLibrariesTable.rootUri eq rootUri)
        val condition = if (excludeId != null) base and (MusicLibrariesTable.id neq excludeId) else base
        MusicLibrariesTable.selectAll().where { condition }.limit(1).any()
    }

    override suspend fun update(
        id: String,
        name: String?,
        rootUri: String?,
        isReadonly: Boolean?,
        isEnabled: Boolean?,
    ): MusicLibrary? {
        val now = System.currentTimeMillis()
        return db.dbWrite {
            val updated = MusicLibrariesTable.update({ MusicLibrariesTable.id eq id }) {
                if (name != null) it[MusicLibrariesTable.name] = name
                if (rootUri != null) it[MusicLibrariesTable.rootUri] = rootUri
                if (isReadonly != null) it[MusicLibrariesTable.isReadonly] = isReadonly
                if (isEnabled != null) it[MusicLibrariesTable.isEnabled] = isEnabled
                it[updatedAt] = now
            }
            if (updated == 0) {
                null
            } else {
                MusicLibrariesTable.selectAll().where { MusicLibrariesTable.id eq id }.firstOrNull()?.toLibrary()
            }
        }
    }

    override suspend fun updateLastScannedAt(id: String, timestampMs: Long) {
        db.dbWrite {
            MusicLibrariesTable.update({ MusicLibrariesTable.id eq id }) {
                it[lastScannedAt] = timestampMs
                it[updatedAt] = timestampMs
            }
        }
    }

    override suspend fun deleteById(id: String): Boolean = db.dbWrite {
        MusicLibrariesTable.deleteWhere { MusicLibrariesTable.id eq id } > 0
    }

    private fun ResultRow.toLibrary(): MusicLibrary = MusicLibrary(
        id = this[MusicLibrariesTable.id],
        name = this[MusicLibrariesTable.name],
        sourceType = runCatching { LibrarySourceType.valueOf(this[MusicLibrariesTable.sourceType]) }
            .getOrDefault(LibrarySourceType.LOCAL_FS),
        pluginId = this[MusicLibrariesTable.pluginId],
        rootUri = this[MusicLibrariesTable.rootUri],
        configJson = this[MusicLibrariesTable.configJson],
        isReadonly = this[MusicLibrariesTable.isReadonly],
        isEnabled = this[MusicLibrariesTable.isEnabled],
        lastScannedAt = this[MusicLibrariesTable.lastScannedAt],
        createdAt = this[MusicLibrariesTable.createdAt],
        updatedAt = this[MusicLibrariesTable.updatedAt],
    )
}
