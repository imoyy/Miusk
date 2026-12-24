package com.youmy.library.scanner

import com.youmy.config.LibraryConfig
import com.youmy.library.ArtistSplitConfig
import com.youmy.library.ArtworkSourceType
import com.youmy.library.ArtworkStore
import com.youmy.library.LibraryCatalogRepository
import com.youmy.library.LibraryRepository
import com.youmy.library.LibrarySettingsRepository
import com.youmy.library.LibrarySourceType
import com.youmy.library.LyricsSourceType
import com.youmy.library.MetadataSource
import com.youmy.library.MusicLibrary
import com.youmy.library.NormalizedCreditInput
import com.youmy.library.NormalizedLyricsInput
import com.youmy.library.NormalizedTrackInput
import com.youmy.library.ScanIssueInput
import com.youmy.library.ScanIssueSeverity
import com.youmy.library.ScanJobRecord
import com.youmy.library.ScanJobRepository
import com.youmy.library.ScanPhase
import com.youmy.library.ScanProgressEvent
import com.youmy.library.ScanStatus
import com.youmy.library.ScanType
import com.youmy.library.WritebackStatus
import com.youmy.tagger.AudioMetadataReader
import com.youmy.tagger.CreditRole
import com.youmy.tagger.MiuskTagger
import com.youmy.tagger.PictureType
import com.youmy.tagger.ReadOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.slf4j.LoggerFactory
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.nio.charset.Charset
import java.nio.charset.CodingErrorAction
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

class LibraryScannerEngine(
    private val libraryConfig: LibraryConfig,
    private val libraryRepository: LibraryRepository,
    private val settingsRepository: LibrarySettingsRepository,
    private val catalogRepository: LibraryCatalogRepository,
    private val scanJobRepository: ScanJobRepository,
    private val artworkStore: ArtworkStore,
    private val fileLockManager: AudioFileLockManager,
    private val eventBus: ScanEventBus,
    private val tagger: AudioMetadataReader = MiuskTagger,
    private val sourceScanners: Map<LibrarySourceType, LibrarySourceScanner> = mapOf(
        LibrarySourceType.LOCAL_FS to LocalFsLibraryScanner(),
    ),
) : AutoCloseable {
    private val logger = LoggerFactory.getLogger(LibraryScannerEngine::class.java)
    private val supervisor = SupervisorJob()
    private val scope = CoroutineScope(supervisor + Dispatchers.IO)
    private val launchMutex = Mutex()
    private val activeJobs = ConcurrentHashMap<String, Job>()

    suspend fun triggerScan(
        libraryId: String,
        scanType: ScanType = ScanType.INCREMENTAL,
        triggerByUserId: String? = null,
        targetSubPath: String? = null,
    ): ScanJobRecord = launchMutex.withLock {
        check(supervisor.isActive) { "Scanner is shutting down" }
        require((scanType == ScanType.TARGET_PATH) == !targetSubPath.isNullOrBlank())
        if (isScanning(libraryId)) {
            throw IllegalStateException("A scan is already running for library $libraryId")
        }

        val library = libraryRepository.findById(libraryId)
            ?: throw IllegalArgumentException("Library not found: $libraryId")
        // Once queued, the scan belongs to the service even if the HTTP request disconnects.
        withContext(NonCancellable) {
            val record = scanJobRepository.createJob(libraryId, scanType, triggerByUserId)
            // Enter the cancellation handler before exposing the job for cancellation.
            val job = scope.launch(start = CoroutineStart.UNDISPATCHED) {
                runScan(record, library, scanType, targetSubPath)
            }
            activeJobs[libraryId] = job
            job.invokeOnCompletion { activeJobs.remove(libraryId, job) }
            record
        }
    }

    suspend fun cancelScan(libraryId: String): Boolean {
        val job = launchMutex.withLock { activeJobs[libraryId] } ?: return false
        job.cancelAndJoin()
        return true
    }

    fun isScanning(libraryId: String): Boolean =
        activeJobs[libraryId]?.isCompleted == false

    override fun close() {
        runBlocking {
            launchMutex.withLock { supervisor.cancelAndJoin() }
        }
    }

    private suspend fun runScan(
        jobRecord: ScanJobRecord,
        library: MusicLibrary,
        scanType: ScanType,
        targetSubPath: String?,
    ) {
        val startTime = System.currentTimeMillis()
        val jobId = jobRecord.id
        val libraryId = library.id
        val addedCount = AtomicInteger(0)
        val updatedCount = AtomicInteger(0)
        val unchangedCount = AtomicInteger(0)
        val missingCount = AtomicInteger(0)
        val errorCount = AtomicInteger(0)
        val scannedFiles = AtomicInteger(0)
        val totalFiles = AtomicInteger(0)

        fun emit(phase: ScanPhase, status: ScanStatus, currentPath: String? = null, message: String? = null) {
            eventBus.publish(
                ScanProgressEvent(
                    jobId = jobId,
                    libraryId = libraryId,
                    phase = phase,
                    status = status,
                    totalFiles = totalFiles.get(),
                    scannedFiles = scannedFiles.get(),
                    addedCount = addedCount.get(),
                    updatedCount = updatedCount.get(),
                    unchangedCount = unchangedCount.get(),
                    missingCount = missingCount.get(),
                    errorCount = errorCount.get(),
                    currentPath = currentPath,
                    message = message,
                ),
            )
        }

        var emittedTerminal = false
        try {
            val scanner = sourceScanners[library.sourceType]
                ?: throw IllegalStateException("No source scanner registered for ${library.sourceType}")
            val splitConfig = settingsRepository.getArtistSplitConfig()

            scanJobRepository.updateProgress(
                jobId = jobId,
                status = ScanStatus.RUNNING,
                totalFiles = 0,
                scannedFiles = 0,
                addedCount = 0,
                updatedCount = 0,
                unchangedCount = 0,
                missingCount = 0,
                errorCount = 0,
                startedAt = startTime,
            )
            emit(ScanPhase.DISCOVERING, ScanStatus.RUNNING)

            // Stage 1: Snapshot existing tracks + discover files on source.
            val snapshots = catalogRepository.loadTrackSnapshots(libraryId)
            val discovery = scanner.discover(library, tagger.supportedExtensions, targetSubPath)

            val pendingIssues = mutableListOf<ScanIssueInput>()
            discovery.issues.forEach { issue ->
                pendingIssues += ScanIssueInput(
                    scanJobId = jobId,
                    libraryId = libraryId,
                    relativePath = issue.relativePath,
                    severity = issue.severity,
                    code = issue.code,
                    message = issue.message,
                )
            }
            if (pendingIssues.isNotEmpty()) {
                scanJobRepository.insertIssues(pendingIssues)
                pendingIssues.clear()
            }

            if (!discovery.rootAccessible) {
                val now = System.currentTimeMillis()
                scanJobRepository.updateProgress(
                    jobId = jobId,
                    status = ScanStatus.FAILED,
                    totalFiles = 0,
                    scannedFiles = 0,
                    addedCount = 0,
                    updatedCount = 0,
                    unchangedCount = 0,
                    missingCount = 0,
                    errorCount = 1,
                    finishedAt = now,
                    errorMessage = "Library root directory is inaccessible",
                )
                emit(ScanPhase.FAILED, ScanStatus.FAILED, message = "Library root directory is inaccessible")
                return
            }

            totalFiles.set(discovery.files.size)
            emit(ScanPhase.DIFFING, ScanStatus.RUNNING)

            // Stage 2: Incremental diff.
            val seenPaths = HashSet<String>(discovery.files.size * 2)
            val toParse = mutableListOf<Pair<DiscoveredFile, String?>>() // (file, existingTrackId?)
            val clearMissingIds = mutableListOf<String>()

            for (file in discovery.files) {
                currentCoroutineContext().ensureActive()
                seenPaths += file.relativePath
                val snap = snapshots[file.relativePath]
                if (scanType != ScanType.FULL &&
                    snap != null &&
                    snap.fileSize == file.size &&
                    snap.fileMtimeMs == file.mtimeMs &&
                    snap.sidecarStamp == file.sidecarStamp
                ) {
                    unchangedCount.incrementAndGet()
                    scannedFiles.incrementAndGet()
                    if (snap.missingSince != null) {
                        clearMissingIds += snap.id
                    }
                } else {
                    toParse += file to snap?.id
                }
            }

            if (clearMissingIds.isNotEmpty()) {
                catalogRepository.clearMissingFlag(clearMissingIds)
            }

            // Stage 2b: Detect moved/renamed files via quick hash (only for full/incremental non-empty scans).
            // An incomplete traversal cannot establish that unseen files disappeared.
            val vanishedSnapshots = if (targetSubPath == null && discovery.issues.isEmpty()) {
                snapshots.values.filter { it.relativePath !in seenPaths }
            } else {
                emptyList()
            }
            val vanishedByHash = vanishedSnapshots
                .filter { !it.fileQuickHash.isNullOrBlank() }
                .groupBy { it.fileQuickHash!! }
            val matchedVanishedIds = mutableSetOf<String>()
            val filteredToParse =
                mutableListOf<Pair<DiscoveredFile, Pair<String?, String?>>>() // file -> (existingId, quickHash)

            for ((file, existingId) in toParse) {
                currentCoroutineContext().ensureActive()
                if (existingId == null && vanishedByHash.isNotEmpty()) {
                    val quickHash = computeQuickHashSafe(file.absolutePath, file.size)
                    val candidates = quickHash?.let { vanishedByHash[it] }
                    val uniqueMatch = if (candidates?.size == 1 && candidates[0].id !in matchedVanishedIds) {
                        candidates[0]
                    } else {
                        null
                    }
                    if (uniqueMatch != null) {
                        matchedVanishedIds += uniqueMatch.id
                        // Preserve identity but resolve the new directory's cover and lyrics.
                        filteredToParse += file to (uniqueMatch.id to quickHash)
                        continue
                    }
                    filteredToParse += file to (null to quickHash)
                } else {
                    filteredToParse += file to (existingId to null)
                }
            }

            // Stage 3 & 4: Bounded worker pool parses metadata and feeds micro-batch writer.
            emit(ScanPhase.PARSING, ScanStatus.RUNNING)
            val sidecarCoverIdCache = ConcurrentHashMap<Path, String>()
            val workChannel =
                Channel<Pair<DiscoveredFile, Pair<String?, String?>>>(capacity = libraryConfig.scanConcurrency * 4)
            val resultChannel = Channel<WorkerOutcome>(capacity = libraryConfig.scanBatchSize * 2)

            coroutineScope {
                val producer = launch {
                    for (item in filteredToParse) {
                        workChannel.send(item)
                    }
                    workChannel.close()
                }

                val workers = List(libraryConfig.scanConcurrency) {
                    launch(Dispatchers.IO) {
                        for ((file, idAndHash) in workChannel) {
                            val (existingId, precomputedHash) = idAndHash
                            val outcome = parseSingleFile(
                                jobId = jobId,
                                library = library,
                                file = file,
                                existingTrackId = existingId,
                                precomputedHash = precomputedHash,
                                splitConfig = splitConfig,
                                sidecarCoverIdCache = sidecarCoverIdCache,
                            )
                            resultChannel.send(outcome)
                        }
                    }
                }

                val writer = launch {
                    val trackBatch = mutableListOf<NormalizedTrackInput>()
                    val issueBatch = mutableListOf<ScanIssueInput>()

                    suspend fun flush() {
                        if (trackBatch.isNotEmpty()) {
                            val res = catalogRepository.upsertTrackBatch(libraryId, trackBatch)
                            addedCount.addAndGet(res.addedTrackIds.size)
                            updatedCount.addAndGet(res.updatedTrackIds.size)
                            trackBatch.clear()
                        }
                        if (issueBatch.isNotEmpty()) {
                            scanJobRepository.insertIssues(issueBatch)
                            issueBatch.clear()
                        }
                    }

                    for (outcome in resultChannel) {
                        val scanned = scannedFiles.incrementAndGet()
                        when (outcome) {
                            is WorkerOutcome.Success -> {
                                trackBatch += outcome.track
                                issueBatch += outcome.warnings
                            }

                            is WorkerOutcome.Failure -> {
                                errorCount.incrementAndGet()
                                issueBatch += outcome.issue
                            }
                        }

                        if (trackBatch.size >= libraryConfig.scanBatchSize || issueBatch.size >= libraryConfig.scanBatchSize) {
                            flush()
                            emit(ScanPhase.PARSING, ScanStatus.RUNNING, currentPath = outcome.relativePath)
                        } else if (scanned % 25 == 0) {
                            emit(ScanPhase.PARSING, ScanStatus.RUNNING, currentPath = outcome.relativePath)
                        }
                    }
                    flush()
                }

                producer.join()
                workers.forEach { it.join() }
                resultChannel.close()
                writer.join()
            }

            // Stage 5: Post-scan missing guard, grace purge, aggregate stats & finalize.
            emit(ScanPhase.FINALIZING, ScanStatus.RUNNING)
            val now = System.currentTimeMillis()
            if (scanType != ScanType.TARGET_PATH && vanishedSnapshots.isNotEmpty()) {
                val stillVanishedIds = vanishedSnapshots
                    .filter { it.id !in matchedVanishedIds }
                    .map { it.id }

                val looksUnmounted = discovery.files.isEmpty() && snapshots.isNotEmpty()
                if (looksUnmounted) {
                    scanJobRepository.insertIssues(
                        listOf(
                            ScanIssueInput(
                                scanJobId = jobId,
                                libraryId = libraryId,
                                relativePath = "",
                                severity = ScanIssueSeverity.WARN,
                                code = "MISSING_GUARD_TRIGGERED",
                                message = "Library returned 0 files while ${snapshots.size} tracks exist; skipping missing-file cleanup",
                            ),
                        ),
                    )
                } else if (stillVanishedIds.isNotEmpty()) {
                    catalogRepository.markTracksMissing(stillVanishedIds, now)
                    missingCount.set(stillVanishedIds.size)
                    val graceMs = libraryConfig.missingGraceHours.toLong() * 3_600_000L
                    catalogRepository.purgeExpiredMissingTracks(libraryId, now - graceMs)
                }
            }

            catalogRepository.refreshAggregates()
            libraryRepository.updateLastScannedAt(libraryId, now)

            scanJobRepository.updateProgress(
                jobId = jobId,
                status = ScanStatus.COMPLETED,
                totalFiles = totalFiles.get(),
                scannedFiles = scannedFiles.get(),
                addedCount = addedCount.get(),
                updatedCount = updatedCount.get(),
                unchangedCount = unchangedCount.get(),
                missingCount = missingCount.get(),
                errorCount = errorCount.get(),
                finishedAt = now,
            )
            emit(ScanPhase.COMPLETED, ScanStatus.COMPLETED)
            emittedTerminal = true
            logger.info(
                "Library scan completed (library={}, added={}, updated={}, unchanged={}, missing={}, errors={})",
                libraryId,
                addedCount.get(),
                updatedCount.get(),
                unchangedCount.get(),
                missingCount.get(),
                errorCount.get(),
            )
        } catch (_: CancellationException) {
            withContext(NonCancellable) {
                val now = System.currentTimeMillis()
                runCatching {
                    scanJobRepository.updateProgress(
                        jobId = jobId,
                        status = ScanStatus.CANCELLED,
                        totalFiles = totalFiles.get(),
                        scannedFiles = scannedFiles.get(),
                        addedCount = addedCount.get(),
                        updatedCount = updatedCount.get(),
                        unchangedCount = unchangedCount.get(),
                        missingCount = missingCount.get(),
                        errorCount = errorCount.get(),
                        finishedAt = now,
                        errorMessage = "Scan cancelled",
                    )
                }.onFailure { err ->
                    logger.warn("Failed to persist CANCELLED status for scan job {}", jobId, err)
                }
                emit(ScanPhase.CANCELLED, ScanStatus.CANCELLED)
                emittedTerminal = true
            }
        } catch (ex: Exception) {
            logger.error("Library scan failed for library {}", libraryId, ex)
            val now = System.currentTimeMillis()
            runCatching {
                scanJobRepository.updateProgress(
                    jobId = jobId,
                    status = ScanStatus.FAILED,
                    totalFiles = totalFiles.get(),
                    scannedFiles = scannedFiles.get(),
                    addedCount = addedCount.get(),
                    updatedCount = updatedCount.get(),
                    unchangedCount = unchangedCount.get(),
                    missingCount = missingCount.get(),
                    errorCount = errorCount.incrementAndGet(),
                    finishedAt = now,
                    errorMessage = ex.message ?: ex::class.simpleName,
                )
            }.onFailure { err ->
                logger.warn("Failed to persist FAILED status for scan job {}", jobId, err)
            }
            emit(ScanPhase.FAILED, ScanStatus.FAILED, message = ex.message)
            emittedTerminal = true
        } finally {
            if (!emittedTerminal) {
                eventBus.clearActive(libraryId)
            }
        }
    }

    private sealed class WorkerOutcome {
        abstract val relativePath: String

        data class Success(
            override val relativePath: String,
            val track: NormalizedTrackInput,
            val warnings: List<ScanIssueInput>,
        ) : WorkerOutcome()

        data class Failure(
            override val relativePath: String,
            val issue: ScanIssueInput,
        ) : WorkerOutcome()
    }

    private suspend fun parseSingleFile(
        jobId: String,
        library: MusicLibrary,
        file: DiscoveredFile,
        existingTrackId: String?,
        precomputedHash: String?,
        splitConfig: ArtistSplitConfig,
        sidecarCoverIdCache: ConcurrentHashMap<Path, String>,
    ): WorkerOutcome {
        return try {
            val result = fileLockManager.withReadLock(file.absolutePath) {
                tagger.read(file.absolutePath, ReadOptions())
            }
            val tags = result.tags
            val props = result.properties
            val quickHash = precomputedHash ?: computeQuickHashSafe(file.absolutePath, file.size)

            val warnings = result.warnings.map { w ->
                ScanIssueInput(
                    scanJobId = jobId,
                    libraryId = library.id,
                    relativePath = file.relativePath,
                    severity = ScanIssueSeverity.WARN,
                    code = w.code,
                    message = w.message,
                )
            }

            // Cover art priority: embedded FRONT_COVER -> any embedded picture -> directory sidecar cover.
            val embeddedCover = tags.pictures.firstOrNull { it.pictureType == PictureType.FRONT_COVER }
                ?: tags.pictures.firstOrNull()
            val artworkId = if (embeddedCover != null) {
                artworkStore.store(
                    data = embeddedCover.data,
                    mimeType = embeddedCover.mimeType,
                    width = embeddedCover.width,
                    height = embeddedCover.height,
                    sourceType = ArtworkSourceType.EMBEDDED,
                )
            } else if (file.sidecarCoverPath != null) {
                sidecarCoverIdCache[file.sidecarCoverPath] ?: loadSidecarCover(file.sidecarCoverPath)?.also { id ->
                    sidecarCoverIdCache[file.sidecarCoverPath] = id
                }
            } else {
                null
            }

            // Lyrics: embedded + sidecar .lrc (sidecar LRC marked primary when synced).
            val lyrics = mutableListOf<NormalizedLyricsInput>()
            tags.lyrics.forEach { lyr ->
                lyrics += NormalizedLyricsInput(
                    lang = lyr.language,
                    format = lyr.format.name,
                    isSynced = lyr.isSynced,
                    content = lyr.text,
                    sourceType = LyricsSourceType.EMBEDDED,
                    isPrimary = false,
                )
            }
            if (file.sidecarLyricsPath != null) {
                readSidecarLyrics(file.sidecarLyricsPath)?.let { sidecarText ->
                    val isSynced = sidecarText.contains(Regex("""\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?]"""))
                    lyrics += NormalizedLyricsInput(
                        lang = "und",
                        format = if (isSynced) "LRC" else "PLAIN",
                        isSynced = isSynced,
                        content = sidecarText,
                        sourceType = LyricsSourceType.SIDECAR_LRC,
                        isPrimary = false,
                    )
                }
            }
            val primaryIdx = lyrics.indexOfFirst { it.isSynced }.takeIf { it >= 0 } ?: 0
            val finalLyrics = lyrics.mapIndexed { idx, lyr -> lyr.copy(isPrimary = idx == primaryIdx) }

            val rawArtistDisplay = tags.artists.joinToString(" / ").trim()
            val rawAlbumArtistDisplay = tags.albumArtists.joinToString(" / ").trim().takeIf { it.isNotEmpty() }

            val splitTrackArtists = ArtistNameSplitter.split(tags.artists, splitConfig)
            val splitAlbumArtists = ArtistNameSplitter.split(tags.albumArtists, splitConfig)

            val trackCredits = mutableListOf<NormalizedCreditInput>()
            splitTrackArtists.forEachIndexed { idx, name ->
                trackCredits += NormalizedCreditInput(
                    name = name,
                    normalizedName = ArtistNameSplitter.normalizeKey(name),
                    sortName = ArtistNameSplitter.computeSortName(name),
                    role = CreditRole.ARTIST,
                    position = idx,
                )
            }
            tags.credits
                .filter { it.role != CreditRole.ARTIST && it.role != CreditRole.ALBUM_ARTIST }
                .forEachIndexed { idx, credit ->
                    trackCredits += NormalizedCreditInput(
                        name = credit.name,
                        normalizedName = ArtistNameSplitter.normalizeKey(credit.name),
                        sortName = ArtistNameSplitter.computeSortName(credit.name),
                        role = credit.role,
                        subRole = credit.subRole,
                        position = idx,
                    )
                }

            val albumCredits = splitAlbumArtists.mapIndexed { idx, name ->
                NormalizedCreditInput(
                    name = name,
                    normalizedName = ArtistNameSplitter.normalizeKey(name),
                    sortName = ArtistNameSplitter.computeSortName(name),
                    role = CreditRole.ALBUM_ARTIST,
                    position = idx,
                )
            }

            val fallbackTitle = file.absolutePath.fileName?.toString()?.substringBeforeLast('.') ?: file.relativePath
            val title = tags.title?.takeIf { it.isNotBlank() } ?: fallbackTitle
            val albumTitle = tags.album?.takeIf { it.isNotBlank() }
            val albumGroupKey = albumTitle?.let {
                ArtistNameSplitter.computeAlbumGroupKey(
                    albumTitle = it,
                    albumArtist = rawAlbumArtistDisplay,
                    primaryArtist = splitTrackArtists.firstOrNull() ?: rawArtistDisplay.takeIf { a -> a.isNotBlank() },
                    isCompilation = tags.isCompilation,
                    musicBrainzReleaseId = tags.musicBrainz.releaseId,
                )
            }

            val genres = tags.genres
                .map { it.trim() }
                .filter { it.isNotEmpty() }
                .map { it to ArtistNameSplitter.normalizeKey(it) }
                .distinctBy { it.second }

            val input = NormalizedTrackInput(
                existingTrackId = existingTrackId,
                relativePath = file.relativePath,
                directoryPath = file.directoryPath,
                externalItemId = file.externalItemId,
                fileSize = file.size,
                fileMtimeMs = file.mtimeMs,
                sidecarStamp = file.sidecarStamp,
                fileQuickHash = quickHash,
                title = title,
                sortTitle = tags.sortTitle?.takeIf { it.isNotBlank() } ?: ArtistNameSplitter.computeSortName(title),
                albumTitle = albumTitle,
                albumSortTitle = tags.sortAlbum?.takeIf { it.isNotBlank() }
                    ?: albumTitle?.let { ArtistNameSplitter.computeSortName(it) },
                albumGroupKey = albumGroupKey,
                displayArtist = rawArtistDisplay,
                displayAlbumArtist = rawAlbumArtistDisplay,
                trackArtists = trackCredits,
                albumArtists = albumCredits,
                genres = genres,
                trackNumber = tags.trackNumber,
                trackTotal = tags.trackTotal,
                discNumber = tags.discNumber ?: 1,
                discTotal = tags.discTotal,
                discSubtitle = tags.discSubtitle,
                year = tags.year,
                releaseDate = tags.releaseDate,
                originalYear = tags.originalYear,
                originalDate = tags.originalDate,
                isCompilation = tags.isCompilation,
                bpm = tags.bpm,
                comment = tags.comment,
                grouping = tags.grouping,
                musicbrainzRecordingId = tags.musicBrainz.recordingId,
                musicbrainzTrackId = tags.musicBrainz.trackId,
                musicbrainzReleaseId = tags.musicBrainz.releaseId,
                musicbrainzReleaseGroupId = tags.musicBrainz.releaseGroupId,
                durationMs = props.durationMs,
                bitrateKbps = props.bitrateKbps,
                sampleRate = props.sampleRate,
                bitDepth = props.bitDepth,
                channels = props.channels,
                containerFormat = props.containerFormat.name,
                codec = props.codec.name,
                mimeType = props.mimeType,
                isLossless = props.isLossless,
                rgTrackGain = tags.replayGain.trackGainDb,
                rgTrackPeak = tags.replayGain.trackPeak,
                rgAlbumGain = tags.replayGain.albumGainDb,
                rgAlbumPeak = tags.replayGain.albumPeak,
                artworkId = artworkId,
                hasEmbeddedCover = embeddedCover != null,
                lyrics = finalLyrics,
                metadataSource = MetadataSource.FILE_TAG,
                writebackStatus = if (library.isReadonly) WritebackStatus.READ_ONLY else WritebackStatus.SYNCED,
            )

            WorkerOutcome.Success(file.relativePath, input, warnings)
        } catch (ex: CancellationException) {
            throw ex
        } catch (ex: Exception) {
            WorkerOutcome.Failure(
                relativePath = file.relativePath,
                issue = ScanIssueInput(
                    scanJobId = jobId,
                    libraryId = library.id,
                    relativePath = file.relativePath,
                    severity = ScanIssueSeverity.ERROR,
                    code = "UNREADABLE_FILE",
                    message = ex.message ?: ex::class.simpleName ?: "Failed to read audio metadata",
                ),
            )
        }
    }

    private suspend fun readSidecar(path: Path, limit: Int): ByteArray? = withContext(Dispatchers.IO) {
        if (Files.size(path) !in 1L..limit.toLong()) return@withContext null
        Files.newInputStream(path).use { it.readNBytes(limit + 1) }.takeIf { it.size in 1..limit }
    }

    private suspend fun loadSidecarCover(path: Path): String? {
        val bytes = readSidecar(path, 16 * 1024 * 1024) ?: return null
        val ext = path.fileName.toString().substringAfterLast('.', "").lowercase()
        val mime = when (ext) {
            "jpg", "jpeg" -> "image/jpeg"
            "png" -> "image/png"
            "webp" -> "image/webp"
            else -> "application/octet-stream"
        }
        return artworkStore.store(bytes, mime, sourceType = ArtworkSourceType.SIDECAR)
    }

    private suspend fun readSidecarLyrics(path: Path): String? {
        val bytes = readSidecar(path, 512 * 1024) ?: return null
        // Try strict UTF-8 first, then fall back to GB18030 for legacy Chinese .lrc files.
        val utf8 = try {
            Charsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(bytes))
                .toString()
        } catch (_: Exception) {
            String(bytes, Charset.forName("GB18030"))
        }
        return utf8.removePrefix("\uFEFF").trim().takeIf { it.isNotEmpty() }
    }

    private fun computeQuickHashSafe(path: Path, size: Long): String? = runCatching {
        val sampleSize = 64 * 1024
        val md = MessageDigest.getInstance("SHA-256")
        md.update(size.toString().toByteArray(Charsets.UTF_8))
        FileChannel.open(path, StandardOpenOption.READ).use { ch ->
            val buf = ByteBuffer.allocate(sampleSize)
            val headRead = ch.read(buf, 0L)
            if (headRead > 0) md.update(buf.array(), 0, headRead)
            if (size > sampleSize.toLong()) {
                buf.clear()
                val tailOffset = (size - sampleSize.toLong()).coerceAtLeast(0L)
                val tailRead = ch.read(buf, tailOffset)
                if (tailRead > 0) md.update(buf.array(), 0, tailRead)
            }
        }
        val digest = md.digest()
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) {
            sb.append(Character.forDigit((b.toInt() shr 4) and 0xF, 16))
            sb.append(Character.forDigit(b.toInt() and 0xF, 16))
        }
        sb.toString()
    }.getOrNull()
}
