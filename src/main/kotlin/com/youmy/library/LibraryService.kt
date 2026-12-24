package com.youmy.library

import com.youmy.auth.UserPrincipal
import com.youmy.common.ConflictException
import com.youmy.common.NotFoundApiException
import com.youmy.common.ValidationException
import com.youmy.library.scanner.AudioFileLockManager
import com.youmy.library.scanner.LibraryScannerEngine
import com.youmy.library.scanner.ScanEventBus
import com.youmy.library.scanner.ScanSnapshotState
import com.youmy.library.scanner.SequencedScanEvent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.withContext
import java.io.IOException
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.Path
import java.nio.file.attribute.BasicFileAttributes

data class ResolvedAudioStream(
    val path: Path,
    val fileSize: Long,
    val lastModifiedMs: Long,
    val mimeType: String,
    val fileName: String,
    val etag: String,
)

data class ResolvedArtwork(
    val record: ArtworkRecord,
    val path: Path,
)

class LibraryService(
    private val libraryRepository: LibraryRepository,
    private val settingsRepository: LibrarySettingsRepository,
    private val catalogRepository: LibraryCatalogRepository,
    private val scanJobRepository: ScanJobRepository,
    private val artworkStore: ArtworkStore,
    private val searchIndex: LibrarySearchIndex,
    private val scannerEngine: LibraryScannerEngine,
    private val scanEventBus: ScanEventBus,
    val fileLockManager: AudioFileLockManager,
) {
    val scanEvents: SharedFlow<ScanProgressEvent>
        get() = scanEventBus.events

    val sequencedScanEvents: SharedFlow<SequencedScanEvent>
        get() = scanEventBus.sequencedEvents

    fun activeScanSnapshot(libraryId: String? = null): List<ScanProgressEvent> {
        val all = scanEventBus.activeByLibrary.value.values.toList()
        return if (libraryId != null) all.filter { it.libraryId == libraryId } else all
    }

    fun activeScanSnapshotWithSequence(libraryId: String? = null): ScanSnapshotState =
        scanEventBus.snapshotWithSequence(libraryId)

    suspend fun getStats(): LibraryStatsResponse {
        val stats = catalogRepository.getLibraryStats()
        return LibraryStatsResponse(
            libraryCount = stats.libraryCount,
            trackCount = stats.trackCount,
            albumCount = stats.albumCount,
            artistCount = stats.artistCount,
            genreCount = stats.genreCount,
            totalDurationMs = stats.totalDurationMs,
            totalFileSizeBytes = stats.totalFileSizeBytes,
            activeScanCount = scanEventBus.activeByLibrary.value.size,
        )
    }

    suspend fun listLibraries(): LibraryListResponse {
        val libraries = libraryRepository.listAll()
        val counts = catalogRepository.countTracksByLibrary()
        return LibraryListResponse(
            libraries = libraries.map { lib ->
                lib.toResponse(
                    trackCount = counts[lib.id] ?: 0L,
                    isScanning = scannerEngine.isScanning(lib.id),
                )
            },
        )
    }

    suspend fun createLibrary(request: CreateLibraryRequest): LibraryResponse {
        val name = request.name.trim()
        if (name.isEmpty() || name.length > 128) {
            throw ValidationException("Library name must be between 1 and 128 characters")
        }
        val rawRoot = request.rootUri.trim()
        if (rawRoot.isEmpty() || rawRoot.length > 1024) {
            throw ValidationException("Library root URI is required")
        }
        val normalizedRoot = if (request.sourceType == LibrarySourceType.LOCAL_FS) {
            val normalized = Path.of(rawRoot).toAbsolutePath().normalize().toString()
            if (libraryRepository.existsByLocalRootUri(normalized)) {
                throw ConflictException("A local library with path '$normalized' already exists", "LIBRARY_PATH_CONFLICT")
            }
            normalized
        } else {
            rawRoot
        }

        val created = libraryRepository.create(
            name = name,
            sourceType = request.sourceType,
            rootUri = normalizedRoot,
            isReadonly = request.isReadonly,
            isEnabled = request.isEnabled,
        )
        return created.toResponse(trackCount = 0L, isScanning = false)
    }

    suspend fun updateLibrary(libraryId: String, request: UpdateLibraryRequest): LibraryResponse {
        val existing = libraryRepository.findById(libraryId)
            ?: throw NotFoundApiException("Library not found", "LIBRARY_NOT_FOUND")

        val newName = request.name?.trim()?.also {
            if (it.isEmpty() || it.length > 128) {
                throw ValidationException("Library name must be between 1 and 128 characters")
            }
        }
        val newRoot = request.rootUri?.trim()?.also {
            if (it.isEmpty() || it.length > 1024) {
                throw ValidationException("Library root URI cannot be blank")
            }
        }?.let { raw ->
            if (existing.sourceType == LibrarySourceType.LOCAL_FS) {
                val normalized = Path.of(raw).toAbsolutePath().normalize().toString()
                if (libraryRepository.existsByLocalRootUri(normalized, excludeId = libraryId)) {
                    throw ConflictException("A local library with path '$normalized' already exists", "LIBRARY_PATH_CONFLICT")
                }
                normalized
            } else {
                raw
            }
        }

        val updated = libraryRepository.update(
            id = libraryId,
            name = newName,
            rootUri = newRoot,
            isReadonly = request.isReadonly,
            isEnabled = request.isEnabled,
        ) ?: throw NotFoundApiException("Library not found", "LIBRARY_NOT_FOUND")

        val counts = catalogRepository.countTracksByLibrary()
        return updated.toResponse(
            trackCount = counts[updated.id] ?: 0L,
            isScanning = scannerEngine.isScanning(updated.id),
        )
    }

    suspend fun deleteLibrary(libraryId: String) {
        libraryRepository.findById(libraryId)
            ?: throw NotFoundApiException("Library not found", "LIBRARY_NOT_FOUND")
        if (scannerEngine.isScanning(libraryId)) {
            throw ConflictException("Cannot delete library while a scan is in progress", "SCAN_IN_PROGRESS")
        }
        catalogRepository.deleteLibraryCatalog(libraryId)
        libraryRepository.deleteById(libraryId)
    }

    suspend fun triggerScan(
        libraryId: String,
        request: TriggerScanRequest,
        principal: UserPrincipal,
    ): ScanJobResponse {
        libraryRepository.findById(libraryId)
            ?: throw NotFoundApiException("Library not found", "LIBRARY_NOT_FOUND")
        val target = request.targetSubPath?.trim()?.takeIf { it.isNotEmpty() }
        if (request.scanType == ScanType.TARGET_PATH) {
            if (target == null || Path.of(target).isAbsolute || Path.of(target).normalize().startsWith("..")) {
                throw ValidationException("TARGET_PATH requires a relative path inside the library")
            }
        } else if (target != null) {
            throw ValidationException("targetSubPath is only valid for TARGET_PATH scans")
        }
        return try {
            scannerEngine.triggerScan(
                libraryId = libraryId,
                scanType = request.scanType,
                triggerByUserId = principal.userId,
                targetSubPath = target,
            ).toResponse()
        } catch (ex: IllegalStateException) {
            throw ConflictException(ex.message ?: "Scan already running for this library", "SCAN_ALREADY_RUNNING")
        }
    }

    suspend fun cancelScan(libraryId: String) {
        libraryRepository.findById(libraryId)
            ?: throw NotFoundApiException("Library not found", "LIBRARY_NOT_FOUND")
        if (!scannerEngine.cancelScan(libraryId)) {
            throw ConflictException("No active scan is running for this library", "SCAN_NOT_RUNNING")
        }
    }

    suspend fun listScanJobs(libraryId: String?, limit: Int): ScanJobListResponse {
        val jobs = scanJobRepository.listRecentJobs(libraryId, limit.coerceIn(1, 200))
        return ScanJobListResponse(
            jobs = jobs.map { it.toResponse() },
            activeScans = activeScanSnapshot(libraryId),
        )
    }

    suspend fun getScanJobDetail(jobId: String, includeIssues: Boolean, issuesLimit: Int): ScanJobDetailResponse {
        val job = scanJobRepository.findJobById(jobId)
            ?: throw NotFoundApiException("Scan job not found", "SCAN_JOB_NOT_FOUND")
        val issues = if (includeIssues) {
            scanJobRepository.listIssuesByJob(jobId, issuesLimit.coerceIn(1, 1000)).map { it.toResponse() }
        } else {
            emptyList()
        }
        return ScanJobDetailResponse(job = job.toResponse(), issues = issues)
    }

    suspend fun listScanIssues(jobId: String, limit: Int): ScanIssueListResponse {
        scanJobRepository.findJobById(jobId)
            ?: throw NotFoundApiException("Scan job not found", "SCAN_JOB_NOT_FOUND")
        val issues = scanJobRepository.listIssuesByJob(jobId, limit.coerceIn(1, 1000)).map { it.toResponse() }
        return ScanIssueListResponse(issues = issues)
    }

    suspend fun getArtistSplitConfig(): ArtistSplitConfig =
        settingsRepository.getArtistSplitConfig()

    suspend fun updateArtistSplitConfig(config: ArtistSplitConfig): ArtistSplitConfig =
        settingsRepository.saveArtistSplitConfig(config)

    suspend fun queryTracks(filter: TrackQueryFilter): TrackPageResponse {
        val safeLimit = filter.limit.coerceIn(1, 200)
        val safeOffset = filter.offset.coerceAtLeast(0L)
        val page = catalogRepository.queryTracks(filter.copy(limit = safeLimit, offset = safeOffset))
        return TrackPageResponse(
            items = page.items.map { it.toResponse() },
            total = page.total,
            limit = safeLimit,
            offset = safeOffset,
        )
    }

    suspend fun getTrackDetail(trackId: String): TrackDetailResponse {
        val track = catalogRepository.getTrackById(trackId)
            ?: throw NotFoundApiException("Track not found", "TRACK_NOT_FOUND")
        val album = track.albumId?.let { catalogRepository.getAlbumById(it) }
        val credits = catalogRepository.getTrackCredits(trackId)
        val genres = catalogRepository.getTrackGenres(trackId)
        val lyrics = catalogRepository.getLyricsByTrackId(trackId)
        return TrackDetailResponse(
            track = track.toResponse(),
            album = album?.toResponse(),
            credits = credits.map { it.toResponse() },
            genres = genres.map { it.toResponse() },
            lyrics = lyrics.map { it.toResponse() },
        )
    }

    suspend fun getTrackLyrics(trackId: String): LyricsListResponse {
        catalogRepository.getTrackById(trackId)
            ?: throw NotFoundApiException("Track not found", "TRACK_NOT_FOUND")
        return LyricsListResponse(
            lyrics = catalogRepository.getLyricsByTrackId(trackId).map { it.toResponse() },
        )
    }

    suspend fun queryAlbums(filter: AlbumQueryFilter): AlbumPageResponse {
        val safeLimit = filter.limit.coerceIn(1, 200)
        val safeOffset = filter.offset.coerceAtLeast(0L)
        val page = catalogRepository.queryAlbums(filter.copy(limit = safeLimit, offset = safeOffset))
        return AlbumPageResponse(
            items = page.items.map { it.toResponse() },
            total = page.total,
            limit = safeLimit,
            offset = safeOffset,
        )
    }

    suspend fun getAlbumDetail(albumId: String): AlbumDetailResponse {
        val album = catalogRepository.getAlbumById(albumId)
            ?: throw NotFoundApiException("Album not found", "ALBUM_NOT_FOUND")
        val artists = catalogRepository.getAlbumArtists(albumId)
        val genres = catalogRepository.getAlbumGenres(albumId)
        val tracks = catalogRepository.listTracks(albumId = albumId, limit = 500)
        return AlbumDetailResponse(
            album = album.toResponse(),
            artists = artists.map { it.toResponse() },
            genres = genres.map { it.toResponse() },
            tracks = tracks.map { it.toResponse() },
        )
    }

    suspend fun queryArtists(filter: ArtistQueryFilter): ArtistPageResponse {
        val safeLimit = filter.limit.coerceIn(1, 200)
        val safeOffset = filter.offset.coerceAtLeast(0L)
        val page = catalogRepository.queryArtists(filter.copy(limit = safeLimit, offset = safeOffset))
        return ArtistPageResponse(
            items = page.items.map { it.toResponse() },
            total = page.total,
            limit = safeLimit,
            offset = safeOffset,
        )
    }

    suspend fun getArtistDetail(artistId: String): ArtistDetailResponse {
        val artist = catalogRepository.getArtistById(artistId)
            ?: throw NotFoundApiException("Artist not found", "ARTIST_NOT_FOUND")
        val albums = catalogRepository.listAlbumsByArtist(artistId)
        val tracks = catalogRepository.listTracksByArtist(artistId, limit = 200)
        return ArtistDetailResponse(
            artist = artist.toResponse(),
            albums = albums.map { it.toResponse() },
            tracks = tracks.map { it.toResponse() },
        )
    }

    suspend fun listGenres(): GenreListResponse =
        GenreListResponse(genres = catalogRepository.listGenres().map { it.toResponse() })

    suspend fun rebuildSearchIndex() = searchIndex.rebuild()

    suspend fun search(query: String, entityType: SearchEntityType?, limit: Int): SearchResponse {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) {
            return SearchResponse(query = "", artists = emptyList(), albums = emptyList(), tracks = emptyList())
        }
        val hits = searchIndex.search(trimmed, entityType, limit.coerceIn(1, 100))
        val artistIds = hits.filter { it.entityType == SearchEntityType.ARTIST }.map { it.entityId }.distinct()
        val albumIds = hits.filter { it.entityType == SearchEntityType.ALBUM }.map { it.entityId }.distinct()
        val trackIds = hits.filter { it.entityType == SearchEntityType.TRACK }.map { it.entityId }.distinct()

        return SearchResponse(
            query = trimmed,
            artists = catalogRepository.getArtistsByIds(artistIds).map { it.toResponse() },
            albums = catalogRepository.getAlbumsByIds(albumIds).map { it.toResponse() },
            tracks = catalogRepository.getTracksByIds(trackIds).map { it.toResponse() },
        )
    }

    suspend fun resolveTrackStream(trackId: String): ResolvedAudioStream {
        val track = catalogRepository.getTrackById(trackId)
            ?: throw NotFoundApiException("Track not found", "TRACK_NOT_FOUND")
        if (track.missingSince != null) {
            throw NotFoundApiException("Track audio file is marked missing", "TRACK_FILE_MISSING")
        }
        if (track.storageType != StorageType.LOCAL) {
            throw NotFoundApiException("Remote audio streaming is not yet implemented for this track", "TRACK_FILE_MISSING")
        }
        val library = libraryRepository.findById(track.libraryId)
            ?: throw NotFoundApiException("Library not found", "LIBRARY_NOT_FOUND")
        return withContext(Dispatchers.IO) {
            val realRoot = try {
                Path.of(library.rootUri).toRealPath()
            } catch (_: IOException) {
                throw NotFoundApiException("Audio file not found on disk", "TRACK_FILE_MISSING")
            }
            val candidate = realRoot.resolve(track.relativePath).normalize()
            if (!candidate.startsWith(realRoot) || !Files.isRegularFile(candidate, LinkOption.NOFOLLOW_LINKS)) {
                throw NotFoundApiException("Audio file not found on disk", "TRACK_FILE_MISSING")
            }
            val realFile = try {
                candidate.toRealPath()
            } catch (_: IOException) {
                throw NotFoundApiException("Audio file not found on disk", "TRACK_FILE_MISSING")
            }
            if (!realFile.startsWith(realRoot)) {
                throw NotFoundApiException("Audio file not found on disk", "TRACK_FILE_MISSING")
            }

            val attrs = try {
                fileLockManager.withReadLock(realFile) {
                    Files.readAttributes(realFile, BasicFileAttributes::class.java, LinkOption.NOFOLLOW_LINKS)
                }
            } catch (_: IOException) {
                throw NotFoundApiException("Audio file not found on disk", "TRACK_FILE_MISSING")
            }
            if (!attrs.isRegularFile) {
                throw NotFoundApiException("Audio file not found on disk", "TRACK_FILE_MISSING")
            }

            val fileSize = attrs.size()
            val lastModifiedMs = attrs.lastModifiedTime().toMillis()
            val fileName = realFile.fileName?.toString() ?: "${track.id}.bin"
            val etag = "\"${track.id}-$fileSize-$lastModifiedMs\""
            ResolvedAudioStream(
                path = realFile,
                fileSize = fileSize,
                lastModifiedMs = lastModifiedMs,
                mimeType = track.mimeType,
                fileName = fileName,
                etag = etag,
            )
        }
    }

    suspend fun resolveArtwork(artworkId: String): ResolvedArtwork {
        val record = catalogRepository.getArtworkById(artworkId)
            ?: throw NotFoundApiException("Artwork not found", "ARTWORK_NOT_FOUND")
        val path = withContext(Dispatchers.IO) {
            artworkStore.resolveExistingFile(record.storagePath)
        } ?: throw NotFoundApiException("Artwork file not found on disk", "ARTWORK_NOT_FOUND")
        return ResolvedArtwork(record = record, path = path)
    }
}
