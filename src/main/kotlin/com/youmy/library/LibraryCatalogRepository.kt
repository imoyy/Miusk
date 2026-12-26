package com.youmy.library

import com.youmy.collection.FavoriteEntityType
import com.youmy.collection.deleteFavorites
import com.youmy.collection.deleteTrackCollections
import com.youmy.db.DatabaseManager
import com.youmy.library.metadata.*
import com.youmy.library.scanner.ArtistNameSplitter
import org.jetbrains.exposed.v1.core.LikePattern
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.Random
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.count
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.inSubQuery
import org.jetbrains.exposed.v1.core.isNotNull
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.notInList
import org.jetbrains.exposed.v1.core.notInSubQuery
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.core.sum
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import java.util.UUID

interface LibraryCatalogRepository {
    suspend fun loadTrackSnapshots(libraryId: String): Map<String, TrackSnapshot>
    suspend fun upsertTrackBatch(libraryId: String, batch: List<NormalizedTrackInput>): UpsertTrackBatchResult
    suspend fun clearMissingFlag(trackIds: List<String>, nowMs: Long = System.currentTimeMillis())
    suspend fun markTracksMissing(trackIds: List<String>, nowMs: Long = System.currentTimeMillis())
    suspend fun purgeExpiredMissingTracks(libraryId: String, cutoffMs: Long): List<String>
    suspend fun refreshAggregates()

    suspend fun getTrackById(id: String): TrackRecord?
    suspend fun getAlbumById(id: String): AlbumRecord?
    suspend fun getArtistById(id: String): ArtistRecord?
    suspend fun getTracksByIds(ids: List<String>): List<TrackRecord>
    suspend fun getAlbumsByIds(ids: List<String>, libraryId: String? = null): List<AlbumRecord>
    suspend fun getArtistsByIds(ids: List<String>): List<ArtistRecord>
    suspend fun getTrackCredits(trackId: String): List<TrackArtistCredit>
    suspend fun getCreditsByTrackIds(trackIds: List<String>): Map<String, List<TrackArtistCredit>>
    suspend fun getAlbumArtists(albumId: String): List<AlbumArtistCredit>
    suspend fun getArtistsByAlbumIds(albumIds: List<String>): Map<String, List<AlbumArtistCredit>>
    suspend fun getTrackGenres(trackId: String): List<GenreRecord>
    suspend fun getGenresByTrackIds(trackIds: List<String>): Map<String, List<GenreRecord>>
    suspend fun getAlbumGenres(albumId: String): List<GenreRecord>
    suspend fun getGenresByAlbumIds(albumIds: List<String>): Map<String, List<GenreRecord>>
    suspend fun listAllArtists(libraryId: String? = null): List<ArtistRecord>
    suspend fun listAlbumsByArtist(artistId: String): List<AlbumRecord>
    suspend fun listTracksByArtist(artistId: String, limit: Int = 100, offset: Long = 0L): List<TrackRecord>
    suspend fun queryTracks(filter: TrackQueryFilter): PageResult<TrackRecord>
    suspend fun queryAlbums(filter: AlbumQueryFilter): PageResult<AlbumRecord>
    suspend fun queryArtists(filter: ArtistQueryFilter): PageResult<ArtistRecord>
    suspend fun countTracksByLibrary(): Map<String, Long>
    suspend fun getLibraryStats(): LibraryStats
    suspend fun deleteLibraryCatalog(libraryId: String): List<String>
    suspend fun listTracks(libraryId: String? = null, albumId: String? = null, includeMissing: Boolean = false, limit: Int = 100, offset: Long = 0L): List<TrackRecord>
    suspend fun listAlbums(limit: Int = 100, offset: Long = 0L): List<AlbumRecord>
    suspend fun listArtists(limit: Int = 100, offset: Long = 0L): List<ArtistRecord>
    suspend fun listGenres(): List<GenreRecord>
    suspend fun getLyricsByTrackId(trackId: String): List<LyricsRecord>
    suspend fun getArtworkById(id: String): ArtworkRecord?
}

class ExposedLibraryCatalogRepository(
    private val db: DatabaseManager,
) : LibraryCatalogRepository {
    private val usesFts = db.isSqlite

    override suspend fun loadTrackSnapshots(libraryId: String): Map<String, TrackSnapshot> = db.dbRead {
        TracksTable
            .selectAll()
            .where { TracksTable.libraryId eq libraryId }
            .associate { row ->
                val rel = row[TracksTable.relativePath]
                rel to TrackSnapshot(
                    id = row[TracksTable.id],
                    relativePath = rel,
                    fileSize = row[TracksTable.fileSize],
                    fileMtimeMs = row[TracksTable.fileMtimeMs],
                    sidecarStamp = row[TracksTable.sidecarStamp],
                    fileQuickHash = row[TracksTable.fileQuickHash],
                    missingSince = row[TracksTable.missingSince],
                )
            }
    }

    override suspend fun upsertTrackBatch(
        libraryId: String,
        batch: List<NormalizedTrackInput>,
    ): UpsertTrackBatchResult {
        if (batch.isEmpty()) return UpsertTrackBatchResult(emptyList(), emptyList())
        val now = System.currentTimeMillis()
        return db.dbWrite {
            val addedIds = mutableListOf<String>()
            val updatedIds = mutableListOf<String>()
            val artistCache = mutableMapOf<String, String>()
            val albumCache = mutableMapOf<String, String>()
            val genreCache = mutableMapOf<String, String>()

            // Resolve identities (including moves) and locks in the same transaction as the upsert.
            val unresolvedPaths = batch.filter { it.existingTrackId == null }.map { it.relativePath }
            val byPath = if (unresolvedPaths.isEmpty()) emptyMap() else TracksTable.select(TracksTable.relativePath, TracksTable.id)
                .where { (TracksTable.libraryId eq libraryId) and (TracksTable.relativePath inList unresolvedPaths) }
                .associate { it[TracksTable.relativePath] to it[TracksTable.id] }
            fun existingId(item: NormalizedTrackInput) = item.existingTrackId ?: byPath[item.relativePath]
            val inputs = batch.mapNotNull { item -> existingId(item)?.let { it to item } }.toMap()
            val merged = mergeScannedMetadata(libraryId, inputs)
            fun effectiveGenres(item: NormalizedTrackInput) = merged[existingId(item)]?.first?.genres()
                ?.map { it to ArtistNameSplitter.normalizeKey(it) } ?: item.genres

            // Preload existing artists/albums/genres referenced by this batch to minimize SQL round-trips.
            val allArtistKeys = batch.flatMap { input ->
                input.trackArtists.map { it.normalizedName } + input.albumArtists.map { it.normalizedName }
            }.distinct()
            if (allArtistKeys.isNotEmpty()) {
                ArtistsTable.selectAll()
                    .where { ArtistsTable.normalizedName inList allArtistKeys }
                    .forEach { artistCache[it[ArtistsTable.normalizedName]] = it[ArtistsTable.id] }
            }

            val allAlbumKeys = batch.mapNotNull { it.albumGroupKey }.distinct()
            if (allAlbumKeys.isNotEmpty()) {
                AlbumsTable.selectAll()
                    .where { AlbumsTable.groupKey inList allAlbumKeys }
                    .forEach { albumCache[it[AlbumsTable.groupKey]] = it[AlbumsTable.id] }
            }

            val allGenreKeys = batch.flatMap { input -> effectiveGenres(input).map { it.second } }.distinct()
            if (allGenreKeys.isNotEmpty()) {
                GenresTable.selectAll()
                    .where { GenresTable.normalizedName inList allGenreKeys }
                    .forEach { genreCache[it[GenresTable.normalizedName]] = it[GenresTable.id] }
            }

            for (item in batch) {
                val trackArtistIds = item.trackArtists.map { credit ->
                    val id = getOrCreateArtist(artistCache, credit, now)
                    credit to id
                }.distinctBy { (credit, artistId) -> Triple(artistId, credit.role, credit.subRole) }
                val albumArtistIds = item.albumArtists.map { credit ->
                    val id = getOrCreateArtist(artistCache, credit, now)
                    credit to id
                }.distinctBy { (credit, artistId) -> artistId to credit.role }

                val albumId = if (item.albumGroupKey != null && !item.albumTitle.isNullOrBlank()) {
                    val primaryArtistId = albumArtistIds.firstOrNull()?.second ?: trackArtistIds.firstOrNull()?.second
                    val displayAlbumArtist = item.displayAlbumArtist?.takeIf { it.isNotBlank() }
                        ?: if (item.isCompilation) "Various Artists" else item.displayArtist
                    val id = getOrCreateAlbum(
                        cache = albumCache,
                        groupKey = item.albumGroupKey,
                        title = item.albumTitle,
                        sortTitle = item.albumSortTitle ?: item.albumTitle,
                        displayArtist = displayAlbumArtist,
                        primaryArtistId = primaryArtistId,
                        item = item,
                        now = now,
                    )

                    if (albumArtistIds.isNotEmpty()) {
                        AlbumArtistsTable.deleteWhere { AlbumArtistsTable.albumId eq id }
                        AlbumArtistsTable.batchInsert(albumArtistIds, shouldReturnGeneratedValues = false) { (credit, artistId) ->
                            this[AlbumArtistsTable.albumId] = id
                            this[AlbumArtistsTable.artistId] = artistId
                            this[AlbumArtistsTable.role] = credit.role.name
                            this[AlbumArtistsTable.position] = credit.position
                        }
                    }

                    id
                } else {
                    null
                }

                val genreIds = effectiveGenres(item).map { (name, norm) ->
                    genreCache.getOrPut(norm) {
                        val existing = GenresTable.selectAll()
                            .where { GenresTable.normalizedName eq norm }
                            .firstOrNull()
                            ?.get(GenresTable.id)
                        if (existing != null) {
                            existing
                        } else {
                            val newId = UUID.randomUUID().toString()
                            GenresTable.insert {
                                it[id] = newId
                                it[GenresTable.name] = name
                                it[normalizedName] = norm
                            }
                            newId
                        }
                    }
                }.distinct()

                val existingRowId = existingId(item)
                val trackId: String
                if (existingRowId != null) {
                    trackId = existingRowId
                    TracksTable.update({ TracksTable.id eq trackId }) {
                        applyTrackColumns(it, libraryId, item, albumId, now, isInsert = false)
                        it[metadataRevision] = TracksTable.metadataRevision + 1L
                        merged[trackId]?.let { (values, state) ->
                            values.writeTo(it)
                            state.save(it, item.writebackStatus)
                        }
                    }
                    updatedIds += trackId
                } else {
                    trackId = UUID.randomUUID().toString()
                    TracksTable.insert {
                        it[id] = trackId
                        applyTrackColumns(it, libraryId, item, albumId, now, isInsert = true)
                    }
                    addedIds += trackId
                }

                TrackArtistsTable.deleteWhere { TrackArtistsTable.trackId eq trackId }
                if (trackArtistIds.isNotEmpty()) {
                    TrackArtistsTable.batchInsert(trackArtistIds, shouldReturnGeneratedValues = false) { (credit, artistId) ->
                        this[TrackArtistsTable.trackId] = trackId
                        this[TrackArtistsTable.artistId] = artistId
                        this[TrackArtistsTable.role] = credit.role.name
                        this[TrackArtistsTable.subRole] = credit.subRole
                        this[TrackArtistsTable.position] = credit.position
                    }
                }

                TrackGenresTable.deleteWhere { TrackGenresTable.trackId eq trackId }
                if (genreIds.isNotEmpty()) {
                    TrackGenresTable.batchInsert(genreIds, shouldReturnGeneratedValues = false) { gid ->
                        this[TrackGenresTable.trackId] = trackId
                        this[TrackGenresTable.genreId] = gid
                    }
                }

                val scannedLyricsSources = listOf(LyricsSourceType.EMBEDDED.name, LyricsSourceType.SIDECAR_LRC.name)
                LyricsTable.deleteWhere {
                    (LyricsTable.trackId eq trackId) and (LyricsTable.sourceType inList scannedLyricsSources)
                }
                val preservedLyrics = LyricsTable.select(LyricsTable.isPrimary)
                    .where { (LyricsTable.trackId eq trackId) and (LyricsTable.sourceType notInList scannedLyricsSources) }
                    .toList()
                val hasPreservedLyrics = preservedLyrics.isNotEmpty()
                val hasPreservedPrimary = preservedLyrics.any { it[LyricsTable.isPrimary] }
                if (item.lyrics.isNotEmpty()) {
                    LyricsTable.batchInsert(item.lyrics, shouldReturnGeneratedValues = false) { lyr ->
                        this[LyricsTable.id] = UUID.randomUUID().toString()
                        this[LyricsTable.trackId] = trackId
                        this[LyricsTable.lang] = lyr.lang
                        this[LyricsTable.format] = lyr.format
                        this[LyricsTable.isSynced] = lyr.isSynced
                        this[LyricsTable.content] = lyr.content
                        this[LyricsTable.sourceType] = lyr.sourceType.name
                        this[LyricsTable.providerId] = lyr.providerId
                        this[LyricsTable.isPrimary] = if (hasPreservedPrimary) false else lyr.isPrimary
                        this[LyricsTable.updatedAt] = now
                    }
                }
                if (hasPreservedLyrics && item.lyrics.isEmpty()) {
                    TracksTable.update({ TracksTable.id eq trackId }) {
                        it[hasLyrics] = true
                    }
                }

                if (!item.musicbrainzRecordingId.isNullOrBlank()) {
                    upsertExternalLink(
                        entityType = ExternalEntityType.TRACK,
                        entityId = trackId,
                        providerId = "musicbrainz",
                        externalId = item.musicbrainzRecordingId,
                        now = now,
                    )
                }
                if (albumId != null && !item.musicbrainzReleaseId.isNullOrBlank()) {
                    upsertExternalLink(
                        entityType = ExternalEntityType.ALBUM,
                        entityId = albumId,
                        providerId = "musicbrainz",
                        externalId = item.musicbrainzReleaseId,
                        now = now,
                    )
                }
            }
            if (usesFts) {
                syncSearchIndex(SearchEntityType.ARTIST, artistCache.values)
                syncSearchIndex(SearchEntityType.ALBUM, albumCache.values)
                syncSearchIndex(SearchEntityType.TRACK, addedIds + updatedIds)
            }
            UpsertTrackBatchResult(addedIds, updatedIds)
        }
    }

    override suspend fun clearMissingFlag(trackIds: List<String>, nowMs: Long) {
        if (trackIds.isEmpty()) return
        db.dbWrite {
            trackIds.chunked(500).forEach { chunk ->
                TracksTable.update({ TracksTable.id inList chunk }) {
                    it[missingSince] = null
                    it[updatedAt] = nowMs
                }
            }
            if (usesFts) syncSearchIndex(SearchEntityType.TRACK, trackIds)
        }
    }

    override suspend fun markTracksMissing(trackIds: List<String>, nowMs: Long) {
        if (trackIds.isEmpty()) return
        db.dbWrite {
            trackIds.chunked(500).forEach { chunk ->
                TracksTable.update({ (TracksTable.id inList chunk) and TracksTable.missingSince.isNull() }) {
                    it[missingSince] = nowMs
                    it[updatedAt] = nowMs
                }
            }
            if (usesFts) syncSearchIndex(SearchEntityType.TRACK, trackIds)
        }
    }

    override suspend fun purgeExpiredMissingTracks(libraryId: String, cutoffMs: Long): List<String> = db.dbWrite {
        val expiredIds = TracksTable.selectAll()
            .where {
                (TracksTable.libraryId eq libraryId) and
                    TracksTable.missingSince.isNotNull() and
                    (TracksTable.missingSince lessEq cutoffMs)
            }
            .map { it[TracksTable.id] }

        if (expiredIds.isEmpty()) return@dbWrite emptyList()
        deleteTracks(expiredIds)
        expiredIds
    }

    private fun JdbcTransaction.deleteTracks(trackIds: List<String>) {
        trackIds.chunked(500).forEach { chunk ->
            deleteTrackCollections(chunk)
            TrackArtistsTable.deleteWhere { TrackArtistsTable.trackId inList chunk }
            TrackGenresTable.deleteWhere { TrackGenresTable.trackId inList chunk }
            LyricsTable.deleteWhere { LyricsTable.trackId inList chunk }
            TrackFingerprintsTable.deleteWhere { TrackFingerprintsTable.trackId inList chunk }
            ExternalMetadataLinksTable.deleteWhere {
                (ExternalMetadataLinksTable.entityType eq ExternalEntityType.TRACK.name) and
                    (ExternalMetadataLinksTable.entityId inList chunk)
            }
            TracksTable.deleteWhere { TracksTable.id inList chunk }
        }
        if (usesFts) syncSearchIndex(SearchEntityType.TRACK, trackIds)
    }

    override suspend fun refreshAggregates() {
        db.dbWrite {
            // Remove entities that are no longer referenced by any track row (including missing tracks in grace period).
            val referencedAlbumIds = TracksTable.select(TracksTable.albumId).where { TracksTable.albumId.isNotNull() }
            val orphanAlbumIds = AlbumsTable.select(AlbumsTable.id)
                .where { AlbumsTable.id notInSubQuery referencedAlbumIds }
                .map { it[AlbumsTable.id] }
            orphanAlbumIds.chunked(500).forEach { chunk ->
                deleteFavorites(FavoriteEntityType.ALBUM, chunk)
                AlbumArtistsTable.deleteWhere { AlbumArtistsTable.albumId inList chunk }
                AlbumGenresTable.deleteWhere { AlbumGenresTable.albumId inList chunk }
                ExternalMetadataLinksTable.deleteWhere {
                    (ExternalMetadataLinksTable.entityType eq ExternalEntityType.ALBUM.name) and
                        (ExternalMetadataLinksTable.entityId inList chunk)
                }
                AlbumsTable.deleteWhere { AlbumsTable.id inList chunk }
            }

            val trackArtistRefs = TrackArtistsTable.select(TrackArtistsTable.artistId)
            val albumArtistRefs = AlbumArtistsTable.select(AlbumArtistsTable.artistId)
            val primaryArtistRefs = AlbumsTable.select(AlbumsTable.primaryArtistId).where { AlbumsTable.primaryArtistId.isNotNull() }
            val orphanArtistIds = ArtistsTable.select(ArtistsTable.id)
                .where {
                    (ArtistsTable.id notInSubQuery trackArtistRefs) and
                        (ArtistsTable.id notInSubQuery albumArtistRefs) and
                        (ArtistsTable.id notInSubQuery primaryArtistRefs)
                }
                .map { it[ArtistsTable.id] }
            orphanArtistIds.chunked(500).forEach { chunk ->
                deleteFavorites(FavoriteEntityType.ARTIST, chunk)
                ExternalMetadataLinksTable.deleteWhere {
                    (ExternalMetadataLinksTable.entityType eq ExternalEntityType.ARTIST.name) and
                        (ExternalMetadataLinksTable.entityId inList chunk)
                }
                ArtistsTable.deleteWhere { ArtistsTable.id inList chunk }
            }

            // Reconcile both additions and removals without rewriting unchanged genre links.
            exec("""DELETE FROM album_genres WHERE NOT EXISTS (
                SELECT 1 FROM tracks t JOIN track_genres tg ON tg.track_id=t.id
                WHERE t.album_id=album_genres.album_id AND tg.genre_id=album_genres.genre_id
                    AND t.missing_since IS NULL)""")
            exec("""INSERT INTO album_genres(album_id, genre_id)
                SELECT t.album_id, tg.genre_id FROM tracks t JOIN track_genres tg ON tg.track_id=t.id
                WHERE t.album_id IS NOT NULL AND t.missing_since IS NULL
                EXCEPT SELECT album_id, genre_id FROM album_genres""")
            val trackGenreRefs = TrackGenresTable.select(TrackGenresTable.genreId)
            val albumGenreRefs = AlbumGenresTable.select(AlbumGenresTable.genreId)
            GenresTable.deleteWhere {
                (GenresTable.id notInSubQuery trackGenreRefs) and
                    (GenresTable.id notInSubQuery albumGenreRefs)
            }

            if (usesFts) {
                if (orphanAlbumIds.isNotEmpty()) syncSearchIndex(SearchEntityType.ALBUM, orphanAlbumIds)
                if (orphanArtistIds.isNotEmpty()) syncSearchIndex(SearchEntityType.ARTIST, orphanArtistIds)
            }

            exec(
                """
                UPDATE albums SET
                    artwork_id = (SELECT t.artwork_id FROM tracks t WHERE t.album_id = albums.id
                        AND t.missing_since IS NULL AND t.artwork_id IS NOT NULL
                        ORDER BY t.has_embedded_cover DESC, t.disc_number, t.track_number, t.id LIMIT 1),
                    track_count = (SELECT COUNT(*) FROM tracks t WHERE t.album_id = albums.id AND t.missing_since IS NULL),
                    total_duration_ms = COALESCE((SELECT SUM(t.duration_ms) FROM tracks t WHERE t.album_id = albums.id AND t.missing_since IS NULL), 0),
                    disc_total = COALESCE((SELECT MAX(COALESCE(t.disc_total, t.disc_number)) FROM tracks t WHERE t.album_id = albums.id AND t.missing_since IS NULL), 1)
                """.trimIndent(),
            )
            exec(
                """
                UPDATE artists SET
                    track_count = (
                        SELECT COUNT(DISTINCT ta.track_id)
                        FROM track_artists ta
                        JOIN tracks t ON t.id = ta.track_id
                        WHERE ta.artist_id = artists.id AND t.missing_since IS NULL
                    ),
                    album_count = (
                        SELECT COUNT(*)
                        FROM albums a
                        WHERE a.track_count > 0
                          AND (
                              a.primary_artist_id = artists.id
                              OR EXISTS (
                                  SELECT 1 FROM album_artists aa
                                  WHERE aa.album_id = a.id AND aa.artist_id = artists.id
                              )
                          )
                    )
                """.trimIndent(),
            )
            exec(
                """
                UPDATE genres SET
                    track_count = (
                        SELECT COUNT(DISTINCT tg.track_id)
                        FROM track_genres tg
                        JOIN tracks t ON t.id = tg.track_id
                        WHERE tg.genre_id = genres.id AND t.missing_since IS NULL
                    ),
                    album_count = (
                        SELECT COUNT(DISTINCT ag.album_id)
                        FROM album_genres ag
                        JOIN albums a ON a.id = ag.album_id
                        WHERE ag.genre_id = genres.id AND a.track_count > 0
                    )
                """.trimIndent(),
            )
        }
    }

    override suspend fun getTrackById(id: String): TrackRecord? = db.dbRead {
        TracksTable.selectAll().where { TracksTable.id eq id }.firstOrNull()?.toTrack()
    }

    override suspend fun getAlbumById(id: String): AlbumRecord? = db.dbRead {
        AlbumsTable.selectAll().where { AlbumsTable.id eq id }.firstOrNull()?.toAlbum()
    }

    override suspend fun getArtistById(id: String): ArtistRecord? = db.dbRead {
        ArtistsTable.selectAll().where { ArtistsTable.id eq id }.firstOrNull()?.toArtist()
    }

    override suspend fun getTracksByIds(ids: List<String>): List<TrackRecord> = loadByIds(ids, TrackRecord::id) { chunk ->
        TracksTable.selectAll()
            .where { (TracksTable.id inList chunk) and TracksTable.missingSince.isNull() }
            .map { it.toTrack() }
    }

    override suspend fun getAlbumsByIds(ids: List<String>, libraryId: String?): List<AlbumRecord> =
        loadByIds(ids, AlbumRecord::id) { chunk ->
            val condition = AlbumsTable.id inList chunk
            AlbumsTable.selectAll()
                .where { if (libraryId == null) condition else condition and albumInLibrary(libraryId) }
                .map { it.toAlbum() }
        }

    override suspend fun getArtistsByIds(ids: List<String>): List<ArtistRecord> = loadByIds(ids, ArtistRecord::id) { chunk ->
        ArtistsTable.selectAll().where { ArtistsTable.id inList chunk }.map { it.toArtist() }
    }

    private suspend fun <T : Any> loadByIds(
        ids: List<String>,
        key: (T) -> String,
        load: (List<String>) -> List<T>,
    ): List<T> {
        if (ids.isEmpty()) return emptyList()
        return db.dbRead {
            val records = ids.distinct().chunked(500).flatMap(load).associateBy(key)
            ids.mapNotNull(records::get)
        }
    }

    override suspend fun getTrackCredits(trackId: String): List<TrackArtistCredit> =
        getCreditsByTrackIds(listOf(trackId))[trackId].orEmpty()

    override suspend fun getCreditsByTrackIds(trackIds: List<String>): Map<String, List<TrackArtistCredit>> {
        val uniqueIds = trackIds.distinct()
        if (uniqueIds.isEmpty()) return emptyMap()
        return db.dbRead {
            val rows = uniqueIds.chunked(500).flatMap { chunk ->
                TrackArtistsTable.selectAll()
                    .where { TrackArtistsTable.trackId inList chunk }
                    .toList()
            }
            if (rows.isEmpty()) return@dbRead emptyMap()
            val artistIds = rows.map { it[TrackArtistsTable.artistId] }.distinct()
            val namesById = artistIds.chunked(500).flatMap { chunk ->
                ArtistsTable.selectAll()
                    .where { ArtistsTable.id inList chunk }
                    .toList()
            }.associate { it[ArtistsTable.id] to it[ArtistsTable.name] }

            rows.groupBy { it[TrackArtistsTable.trackId] }
                .mapValues { (_, group) ->
                    group.sortedWith(
                        compareBy<ResultRow> { it[TrackArtistsTable.role] }
                            .thenBy { it[TrackArtistsTable.position] },
                    ).mapNotNull { row ->
                        val aid = row[TrackArtistsTable.artistId]
                        val name = namesById[aid] ?: return@mapNotNull null
                        TrackArtistCredit(
                            artistId = aid,
                            name = name,
                            role = row[TrackArtistsTable.role],
                            subRole = row[TrackArtistsTable.subRole],
                            position = row[TrackArtistsTable.position],
                        )
                    }
                }
        }
    }

    override suspend fun getAlbumArtists(albumId: String): List<AlbumArtistCredit> =
        getArtistsByAlbumIds(listOf(albumId))[albumId].orEmpty()

    override suspend fun getArtistsByAlbumIds(albumIds: List<String>): Map<String, List<AlbumArtistCredit>> {
        val uniqueIds = albumIds.distinct()
        if (uniqueIds.isEmpty()) return emptyMap()
        return db.dbRead {
            val rows = uniqueIds.chunked(500).flatMap { chunk ->
                AlbumArtistsTable.selectAll()
                    .where { AlbumArtistsTable.albumId inList chunk }
                    .toList()
            }
            if (rows.isEmpty()) return@dbRead emptyMap()
            val artistIds = rows.map { it[AlbumArtistsTable.artistId] }.distinct()
            val namesById = artistIds.chunked(500).flatMap { chunk ->
                ArtistsTable.selectAll()
                    .where { ArtistsTable.id inList chunk }
                    .toList()
            }.associate { it[ArtistsTable.id] to it[ArtistsTable.name] }

            rows.groupBy { it[AlbumArtistsTable.albumId] }
                .mapValues { (_, group) ->
                    group.sortedBy { it[AlbumArtistsTable.position] }
                        .mapNotNull { row ->
                            val aid = row[AlbumArtistsTable.artistId]
                            val name = namesById[aid] ?: return@mapNotNull null
                            AlbumArtistCredit(
                                artistId = aid,
                                name = name,
                                role = row[AlbumArtistsTable.role],
                                position = row[AlbumArtistsTable.position],
                            )
                        }
                }
        }
    }

    override suspend fun getTrackGenres(trackId: String): List<GenreRecord> =
        getGenresByTrackIds(listOf(trackId))[trackId].orEmpty()

    override suspend fun getGenresByTrackIds(trackIds: List<String>): Map<String, List<GenreRecord>> {
        val uniqueIds = trackIds.distinct()
        if (uniqueIds.isEmpty()) return emptyMap()
        return db.dbRead {
            val pairs = uniqueIds.chunked(500).flatMap { chunk ->
                TrackGenresTable.selectAll()
                    .where { TrackGenresTable.trackId inList chunk }
                    .map { it[TrackGenresTable.trackId] to it[TrackGenresTable.genreId] }
            }
            if (pairs.isEmpty()) return@dbRead emptyMap()
            val genreIds = pairs.map { it.second }.distinct()
            val genresById = genreIds.chunked(500).flatMap { chunk ->
                GenresTable.selectAll()
                    .where { GenresTable.id inList chunk }
                    .map { it.toGenre() }
            }.associateBy { it.id }

            pairs.groupBy({ it.first }, { it.second })
                .mapValues { (_, ids) ->
                    ids.distinct().mapNotNull { genresById[it] }.sortedBy { it.name }
                }
        }
    }

    override suspend fun getAlbumGenres(albumId: String): List<GenreRecord> =
        getGenresByAlbumIds(listOf(albumId))[albumId].orEmpty()

    override suspend fun getGenresByAlbumIds(albumIds: List<String>): Map<String, List<GenreRecord>> {
        val uniqueIds = albumIds.distinct()
        if (uniqueIds.isEmpty()) return emptyMap()
        return db.dbRead {
            val pairs = uniqueIds.chunked(500).flatMap { chunk ->
                AlbumGenresTable.selectAll()
                    .where { AlbumGenresTable.albumId inList chunk }
                    .map { it[AlbumGenresTable.albumId] to it[AlbumGenresTable.genreId] }
            }
            if (pairs.isEmpty()) return@dbRead emptyMap()
            val genreIds = pairs.map { it.second }.distinct()
            val genresById = genreIds.chunked(500).flatMap { chunk ->
                GenresTable.selectAll()
                    .where { GenresTable.id inList chunk }
                    .map { it.toGenre() }
            }.associateBy { it.id }

            pairs.groupBy({ it.first }, { it.second })
                .mapValues { (_, ids) ->
                    ids.distinct().mapNotNull { genresById[it] }.sortedBy { it.name }
                }
        }
    }

    private fun artistInLibraryOp(libraryId: String): Op<Boolean> {
        val libraryTrackIds = TracksTable
            .select(TracksTable.id)
            .where { (TracksTable.libraryId eq libraryId) and TracksTable.missingSince.isNull() }
        val libraryAlbumIds = TracksTable
            .select(TracksTable.albumId)
            .where {
                (TracksTable.libraryId eq libraryId) and
                    TracksTable.missingSince.isNull() and
                    TracksTable.albumId.isNotNull()
            }
        val artistsViaTracks = TrackArtistsTable
            .select(TrackArtistsTable.artistId)
            .where { TrackArtistsTable.trackId inSubQuery libraryTrackIds }
        val artistsViaAlbumArtists = AlbumArtistsTable
            .select(AlbumArtistsTable.artistId)
            .where { AlbumArtistsTable.albumId inSubQuery libraryAlbumIds }
        val primaryArtistsViaAlbums = AlbumsTable
            .select(AlbumsTable.primaryArtistId)
            .where { (AlbumsTable.id inSubQuery libraryAlbumIds) and AlbumsTable.primaryArtistId.isNotNull() }
        return (ArtistsTable.id inSubQuery artistsViaTracks) or
            (ArtistsTable.id inSubQuery artistsViaAlbumArtists) or
            (ArtistsTable.id inSubQuery primaryArtistsViaAlbums)
    }

    override suspend fun listAllArtists(libraryId: String?): List<ArtistRecord> = db.dbRead {
        val query = if (libraryId != null) {
            ArtistsTable.selectAll().where { artistInLibraryOp(libraryId) }
        } else {
            ArtistsTable.selectAll()
        }
        query
            .orderBy(ArtistsTable.sortName to SortOrder.ASC, ArtistsTable.name to SortOrder.ASC)
            .map { it.toArtist() }
    }

    override suspend fun listAlbumsByArtist(artistId: String): List<AlbumRecord> = db.dbRead {
        val viaAlbumArtists = AlbumArtistsTable
            .select(AlbumArtistsTable.albumId)
            .where { AlbumArtistsTable.artistId eq artistId }
        val artistTrackIds = TrackArtistsTable
            .select(TrackArtistsTable.trackId)
            .where { TrackArtistsTable.artistId eq artistId }
        val viaTracks = TracksTable
            .select(TracksTable.albumId)
            .where {
                TracksTable.albumId.isNotNull() and
                    TracksTable.missingSince.isNull() and
                    (TracksTable.id inSubQuery artistTrackIds)
            }
        AlbumsTable.selectAll()
            .where {
                (AlbumsTable.primaryArtistId eq artistId) or
                    (AlbumsTable.id inSubQuery viaAlbumArtists) or
                    (AlbumsTable.id inSubQuery viaTracks)
            }
            .orderBy(AlbumsTable.year to SortOrder.DESC, AlbumsTable.sortTitle to SortOrder.ASC)
            .map { it.toAlbum() }
    }

    override suspend fun listTracksByArtist(artistId: String, limit: Int, offset: Long): List<TrackRecord> = db.dbRead {
        val trackIdsSubQuery = TrackArtistsTable
            .select(TrackArtistsTable.trackId)
            .where { TrackArtistsTable.artistId eq artistId }
        TracksTable.selectAll()
            .where { (TracksTable.id inSubQuery trackIdsSubQuery) and TracksTable.missingSince.isNull() }
            .orderBy(TracksTable.year to SortOrder.DESC, TracksTable.discNumber to SortOrder.ASC, TracksTable.trackNumber to SortOrder.ASC, TracksTable.sortTitle to SortOrder.ASC)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .map { it.toTrack() }
    }

    override suspend fun queryTracks(filter: TrackQueryFilter): PageResult<TrackRecord> = db.dbRead {
        val conditions = mutableListOf<Op<Boolean>>()
        if (filter.libraryId != null) conditions += (TracksTable.libraryId eq filter.libraryId)
        if (filter.albumId != null) conditions += (TracksTable.albumId eq filter.albumId)
        if (!filter.includeMissing) conditions += TracksTable.missingSince.isNull()

        if (filter.artistId != null) {
            val artistTracksSubQuery = TrackArtistsTable
                .select(TrackArtistsTable.trackId)
                .where { TrackArtistsTable.artistId eq filter.artistId }
            conditions += (TracksTable.id inSubQuery artistTracksSubQuery)
        }

        if (filter.genreId != null) {
            val genreTracksSubQuery = TrackGenresTable
                .select(TrackGenresTable.trackId)
                .where { TrackGenresTable.genreId eq filter.genreId }
            conditions += (TracksTable.id inSubQuery genreTracksSubQuery)
        }

        val trimmedGenreName = filter.genreName?.trim().orEmpty()
        if (trimmedGenreName.isNotEmpty()) {
            val matchedGenreId = GenresTable
                .select(GenresTable.id)
                .where { GenresTable.normalizedName eq trimmedGenreName.lowercase() }
                .firstOrNull()
                ?.get(GenresTable.id)
                ?: return@dbRead PageResult(emptyList(), 0L)
            val genreTracksSubQuery = TrackGenresTable
                .select(TrackGenresTable.trackId)
                .where { TrackGenresTable.genreId eq matchedGenreId }
            conditions += (TracksTable.id inSubQuery genreTracksSubQuery)
        }

        if (filter.fromYear != null && filter.toYear != null) {
            val minYear = minOf(filter.fromYear, filter.toYear)
            val maxYear = maxOf(filter.fromYear, filter.toYear)
            conditions += (TracksTable.year greaterEq minYear) and (TracksTable.year lessEq maxYear)
        } else if (filter.fromYear != null) {
            conditions += (TracksTable.year greaterEq filter.fromYear)
        } else if (filter.toYear != null) {
            conditions += (TracksTable.year lessEq filter.toYear)
        }

        val trimmedQuery = filter.query?.trim().orEmpty()
        if (trimmedQuery.isNotEmpty()) {
            val pattern = LikePattern("%${escapeLikePattern(trimmedQuery.lowercase())}%", escapeChar = '\\')
            conditions += (
                (TracksTable.title.lowerCase() like pattern) or
                    (TracksTable.displayArtist.lowerCase() like pattern) or
                    (TracksTable.relativePath.lowerCase() like pattern)
                )
        }

        val whereOp = conditions.reduceOrNull { acc, op -> acc and op }
        val countQuery = if (whereOp != null) TracksTable.selectAll().where { whereOp } else TracksTable.selectAll()
        val total = countQuery.count()
        if (total == 0L) return@dbRead PageResult(emptyList(), 0L)

        val dir = if (filter.descending) SortOrder.DESC else SortOrder.ASC
        val orderPairs = when (filter.sort.lowercase()) {
            "artist" -> arrayOf(TracksTable.displayArtist to dir, TracksTable.sortTitle to SortOrder.ASC)
            "year" -> arrayOf(TracksTable.year to dir, TracksTable.sortTitle to SortOrder.ASC)
            "duration" -> arrayOf(TracksTable.durationMs to dir, TracksTable.sortTitle to SortOrder.ASC)
            "createdat", "recent" -> arrayOf(TracksTable.createdAt to dir, TracksTable.sortTitle to SortOrder.ASC)
            "tracknumber", "track" -> arrayOf(TracksTable.discNumber to dir, TracksTable.trackNumber to dir, TracksTable.sortTitle to SortOrder.ASC)
            "bitrate" -> arrayOf(TracksTable.bitrateKbps to dir, TracksTable.sortTitle to SortOrder.ASC)
            "random" -> arrayOf(Random() to SortOrder.ASC)
            else -> arrayOf(TracksTable.sortTitle to dir)
        }

        val itemsQuery = if (whereOp != null) TracksTable.selectAll().where { whereOp } else TracksTable.selectAll()
        val items = itemsQuery
            .orderBy(*orderPairs)
            .limit(filter.limit.coerceIn(1, 500))
            .offset(filter.offset.coerceAtLeast(0L))
            .map { it.toTrack() }

        PageResult(items = items, total = total)
    }

    private fun albumInLibrary(libraryId: String): Op<Boolean> {
        val albumIds = TracksTable.select(TracksTable.albumId).where {
            (TracksTable.libraryId eq libraryId) and TracksTable.missingSince.isNull() and TracksTable.albumId.isNotNull()
        }
        return AlbumsTable.id inSubQuery albumIds
    }

    override suspend fun queryAlbums(filter: AlbumQueryFilter): PageResult<AlbumRecord> = db.dbRead {
        val conditions = mutableListOf<Op<Boolean>>()
        if (filter.libraryId != null) conditions += albumInLibrary(filter.libraryId)

        if (filter.year != null) conditions += (AlbumsTable.year eq filter.year)
        if (filter.fromYear != null && filter.toYear != null) {
            val minYear = minOf(filter.fromYear, filter.toYear)
            val maxYear = maxOf(filter.fromYear, filter.toYear)
            conditions += (AlbumsTable.year greaterEq minYear) and (AlbumsTable.year lessEq maxYear)
        } else if (filter.fromYear != null) {
            conditions += (AlbumsTable.year greaterEq filter.fromYear)
        } else if (filter.toYear != null) {
            conditions += (AlbumsTable.year lessEq filter.toYear)
        }

        if (filter.artistId != null) {
            val viaAlbumArtists = AlbumArtistsTable
                .select(AlbumArtistsTable.albumId)
                .where { AlbumArtistsTable.artistId eq filter.artistId }
            conditions += (AlbumsTable.primaryArtistId eq filter.artistId) or
                (AlbumsTable.id inSubQuery viaAlbumArtists)
        }

        if (filter.genreId != null) {
            val genreAlbumsSubQuery = AlbumGenresTable
                .select(AlbumGenresTable.albumId)
                .where { AlbumGenresTable.genreId eq filter.genreId }
            conditions += (AlbumsTable.id inSubQuery genreAlbumsSubQuery)
        }

        val trimmedGenreName = filter.genreName?.trim().orEmpty()
        if (trimmedGenreName.isNotEmpty()) {
            val matchedGenreId = GenresTable
                .select(GenresTable.id)
                .where { GenresTable.normalizedName eq trimmedGenreName.lowercase() }
                .firstOrNull()
                ?.get(GenresTable.id)
                ?: return@dbRead PageResult(emptyList(), 0L)
            val genreAlbumsSubQuery = AlbumGenresTable
                .select(AlbumGenresTable.albumId)
                .where { AlbumGenresTable.genreId eq matchedGenreId }
            conditions += (AlbumsTable.id inSubQuery genreAlbumsSubQuery)
        }

        val whereOp = conditions.reduceOrNull { acc, op -> acc and op }
        val total = (if (whereOp != null) AlbumsTable.selectAll().where { whereOp } else AlbumsTable.selectAll()).count()
        if (total == 0L) return@dbRead PageResult(emptyList(), 0L)

        val dir = if (filter.descending) SortOrder.DESC else SortOrder.ASC
        val orderPairs = when (filter.sort.lowercase()) {
            "year" -> arrayOf(AlbumsTable.year to dir, AlbumsTable.sortTitle to SortOrder.ASC)
            "artist" -> arrayOf(AlbumsTable.displayArtist to dir, AlbumsTable.sortTitle to SortOrder.ASC)
            "recent", "createdat" -> arrayOf(AlbumsTable.createdAt to dir, AlbumsTable.sortTitle to SortOrder.ASC)
            "tracks" -> arrayOf(AlbumsTable.trackCount to dir, AlbumsTable.sortTitle to SortOrder.ASC)
            "random" -> arrayOf(Random() to SortOrder.ASC)
            else -> arrayOf(AlbumsTable.sortTitle to dir)
        }

        val items = (if (whereOp != null) AlbumsTable.selectAll().where { whereOp } else AlbumsTable.selectAll())
            .orderBy(*orderPairs)
            .limit(filter.limit.coerceIn(1, 500))
            .offset(filter.offset.coerceAtLeast(0L))
            .map { it.toAlbum() }

        PageResult(items = items, total = total)
    }

    override suspend fun queryArtists(filter: ArtistQueryFilter): PageResult<ArtistRecord> = db.dbRead {
        val whereOp = filter.libraryId?.let { artistInLibraryOp(it) }
        val total = (if (whereOp != null) ArtistsTable.selectAll().where { whereOp } else ArtistsTable.selectAll()).count()
        if (total == 0L) return@dbRead PageResult(emptyList(), 0L)

        val dir = if (filter.descending) SortOrder.DESC else SortOrder.ASC
        val orderPairs = when (filter.sort.lowercase()) {
            "tracks" -> arrayOf(ArtistsTable.trackCount to dir, ArtistsTable.sortName to SortOrder.ASC)
            "albums" -> arrayOf(ArtistsTable.albumCount to dir, ArtistsTable.sortName to SortOrder.ASC)
            "recent", "createdat" -> arrayOf(ArtistsTable.createdAt to dir, ArtistsTable.sortName to SortOrder.ASC)
            else -> arrayOf(ArtistsTable.sortName to dir)
        }

        val items = (if (whereOp != null) ArtistsTable.selectAll().where { whereOp } else ArtistsTable.selectAll())
            .orderBy(*orderPairs)
            .limit(filter.limit.coerceIn(1, 500))
            .offset(filter.offset.coerceAtLeast(0L))
            .map { it.toArtist() }

        PageResult(items = items, total = total)
    }

    override suspend fun countTracksByLibrary(): Map<String, Long> = db.dbRead {
        val countExpr = TracksTable.id.count()
        TracksTable.select(TracksTable.libraryId, countExpr)
            .where { TracksTable.missingSince.isNull() }
            .groupBy(TracksTable.libraryId)
            .associate { row -> row[TracksTable.libraryId] to row[countExpr] }
    }

    override suspend fun getLibraryStats(): LibraryStats = db.dbRead {
        val libraryCount = MusicLibrariesTable.selectAll().count().toInt()
        val albumCount = AlbumsTable.selectAll().count()
        val artistCount = ArtistsTable.selectAll().count()
        val genreCount = GenresTable.selectAll().count()

        val countExpr = TracksTable.id.count()
        val durationSumExpr = TracksTable.durationMs.sum()
        val sizeSumExpr = TracksTable.fileSize.sum()
        val trackAgg = TracksTable.select(countExpr, durationSumExpr, sizeSumExpr)
            .where { TracksTable.missingSince.isNull() }
            .firstOrNull()

        LibraryStats(
            libraryCount = libraryCount,
            trackCount = trackAgg?.get(countExpr) ?: 0L,
            albumCount = albumCount,
            artistCount = artistCount,
            genreCount = genreCount,
            totalDurationMs = trackAgg?.get(durationSumExpr) ?: 0L,
            totalFileSizeBytes = trackAgg?.get(sizeSumExpr) ?: 0L,
        )
    }

    override suspend fun deleteLibraryCatalog(libraryId: String): List<String> {
        val deletedTrackIds = db.dbWrite {
            val trackIds = TracksTable.selectAll()
                .where { TracksTable.libraryId eq libraryId }
                .map { it[TracksTable.id] }

            deleteTracks(trackIds)
            ScanIssuesTable.deleteWhere { ScanIssuesTable.libraryId eq libraryId }
            ScanJobsTable.deleteWhere { ScanJobsTable.libraryId eq libraryId }
            trackIds
        }
        refreshAggregates()
        return deletedTrackIds
    }

    override suspend fun listTracks(
        libraryId: String?,
        albumId: String?,
        includeMissing: Boolean,
        limit: Int,
        offset: Long,
    ): List<TrackRecord> = db.dbRead {
        val conditions = mutableListOf<org.jetbrains.exposed.v1.core.Op<Boolean>>()
        if (libraryId != null) conditions += (TracksTable.libraryId eq libraryId)
        if (albumId != null) conditions += (TracksTable.albumId eq albumId)
        if (!includeMissing) conditions += TracksTable.missingSince.isNull()

        val query = if (conditions.isEmpty()) {
            TracksTable.selectAll()
        } else {
            val combined = conditions.reduce { acc, op -> acc and op }
            TracksTable.selectAll().where { combined }
        }
        query
            .orderBy(TracksTable.discNumber to SortOrder.ASC, TracksTable.trackNumber to SortOrder.ASC, TracksTable.title to SortOrder.ASC)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .map { it.toTrack() }
    }

    override suspend fun listAlbums(limit: Int, offset: Long): List<AlbumRecord> = db.dbRead {
        AlbumsTable.selectAll()
            .orderBy(AlbumsTable.sortTitle, SortOrder.ASC)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .map { it.toAlbum() }
    }

    override suspend fun listArtists(limit: Int, offset: Long): List<ArtistRecord> = db.dbRead {
        ArtistsTable.selectAll()
            .orderBy(ArtistsTable.sortName, SortOrder.ASC)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .map { it.toArtist() }
    }

    override suspend fun listGenres(): List<GenreRecord> = db.dbRead {
        GenresTable.selectAll()
            .orderBy(GenresTable.name, SortOrder.ASC)
            .map { it.toGenre() }
    }

    override suspend fun getLyricsByTrackId(trackId: String): List<LyricsRecord> = db.dbRead {
        LyricsTable.selectAll()
            .where { LyricsTable.trackId eq trackId }
            .orderBy(LyricsTable.isPrimary, SortOrder.DESC)
            .map {
                LyricsRecord(
                    id = it[LyricsTable.id],
                    trackId = it[LyricsTable.trackId],
                    lang = it[LyricsTable.lang],
                    format = it[LyricsTable.format],
                    isSynced = it[LyricsTable.isSynced],
                    content = it[LyricsTable.content],
                    sourceType = runCatching { LyricsSourceType.valueOf(it[LyricsTable.sourceType]) }
                        .getOrDefault(LyricsSourceType.EMBEDDED),
                    providerId = it[LyricsTable.providerId],
                    isPrimary = it[LyricsTable.isPrimary],
                    updatedAt = it[LyricsTable.updatedAt],
                )
            }
    }

    override suspend fun getArtworkById(id: String): ArtworkRecord? = db.dbRead {
        ArtworksTable.selectAll()
            .where { ArtworksTable.id eq id }
            .firstOrNull()
            ?.let {
                ArtworkRecord(
                    id = it[ArtworksTable.id],
                    contentHash = it[ArtworksTable.contentHash],
                    mimeType = it[ArtworksTable.mimeType],
                    width = it[ArtworksTable.width],
                    height = it[ArtworksTable.height],
                    fileSize = it[ArtworksTable.fileSize],
                    storagePath = it[ArtworksTable.storagePath],
                    sourceType = runCatching { ArtworkSourceType.valueOf(it[ArtworksTable.sourceType]) }
                        .getOrDefault(ArtworkSourceType.EMBEDDED),
                    createdAt = it[ArtworksTable.createdAt],
                )
            }
    }

    private fun JdbcTransaction.getOrCreateArtist(
        cache: MutableMap<String, String>,
        credit: NormalizedCreditInput,
        now: Long,
    ): String = cache.getOrPut(credit.normalizedName) {
        val existing = ArtistsTable.selectAll()
            .where { ArtistsTable.normalizedName eq credit.normalizedName }
            .firstOrNull()
            ?.get(ArtistsTable.id)
        if (existing != null) {
            existing
        } else {
            val newId = UUID.randomUUID().toString()
            ArtistsTable.insert {
                it[id] = newId
                it[name] = credit.name
                it[normalizedName] = credit.normalizedName
                it[sortName] = credit.sortName
                it[createdAt] = now
                it[updatedAt] = now
            }
            newId
        }
    }

    private fun JdbcTransaction.getOrCreateAlbum(
        cache: MutableMap<String, String>,
        groupKey: String,
        title: String,
        sortTitle: String,
        displayArtist: String,
        primaryArtistId: String?,
        item: NormalizedTrackInput,
        now: Long,
    ): String {
        val existingId = cache[groupKey]
        if (existingId != null) {
            AlbumsTable.update({ AlbumsTable.id eq existingId }) {
                if (item.artworkId != null) it[artworkId] = item.artworkId
                if (item.year != null) it[year] = item.year
                if (!item.releaseDate.isNullOrBlank()) it[releaseDate] = item.releaseDate
                if (!item.musicbrainzReleaseId.isNullOrBlank()) it[musicbrainzReleaseId] = item.musicbrainzReleaseId
                if (!item.musicbrainzReleaseGroupId.isNullOrBlank()) it[musicbrainzReleaseGroupId] = item.musicbrainzReleaseGroupId
                it[updatedAt] = now
            }
            return existingId
        }
        val newId = UUID.randomUUID().toString()
        AlbumsTable.insert {
            it[id] = newId
            it[AlbumsTable.title] = title
            it[AlbumsTable.sortTitle] = sortTitle
            it[AlbumsTable.groupKey] = groupKey
            it[AlbumsTable.displayArtist] = displayArtist
            it[AlbumsTable.primaryArtistId] = primaryArtistId
            it[year] = item.year
            it[releaseDate] = item.releaseDate
            it[originalYear] = item.originalYear
            it[originalDate] = item.originalDate
            it[isCompilation] = item.isCompilation
            it[discTotal] = item.discTotal ?: item.discNumber
            it[artworkId] = item.artworkId
            it[musicbrainzReleaseId] = item.musicbrainzReleaseId
            it[musicbrainzReleaseGroupId] = item.musicbrainzReleaseGroupId
            it[createdAt] = now
            it[updatedAt] = now
        }
        cache[groupKey] = newId
        return newId
    }

    private fun JdbcTransaction.upsertExternalLink(
        entityType: ExternalEntityType,
        entityId: String,
        providerId: String,
        externalId: String,
        now: Long,
    ) {
        val existing = ExternalMetadataLinksTable.selectAll()
            .where {
                (ExternalMetadataLinksTable.entityType eq entityType.name) and
                    (ExternalMetadataLinksTable.entityId eq entityId) and
                    (ExternalMetadataLinksTable.providerId eq providerId)
            }
            .firstOrNull()
            ?.get(ExternalMetadataLinksTable.id)

        if (existing != null) {
            ExternalMetadataLinksTable.update({ ExternalMetadataLinksTable.id eq existing }) {
                it[ExternalMetadataLinksTable.externalId] = externalId
                it[updatedAt] = now
            }
        } else {
            ExternalMetadataLinksTable.insert {
                it[id] = UUID.randomUUID().toString()
                it[ExternalMetadataLinksTable.entityType] = entityType.name
                it[ExternalMetadataLinksTable.entityId] = entityId
                it[ExternalMetadataLinksTable.providerId] = providerId
                it[ExternalMetadataLinksTable.externalId] = externalId
                it[updatedAt] = now
            }
        }
    }

    private fun applyTrackColumns(
        stmt: org.jetbrains.exposed.v1.core.statements.UpdateBuilder<*>,
        libraryId: String,
        item: NormalizedTrackInput,
        albumId: String?,
        now: Long,
        isInsert: Boolean,
    ) {
        stmt[TracksTable.libraryId] = libraryId
        stmt[TracksTable.relativePath] = item.relativePath
        stmt[TracksTable.directoryPath] = item.directoryPath
        stmt[TracksTable.mediaType] = item.mediaType.name
        stmt[TracksTable.storageType] = item.storageType.name
        stmt[TracksTable.externalItemId] = item.externalItemId
        stmt[TracksTable.fileSize] = item.fileSize
        stmt[TracksTable.fileMtimeMs] = item.fileMtimeMs
        stmt[TracksTable.sidecarStamp] = item.sidecarStamp
        stmt[TracksTable.fileQuickHash] = item.fileQuickHash
        stmt[TracksTable.missingSince] = null
        stmt[TracksTable.title] = item.title
        stmt[TracksTable.sortTitle] = item.sortTitle
        stmt[TracksTable.albumId] = albumId
        stmt[TracksTable.displayArtist] = item.displayArtist
        stmt[TracksTable.displayAlbumArtist] = item.displayAlbumArtist
        stmt[TracksTable.trackNumber] = item.trackNumber
        stmt[TracksTable.trackTotal] = item.trackTotal
        stmt[TracksTable.discNumber] = item.discNumber
        stmt[TracksTable.discTotal] = item.discTotal
        stmt[TracksTable.discSubtitle] = item.discSubtitle
        stmt[TracksTable.year] = item.year
        stmt[TracksTable.releaseDate] = item.releaseDate
        stmt[TracksTable.originalYear] = item.originalYear
        stmt[TracksTable.bpm] = item.bpm
        stmt[TracksTable.comment] = item.comment
        stmt[TracksTable.grouping] = item.grouping
        stmt[TracksTable.musicbrainzRecordingId] = item.musicbrainzRecordingId
        stmt[TracksTable.musicbrainzTrackId] = item.musicbrainzTrackId
        stmt[TracksTable.durationMs] = item.durationMs
        stmt[TracksTable.bitrateKbps] = item.bitrateKbps
        stmt[TracksTable.sampleRate] = item.sampleRate
        stmt[TracksTable.bitDepth] = item.bitDepth
        stmt[TracksTable.channels] = item.channels
        stmt[TracksTable.containerFormat] = item.containerFormat
        stmt[TracksTable.codec] = item.codec
        stmt[TracksTable.mimeType] = item.mimeType
        stmt[TracksTable.isLossless] = item.isLossless
        stmt[TracksTable.rgTrackGain] = item.rgTrackGain
        stmt[TracksTable.rgTrackPeak] = item.rgTrackPeak
        stmt[TracksTable.rgAlbumGain] = item.rgAlbumGain
        stmt[TracksTable.rgAlbumPeak] = item.rgAlbumPeak
        stmt[TracksTable.artworkId] = item.artworkId
        stmt[TracksTable.hasEmbeddedCover] = item.hasEmbeddedCover
        stmt[TracksTable.hasLyrics] = item.lyrics.isNotEmpty()
        stmt[TracksTable.metadataSource] = item.metadataSource.name
        stmt[TracksTable.writebackStatus] = item.writebackStatus.name
        if (isInsert) stmt[TracksTable.createdAt] = now
        stmt[TracksTable.updatedAt] = now
    }

    private fun ResultRow.toTrack(): TrackRecord = TrackRecord(
        id = this[TracksTable.id],
        libraryId = this[TracksTable.libraryId],
        relativePath = this[TracksTable.relativePath],
        directoryPath = this[TracksTable.directoryPath],
        mediaType = runCatching { MediaType.valueOf(this[TracksTable.mediaType]) }.getOrDefault(MediaType.MUSIC),
        storageType = runCatching { StorageType.valueOf(this[TracksTable.storageType]) }.getOrDefault(StorageType.LOCAL),
        externalItemId = this[TracksTable.externalItemId],
        fileSize = this[TracksTable.fileSize],
        fileMtimeMs = this[TracksTable.fileMtimeMs],
        fileQuickHash = this[TracksTable.fileQuickHash],
        missingSince = this[TracksTable.missingSince],
        title = this[TracksTable.title],
        sortTitle = this[TracksTable.sortTitle],
        albumId = this[TracksTable.albumId],
        displayArtist = this[TracksTable.displayArtist],
        displayAlbumArtist = this[TracksTable.displayAlbumArtist],
        trackNumber = this[TracksTable.trackNumber],
        trackTotal = this[TracksTable.trackTotal],
        discNumber = this[TracksTable.discNumber],
        discTotal = this[TracksTable.discTotal],
        discSubtitle = this[TracksTable.discSubtitle],
        year = this[TracksTable.year],
        releaseDate = this[TracksTable.releaseDate],
        originalYear = this[TracksTable.originalYear],
        bpm = this[TracksTable.bpm],
        comment = this[TracksTable.comment],
        grouping = this[TracksTable.grouping],
        musicbrainzRecordingId = this[TracksTable.musicbrainzRecordingId],
        musicbrainzTrackId = this[TracksTable.musicbrainzTrackId],
        durationMs = this[TracksTable.durationMs],
        bitrateKbps = this[TracksTable.bitrateKbps],
        sampleRate = this[TracksTable.sampleRate],
        bitDepth = this[TracksTable.bitDepth],
        channels = this[TracksTable.channels],
        containerFormat = this[TracksTable.containerFormat],
        codec = this[TracksTable.codec],
        mimeType = this[TracksTable.mimeType],
        isLossless = this[TracksTable.isLossless],
        rgTrackGain = this[TracksTable.rgTrackGain],
        rgTrackPeak = this[TracksTable.rgTrackPeak],
        rgAlbumGain = this[TracksTable.rgAlbumGain],
        rgAlbumPeak = this[TracksTable.rgAlbumPeak],
        artworkId = this[TracksTable.artworkId],
        hasEmbeddedCover = this[TracksTable.hasEmbeddedCover],
        hasLyrics = this[TracksTable.hasLyrics],
        metadataSource = runCatching { MetadataSource.valueOf(this[TracksTable.metadataSource]) }
            .getOrDefault(MetadataSource.FILE_TAG),
        writebackStatus = runCatching { WritebackStatus.valueOf(this[TracksTable.writebackStatus]) }
            .getOrDefault(WritebackStatus.SYNCED),
        lastWrittenAt = this[TracksTable.lastWrittenAt],
        createdAt = this[TracksTable.createdAt],
        updatedAt = this[TracksTable.updatedAt],
    )

    private fun ResultRow.toAlbum(): AlbumRecord = AlbumRecord(
        id = this[AlbumsTable.id],
        title = this[AlbumsTable.title],
        sortTitle = this[AlbumsTable.sortTitle],
        groupKey = this[AlbumsTable.groupKey],
        displayArtist = this[AlbumsTable.displayArtist],
        primaryArtistId = this[AlbumsTable.primaryArtistId],
        year = this[AlbumsTable.year],
        releaseDate = this[AlbumsTable.releaseDate],
        originalYear = this[AlbumsTable.originalYear],
        originalDate = this[AlbumsTable.originalDate],
        isCompilation = this[AlbumsTable.isCompilation],
        discTotal = this[AlbumsTable.discTotal],
        trackCount = this[AlbumsTable.trackCount],
        totalDurationMs = this[AlbumsTable.totalDurationMs],
        artworkId = this[AlbumsTable.artworkId],
        musicbrainzReleaseId = this[AlbumsTable.musicbrainzReleaseId],
        musicbrainzReleaseGroupId = this[AlbumsTable.musicbrainzReleaseGroupId],
        createdAt = this[AlbumsTable.createdAt],
        updatedAt = this[AlbumsTable.updatedAt],
    )

    private fun ResultRow.toGenre(): GenreRecord = GenreRecord(
        id = this[GenresTable.id],
        name = this[GenresTable.name],
        normalizedName = this[GenresTable.normalizedName],
        trackCount = this[GenresTable.trackCount],
        albumCount = this[GenresTable.albumCount],
    )

    private fun ResultRow.toArtist(): ArtistRecord = ArtistRecord(
        id = this[ArtistsTable.id],
        name = this[ArtistsTable.name],
        normalizedName = this[ArtistsTable.normalizedName],
        sortName = this[ArtistsTable.sortName],
        artworkId = this[ArtistsTable.artworkId],
        biography = this[ArtistsTable.biography],
        musicbrainzId = this[ArtistsTable.musicbrainzId],
        albumCount = this[ArtistsTable.albumCount],
        trackCount = this[ArtistsTable.trackCount],
        createdAt = this[ArtistsTable.createdAt],
        updatedAt = this[ArtistsTable.updatedAt],
    )
}
