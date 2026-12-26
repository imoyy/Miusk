package com.youmy.library.metadata

import com.youmy.auth.AuthAuditLogsTable
import com.youmy.auth.UserPrincipal
import com.youmy.common.ConflictException
import com.youmy.common.NotFoundApiException
import com.youmy.db.DatabaseManager
import com.youmy.library.*
import kotlinx.serialization.json.*
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.*
import java.util.UUID

private const val POLICY = "scraping_policy"

internal fun readPolicy(): ScrapingPolicy = LibrarySettingsTable.selectAll()
    .where { LibrarySettingsTable.key eq POLICY }.singleOrNull()
    ?.let { Json.decodeFromString<ScrapingPolicy>(it[LibrarySettingsTable.valueJson]) }
    ?: ScrapingPolicy(ScrapingMode.DISABLED)

private fun trackGenres(ids: List<String>): Map<String, List<String>> {
    if (ids.isEmpty()) return emptyMap()
    return TrackGenresTable.innerJoin(GenresTable, { genreId }, { GenresTable.id })
        .select(TrackGenresTable.trackId, GenresTable.name).where { TrackGenresTable.trackId inList ids }
        .groupBy({ it[TrackGenresTable.trackId] }, { it[GenresTable.name] }).mapValues { it.value.sorted() }
}

internal fun mergeScannedMetadata(
    libraryId: String,
    inputs: Map<String, NormalizedTrackInput>,
): Map<String, Pair<JsonObject, MetadataState>> {
    if (inputs.isEmpty()) return emptyMap()
    val rows = TracksTable.selectAll().where {
        (TracksTable.libraryId eq libraryId) and (TracksTable.id inList inputs.keys.toList()) and
            ((TracksTable.lockedFields neq "[]") or (TracksTable.metadataOverrides neq "{}"))
    }.associateBy { it[TracksTable.id] }
    if (rows.isEmpty()) return emptyMap()
    val policy = readPolicy()
    val genres = trackGenres(rows.keys.toList())
    return rows.mapValues { (id, row) ->
        MetadataState(row).rescan(inputs.getValue(id), row.currentValues(genres[id].orEmpty()), policy)
    }
}

class MetadataService(private val db: DatabaseManager) {
    suspend fun policy() = db.dbRead { readPolicy() }

    suspend fun setPolicy(policy: ScrapingPolicy, actor: UserPrincipal) = db.dbWrite {
        if (policy.fields.size > 512) invalid("Too many field policies")
        policy.fields.keys.forEach(::checkField)
        LibrarySettingsTable.upsert {
            it[key] = POLICY
            it[valueJson] = Json.encodeToString(policy)
            it[updatedAt] = System.currentTimeMillis()
        }
        audit(actor, "SCRAPING_POLICY_UPDATED", policy.mode.name)
        policy
    }

    private fun load(id: String): ResultRow = TracksTable.selectAll().where { TracksTable.id eq id }.singleOrNull()
        ?: throw NotFoundApiException("Track not found", "TRACK_NOT_FOUND")

    private fun snapshot(row: ResultRow): TrackMetadata {
        val id = row[TracksTable.id]
        return MetadataState(row).response(row.currentValues(trackGenres(listOf(id))[id].orEmpty()))
    }

    suspend fun get(id: String) = db.dbRead { snapshot(load(id)) }

    internal suspend fun getBatch(ids: List<String>) = db.dbRead {
        if (ids.size !in 1..500) invalid("Invalid selection")
        ids.associateWith { snapshot(load(it)) }
    }

    suspend fun update(id: String, patch: MetadataPatch, actor: UserPrincipal) =
        updateBatch(mapOf(id to patch), actor).getValue(id)

    internal suspend fun updateBatch(patches: Map<String, MetadataPatch>, actor: UserPrincipal) = db.dbWrite {
        if (patches.size !in 1..500) invalid("Invalid selection")
        var regroup = false
        val results = patches.mapValues { (id, patch) ->
            val row = load(id)
            val state = snapshot(row)
            if (patch.revision != state.revision) throw ConflictException("Metadata changed", "METADATA_VERSION_CONFLICT")
            val fields = patch.fields()
            if (patch.targetAlbumId != null && "albumTitle" !in patch.changes) invalid("Album title required")
            val response = persist(row, state, patch)
            if (patch.targetAlbumId != null || fields.any { it in relationFields && it != "artworkId" &&
                    state.values[it] != response.values[it] }) regroup = true
            audit(actor, "METADATA_UPDATED", "$id fields=" + fields.joinToString())
            response
        }
        if (regroup) refreshCatalogAggregates(this@MetadataService.db.isSqlite)
        results
    }

    // Future scraper plugins submit candidates here. Locks and policy are checked at commit time.
    internal suspend fun applyScrape(id: String, candidates: JsonObject) = db.dbWrite {
        val row = load(id)
        val state = snapshot(row)
        val policy = readPolicy()
        val allowed = candidates.filter { (field, value) -> field !in relationFields && !value.emptyValue() && policy.allows(field, state) }
        if (allowed.isEmpty()) return@dbWrite state
        persist(row, state, MetadataPatch(state.revision, JsonObject(allowed)), policy)
    }

    private fun JdbcTransaction.persist(
        row: ResultRow, state: TrackMetadata, patch: MetadataPatch, policy: ScrapingPolicy? = null,
    ): TrackMetadata {
        val id = row[TracksTable.id]
        val (values, next) = state.edit(patch, MetadataState(row), policy)
        if (values["artworkId"] != state.values["artworkId"]) {
            values.text("artworkId")?.let { cover ->
                if (ArtworksTable.selectAll().where { ArtworksTable.id eq cover }.firstOrNull() == null) invalid("Unknown artwork")
            }
        }
        if (patch.targetAlbumId != null || relationFields.any { it != "artworkId" && values[it] != state.values[it] }) {
            updateRelations(row, state.values, values, patch.targetAlbumId, this@MetadataService.db.isSqlite)
        }
        val readonly = MusicLibrariesTable.select(MusicLibrariesTable.isReadonly)
            .where { MusicLibrariesTable.id eq row[TracksTable.libraryId] }.single()[MusicLibrariesTable.isReadonly]
        TracksTable.update({ TracksTable.id eq id }) {
            values.writeTo(it)
            next.save(it, if (readonly) WritebackStatus.READ_ONLY else WritebackStatus.SYNCED)
            it[updatedAt] = System.currentTimeMillis()
        }
        val album = row[TracksTable.albumId]
        if (state.values["genres"] != values["genres"]) replaceGenres(id, album, values.genres())
        if (album != null && listOf("discNumber", "discTotal", "trackNumber", "artworkId").any { state.values[it] != values[it] }) {
            refreshAlbumOrder(album)
        }
        if (this@MetadataService.db.isSqlite) syncSearchIndex(SearchEntityType.TRACK, listOf(id))
        return snapshot(load(id))
    }

    private fun audit(actor: UserPrincipal, event: String, detail: String) {
        AuthAuditLogsTable.insert {
            it[id] = UUID.randomUUID().toString()
            it[eventType] = event
            it[success] = true
            it[actorUserId] = actor.userId
            it[actorUsername] = actor.username
            it[AuthAuditLogsTable.detail] = detail.take(512)
            it[createdAt] = System.currentTimeMillis()
        }
    }
}
