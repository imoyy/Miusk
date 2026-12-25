package com.youmy.subsonic

import com.youmy.common.NotFoundApiException
import com.youmy.library.AlbumArtistCredit
import com.youmy.library.AlbumQueryFilter
import com.youmy.library.AlbumRecord
import com.youmy.library.ArtistQueryFilter
import com.youmy.library.ArtistRecord
import com.youmy.library.ArtworkStore
import com.youmy.library.GenreRecord
import com.youmy.library.LibraryCatalogRepository
import com.youmy.library.LibrarySearchIndex
import com.youmy.library.LibraryService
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
    private val catalogRepository: LibraryCatalogRepository,
    private val searchIndex: LibrarySearchIndex,
    private val libraryService: LibraryService,
) {
    val fileLockManager: AudioFileLockManager
        get() = libraryService.fileLockManager

    fun supportedExtensions(): List<SubsonicExtension> = listOf(
        SubsonicExtension(name = "apiKeyAuthentication", versions = listOf(1)),
        SubsonicExtension(name = "formPost", versions = listOf(1)),
    )

    suspend fun getArtists(musicFolderId: String?): SubsonicArtistsPayload {
        val artists = catalogRepository.listAllArtists(musicFolderId?.takeIf { it.isNotBlank() })
        val grouped = LinkedHashMap<String, MutableList<SubsonicArtistId3>>()
        for (artist in artists) {
            val sortKey = artist.sortName.ifBlank { artist.name }.trim()
            val first = sortKey.firstOrNull()?.uppercaseChar()
            val bucket = if (first != null && first in 'A'..'Z') first.toString() else "#"
            grouped.getOrPut(bucket) { mutableListOf() }.add(artist.toSubsonic())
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

    suspend fun getAlbumList2(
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

        val filter = when (type) {
            SubsonicAlbumListType.RANDOM -> AlbumQueryFilter(
                libraryId = libraryId,
                sort = "random",
                limit = safeSize,
                offset = safeOffset,
            )
            SubsonicAlbumListType.NEWEST -> AlbumQueryFilter(
                libraryId = libraryId,
                sort = "recent",
                descending = true,
                limit = safeSize,
                offset = safeOffset,
            )
            SubsonicAlbumListType.ALPHABETICAL_BY_NAME -> AlbumQueryFilter(
                libraryId = libraryId,
                sort = "title",
                descending = false,
                limit = safeSize,
                offset = safeOffset,
            )
            SubsonicAlbumListType.ALPHABETICAL_BY_ARTIST -> AlbumQueryFilter(
                libraryId = libraryId,
                sort = "artist",
                descending = false,
                limit = safeSize,
                offset = safeOffset,
            )
            SubsonicAlbumListType.BY_YEAR -> {
                if (fromYear == null || toYear == null) {
                    throw SubsonicApiException(10, "Parameters 'fromYear' and 'toYear' are required for type=byYear")
                }
                AlbumQueryFilter(
                    libraryId = libraryId,
                    fromYear = minOf(fromYear, toYear),
                    toYear = maxOf(fromYear, toYear),
                    sort = "year",
                    descending = fromYear > toYear,
                    limit = safeSize,
                    offset = safeOffset,
                )
            }
            SubsonicAlbumListType.BY_GENRE -> {
                val trimmedGenre = genre?.trim()?.takeIf { it.isNotEmpty() }
                    ?: throw SubsonicApiException(10, "Parameter 'genre' is required for type=byGenre")
                AlbumQueryFilter(
                    libraryId = libraryId,
                    genreName = trimmedGenre,
                    sort = "title",
                    descending = false,
                    limit = safeSize,
                    offset = safeOffset,
                )
            }
            SubsonicAlbumListType.FREQUENT,
            SubsonicAlbumListType.RECENT,
            SubsonicAlbumListType.HIGHEST,
            SubsonicAlbumListType.STARRED,
            -> return emptyList()
        }

        val albums = catalogRepository.queryAlbums(filter).items
        return hydrateAlbums(albums)
    }

    suspend fun getAlbum(albumId: String): SubsonicAlbumId3 {
        val album = catalogRepository.getAlbumById(albumId)
            ?: throw SubsonicApiException(70, "Album not found")
        val albumArtists = catalogRepository.getAlbumArtists(albumId)
        val albumGenres = catalogRepository.getAlbumGenres(albumId)
        val tracks = catalogRepository.listTracks(albumId = albumId, includeMissing = false, limit = 500)
        val trackIds = tracks.map { it.id }
        val creditsByTrack = catalogRepository.getCreditsByTrackIds(trackIds)
        val genresByTrack = catalogRepository.getGenresByTrackIds(trackIds)

        val fallbackAlbumArtistRefs = albumArtists.map { SubsonicArtistRef(it.artistId, it.name) }
        val songs = tracks.map { track ->
            track.toSubsonic(
                album = album,
                credits = creditsByTrack[track.id].orEmpty(),
                genres = genresByTrack[track.id].orEmpty(),
                fallbackAlbumArtists = fallbackAlbumArtistRefs,
            )
        }
        return album.toSubsonic(albumArtists, albumGenres, songs)
    }

    suspend fun search3(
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
                    ArtistQueryFilter(
                        libraryId = libraryId,
                        limit = safeArtistCount,
                        offset = safeArtistOffset.toLong(),
                    ),
                ).items
            } else {
                emptyList()
            }
            albums = if (safeAlbumCount > 0) {
                catalogRepository.queryAlbums(
                    AlbumQueryFilter(
                        libraryId = libraryId,
                        limit = safeAlbumCount,
                        offset = safeAlbumOffset.toLong(),
                    ),
                ).items
            } else {
                emptyList()
            }
            tracks = if (safeSongCount > 0) {
                catalogRepository.queryTracks(
                    TrackQueryFilter(
                        libraryId = libraryId,
                        limit = safeSongCount,
                        offset = safeSongOffset.toLong(),
                    ),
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
            val allowedAlbumIds = if (libraryId != null && safeAlbumCount > 0) {
                catalogRepository.queryAlbums(AlbumQueryFilter(libraryId = libraryId, limit = 500)).items.map { it.id }.toSet()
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
                val searchLimit = if (allowedAlbumIds != null) 1000 else (safeAlbumOffset + safeAlbumCount).coerceIn(1, 1000)
                val ids = searchIndex.search(normalizedQuery, SearchEntityType.ALBUM, searchLimit)
                    .map { it.entityId }
                    .distinct()
                    .let { list -> if (allowedAlbumIds != null) list.filter { it in allowedAlbumIds } else list }
                    .drop(safeAlbumOffset)
                    .take(safeAlbumCount)
                catalogRepository.getAlbumsByIds(ids)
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

        val subsonicArtists = artists.map { it.toSubsonic() }
        val subsonicAlbums = hydrateAlbums(albums)
        val subsonicSongs = hydrateTracks(tracks)

        return SubsonicSearchResult3(
            artists = subsonicArtists,
            albums = subsonicAlbums,
            songs = subsonicSongs,
        )
    }

    suspend fun resolveCoverArt(id: String, size: Int?): ResolvedCoverArt {
        val resolved = try {
            libraryService.resolveArtwork(id)
        } catch (_: NotFoundApiException) {
            val fallbackArtworkId = catalogRepository.getAlbumById(id)?.artworkId
                ?: catalogRepository.getTrackById(id)?.artworkId
                ?: catalogRepository.getArtistById(id)?.artworkId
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

    private suspend fun hydrateAlbums(albums: List<AlbumRecord>): List<SubsonicAlbumId3> {
        if (albums.isEmpty()) return emptyList()
        val albumIds = albums.map { it.id }
        val artistsByAlbum = catalogRepository.getArtistsByAlbumIds(albumIds)
        val genresByAlbum = catalogRepository.getGenresByAlbumIds(albumIds)
        return albums.map { album ->
            album.toSubsonic(
                albumArtists = artistsByAlbum[album.id].orEmpty(),
                genres = genresByAlbum[album.id].orEmpty(),
                songs = null,
            )
        }
    }

    private suspend fun hydrateTracks(tracks: List<TrackRecord>): List<SubsonicChild> {
        if (tracks.isEmpty()) return emptyList()
        val trackIds = tracks.map { it.id }
        val albumIds = tracks.mapNotNull { it.albumId }.distinct()
        val albumsById = catalogRepository.getAlbumsByIds(albumIds).associateBy { it.id }
        val creditsByTrack = catalogRepository.getCreditsByTrackIds(trackIds)
        val genresByTrack = catalogRepository.getGenresByTrackIds(trackIds)
        val albumArtistsByAlbum = catalogRepository.getArtistsByAlbumIds(albumIds)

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
            )
        }
    }

    private fun ArtistRecord.toSubsonic(): SubsonicArtistId3 = SubsonicArtistId3(
        id = id,
        name = name,
        coverArt = artworkId,
        albumCount = albumCount,
        musicBrainzId = musicbrainzId,
        sortName = sortName.takeIf { it.isNotBlank() },
    )

    private fun AlbumRecord.toSubsonic(
        albumArtists: List<AlbumArtistCredit>,
        genres: List<GenreRecord>,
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
    }
}
