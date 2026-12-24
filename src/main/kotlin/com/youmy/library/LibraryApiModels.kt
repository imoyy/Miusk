package com.youmy.library

import kotlinx.serialization.Serializable

@Serializable
data class CreateLibraryRequest(
    val name: String,
    val sourceType: LibrarySourceType = LibrarySourceType.LOCAL_FS,
    val rootUri: String,
    val isReadonly: Boolean = false,
    val isEnabled: Boolean = true,
)

@Serializable
data class UpdateLibraryRequest(
    val name: String? = null,
    val rootUri: String? = null,
    val isReadonly: Boolean? = null,
    val isEnabled: Boolean? = null,
)

@Serializable
data class LibraryResponse(
    val id: String,
    val name: String,
    val sourceType: LibrarySourceType,
    val pluginId: String? = null,
    val rootUri: String,
    val isReadonly: Boolean,
    val isEnabled: Boolean,
    val trackCount: Long,
    val isScanning: Boolean,
    val lastScannedAt: Long? = null,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class LibraryListResponse(
    val libraries: List<LibraryResponse>,
)

@Serializable
data class TriggerScanRequest(
    val scanType: ScanType = ScanType.INCREMENTAL,
    val targetSubPath: String? = null,
)

@Serializable
data class ScanJobResponse(
    val id: String,
    val libraryId: String? = null,
    val scanType: ScanType,
    val status: ScanStatus,
    val triggerByUserId: String? = null,
    val totalFiles: Int,
    val scannedFiles: Int,
    val addedCount: Int,
    val updatedCount: Int,
    val unchangedCount: Int,
    val missingCount: Int,
    val errorCount: Int,
    val startedAt: Long? = null,
    val finishedAt: Long? = null,
    val errorMessage: String? = null,
)

@Serializable
data class ScanIssueResponse(
    val id: String,
    val scanJobId: String,
    val libraryId: String,
    val relativePath: String,
    val severity: ScanIssueSeverity,
    val code: String,
    val message: String,
    val createdAt: Long,
)

@Serializable
data class ScanJobDetailResponse(
    val job: ScanJobResponse,
    val issues: List<ScanIssueResponse>,
)

@Serializable
data class ScanJobListResponse(
    val jobs: List<ScanJobResponse>,
    val activeScans: List<ScanProgressEvent>,
)

@Serializable
data class ScanIssueListResponse(
    val issues: List<ScanIssueResponse>,
)

@Serializable
data class ScanEventSnapshot(
    val activeScans: List<ScanProgressEvent>,
)

@Serializable
data class LibraryStatsResponse(
    val libraryCount: Int,
    val trackCount: Long,
    val albumCount: Long,
    val artistCount: Long,
    val genreCount: Long,
    val totalDurationMs: Long,
    val totalFileSizeBytes: Long,
    val activeScanCount: Int,
)

@Serializable
data class TrackResponse(
    val id: String,
    val libraryId: String,
    val relativePath: String,
    val directoryPath: String,
    val mediaType: MediaType,
    val storageType: StorageType,
    val fileSize: Long,
    val fileMtimeMs: Long,
    val missingSince: Long? = null,
    val title: String,
    val sortTitle: String,
    val albumId: String? = null,
    val displayArtist: String,
    val displayAlbumArtist: String? = null,
    val trackNumber: Int? = null,
    val trackTotal: Int? = null,
    val discNumber: Int,
    val discTotal: Int? = null,
    val discSubtitle: String? = null,
    val year: Int? = null,
    val releaseDate: String? = null,
    val originalYear: Int? = null,
    val bpm: Int? = null,
    val comment: String? = null,
    val grouping: String? = null,
    val musicbrainzRecordingId: String? = null,
    val musicbrainzTrackId: String? = null,
    val durationMs: Long,
    val bitrateKbps: Int,
    val sampleRate: Int? = null,
    val bitDepth: Int? = null,
    val channels: Int? = null,
    val containerFormat: String,
    val codec: String,
    val mimeType: String,
    val isLossless: Boolean,
    val rgTrackGain: Double? = null,
    val rgTrackPeak: Double? = null,
    val rgAlbumGain: Double? = null,
    val rgAlbumPeak: Double? = null,
    val artworkId: String? = null,
    val artworkUrl: String? = null,
    val streamUrl: String,
    val hasEmbeddedCover: Boolean,
    val hasLyrics: Boolean,
    val metadataSource: MetadataSource,
    val writebackStatus: WritebackStatus,
    val lastWrittenAt: Long? = null,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class TrackArtistCreditResponse(
    val artistId: String,
    val name: String,
    val role: String,
    val subRole: String? = null,
    val position: Int,
)

@Serializable
data class LyricsResponse(
    val id: String,
    val trackId: String,
    val lang: String,
    val format: String,
    val isSynced: Boolean,
    val content: String,
    val sourceType: LyricsSourceType,
    val providerId: String? = null,
    val isPrimary: Boolean,
    val updatedAt: Long,
)

@Serializable
data class LyricsListResponse(
    val lyrics: List<LyricsResponse>,
)

@Serializable
data class GenreResponse(
    val id: String,
    val name: String,
    val trackCount: Int,
    val albumCount: Int,
)

@Serializable
data class GenreListResponse(
    val genres: List<GenreResponse>,
)

@Serializable
data class AlbumResponse(
    val id: String,
    val title: String,
    val sortTitle: String,
    val displayArtist: String,
    val primaryArtistId: String? = null,
    val year: Int? = null,
    val releaseDate: String? = null,
    val originalYear: Int? = null,
    val originalDate: String? = null,
    val isCompilation: Boolean,
    val discTotal: Int,
    val trackCount: Int,
    val totalDurationMs: Long,
    val artworkId: String? = null,
    val artworkUrl: String? = null,
    val musicbrainzReleaseId: String? = null,
    val musicbrainzReleaseGroupId: String? = null,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class ArtistResponse(
    val id: String,
    val name: String,
    val sortName: String,
    val artworkId: String? = null,
    val artworkUrl: String? = null,
    val biography: String? = null,
    val musicbrainzId: String? = null,
    val albumCount: Int,
    val trackCount: Int,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class TrackDetailResponse(
    val track: TrackResponse,
    val album: AlbumResponse? = null,
    val credits: List<TrackArtistCreditResponse>,
    val genres: List<GenreResponse>,
    val lyrics: List<LyricsResponse>,
)

@Serializable
data class AlbumDetailResponse(
    val album: AlbumResponse,
    val artists: List<TrackArtistCreditResponse>,
    val genres: List<GenreResponse>,
    val tracks: List<TrackResponse>,
)

@Serializable
data class ArtistDetailResponse(
    val artist: ArtistResponse,
    val albums: List<AlbumResponse>,
    val tracks: List<TrackResponse>,
)

@Serializable
data class TrackPageResponse(
    val items: List<TrackResponse>,
    val total: Long,
    val limit: Int,
    val offset: Long,
)

@Serializable
data class AlbumPageResponse(
    val items: List<AlbumResponse>,
    val total: Long,
    val limit: Int,
    val offset: Long,
)

@Serializable
data class ArtistPageResponse(
    val items: List<ArtistResponse>,
    val total: Long,
    val limit: Int,
    val offset: Long,
)

@Serializable
data class SearchResponse(
    val query: String,
    val artists: List<ArtistResponse>,
    val albums: List<AlbumResponse>,
    val tracks: List<TrackResponse>,
)

fun MusicLibrary.toResponse(trackCount: Long, isScanning: Boolean): LibraryResponse = LibraryResponse(
    id = id,
    name = name,
    sourceType = sourceType,
    pluginId = pluginId,
    rootUri = rootUri,
    isReadonly = isReadonly,
    isEnabled = isEnabled,
    trackCount = trackCount,
    isScanning = isScanning,
    lastScannedAt = lastScannedAt,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

fun ScanJobRecord.toResponse(): ScanJobResponse = ScanJobResponse(
    id = id,
    libraryId = libraryId,
    scanType = scanType,
    status = status,
    triggerByUserId = triggerByUserId,
    totalFiles = totalFiles,
    scannedFiles = scannedFiles,
    addedCount = addedCount,
    updatedCount = updatedCount,
    unchangedCount = unchangedCount,
    missingCount = missingCount,
    errorCount = errorCount,
    startedAt = startedAt,
    finishedAt = finishedAt,
    errorMessage = errorMessage,
)

fun ScanIssueRecord.toResponse(): ScanIssueResponse = ScanIssueResponse(
    id = id,
    scanJobId = scanJobId,
    libraryId = libraryId,
    relativePath = relativePath,
    severity = severity,
    code = code,
    message = message,
    createdAt = createdAt,
)

fun TrackRecord.toResponse(): TrackResponse = TrackResponse(
    id = id,
    libraryId = libraryId,
    relativePath = relativePath,
    directoryPath = directoryPath,
    mediaType = mediaType,
    storageType = storageType,
    fileSize = fileSize,
    fileMtimeMs = fileMtimeMs,
    missingSince = missingSince,
    title = title,
    sortTitle = sortTitle,
    albumId = albumId,
    displayArtist = displayArtist,
    displayAlbumArtist = displayAlbumArtist,
    trackNumber = trackNumber,
    trackTotal = trackTotal,
    discNumber = discNumber,
    discTotal = discTotal,
    discSubtitle = discSubtitle,
    year = year,
    releaseDate = releaseDate,
    originalYear = originalYear,
    bpm = bpm,
    comment = comment,
    grouping = grouping,
    musicbrainzRecordingId = musicbrainzRecordingId,
    musicbrainzTrackId = musicbrainzTrackId,
    durationMs = durationMs,
    bitrateKbps = bitrateKbps,
    sampleRate = sampleRate,
    bitDepth = bitDepth,
    channels = channels,
    containerFormat = containerFormat,
    codec = codec,
    mimeType = mimeType,
    isLossless = isLossless,
    rgTrackGain = rgTrackGain,
    rgTrackPeak = rgTrackPeak,
    rgAlbumGain = rgAlbumGain,
    rgAlbumPeak = rgAlbumPeak,
    artworkId = artworkId,
    artworkUrl = artworkId?.let { "/api/v1/artworks/$it" },
    streamUrl = "/api/v1/tracks/$id/stream",
    hasEmbeddedCover = hasEmbeddedCover,
    hasLyrics = hasLyrics,
    metadataSource = metadataSource,
    writebackStatus = writebackStatus,
    lastWrittenAt = lastWrittenAt,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

fun TrackArtistCredit.toResponse(): TrackArtistCreditResponse = TrackArtistCreditResponse(
    artistId = artistId,
    name = name,
    role = role,
    subRole = subRole,
    position = position,
)

fun AlbumArtistCredit.toResponse(): TrackArtistCreditResponse = TrackArtistCreditResponse(
    artistId = artistId,
    name = name,
    role = role,
    subRole = null,
    position = position,
)

fun GenreRecord.toResponse(): GenreResponse = GenreResponse(
    id = id,
    name = name,
    trackCount = trackCount,
    albumCount = albumCount,
)

fun LyricsRecord.toResponse(): LyricsResponse = LyricsResponse(
    id = id,
    trackId = trackId,
    lang = lang,
    format = format,
    isSynced = isSynced,
    content = content,
    sourceType = sourceType,
    providerId = providerId,
    isPrimary = isPrimary,
    updatedAt = updatedAt,
)

fun AlbumRecord.toResponse(): AlbumResponse = AlbumResponse(
    id = id,
    title = title,
    sortTitle = sortTitle,
    displayArtist = displayArtist,
    primaryArtistId = primaryArtistId,
    year = year,
    releaseDate = releaseDate,
    originalYear = originalYear,
    originalDate = originalDate,
    isCompilation = isCompilation,
    discTotal = discTotal,
    trackCount = trackCount,
    totalDurationMs = totalDurationMs,
    artworkId = artworkId,
    artworkUrl = artworkId?.let { "/api/v1/artworks/$it" },
    musicbrainzReleaseId = musicbrainzReleaseId,
    musicbrainzReleaseGroupId = musicbrainzReleaseGroupId,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

fun ArtistRecord.toResponse(): ArtistResponse = ArtistResponse(
    id = id,
    name = name,
    sortName = sortName,
    artworkId = artworkId,
    artworkUrl = artworkId?.let { "/api/v1/artworks/$it" },
    biography = biography,
    musicbrainzId = musicbrainzId,
    albumCount = albumCount,
    trackCount = trackCount,
    createdAt = createdAt,
    updatedAt = updatedAt,
)
