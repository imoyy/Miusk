package com.youmy.collection

import com.youmy.auth.UsersTable
import com.youmy.db.DatabaseManager
import com.youmy.library.AlbumsTable
import com.youmy.library.PageResult
import com.youmy.library.TracksTable
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.countDistinct
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.inSubQuery
import org.jetbrains.exposed.v1.core.innerJoin
import org.jetbrains.exposed.v1.core.isNotNull
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.max
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.sum
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert
import java.util.UUID

interface CollectionRepository {
    suspend fun star(
        userId: String,
        entityType: FavoriteEntityType,
        entityIds: List<String>,
        nowMs: Long = System.currentTimeMillis(),
    )

    suspend fun unstar(
        userId: String,
        entityType: FavoriteEntityType,
        entityIds: List<String>,
    )

    suspend fun listStarredIds(userId: String, entityType: FavoriteEntityType): List<String>

    suspend fun getStarredTimestamps(
        userId: String,
        entityType: FavoriteEntityType,
        entityIds: List<String>,
    ): Map<String, Long>

    suspend fun listStarredAlbumIds(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): List<String>

    suspend fun recordPlay(
        userId: String,
        trackId: String,
        playedAtMs: Long = System.currentTimeMillis(),
    )

    suspend fun getTrackPlayStats(userId: String, trackIds: List<String>): Map<String, TrackPlayStat>

    suspend fun getAlbumPlayStats(userId: String, albumIds: List<String>): Map<String, AlbumPlayStat>

    suspend fun listFrequentAlbumIds(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): List<String>

    suspend fun listRecentAlbumIds(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): List<String>

    suspend fun listRecentTrackPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<TrackPlayEntry>

    suspend fun listFrequentTrackPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<TrackPlayEntry>

    suspend fun listRecentAlbumPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<AlbumPlayEntry>

    suspend fun listFrequentAlbumPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<AlbumPlayEntry>

    suspend fun listVisiblePlaylists(viewerUserId: String, ownerUserIdFilter: String? = null): List<PlaylistRecord>

    suspend fun findPlaylistById(playlistId: String): PlaylistRecord?

    suspend fun createPlaylist(
        ownerUserId: String,
        name: String,
        comment: String?,
        isPublic: Boolean,
        trackIds: List<String>,
        nowMs: Long = System.currentTimeMillis(),
    ): PlaylistRecord

    suspend fun replacePlaylistTracks(
        playlistId: String,
        name: String?,
        trackIds: List<String>,
        nowMs: Long = System.currentTimeMillis(),
    ): PlaylistRecord?

    suspend fun updatePlaylist(
        playlistId: String,
        name: String?,
        comment: String?,
        isPublic: Boolean?,
        addTrackIds: List<String>,
        removePositions: List<Int>,
        nowMs: Long = System.currentTimeMillis(),
    ): PlaylistRecord?

    suspend fun deletePlaylist(playlistId: String): Boolean

    suspend fun listPlaylistTrackEntries(playlistId: String): List<PlaylistTrackEntry>

    suspend fun summarizePlaylists(playlists: List<PlaylistRecord>): List<PlaylistSummary>
}

class ExposedCollectionRepository(
    private val db: DatabaseManager,
) : CollectionRepository {

    override suspend fun star(
        userId: String,
        entityType: FavoriteEntityType,
        entityIds: List<String>,
        nowMs: Long,
    ) {
        val uniqueIds = entityIds.distinct()
        if (uniqueIds.isEmpty()) return
        db.dbWrite {
            for (entityId in uniqueIds) {
                UserFavoritesTable.upsert {
                    it[UserFavoritesTable.userId] = userId
                    it[UserFavoritesTable.entityType] = entityType.name
                    it[UserFavoritesTable.entityId] = entityId
                    it[UserFavoritesTable.starredAt] = nowMs
                }
            }
        }
    }

    override suspend fun unstar(
        userId: String,
        entityType: FavoriteEntityType,
        entityIds: List<String>,
    ) {
        val uniqueIds = entityIds.distinct()
        if (uniqueIds.isEmpty()) return
        db.dbWrite {
            uniqueIds.chunked(500).forEach { chunk ->
                UserFavoritesTable.deleteWhere {
                    (UserFavoritesTable.userId eq userId) and
                        (UserFavoritesTable.entityType eq entityType.name) and
                        (UserFavoritesTable.entityId inList chunk)
                }
            }
        }
    }

    override suspend fun listStarredIds(userId: String, entityType: FavoriteEntityType): List<String> = db.dbRead {
        UserFavoritesTable
            .select(UserFavoritesTable.entityId)
            .where {
                (UserFavoritesTable.userId eq userId) and
                    (UserFavoritesTable.entityType eq entityType.name)
            }
            .orderBy(UserFavoritesTable.starredAt to SortOrder.DESC)
            .map { it[UserFavoritesTable.entityId] }
    }

    override suspend fun getStarredTimestamps(
        userId: String,
        entityType: FavoriteEntityType,
        entityIds: List<String>,
    ): Map<String, Long> {
        val uniqueIds = entityIds.distinct()
        if (uniqueIds.isEmpty()) return emptyMap()
        return db.dbRead {
            val result = mutableMapOf<String, Long>()
            uniqueIds.chunked(500).forEach { chunk ->
                UserFavoritesTable
                    .select(UserFavoritesTable.entityId, UserFavoritesTable.starredAt)
                    .where {
                        (UserFavoritesTable.userId eq userId) and
                            (UserFavoritesTable.entityType eq entityType.name) and
                            (UserFavoritesTable.entityId inList chunk)
                    }
                    .forEach { row ->
                        result[row[UserFavoritesTable.entityId]] = row[UserFavoritesTable.starredAt]
                    }
            }
            result
        }
    }

    override suspend fun listStarredAlbumIds(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): List<String> = db.dbRead {
        val base = (UserFavoritesTable.userId eq userId) and
            (UserFavoritesTable.entityType eq FavoriteEntityType.ALBUM.name)
        val condition = if (libraryId != null) {
            val libraryAlbumIds = TracksTable
                .select(TracksTable.albumId)
                .where {
                    (TracksTable.libraryId eq libraryId) and
                        TracksTable.missingSince.isNull() and
                        TracksTable.albumId.isNotNull()
                }
            base and (UserFavoritesTable.entityId inSubQuery libraryAlbumIds)
        } else {
            base
        }
        UserFavoritesTable
            .select(UserFavoritesTable.entityId)
            .where { condition }
            .orderBy(UserFavoritesTable.starredAt to SortOrder.DESC)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .map { it[UserFavoritesTable.entityId] }
    }

    override suspend fun recordPlay(
        userId: String,
        trackId: String,
        playedAtMs: Long,
    ) {
        db.dbWrite {
            val existing = UserTrackPlaysTable
                .selectAll()
                .where {
                    (UserTrackPlaysTable.userId eq userId) and
                        (UserTrackPlaysTable.trackId eq trackId)
                }
                .firstOrNull()
            if (existing != null) {
                val nextCount = existing[UserTrackPlaysTable.playCount] + 1
                val nextLastPlayed = maxOf(existing[UserTrackPlaysTable.lastPlayedAt], playedAtMs)
                UserTrackPlaysTable.update({
                    (UserTrackPlaysTable.userId eq userId) and
                        (UserTrackPlaysTable.trackId eq trackId)
                }) {
                    it[playCount] = nextCount
                    it[lastPlayedAt] = nextLastPlayed
                }
            } else {
                UserTrackPlaysTable.insert {
                    it[UserTrackPlaysTable.userId] = userId
                    it[UserTrackPlaysTable.trackId] = trackId
                    it[playCount] = 1
                    it[lastPlayedAt] = playedAtMs
                }
            }
            PlayHistoryTable.insert {
                it[id] = UUID.randomUUID().toString()
                it[PlayHistoryTable.userId] = userId
                it[PlayHistoryTable.trackId] = trackId
                it[playedAt] = playedAtMs
            }
        }
    }

    override suspend fun getTrackPlayStats(
        userId: String,
        trackIds: List<String>,
    ): Map<String, TrackPlayStat> {
        val uniqueIds = trackIds.distinct()
        if (uniqueIds.isEmpty()) return emptyMap()
        return db.dbRead {
            val result = mutableMapOf<String, TrackPlayStat>()
            uniqueIds.chunked(500).forEach { chunk ->
                UserTrackPlaysTable
                    .selectAll()
                    .where {
                        (UserTrackPlaysTable.userId eq userId) and
                            (UserTrackPlaysTable.trackId inList chunk)
                    }
                    .forEach { row ->
                        result[row[UserTrackPlaysTable.trackId]] = TrackPlayStat(
                            playCount = row[UserTrackPlaysTable.playCount],
                            lastPlayedAt = row[UserTrackPlaysTable.lastPlayedAt],
                        )
                    }
            }
            result
        }
    }

    override suspend fun getAlbumPlayStats(
        userId: String,
        albumIds: List<String>,
    ): Map<String, AlbumPlayStat> {
        val uniqueIds = albumIds.distinct()
        if (uniqueIds.isEmpty()) return emptyMap()
        val sumPlays = UserTrackPlaysTable.playCount.sum()
        val maxPlayed = UserTrackPlaysTable.lastPlayedAt.max()
        return db.dbRead {
            val result = mutableMapOf<String, AlbumPlayStat>()
            uniqueIds.chunked(500).forEach { chunk ->
                UserTrackPlaysTable
                    .innerJoin(TracksTable, { trackId }, { id })
                    .select(TracksTable.albumId, sumPlays, maxPlayed)
                    .where {
                        (UserTrackPlaysTable.userId eq userId) and
                            (TracksTable.albumId inList chunk) and
                            TracksTable.missingSince.isNull()
                    }
                    .groupBy(TracksTable.albumId)
                    .forEach { row ->
                        val albumId = row[TracksTable.albumId] ?: return@forEach
                        val count = row[sumPlays] ?: 0
                        val lastPlayed = row[maxPlayed] ?: 0L
                        if (count > 0) {
                            result[albumId] = AlbumPlayStat(playCount = count, lastPlayedAt = lastPlayed)
                        }
                    }
            }
            result
        }
    }

    override suspend fun listFrequentAlbumIds(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): List<String> = db.dbRead {
        val sumPlays = UserTrackPlaysTable.playCount.sum()
        val maxPlayed = UserTrackPlaysTable.lastPlayedAt.max()
        var condition = (UserTrackPlaysTable.userId eq userId) and
            TracksTable.albumId.isNotNull() and
            TracksTable.missingSince.isNull()
        if (libraryId != null) {
            condition = condition and (TracksTable.libraryId eq libraryId)
        }
        UserTrackPlaysTable
            .innerJoin(TracksTable, { trackId }, { id })
            .select(TracksTable.albumId, sumPlays, maxPlayed)
            .where { condition }
            .groupBy(TracksTable.albumId)
            .orderBy(sumPlays to SortOrder.DESC, maxPlayed to SortOrder.DESC)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .mapNotNull { it[TracksTable.albumId] }
    }

    override suspend fun listRecentAlbumIds(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): List<String> = db.dbRead {
        val maxPlayed = UserTrackPlaysTable.lastPlayedAt.max()
        var condition = (UserTrackPlaysTable.userId eq userId) and
            TracksTable.albumId.isNotNull() and
            TracksTable.missingSince.isNull()
        if (libraryId != null) {
            condition = condition and (TracksTable.libraryId eq libraryId)
        }
        UserTrackPlaysTable
            .innerJoin(TracksTable, { trackId }, { id })
            .select(TracksTable.albumId, maxPlayed)
            .where { condition }
            .groupBy(TracksTable.albumId)
            .orderBy(maxPlayed to SortOrder.DESC)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .mapNotNull { it[TracksTable.albumId] }
    }

    override suspend fun listRecentTrackPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<TrackPlayEntry> = queryTrackPlays(
        userId = userId,
        libraryId = libraryId,
        limit = limit,
        offset = offset,
        byFrequency = false,
    )

    override suspend fun listFrequentTrackPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<TrackPlayEntry> = queryTrackPlays(
        userId = userId,
        libraryId = libraryId,
        limit = limit,
        offset = offset,
        byFrequency = true,
    )

    override suspend fun listRecentAlbumPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<AlbumPlayEntry> = queryAlbumPlays(
        userId = userId,
        libraryId = libraryId,
        limit = limit,
        offset = offset,
        byFrequency = false,
    )

    override suspend fun listFrequentAlbumPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
    ): PageResult<AlbumPlayEntry> = queryAlbumPlays(
        userId = userId,
        libraryId = libraryId,
        limit = limit,
        offset = offset,
        byFrequency = true,
    )

    private suspend fun queryTrackPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
        byFrequency: Boolean,
    ): PageResult<TrackPlayEntry> = db.dbRead {
        val condition = activeTrackPlayCondition(userId, libraryId)
        val joined = UserTrackPlaysTable.innerJoin(TracksTable, { trackId }, { id })
        val total = joined
            .select(UserTrackPlaysTable.trackId)
            .where { condition }
            .count()
        if (total == 0L) {
            return@dbRead PageResult(emptyList(), 0L)
        }
        val orderColumns = if (byFrequency) {
            arrayOf(
                UserTrackPlaysTable.playCount to SortOrder.DESC,
                UserTrackPlaysTable.lastPlayedAt to SortOrder.DESC,
                UserTrackPlaysTable.trackId to SortOrder.ASC,
            )
        } else {
            arrayOf(
                UserTrackPlaysTable.lastPlayedAt to SortOrder.DESC,
                UserTrackPlaysTable.playCount to SortOrder.DESC,
                UserTrackPlaysTable.trackId to SortOrder.ASC,
            )
        }
        val items = joined
            .select(
                UserTrackPlaysTable.trackId,
                UserTrackPlaysTable.playCount,
                UserTrackPlaysTable.lastPlayedAt,
            )
            .where { condition }
            .orderBy(*orderColumns)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .map { row ->
                TrackPlayEntry(
                    trackId = row[UserTrackPlaysTable.trackId],
                    playCount = row[UserTrackPlaysTable.playCount],
                    lastPlayedAt = row[UserTrackPlaysTable.lastPlayedAt],
                )
            }
        PageResult(items = items, total = total)
    }

    private suspend fun queryAlbumPlays(
        userId: String,
        libraryId: String?,
        limit: Int,
        offset: Long,
        byFrequency: Boolean,
    ): PageResult<AlbumPlayEntry> = db.dbRead {
        val condition = activeTrackPlayCondition(userId, libraryId) and TracksTable.albumId.isNotNull()
        val joined = UserTrackPlaysTable.innerJoin(TracksTable, { trackId }, { id })
        val distinctAlbums = TracksTable.albumId.countDistinct()
        val total = joined
            .select(distinctAlbums)
            .where { condition }
            .firstOrNull()
            ?.get(distinctAlbums) ?: 0L
        if (total == 0L) {
            return@dbRead PageResult(emptyList(), 0L)
        }
        val sumPlays = UserTrackPlaysTable.playCount.sum()
        val maxPlayed = UserTrackPlaysTable.lastPlayedAt.max()
        val orderColumns = if (byFrequency) {
            arrayOf(
                sumPlays to SortOrder.DESC,
                maxPlayed to SortOrder.DESC,
                TracksTable.albumId to SortOrder.ASC,
            )
        } else {
            arrayOf(
                maxPlayed to SortOrder.DESC,
                sumPlays to SortOrder.DESC,
                TracksTable.albumId to SortOrder.ASC,
            )
        }
        val items = joined
            .select(TracksTable.albumId, sumPlays, maxPlayed)
            .where { condition }
            .groupBy(TracksTable.albumId)
            .orderBy(*orderColumns)
            .limit(limit.coerceIn(1, 500))
            .offset(offset.coerceAtLeast(0L))
            .mapNotNull { row ->
                val albumId = row[TracksTable.albumId] ?: return@mapNotNull null
                AlbumPlayEntry(
                    albumId = albumId,
                    playCount = row[sumPlays] ?: 0,
                    lastPlayedAt = row[maxPlayed] ?: 0L,
                )
            }
        PageResult(items = items, total = total)
    }

    private fun activeTrackPlayCondition(userId: String, libraryId: String?): Op<Boolean> {
        var condition = (UserTrackPlaysTable.userId eq userId) and
            (UserTrackPlaysTable.playCount greater 0) and
            TracksTable.missingSince.isNull()
        if (libraryId != null) {
            condition = condition and (TracksTable.libraryId eq libraryId)
        }
        return condition
    }

    override suspend fun listVisiblePlaylists(
        viewerUserId: String,
        ownerUserIdFilter: String?,
    ): List<PlaylistRecord> = db.dbRead {
        val condition = if (ownerUserIdFilter != null) {
            PlaylistsTable.ownerUserId eq ownerUserIdFilter
        } else {
            (PlaylistsTable.ownerUserId eq viewerUserId) or (PlaylistsTable.isPublic eq true)
        }
        PlaylistsTable
            .selectAll()
            .where { condition }
            .orderBy(PlaylistsTable.updatedAt to SortOrder.DESC, PlaylistsTable.name to SortOrder.ASC)
            .map { it.toPlaylist() }
    }

    override suspend fun findPlaylistById(playlistId: String): PlaylistRecord? = db.dbRead {
        PlaylistsTable
            .selectAll()
            .where { PlaylistsTable.id eq playlistId }
            .firstOrNull()
            ?.toPlaylist()
    }

    override suspend fun createPlaylist(
        ownerUserId: String,
        name: String,
        comment: String?,
        isPublic: Boolean,
        trackIds: List<String>,
        nowMs: Long,
    ): PlaylistRecord = db.dbWrite {
        val id = UUID.randomUUID().toString()
        PlaylistsTable.insert {
            it[PlaylistsTable.id] = id
            it[PlaylistsTable.ownerUserId] = ownerUserId
            it[PlaylistsTable.name] = name
            it[PlaylistsTable.comment] = comment
            it[PlaylistsTable.isPublic] = isPublic
            it[PlaylistsTable.coverArtId] = null
            it[createdAt] = nowMs
            it[updatedAt] = nowMs
        }
        if (trackIds.isNotEmpty()) {
            PlaylistTracksTable.batchInsert(trackIds.mapIndexed { index, trackId -> index to trackId }) { (pos, tid) ->
                this[PlaylistTracksTable.playlistId] = id
                this[PlaylistTracksTable.position] = pos
                this[PlaylistTracksTable.trackId] = tid
                this[PlaylistTracksTable.addedAt] = nowMs
            }
        }
        PlaylistRecord(
            id = id,
            ownerUserId = ownerUserId,
            name = name,
            comment = comment,
            isPublic = isPublic,
            coverArtId = null,
            createdAt = nowMs,
            updatedAt = nowMs,
        )
    }

    override suspend fun replacePlaylistTracks(
        playlistId: String,
        name: String?,
        trackIds: List<String>,
        nowMs: Long,
    ): PlaylistRecord? = db.dbWrite {
        val exists = PlaylistsTable.selectAll().where { PlaylistsTable.id eq playlistId }.firstOrNull()
            ?: return@dbWrite null
        PlaylistsTable.update({ PlaylistsTable.id eq playlistId }) {
            if (name != null) it[PlaylistsTable.name] = name
            it[updatedAt] = nowMs
        }
        PlaylistTracksTable.deleteWhere { PlaylistTracksTable.playlistId eq playlistId }
        if (trackIds.isNotEmpty()) {
            PlaylistTracksTable.batchInsert(trackIds.mapIndexed { index, trackId -> index to trackId }) { (pos, tid) ->
                this[PlaylistTracksTable.playlistId] = playlistId
                this[PlaylistTracksTable.position] = pos
                this[PlaylistTracksTable.trackId] = tid
                this[PlaylistTracksTable.addedAt] = nowMs
            }
        }
        exists.toPlaylist().copy(
            name = name ?: exists[PlaylistsTable.name],
            updatedAt = nowMs,
        )
    }

    override suspend fun updatePlaylist(
        playlistId: String,
        name: String?,
        comment: String?,
        isPublic: Boolean?,
        addTrackIds: List<String>,
        removePositions: List<Int>,
        nowMs: Long,
    ): PlaylistRecord? = db.dbWrite {
        val existing = PlaylistsTable.selectAll().where { PlaylistsTable.id eq playlistId }.firstOrNull()
            ?: return@dbWrite null

        PlaylistsTable.update({ PlaylistsTable.id eq playlistId }) {
            if (name != null) it[PlaylistsTable.name] = name
            if (comment != null) it[PlaylistsTable.comment] = comment
            if (isPublic != null) it[PlaylistsTable.isPublic] = isPublic
            it[updatedAt] = nowMs
        }

        if (removePositions.isNotEmpty() || addTrackIds.isNotEmpty()) {
            // Missing tracks keep their place during the grace period but have no client index.
            val removals = removePositions.toSet()
            var visibleIndex = 0
            val current = PlaylistTracksTable
                .innerJoin(TracksTable, { trackId }, { id })
                .select(PlaylistTracksTable.trackId, PlaylistTracksTable.addedAt, TracksTable.missingSince)
                .where { PlaylistTracksTable.playlistId eq playlistId }
                .orderBy(PlaylistTracksTable.position to SortOrder.ASC)
                .mapNotNullTo(mutableListOf()) { row ->
                    if (row[TracksTable.missingSince] == null && visibleIndex++ in removals) {
                        null
                    } else {
                        row[PlaylistTracksTable.trackId] to row[PlaylistTracksTable.addedAt]
                    }
                }

            for (trackId in addTrackIds) {
                current.add(trackId to nowMs)
            }

            PlaylistTracksTable.deleteWhere { PlaylistTracksTable.playlistId eq playlistId }
            if (current.isNotEmpty()) {
                PlaylistTracksTable.batchInsert(current.mapIndexed { index, pair -> index to pair }) { (pos, pair) ->
                    this[PlaylistTracksTable.playlistId] = playlistId
                    this[PlaylistTracksTable.position] = pos
                    this[PlaylistTracksTable.trackId] = pair.first
                    this[PlaylistTracksTable.addedAt] = pair.second
                }
            }
        }

        existing.toPlaylist().copy(
            name = name ?: existing[PlaylistsTable.name],
            comment = comment ?: existing[PlaylistsTable.comment],
            isPublic = isPublic ?: existing[PlaylistsTable.isPublic],
            updatedAt = nowMs,
        )
    }

    override suspend fun deletePlaylist(playlistId: String): Boolean = db.dbWrite {
        PlaylistTracksTable.deleteWhere { PlaylistTracksTable.playlistId eq playlistId }
        PlaylistsTable.deleteWhere { PlaylistsTable.id eq playlistId } > 0
    }

    override suspend fun listPlaylistTrackEntries(playlistId: String): List<PlaylistTrackEntry> = db.dbRead {
        PlaylistTracksTable
            .selectAll()
            .where { PlaylistTracksTable.playlistId eq playlistId }
            .orderBy(PlaylistTracksTable.position to SortOrder.ASC)
            .map {
                PlaylistTrackEntry(
                    position = it[PlaylistTracksTable.position],
                    trackId = it[PlaylistTracksTable.trackId],
                    addedAt = it[PlaylistTracksTable.addedAt],
                )
            }
    }

    override suspend fun summarizePlaylists(playlists: List<PlaylistRecord>): List<PlaylistSummary> {
        if (playlists.isEmpty()) return emptyList()
        return db.dbRead {
            val ownerIds = playlists.map { it.ownerUserId }.distinct()
            val ownerNames = ownerIds.chunked(500).flatMap { chunk ->
                UsersTable
                    .select(UsersTable.id, UsersTable.username)
                    .where { UsersTable.id inList chunk }
                    .toList()
            }.associate { it[UsersTable.id] to it[UsersTable.username] }

            val playlistIds = playlists.map { it.id }.distinct()
            val entries = playlistIds.chunked(500).flatMap { chunk ->
                PlaylistTracksTable
                    .selectAll()
                    .where { PlaylistTracksTable.playlistId inList chunk }
                    .toList()
            }
            val trackIds = entries.map { it[PlaylistTracksTable.trackId] }.distinct()
            val trackInfoMap = if (trackIds.isEmpty()) {
                emptyMap()
            } else {
                trackIds.chunked(500).flatMap { chunk ->
                    TracksTable
                        .select(
                            TracksTable.id,
                            TracksTable.durationMs,
                            TracksTable.artworkId,
                            TracksTable.albumId,
                        )
                        .where { (TracksTable.id inList chunk) and TracksTable.missingSince.isNull() }
                        .toList()
                }.associate { row ->
                    row[TracksTable.id] to Triple(
                        row[TracksTable.durationMs],
                        row[TracksTable.artworkId],
                        row[TracksTable.albumId],
                    )
                }
            }
            val albumIds = trackInfoMap.values.mapNotNull { it.third }.distinct()
            val albumArtworks = if (albumIds.isEmpty()) {
                emptyMap()
            } else {
                albumIds.chunked(500).flatMap { chunk ->
                    AlbumsTable
                        .select(AlbumsTable.id, AlbumsTable.artworkId)
                        .where { AlbumsTable.id inList chunk }
                        .toList()
                }.associate { it[AlbumsTable.id] to it[AlbumsTable.artworkId] }
            }

            val entriesByPlaylist = entries.groupBy { it[PlaylistTracksTable.playlistId] }
            playlists.map { playlist ->
                val ordered = entriesByPlaylist[playlist.id]
                    .orEmpty()
                    .sortedBy { it[PlaylistTracksTable.position] }
                var count = 0
                var duration = 0L
                var firstCover: String? = playlist.coverArtId
                for (row in ordered) {
                    val info = trackInfoMap[row[PlaylistTracksTable.trackId]] ?: continue
                    count++
                    duration += info.first
                    if (firstCover == null) {
                        firstCover = info.second ?: info.third?.let { albumArtworks[it] }
                    }
                }
                PlaylistSummary(
                    playlist = playlist,
                    ownerUsername = ownerNames[playlist.ownerUserId] ?: "unknown",
                    songCount = count,
                    totalDurationMs = duration,
                    coverArtId = firstCover,
                )
            }
        }
    }

    private fun ResultRow.toPlaylist(): PlaylistRecord = PlaylistRecord(
        id = this[PlaylistsTable.id],
        ownerUserId = this[PlaylistsTable.ownerUserId],
        name = this[PlaylistsTable.name],
        comment = this[PlaylistsTable.comment],
        isPublic = this[PlaylistsTable.isPublic],
        coverArtId = this[PlaylistsTable.coverArtId],
        createdAt = this[PlaylistsTable.createdAt],
        updatedAt = this[PlaylistsTable.updatedAt],
    )
}
