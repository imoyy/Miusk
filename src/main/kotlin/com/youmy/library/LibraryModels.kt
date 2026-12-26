package com.youmy.library

import com.youmy.tagger.CreditRole
import kotlinx.serialization.Serializable

@Serializable
enum class LibrarySourceType {
    LOCAL_FS,
    PLUGIN_WEBDAV,
    PLUGIN_RSS,
    PLUGIN_REMOTE,
}

@Serializable
enum class MediaType {
    MUSIC,
    PODCAST,
    AUDIOBOOK,
}

@Serializable
enum class StorageType {
    LOCAL,
    REMOTE_CACHED,
    REMOTE_STREAM,
}

@Serializable
enum class MetadataSource {
    FILE_TAG,
    PLUGIN_SCRAPE,
    MANUAL,
}

@Serializable
enum class WritebackStatus {
    LIBRARY_ONLY,
    SYNCED,
    PENDING_WRITE,
    WRITE_FAILED,
    READ_ONLY,
}

@Serializable
enum class ArtworkSourceType {
    EMBEDDED,
    SIDECAR,
    PLUGIN,
    MANUAL,
}

@Serializable
enum class LyricsSourceType {
    EMBEDDED,
    SIDECAR_LRC,
    PLUGIN,
    MANUAL,
}

@Serializable
enum class ExternalEntityType {
    TRACK,
    ALBUM,
    ARTIST,
}

@Serializable
enum class ScanType {
    INCREMENTAL,
    FULL,
    TARGET_PATH,
}

@Serializable
enum class ScanStatus {
    QUEUED,
    RUNNING,
    COMPLETED,
    FAILED,
    CANCELLED,
}

@Serializable
enum class ScanIssueSeverity {
    WARN,
    ERROR,
}

@Serializable
enum class ScanPhase {
    DISCOVERING,
    DIFFING,
    PARSING,
    FINALIZING,
    COMPLETED,
    FAILED,
    CANCELLED,
}

@Serializable
data class ArtistSplitConfig(
    val enabled: Boolean = true,
    val separators: List<String> = listOf(";", "；", " / ", "／", "、", " feat. ", " ft. ", " featuring "),
    val whitelist: List<String> = listOf(
        "AC/DC",
        "Simon & Garfunkel",
        "Earth, Wind & Fire",
        "Tyler, The Creator",
        "Guns N' Roses",
        "B'z",
        "24/7",
    ),
    val splitBracketedFeatures: Boolean = true,
)

data class MusicLibrary(
    val id: String,
    val name: String,
    val sourceType: LibrarySourceType,
    val pluginId: String?,
    val rootUri: String,
    val configJson: String?,
    val isReadonly: Boolean,
    val isEnabled: Boolean,
    val lastScannedAt: Long?,
    val createdAt: Long,
    val updatedAt: Long,
)

data class ArtistRecord(
    val id: String,
    val name: String,
    val normalizedName: String,
    val sortName: String,
    val artworkId: String?,
    val biography: String?,
    val musicbrainzId: String?,
    val albumCount: Int,
    val trackCount: Int,
    val createdAt: Long,
    val updatedAt: Long,
)

data class AlbumRecord(
    val id: String,
    val title: String,
    val sortTitle: String,
    val groupKey: String,
    val displayArtist: String,
    val primaryArtistId: String?,
    val year: Int?,
    val releaseDate: String?,
    val originalYear: Int?,
    val originalDate: String?,
    val isCompilation: Boolean,
    val discTotal: Int,
    val trackCount: Int,
    val totalDurationMs: Long,
    val artworkId: String?,
    val musicbrainzReleaseId: String?,
    val musicbrainzReleaseGroupId: String?,
    val createdAt: Long,
    val updatedAt: Long,
)

data class TrackRecord(
    val id: String,
    val libraryId: String,
    val relativePath: String,
    val directoryPath: String,
    val mediaType: MediaType,
    val storageType: StorageType,
    val externalItemId: String?,
    val fileSize: Long,
    val fileMtimeMs: Long,
    val fileQuickHash: String?,
    val missingSince: Long?,
    val title: String,
    val sortTitle: String,
    val albumId: String?,
    val displayArtist: String,
    val displayAlbumArtist: String?,
    val trackNumber: Int?,
    val trackTotal: Int?,
    val discNumber: Int,
    val discTotal: Int?,
    val discSubtitle: String?,
    val year: Int?,
    val releaseDate: String?,
    val originalYear: Int?,
    val bpm: Int?,
    val comment: String?,
    val grouping: String?,
    val musicbrainzRecordingId: String?,
    val musicbrainzTrackId: String?,
    val durationMs: Long,
    val bitrateKbps: Int,
    val sampleRate: Int?,
    val bitDepth: Int?,
    val channels: Int?,
    val containerFormat: String,
    val codec: String,
    val mimeType: String,
    val isLossless: Boolean,
    val rgTrackGain: Double?,
    val rgTrackPeak: Double?,
    val rgAlbumGain: Double?,
    val rgAlbumPeak: Double?,
    val artworkId: String?,
    val hasEmbeddedCover: Boolean,
    val hasLyrics: Boolean,
    val metadataSource: MetadataSource,
    val writebackStatus: WritebackStatus,
    val lastWrittenAt: Long?,
    val createdAt: Long,
    val updatedAt: Long,
)

data class GenreRecord(
    val id: String,
    val name: String,
    val normalizedName: String,
    val trackCount: Int,
    val albumCount: Int,
)

data class ArtworkRecord(
    val id: String,
    val contentHash: String,
    val mimeType: String,
    val width: Int?,
    val height: Int?,
    val fileSize: Long,
    val storagePath: String,
    val sourceType: ArtworkSourceType,
    val createdAt: Long,
)

data class LyricsRecord(
    val id: String,
    val trackId: String,
    val lang: String,
    val format: String,
    val isSynced: Boolean,
    val content: String,
    val sourceType: LyricsSourceType,
    val providerId: String?,
    val isPrimary: Boolean,
    val updatedAt: Long,
)

data class TrackSnapshot(
    val id: String,
    val relativePath: String,
    val fileSize: Long,
    val fileMtimeMs: Long,
    val sidecarStamp: String?,
    val fileQuickHash: String?,
    val missingSince: Long?,
)

data class ScanJobRecord(
    val id: String,
    val libraryId: String?,
    val scanType: ScanType,
    val status: ScanStatus,
    val triggerByUserId: String?,
    val totalFiles: Int,
    val scannedFiles: Int,
    val addedCount: Int,
    val updatedCount: Int,
    val unchangedCount: Int,
    val missingCount: Int,
    val errorCount: Int,
    val startedAt: Long?,
    val finishedAt: Long?,
    val errorMessage: String?,
)

data class ScanIssueInput(
    val scanJobId: String,
    val libraryId: String,
    val relativePath: String,
    val severity: ScanIssueSeverity,
    val code: String,
    val message: String,
    val createdAt: Long = System.currentTimeMillis(),
)

data class ScanIssueRecord(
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
data class ScanProgressEvent(
    val jobId: String,
    val libraryId: String,
    val phase: ScanPhase,
    val status: ScanStatus,
    val totalFiles: Int,
    val scannedFiles: Int,
    val addedCount: Int,
    val updatedCount: Int,
    val unchangedCount: Int,
    val missingCount: Int,
    val errorCount: Int,
    val currentPath: String? = null,
    val message: String? = null,
    val timestampMs: Long = System.currentTimeMillis(),
)

data class NormalizedCreditInput(
    val name: String,
    val normalizedName: String,
    val sortName: String,
    val role: CreditRole,
    val subRole: String? = null,
    val position: Int,
)

data class NormalizedLyricsInput(
    val lang: String,
    val format: String,
    val isSynced: Boolean,
    val content: String,
    val sourceType: LyricsSourceType,
    val providerId: String? = null,
    val isPrimary: Boolean = false,
)

data class NormalizedTrackInput(
    val existingTrackId: String?,
    val relativePath: String,
    val directoryPath: String,
    val mediaType: MediaType = MediaType.MUSIC,
    val storageType: StorageType = StorageType.LOCAL,
    val externalItemId: String? = null,
    val fileSize: Long,
    val fileMtimeMs: Long,
    val sidecarStamp: String?,
    val fileQuickHash: String?,
    val title: String,
    val sortTitle: String,
    val albumTitle: String?,
    val albumSortTitle: String?,
    val albumGroupKey: String?,
    val displayArtist: String,
    val displayAlbumArtist: String?,
    val trackArtists: List<NormalizedCreditInput>,
    val albumArtists: List<NormalizedCreditInput>,
    val genres: List<Pair<String, String>>, // (displayName, normalizedName)
    val trackNumber: Int?,
    val trackTotal: Int?,
    val discNumber: Int,
    val discTotal: Int?,
    val discSubtitle: String?,
    val year: Int?,
    val releaseDate: String?,
    val originalYear: Int?,
    val originalDate: String?,
    val isCompilation: Boolean,
    val bpm: Int?,
    val comment: String?,
    val grouping: String?,
    val musicbrainzRecordingId: String?,
    val musicbrainzTrackId: String?,
    val musicbrainzReleaseId: String?,
    val musicbrainzReleaseGroupId: String?,
    val durationMs: Long,
    val bitrateKbps: Int,
    val sampleRate: Int?,
    val bitDepth: Int?,
    val channels: Int?,
    val containerFormat: String,
    val codec: String,
    val mimeType: String,
    val isLossless: Boolean,
    val rgTrackGain: Double?,
    val rgTrackPeak: Double?,
    val rgAlbumGain: Double?,
    val rgAlbumPeak: Double?,
    val artworkId: String?,
    val hasEmbeddedCover: Boolean,
    val lyrics: List<NormalizedLyricsInput>,
    val metadataSource: MetadataSource = MetadataSource.FILE_TAG,
    val writebackStatus: WritebackStatus = WritebackStatus.SYNCED,
)

data class UpsertTrackBatchResult(
    val addedTrackIds: List<String>,
    val updatedTrackIds: List<String>,
)

@Serializable
enum class SearchEntityType {
    TRACK,
    ALBUM,
    ARTIST,
}

data class SearchHit(
    val entityType: SearchEntityType,
    val entityId: String,
    val title: String,
    val subtitle: String,
)

data class PageResult<T>(
    val items: List<T>,
    val total: Long,
)

data class TrackArtistCredit(
    val artistId: String,
    val name: String,
    val role: String,
    val subRole: String?,
    val position: Int,
)

data class AlbumArtistCredit(
    val artistId: String,
    val name: String,
    val role: String,
    val position: Int,
)

data class LibraryStats(
    val libraryCount: Int,
    val trackCount: Long,
    val albumCount: Long,
    val artistCount: Long,
    val genreCount: Long,
    val totalDurationMs: Long,
    val totalFileSizeBytes: Long,
)

data class TrackQueryFilter(
    val libraryId: String? = null,
    val albumId: String? = null,
    val artistId: String? = null,
    val genreId: String? = null,
    val genreName: String? = null,
    val fromYear: Int? = null,
    val toYear: Int? = null,
    val query: String? = null,
    val includeMissing: Boolean = false,
    val sort: String = "title",
    val descending: Boolean = false,
    val limit: Int = 50,
    val offset: Long = 0L,
)

data class AlbumQueryFilter(
    val libraryId: String? = null,
    val artistId: String? = null,
    val genreId: String? = null,
    val genreName: String? = null,
    val year: Int? = null,
    val fromYear: Int? = null,
    val toYear: Int? = null,
    val sort: String = "title",
    val descending: Boolean = false,
    val limit: Int = 50,
    val offset: Long = 0L,
)

data class ArtistQueryFilter(
    val libraryId: String? = null,
    val sort: String = "name",
    val descending: Boolean = false,
    val limit: Int = 50,
    val offset: Long = 0L,
)
