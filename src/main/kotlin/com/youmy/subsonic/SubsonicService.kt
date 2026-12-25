package com.youmy.subsonic

import com.youmy.auth.Permission
import com.youmy.auth.SubsonicPrincipal
import com.youmy.auth.UserRepository
import com.youmy.auth.UserRole
import com.youmy.collection.AlbumPlayStat
import com.youmy.collection.CollectionRepository
import com.youmy.collection.FavoriteEntityType
import com.youmy.collection.PlaylistRecord
import com.youmy.collection.PlaylistSummary
import com.youmy.collection.TrackPlayStat
import com.youmy.common.NotFoundApiException
import com.youmy.library.AlbumArtistCredit
import com.youmy.library.AlbumQueryFilter
import com.youmy.library.AlbumRecord
import com.youmy.library.ArtistQueryFilter
import com.youmy.library.ArtistRecord
import com.youmy.library.ArtworkStore
import com.youmy.library.GenreRecord
import com.youmy.library.LibraryCatalogRepository
import com.youmy.library.LibraryRepository
import com.youmy.library.LibrarySearchIndex
import com.youmy.library.LibraryService
import com.youmy.library.LyricsRecord
import com.youmy.library.ResolvedAudioStream
import com.youmy.library.SearchEntityType
import com.youmy.library.TrackArtistCredit
import com.youmy.library.TrackQueryFilter
import com.youmy.library.TrackRecord
import com.youmy.library.scanner.AudioFileLockManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.nio.file.Path
import java.time.Instant
import java.time.temporal.ChronoUnit
import javax.imageio.ImageIO
import kotlin.math.roundToInt

class SubsonicService(
    private val libraryRepository: LibraryRepository,
    private val catalogRepository: LibraryCatalogRepository,
    private val searchIndex: LibrarySearchIndex,
    private val libraryService: LibraryService,
    private val userRepository: UserRepository,
    private val collectionRepository: CollectionRepository,
) {
    val fileLockManager: AudioFileLockManager
        get() = libraryService.fileLockManager

    fun supportedExtensions(): List<SubsonicExtension> = listOf(
        SubsonicExtension(name = "apiKeyAuthentication", versions = listOf(1)),
        SubsonicExtension(name = "formPost", versions = listOf(1)),
        SubsonicExtension(name = "songLyrics", versions = listOf(1)),
    )

    fun getLicense(): SubsonicLicense = SubsonicLicense(
        valid = true,
        email = "miusk@local",
        licenseExpires = "2099-12-31T23:59:59Z",
    )

    suspend fun getUser(principal: SubsonicPrincipal, requestedUsername: String?): SubsonicUser {
        val targetUsername = requestedUsername?.trim()?.takeIf { it.isNotEmpty() } ?: principal.username
        if (!targetUsername.equals(principal.username, ignoreCase = true) && principal.role != UserRole.ADMIN) {
            throw SubsonicApiException(50, "User is not authorized to access another user's profile")
        }
        val user = userRepository.findByUsername(targetUsername)
            ?: throw SubsonicApiException(70, "User not found")
        val isAdmin = user.role == UserRole.ADMIN
        val canEditMetadata = Permission.METADATA_EDIT in user.role.permissions
        return SubsonicUser(
            username = user.username,
            email = user.email,
            scrobblingEnabled = true,
            adminRole = isAdmin,
            settingsRole = isAdmin,
            downloadRole = true,
            uploadRole = false,
            playlistRole = true,
            coverArtRole = canEditMetadata,
            commentRole = false,
            podcastRole = false,
            streamRole = true,
            jukeboxRole = false,
            shareRole = false,
            videoConversionRole = false,
        )
    }

    suspend fun getMusicFolders(): List<SubsonicMusicFolder> =
        libraryRepository.listAll(enabledOnly = true).map { SubsonicMusicFolder(id = it.id, name = it.name) }

    suspend fun getGenres(): List<SubsonicGenre> =
        catalogRepository.listGenres().map { genre ->
            SubsonicGenre(
                value = genre.name,
                songCount = genre.trackCount,
                albumCount = genre.albumCount,
            )
        }

    suspend fun getArtists(userId: String, musicFolderId: String?): SubsonicArtistsPayload {
        val artists = catalogRepository.listAllArtists(musicFolderId?.takeIf { it.isNotBlank() })
        val starredMap = collectionRepository.getStarredTimestamps(
            userId,
            FavoriteEntityType.ARTIST,
            artists.map { it.id },
        )
        val grouped = LinkedHashMap<String, MutableList<SubsonicArtistId3>>()
        for (artist in artists) {
            val sortKey = artist.sortName.ifBlank { artist.name }.trim()
            val first = sortKey.firstOrNull()?.uppercaseChar()
            val bucket = if (first != null && first in 'A'..'Z') first.toString() else "#"
            grouped.getOrPut(bucket) { mutableListOf() }.add(
                artist.toSubsonic(starredAt = starredMap[artist.id]),
            )
        }
        val sortedKeys = grouped.keys.sortedWith(
            compareBy<String> { if (it == "#") 1 else 0 }.thenBy { it },
        )
        return SubsonicArtistsPayload(
            ignoredArticles = IGNORED_ARTICLES,
            indices = sortedKeys.map { key ->
                SubsonicArtistIndex(name = key, artists = grouped.getValue(key))
            },
        )
    }

    suspend fun getArtist(userId: String, artistId: String): SubsonicArtistId3 {
        val artist = catalogRepository.getArtistById(artistId)
            ?: throw SubsonicApiException(70, "Artist not found")
        val starredAt = collectionRepository.getStarredTimestamps(
            userId,
            FavoriteEntityType.ARTIST,
            listOf(artistId),
        )[artistId]
        val albums = catalogRepository.listAlbumsByArtist(artistId)
        return artist.toSubsonic(
            starredAt = starredAt,
            albums = hydrateAlbums(userId, albums),
        )
    }

    suspend fun getAlbumList2(
        userId: String,
        typeRaw: String?,
        size: Int,
        offset: Int,
        fromYear: Int?,
        toYear: Int?,
        genre: String?,
        musicFolderId: String?,
    ): List<SubsonicAlbumId3> {
        val type = typeRaw?.let { SubsonicAlbumListType.fromWire(it) }
            ?: throw SubsonicApiException(10, "Required or invalid parameter 'type'")
        val safeSize = size.coerceIn(1, 500)
        val safeOffset = offset.coerceAtLeast(0).toLong()
        val libraryId = musicFolderId?.takeIf { it.isNotBlank() }

        val albums: List<AlbumRecord> = when (type) {
            SubsonicAlbumListType.RANDOM -> catalogRepository.queryAlbums(
                AlbumQueryFilter(libraryId = libraryId, sort = "random", limit = safeSize, offset = safeOffset),
            ).items
            SubsonicAlbumListType.NEWEST -> catalogRepository.queryAlbums(
                AlbumQueryFilter(libraryId = libraryId, sort = "recent", descending = true, limit = safeSize, offset = safeOffset),
            ).items
            SubsonicAlbumListType.ALPHABETICAL_BY_NAME -> catalogRepository.queryAlbums(
                AlbumQueryFilter(libraryId = libraryId, sort = "title", descending = false, limit = safeSize, offset = safeOffset),
            ).items
            SubsonicAlbumListType.ALPHABETICAL_BY_ARTIST -> catalogRepository.queryAlbums(
                AlbumQueryFilter(libraryId = libraryId, sort = "artist", descending = false, limit = safeSize, offset = safeOffset),
            ).items
            SubsonicAlbumListType.BY_YEAR -> {
                if (fromYear == null || toYear == null) {
                    throw SubsonicApiException(10, "Parameters 'fromYear' and 'toYear' are required for type=byYear")
                }
                catalogRepository.queryAlbums(
                    AlbumQueryFilter(
                        libraryId = libraryId,
                        fromYear = minOf(fromYear, toYear),
                        toYear = maxOf(fromYear, toYear),
                        sort = "year",
                        descending = fromYear > toYear,
                        limit = safeSize,
                        offset = safeOffset,
                    ),
                ).items
            }
            SubsonicAlbumListType.BY_GENRE -> {
                val trimmedGenre = genre?.trim()?.takeIf { it.isNotEmpty() }
                    ?: throw SubsonicApiException(10, "Parameter 'genre' is required for type=byGenre")
                catalogRepository.queryAlbums(
                    AlbumQueryFilter(
                        libraryId = libraryId,
                        genreName = trimmedGenre,
                        sort = "title",
                        descending = false,
                        limit = safeSize,
                        offset = safeOffset,
                    ),
                ).items
            }
            SubsonicAlbumListType.STARRED -> {
                val ids = collectionRepository.listStarredAlbumIds(userId, libraryId, safeSize, safeOffset)
                catalogRepository.getAlbumsByIds(ids)
            }
            SubsonicAlbumListType.FREQUENT -> {
                val ids = collectionRepository.listFrequentAlbumIds(userId, libraryId, safeSize, safeOffset)
                catalogRepository.getAlbumsByIds(ids)
            }
            SubsonicAlbumListType.RECENT -> {
                val ids = collectionRepository.listRecentAlbumIds(userId, libraryId, safeSize, safeOffset)
                catalogRepository.getAlbumsByIds(ids)
            }
            SubsonicAlbumListType.HIGHEST -> return emptyList()
        }

        return hydrateAlbums(userId, albums)
    }

    suspend fun getAlbum(userId: String, albumId: String): SubsonicAlbumId3 {
        val album = catalogRepository.getAlbumById(albumId)
            ?: throw SubsonicApiException(70, "Album not found")
        val albumArtists = catalogRepository.getAlbumArtists(albumId)
        val albumGenres = catalogRepository.getAlbumGenres(albumId)
        val albumStarred = collectionRepository.getStarredTimestamps(
            userId,
            FavoriteEntityType.ALBUM,
            listOf(albumId),
        )[albumId]
        val albumPlayStat = collectionRepository.getAlbumPlayStats(userId, listOf(albumId))[albumId]

        val tracks = catalogRepository.listTracks(albumId = albumId, includeMissing = false, limit = 500)
        val trackIds = tracks.map { it.id }
        val creditsByTrack = catalogRepository.getCreditsByTrackIds(trackIds)
        val genresByTrack = catalogRepository.getGenresByTrackIds(trackIds)
        val trackStarred = collectionRepository.getStarredTimestamps(userId, FavoriteEntityType.TRACK, trackIds)
        val trackPlays = collectionRepository.getTrackPlayStats(userId, trackIds)

        val fallbackAlbumArtistRefs = albumArtists.map { SubsonicArtistRef(it.artistId, it.name) }
        val songs = tracks.map { track ->
            track.toSubsonic(
                album = album,
                credits = creditsByTrack[track.id].orEmpty(),
                genres = genresByTrack[track.id].orEmpty(),
                fallbackAlbumArtists = fallbackAlbumArtistRefs,
                starredAt = trackStarred[track.id],
                playStat = trackPlays[track.id],
            )
        }
        return album.toSubsonic(albumArtists, albumGenres, albumStarred, albumPlayStat, songs)
    }

    suspend fun getSong(userId: String, trackId: String): SubsonicChild {
        val track = catalogRepository.getTrackById(trackId)
        if (track == null || track.missingSince != null) {
            throw SubsonicApiException(70, "Song not found")
        }
        return hydrateTracks(userId, listOf(track)).single()
    }

    suspend fun getRandomSongs(
        userId: String,
        size: Int,
        genre: String?,
        fromYear: Int?,
        toYear: Int?,
        musicFolderId: String?,
    ): List<SubsonicChild> {
        val safeSize = size.coerceIn(1, 500)
        val tracks = catalogRepository.queryTracks(
            TrackQueryFilter(
                libraryId = musicFolderId?.takeIf { it.isNotBlank() },
                genreName = genre?.trim()?.takeIf { it.isNotEmpty() },
                fromYear = fromYear,
                toYear = toYear,
                sort = "random",
                limit = safeSize,
                offset = 0L,
            ),
        ).items
        return hydrateTracks(userId, tracks)
    }

    suspend fun getSongsByGenre(
        userId: String,
        genre: String?,
        count: Int,
        offset: Int,
        musicFolderId: String?,
    ): List<SubsonicChild> {
        val trimmedGenre = genre?.trim()?.takeIf { it.isNotEmpty() }
            ?: throw SubsonicApiException(10, "Required parameter 'genre' is missing")
        val tracks = catalogRepository.queryTracks(
            TrackQueryFilter(
                libraryId = musicFolderId?.takeIf { it.isNotBlank() },
                genreName = trimmedGenre,
                sort = "title",
                limit = count.coerceIn(1, 500),
                offset = offset.coerceAtLeast(0).toLong(),
            ),
        ).items
        return hydrateTracks(userId, tracks)
    }

    suspend fun getLyricsBySongId(trackId: String): List<SubsonicStructuredLyrics> {
        val track = catalogRepository.getTrackById(trackId)
        if (track == null || track.missingSince != null) {
            throw SubsonicApiException(70, "Song not found")
        }
        val lyrics = catalogRepository.getLyricsByTrackId(trackId)
        return lyrics.map { parseLyricsToStructured(track, it) }
    }

    suspend fun search3(
        userId: String,
        rawQuery: String?,
        artistCount: Int,
        artistOffset: Int,
        albumCount: Int,
        albumOffset: Int,
        songCount: Int,
        songOffset: Int,
        musicFolderId: String?,
    ): SubsonicSearchResult3 {
        if (rawQuery == null) {
            throw SubsonicApiException(10, "Required parameter 'query' is missing")
        }
        val normalizedQuery = rawQuery.trim().let { trimmed ->
            if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
                trimmed.substring(1, trimmed.length - 1).trim()
            } else {
                trimmed
            }
        }
        val libraryId = musicFolderId?.takeIf { it.isNotBlank() }
        val safeArtistCount = artistCount.coerceIn(0, 500)
        val safeArtistOffset = artistOffset.coerceAtLeast(0)
        val safeAlbumCount = albumCount.coerceIn(0, 500)
        val safeAlbumOffset = albumOffset.coerceAtLeast(0)
        val safeSongCount = songCount.coerceIn(0, 500)
        val safeSongOffset = songOffset.coerceAtLeast(0)

        val artists: List<ArtistRecord>
        val albums: List<AlbumRecord>
        val tracks: List<TrackRecord>

        if (normalizedQuery.isEmpty()) {
            artists = if (safeArtistCount > 0) {
                catalogRepository.queryArtists(
                    ArtistQueryFilter(libraryId = libraryId, limit = safeArtistCount, offset = safeArtistOffset.toLong()),
                ).items
            } else {
                emptyList()
            }
            albums = if (safeAlbumCount > 0) {
                catalogRepository.queryAlbums(
                    AlbumQueryFilter(libraryId = libraryId, limit = safeAlbumCount, offset = safeAlbumOffset.toLong()),
                ).items
            } else {
                emptyList()
            }
            tracks = if (safeSongCount > 0) {
                catalogRepository.queryTracks(
                    TrackQueryFilter(libraryId = libraryId, limit = safeSongCount, offset = safeSongOffset.toLong()),
                ).items
            } else {
                emptyList()
            }
        } else {
            val allowedArtistIds = if (libraryId != null && safeArtistCount > 0) {
                catalogRepository.listAllArtists(libraryId).map { it.id }.toSet()
            } else {
                null
            }
            artists = if (safeArtistCount > 0) {
                val searchLimit = if (allowedArtistIds != null) 1000 else (safeArtistOffset + safeArtistCount).coerceIn(1, 1000)
                val ids = searchIndex.search(normalizedQuery, SearchEntityType.ARTIST, searchLimit)
                    .map { it.entityId }
                    .distinct()
                    .let { list -> if (allowedArtistIds != null) list.filter { it in allowedArtistIds } else list }
                    .drop(safeArtistOffset)
                    .take(safeArtistCount)
                catalogRepository.getArtistsByIds(ids)
            } else {
                emptyList()
            }

            albums = if (safeAlbumCount > 0) {
                val searchLimit = if (libraryId != null) 1000 else (safeAlbumOffset + safeAlbumCount).coerceIn(1, 1000)
                val ids = searchIndex.search(normalizedQuery, SearchEntityType.ALBUM, searchLimit)
                    .map { it.entityId }
                    .distinct()
                if (libraryId == null) {
                    catalogRepository.getAlbumsByIds(ids.drop(safeAlbumOffset).take(safeAlbumCount))
                } else {
                    catalogRepository.getAlbumsByIds(ids, libraryId).drop(safeAlbumOffset).take(safeAlbumCount)
                }
            } else {
                emptyList()
            }

            tracks = if (safeSongCount > 0) {
                val searchLimit = if (libraryId != null) 1000 else (safeSongOffset + safeSongCount).coerceIn(1, 1000)
                val ids = searchIndex.search(normalizedQuery, SearchEntityType.TRACK, searchLimit)
                    .map { it.entityId }
                    .distinct()
                val hydrated = catalogRepository.getTracksByIds(ids)
                val filtered = if (libraryId != null) hydrated.filter { it.libraryId == libraryId } else hydrated
                filtered.drop(safeSongOffset).take(safeSongCount)
            } else {
                emptyList()
            }
        }

        val artistStarred = collectionRepository.getStarredTimestamps(
            userId,
            FavoriteEntityType.ARTIST,
            artists.map { it.id },
        )
        return SubsonicSearchResult3(
            artists = artists.map { it.toSubsonic(starredAt = artistStarred[it.id]) },
            albums = hydrateAlbums(userId, albums),
            songs = hydrateTracks(userId, tracks),
        )
    }

    suspend fun star(
        userId: String,
        ids: List<String>,
        albumIds: List<String>,
        artistIds: List<String>,
    ) {
        val cleanIds = ids.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val cleanAlbumIds = albumIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val cleanArtistIds = artistIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (cleanIds.isEmpty() && cleanAlbumIds.isEmpty() && cleanArtistIds.isEmpty()) {
            throw SubsonicApiException(10, "At least one of 'id', 'albumId', or 'artistId' is required")
        }

        val trackIdsToStar = mutableListOf<String>()
        val albumIdsToStar = cleanAlbumIds.toMutableList()
        val artistIdsToStar = cleanArtistIds.toMutableList()

        if (cleanIds.isNotEmpty()) {
            val matchedTracks = catalogRepository.getTracksByIds(cleanIds).map { it.id }.toSet()
            trackIdsToStar.addAll(matchedTracks)
            val remainingAfterTracks = cleanIds.filter { it !in matchedTracks }
            if (remainingAfterTracks.isNotEmpty()) {
                val matchedAlbums = catalogRepository.getAlbumsByIds(remainingAfterTracks).map { it.id }.toSet()
                albumIdsToStar.addAll(matchedAlbums)
                val remainingAfterAlbums = remainingAfterTracks.filter { it !in matchedAlbums }
                if (remainingAfterAlbums.isNotEmpty()) {
                    val matchedArtists = catalogRepository.getArtistsByIds(remainingAfterAlbums).map { it.id }
                    artistIdsToStar.addAll(matchedArtists)
                }
            }
        }

        val existingAlbums = catalogRepository.getAlbumsByIds(albumIdsToStar.distinct()).map { it.id }
        val existingArtists = catalogRepository.getArtistsByIds(artistIdsToStar.distinct()).map { it.id }
        val now = System.currentTimeMillis()
        collectionRepository.star(userId, FavoriteEntityType.TRACK, trackIdsToStar.distinct(), now)
        collectionRepository.star(userId, FavoriteEntityType.ALBUM, existingAlbums, now)
        collectionRepository.star(userId, FavoriteEntityType.ARTIST, existingArtists, now)
    }

    suspend fun unstar(
        userId: String,
        ids: List<String>,
        albumIds: List<String>,
        artistIds: List<String>,
    ) {
        val cleanIds = ids.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val cleanAlbumIds = albumIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val cleanArtistIds = artistIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (cleanIds.isEmpty() && cleanAlbumIds.isEmpty() && cleanArtistIds.isEmpty()) {
            throw SubsonicApiException(10, "At least one of 'id', 'albumId', or 'artistId' is required")
        }

        if (cleanIds.isNotEmpty()) {
            collectionRepository.unstar(userId, FavoriteEntityType.TRACK, cleanIds)
            collectionRepository.unstar(userId, FavoriteEntityType.ALBUM, cleanIds)
            collectionRepository.unstar(userId, FavoriteEntityType.ARTIST, cleanIds)
        }
        if (cleanAlbumIds.isNotEmpty()) {
            collectionRepository.unstar(userId, FavoriteEntityType.ALBUM, cleanAlbumIds)
        }
        if (cleanArtistIds.isNotEmpty()) {
            collectionRepository.unstar(userId, FavoriteEntityType.ARTIST, cleanArtistIds)
        }
    }

    suspend fun getStarred2(userId: String, musicFolderId: String?): SubsonicStarred2 {
        val libraryId = musicFolderId?.takeIf { it.isNotBlank() }
        val artistIds = collectionRepository.listStarredIds(userId, FavoriteEntityType.ARTIST)
        val albumIds = collectionRepository.listStarredIds(userId, FavoriteEntityType.ALBUM)
        val trackIds = collectionRepository.listStarredIds(userId, FavoriteEntityType.TRACK)

        val allowedArtistIds = if (libraryId != null && artistIds.isNotEmpty()) {
            catalogRepository.listAllArtists(libraryId).map { it.id }.toSet()
        } else {
            null
        }
        val artists = catalogRepository.getArtistsByIds(
            if (allowedArtistIds != null) artistIds.filter { it in allowedArtistIds } else artistIds,
        )
        val albums = catalogRepository.getAlbumsByIds(albumIds, libraryId)
        val tracks = catalogRepository.getTracksByIds(trackIds)
            .let { list -> if (libraryId != null) list.filter { it.libraryId == libraryId } else list }

        val artistStarred = collectionRepository.getStarredTimestamps(
            userId,
            FavoriteEntityType.ARTIST,
            artists.map { it.id },
        )
        return SubsonicStarred2(
            artists = artists.map { it.toSubsonic(starredAt = artistStarred[it.id]) },
            albums = hydrateAlbums(userId, albums),
            songs = hydrateTracks(userId, tracks),
        )
    }

    suspend fun scrobble(
        userId: String,
        ids: List<String>,
        times: List<Long?>,
        submission: Boolean,
    ) {
        val cleanIds = ids.map { it.trim() }.filter { it.isNotEmpty() }
        if (cleanIds.isEmpty()) {
            throw SubsonicApiException(10, "Required parameter 'id' is missing")
        }
        val existingIds = catalogRepository.getTracksByIds(cleanIds.distinct()).map { it.id }.toSet()
        val missing = cleanIds.firstOrNull { it !in existingIds }
        if (missing != null) {
            throw SubsonicApiException(70, "Song not found")
        }
        if (!submission) return
        val now = System.currentTimeMillis()
        cleanIds.forEachIndexed { index, trackId ->
            val ts = times.getOrNull(index)?.takeIf { it > 0L } ?: now
            collectionRepository.recordPlay(userId, trackId, ts)
        }
    }

    suspend fun getPlaylists(principal: SubsonicPrincipal, requestedUsername: String?): List<SubsonicPlaylist> {
        val targetUsername = requestedUsername?.trim()?.takeIf { it.isNotEmpty() }
        val ownerFilterId = if (targetUsername != null) {
            if (!targetUsername.equals(principal.username, ignoreCase = true) && principal.role != UserRole.ADMIN) {
                throw SubsonicApiException(50, "User is not authorized to access another user's playlists")
            }
            userRepository.findByUsername(targetUsername)?.id ?: return emptyList()
        } else {
            null
        }
        val records = collectionRepository.listVisiblePlaylists(
            viewerUserId = principal.userId,
            ownerUserIdFilter = ownerFilterId,
        )
        return collectionRepository.summarizePlaylists(records).map { it.toSubsonic(entries = null) }
    }

    private suspend fun readablePlaylist(principal: SubsonicPrincipal, playlistId: String): PlaylistRecord? {
        val playlist = collectionRepository.findPlaylistById(playlistId) ?: return null
        if (!playlist.isPublic && playlist.ownerUserId != principal.userId && principal.role != UserRole.ADMIN) {
            throw SubsonicApiException(50, "User is not authorized to access this playlist")
        }
        return playlist
    }

    suspend fun getPlaylist(principal: SubsonicPrincipal, playlistId: String): SubsonicPlaylist {
        val playlist = readablePlaylist(principal, playlistId)
            ?: throw SubsonicApiException(70, "Playlist not found")
        val summary = collectionRepository.summarizePlaylists(listOf(playlist)).single()
        val entries = collectionRepository.listPlaylistTrackEntries(playlistId)
        val trackMap = catalogRepository.getTracksByIds(entries.map { it.trackId }.distinct()).associateBy { it.id }
        val orderedTracks = entries.mapNotNull { trackMap[it.trackId] }
        return summary.toSubsonic(entries = hydrateTracks(principal.userId, orderedTracks))
    }

    suspend fun createPlaylist(
        principal: SubsonicPrincipal,
        playlistId: String?,
        name: String?,
        songIds: List<String>,
    ): SubsonicPlaylist {
        val validSongIds = filterExistingTrackIds(songIds)
        val targetId = if (!playlistId.isNullOrBlank()) {
            val existing = collectionRepository.findPlaylistById(playlistId)
                ?: throw SubsonicApiException(70, "Playlist not found")
            if (existing.ownerUserId != principal.userId && principal.role != UserRole.ADMIN) {
                throw SubsonicApiException(50, "User is not authorized to modify this playlist")
            }
            val cleanName = name?.trim()?.takeIf { it.isNotEmpty() }
            collectionRepository.replacePlaylistTracks(playlistId, cleanName, validSongIds)
            playlistId
        } else {
            val cleanName = name?.trim()?.takeIf { it.isNotEmpty() }
                ?: throw SubsonicApiException(10, "Required parameter 'name' is missing")
            collectionRepository.createPlaylist(
                ownerUserId = principal.userId,
                name = cleanName.take(255),
                comment = null,
                isPublic = false,
                trackIds = validSongIds,
            ).id
        }
        return getPlaylist(principal, targetId)
    }

    suspend fun updatePlaylist(
        principal: SubsonicPrincipal,
        playlistId: String,
        name: String?,
        comment: String?,
        isPublic: Boolean?,
        songIdsToAdd: List<String>,
        songIndexesToRemove: List<Int>,
    ) {
        val existing = collectionRepository.findPlaylistById(playlistId)
            ?: throw SubsonicApiException(70, "Playlist not found")
        if (existing.ownerUserId != principal.userId && principal.role != UserRole.ADMIN) {
            throw SubsonicApiException(50, "User is not authorized to modify this playlist")
        }
        val cleanName = name?.trim()?.takeIf { it.isNotEmpty() }?.take(255)
        val validAddIds = filterExistingTrackIds(songIdsToAdd)
        collectionRepository.updatePlaylist(
            playlistId = playlistId,
            name = cleanName,
            comment = comment,
            isPublic = isPublic,
            addTrackIds = validAddIds,
            removePositions = songIndexesToRemove,
        )
    }

    suspend fun deletePlaylist(principal: SubsonicPrincipal, playlistId: String) {
        val existing = collectionRepository.findPlaylistById(playlistId)
            ?: throw SubsonicApiException(70, "Playlist not found")
        if (existing.ownerUserId != principal.userId && principal.role != UserRole.ADMIN) {
            throw SubsonicApiException(50, "User is not authorized to delete this playlist")
        }
        collectionRepository.deletePlaylist(playlistId)
    }

    suspend fun resolveCoverArt(principal: SubsonicPrincipal, id: String, size: Int?): ResolvedCoverArt {
        val resolved = try {
            libraryService.resolveArtwork(id)
        } catch (_: NotFoundApiException) {
            val fallbackArtworkId = catalogRepository.getAlbumById(id)?.artworkId
                ?: catalogRepository.getTrackById(id)?.artworkId
                ?: catalogRepository.getArtistById(id)?.artworkId
                ?: resolvePlaylistCoverArtId(principal, id)
                ?: throw SubsonicApiException(70, "Cover art not found")
            try {
                libraryService.resolveArtwork(fallbackArtworkId)
            } catch (_: NotFoundApiException) {
                throw SubsonicApiException(70, "Cover art not found")
            }
        }

        val safeMime = ArtworkStore.normalizeSafeMimeOrNull(resolved.record.mimeType) ?: "application/octet-stream"
        val baseEtag = "\"${resolved.record.contentHash}\""
        val original = ResolvedCoverArt.OriginalFile(
            path = resolved.path,
            mimeType = safeMime,
            etag = baseEtag,
        )

        if (size == null || size !in MIN_COVER_SIZE..MAX_COVER_SIZE || safeMime == "application/octet-stream") {
            return original
        }

        return resizeCoverArtOrNull(resolved.path, size, resolved.record.contentHash) ?: original
    }

    suspend fun resolveStream(trackId: String): ResolvedAudioStream = try {
        libraryService.resolveTrackStream(trackId)
    } catch (ex: NotFoundApiException) {
        throw SubsonicApiException(70, ex.message)
    }

    private suspend fun resolvePlaylistCoverArtId(principal: SubsonicPrincipal, playlistId: String): String? {
        val playlist = readablePlaylist(principal, playlistId) ?: return null
        return collectionRepository.summarizePlaylists(listOf(playlist)).firstOrNull()?.coverArtId
    }

    private suspend fun filterExistingTrackIds(rawIds: List<String>): List<String> {
        val cleaned = rawIds.map { it.trim() }.filter { it.isNotEmpty() }
        if (cleaned.isEmpty()) return emptyList()
        val existingIds = catalogRepository.getTracksByIds(cleaned.distinct()).map { it.id }.toSet()
        return cleaned.filter { it in existingIds }
    }

    private suspend fun hydrateAlbums(userId: String, albums: List<AlbumRecord>): List<SubsonicAlbumId3> {
        if (albums.isEmpty()) return emptyList()
        val albumIds = albums.map { it.id }
        val artistsByAlbum = catalogRepository.getArtistsByAlbumIds(albumIds)
        val genresByAlbum = catalogRepository.getGenresByAlbumIds(albumIds)
        val starredMap = collectionRepository.getStarredTimestamps(userId, FavoriteEntityType.ALBUM, albumIds)
        val playStats = collectionRepository.getAlbumPlayStats(userId, albumIds)
        return albums.map { album ->
            album.toSubsonic(
                albumArtists = artistsByAlbum[album.id].orEmpty(),
                genres = genresByAlbum[album.id].orEmpty(),
                starredAt = starredMap[album.id],
                playStat = playStats[album.id],
                songs = null,
            )
        }
    }

    private suspend fun hydrateTracks(userId: String, tracks: List<TrackRecord>): List<SubsonicChild> {
        if (tracks.isEmpty()) return emptyList()
        val trackIds = tracks.map { it.id }
        val albumIds = tracks.mapNotNull { it.albumId }.distinct()
        val albumsById = catalogRepository.getAlbumsByIds(albumIds).associateBy { it.id }
        val creditsByTrack = catalogRepository.getCreditsByTrackIds(trackIds)
        val genresByTrack = catalogRepository.getGenresByTrackIds(trackIds)
        val albumArtistsByAlbum = catalogRepository.getArtistsByAlbumIds(albumIds)
        val starredMap = collectionRepository.getStarredTimestamps(userId, FavoriteEntityType.TRACK, trackIds)
        val playStats = collectionRepository.getTrackPlayStats(userId, trackIds)

        return tracks.map { track ->
            val album = track.albumId?.let { albumsById[it] }
            val fallbackAlbumArtists = track.albumId
                ?.let { albumArtistsByAlbum[it] }
                .orEmpty()
                .map { SubsonicArtistRef(it.artistId, it.name) }
            track.toSubsonic(
                album = album,
                credits = creditsByTrack[track.id].orEmpty(),
                genres = genresByTrack[track.id].orEmpty(),
                fallbackAlbumArtists = fallbackAlbumArtists,
                starredAt = starredMap[track.id],
                playStat = playStats[track.id],
            )
        }
    }

    private fun PlaylistSummary.toSubsonic(entries: List<SubsonicChild>?): SubsonicPlaylist = SubsonicPlaylist(
        id = playlist.id,
        name = playlist.name,
        comment = playlist.comment,
        owner = ownerUsername,
        public = playlist.isPublic,
        songCount = songCount,
        duration = msToSeconds(totalDurationMs),
        created = formatIsoUtc(playlist.createdAt),
        changed = formatIsoUtc(playlist.updatedAt),
        coverArt = coverArtId ?: playlist.id.takeIf { songCount > 0 },
        entries = entries,
    )

    private fun ArtistRecord.toSubsonic(
        starredAt: Long? = null,
        albums: List<SubsonicAlbumId3>? = null,
    ): SubsonicArtistId3 = SubsonicArtistId3(
        id = id,
        name = name,
        coverArt = artworkId,
        albumCount = albumCount,
        starred = starredAt?.let { formatIsoUtc(it) },
        musicBrainzId = musicbrainzId,
        sortName = sortName.takeIf { it.isNotBlank() },
        albums = albums,
    )

    private fun AlbumRecord.toSubsonic(
        albumArtists: List<AlbumArtistCredit>,
        genres: List<GenreRecord>,
        starredAt: Long?,
        playStat: AlbumPlayStat?,
        songs: List<SubsonicChild>?,
    ): SubsonicAlbumId3 {
        val artistRefs = albumArtists.map { SubsonicArtistRef(it.artistId, it.name) }
        val genreNames = genres.map { it.name }
        return SubsonicAlbumId3(
            id = id,
            name = title,
            artist = displayArtist.takeIf { it.isNotBlank() },
            artistId = primaryArtistId ?: albumArtists.firstOrNull()?.artistId,
            coverArt = artworkId,
            songCount = trackCount,
            duration = msToSeconds(totalDurationMs),
            created = formatIsoUtc(createdAt),
            starred = starredAt?.let { formatIsoUtc(it) },
            playCount = playStat?.playCount,
            played = playStat?.lastPlayedAt?.let { formatIsoUtc(it) },
            year = year,
            genre = genreNames.firstOrNull(),
            isCompilation = isCompilation,
            sortName = sortTitle.takeIf { it.isNotBlank() },
            displayArtist = displayArtist.takeIf { it.isNotBlank() },
            musicBrainzId = musicbrainzReleaseId,
            genres = genreNames,
            artists = artistRefs,
            songs = songs,
        )
    }

    private fun TrackRecord.toSubsonic(
        album: AlbumRecord?,
        credits: List<TrackArtistCredit>,
        genres: List<GenreRecord>,
        fallbackAlbumArtists: List<SubsonicArtistRef>,
        starredAt: Long?,
        playStat: TrackPlayStat?,
    ): SubsonicChild {
        val trackArtistRefs = credits
            .filter { it.role == ROLE_ARTIST }
            .sortedBy { it.position }
            .map { SubsonicArtistRef(it.artistId, it.name) }
        val albumArtistRefs = credits
            .filter { it.role == ROLE_ALBUM_ARTIST }
            .sortedBy { it.position }
            .map { SubsonicArtistRef(it.artistId, it.name) }
            .ifEmpty { fallbackAlbumArtists }
        val genreNames = genres.map { it.name }
        val replayGain = SubsonicReplayGain(
            trackGain = rgTrackGain,
            trackPeak = rgTrackPeak,
            albumGain = rgAlbumGain,
            albumPeak = rgAlbumPeak,
        ).takeIf { it.hasAny() }
        val suffix = relativePath.substringAfterLast('.', containerFormat).lowercase()

        return SubsonicChild(
            id = id,
            parent = albumId,
            isDir = false,
            title = title,
            album = album?.title,
            artist = displayArtist.takeIf { it.isNotBlank() },
            track = trackNumber,
            year = year ?: album?.year,
            genre = genreNames.firstOrNull(),
            coverArt = artworkId ?: album?.artworkId,
            size = fileSize,
            contentType = mimeType,
            suffix = suffix,
            duration = msToSeconds(durationMs),
            bitRate = bitrateKbps.takeIf { it > 0 },
            path = relativePath,
            discNumber = discNumber.takeIf { it > 0 },
            created = formatIsoUtc(createdAt),
            starred = starredAt?.let { formatIsoUtc(it) },
            playCount = playStat?.playCount,
            played = playStat?.lastPlayedAt?.let { formatIsoUtc(it) },
            albumId = albumId,
            artistId = trackArtistRefs.firstOrNull()?.id ?: album?.primaryArtistId,
            bpm = bpm,
            comment = comment,
            sortName = sortTitle.takeIf { it.isNotBlank() },
            musicBrainzId = musicbrainzRecordingId,
            channelCount = channels,
            samplingRate = sampleRate,
            bitDepth = bitDepth,
            displayArtist = displayArtist.takeIf { it.isNotBlank() },
            displayAlbumArtist = displayAlbumArtist?.takeIf { it.isNotBlank() },
            artists = trackArtistRefs,
            albumArtists = albumArtistRefs,
            genres = genreNames,
            replayGain = replayGain,
        )
    }

    private fun parseLyricsToStructured(track: TrackRecord, record: LyricsRecord): SubsonicStructuredLyrics {
        val rawLines = record.content.replace("\r\n", "\n").replace('\r', '\n').split('\n')
        if (!record.isSynced) {
            return SubsonicStructuredLyrics(
                displayArtist = track.displayArtist.takeIf { it.isNotBlank() },
                displayTitle = track.title,
                lang = record.lang.ifBlank { "und" },
                synced = false,
                lines = rawLines.map { SubsonicLyricsLine(start = null, value = it) },
            )
        }

        var offsetMs = 0L
        val timedEntries = mutableListOf<Pair<Long, String>>()
        for (line in rawLines) {
            val offsetMatch = LRC_OFFSET_REGEX.matchEntire(line.trim())
            if (offsetMatch != null) {
                offsetMs = offsetMatch.groupValues[1].toLongOrNull() ?: 0L
                continue
            }
            if (LRC_META_REGEX.matches(line.trim())) continue

            val matches = LRC_TIMESTAMP_REGEX.findAll(line).toList()
            if (matches.isEmpty()) continue
            val textStart = matches.last().range.last + 1
            val lyricText = line.substring(textStart).trim()
            for (match in matches) {
                val minutes = match.groupValues[1].toLongOrNull() ?: continue
                val seconds = match.groupValues[2].toLongOrNull() ?: continue
                val fracRaw = match.groupValues[3]
                val millis = when (fracRaw.length) {
                    0 -> 0L
                    1 -> (fracRaw.toLongOrNull() ?: 0L) * 100L
                    2 -> (fracRaw.toLongOrNull() ?: 0L) * 10L
                    else -> fracRaw.take(3).toLongOrNull() ?: 0L
                }
                val rawMs = minutes * 60_000L + seconds * 1_000L + millis
                // Standard LRC: positive [offset:ms] shifts lyrics earlier.
                val adjustedMs = (rawMs - offsetMs).coerceAtLeast(0L)
                timedEntries.add(adjustedMs to lyricText)
            }
        }

        if (timedEntries.isEmpty()) {
            return SubsonicStructuredLyrics(
                displayArtist = track.displayArtist.takeIf { it.isNotBlank() },
                displayTitle = track.title,
                lang = record.lang.ifBlank { "und" },
                synced = false,
                lines = rawLines.map { SubsonicLyricsLine(start = null, value = it) },
            )
        }

        return SubsonicStructuredLyrics(
            displayArtist = track.displayArtist.takeIf { it.isNotBlank() },
            displayTitle = track.title,
            lang = record.lang.ifBlank { "und" },
            synced = true,
            lines = timedEntries
                .sortedBy { it.first }
                .map { SubsonicLyricsLine(start = it.first, value = it.second) },
        )
    }

    private suspend fun resizeCoverArtOrNull(
        path: Path,
        maxSide: Int,
        contentHash: String,
    ): ResolvedCoverArt.ScaledBytes? = withContext(Dispatchers.IO) {
        runCatching {
            val file = path.toFile()
            val (origW, origH) = ImageIO.createImageInputStream(file).use { input ->
                if (input == null) return@withContext null
                val readers = ImageIO.getImageReaders(input)
                if (!readers.hasNext()) return@withContext null
                val reader = readers.next()
                try {
                    reader.setInput(input, true, true)
                    reader.getWidth(0) to reader.getHeight(0)
                } finally {
                    reader.dispose()
                }
            }
            if (origW <= 0 || origH <= 0) return@withContext null
            if (origW > MAX_DECODE_DIMENSION || origH > MAX_DECODE_DIMENSION) return@withContext null
            if (maxOf(origW, origH) <= maxSide) return@withContext null

            val src = ImageIO.read(file) ?: return@withContext null
            val scale = maxSide.toDouble() / maxOf(origW, origH).toDouble()
            val targetW = (origW * scale).roundToInt().coerceAtLeast(1)
            val targetH = (origH * scale).roundToInt().coerceAtLeast(1)
            val hasAlpha = src.colorModel.hasAlpha()
            val imageType = if (hasAlpha) BufferedImage.TYPE_INT_ARGB else BufferedImage.TYPE_INT_RGB

            val resized = BufferedImage(targetW, targetH, imageType)
            val g2d = resized.createGraphics()
            try {
                g2d.setRenderingHint(
                    RenderingHints.KEY_INTERPOLATION,
                    RenderingHints.VALUE_INTERPOLATION_BILINEAR,
                )
                g2d.setRenderingHint(
                    RenderingHints.KEY_RENDERING,
                    RenderingHints.VALUE_RENDER_QUALITY,
                )
                g2d.drawImage(src, 0, 0, targetW, targetH, null)
            } finally {
                g2d.dispose()
            }

            val format = if (hasAlpha) "png" else "jpeg"
            val mime = if (hasAlpha) "image/png" else "image/jpeg"
            val out = ByteArrayOutputStream()
            if (!ImageIO.write(resized, format, out)) return@withContext null

            ResolvedCoverArt.ScaledBytes(
                bytes = out.toByteArray(),
                mimeType = mime,
                etag = "\"$contentHash-s$maxSide\"",
            )
        }.getOrNull()
    }

    private fun msToSeconds(ms: Long): Int =
        (ms / 1000L).coerceIn(0L, Int.MAX_VALUE.toLong()).toInt()

    private fun formatIsoUtc(epochMs: Long): String =
        Instant.ofEpochMilli(epochMs).truncatedTo(ChronoUnit.SECONDS).toString()

    companion object {
        private const val IGNORED_ARTICLES = "The El La Los Las Le Les"
        private const val ROLE_ARTIST = "ARTIST"
        private const val ROLE_ALBUM_ARTIST = "ALBUM_ARTIST"
        private const val MIN_COVER_SIZE = 16
        private const val MAX_COVER_SIZE = 2048
        private const val MAX_DECODE_DIMENSION = 8192
        private val LRC_TIMESTAMP_REGEX = Regex("""\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?]""")
        private val LRC_OFFSET_REGEX = Regex("""^\[offset:\s*([+-]?\d+)\s*]$""", RegexOption.IGNORE_CASE)
        private val LRC_META_REGEX = Regex("""^\[(?:ar|ti|al|au|by|re|ve|length|id|la):.*]$""", RegexOption.IGNORE_CASE)
    }
}
