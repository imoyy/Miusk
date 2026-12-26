package com.youmy.library

import org.jetbrains.exposed.v1.core.Table

object MusicLibrariesTable : Table("music_libraries") {
    val id = varchar("id", 36)
    val name = varchar("name", 128)
    val sourceType = varchar("source_type", 32).default("LOCAL_FS").index()
    val pluginId = varchar("plugin_id", 128).nullable()
    val rootUri = varchar("root_uri", 1024)
    val configJson = text("config_json").nullable()
    val isReadonly = bool("is_readonly").default(false)
    val isEnabled = bool("is_enabled").default(true)
    val lastScannedAt = long("last_scanned_at").nullable()
    val createdAt = long("created_at")
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)
}

object LibrarySettingsTable : Table("library_settings") {
    val key = varchar("key", 128)
    val valueJson = text("value_json")
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(key)
}

object ArtistsTable : Table("artists") {
    val lockedFields = text("locked_fields").default("[]")
    val customFields = text("custom_fields").default("{}")
    val metadataRevision = long("metadata_revision").default(0L)
    val id = varchar("id", 36)
    val name = varchar("name", 255)
    val normalizedName = varchar("normalized_name", 255).uniqueIndex()
    val sortName = varchar("sort_name", 255)
    val artworkId = varchar("artwork_id", 36).nullable()
    val biography = text("biography").nullable()
    val musicbrainzId = varchar("musicbrainz_id", 64).nullable().index()
    val albumCount = integer("album_count").default(0)
    val trackCount = integer("track_count").default(0)
    val createdAt = long("created_at")
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)
}

object AlbumsTable : Table("albums") {
    val lockedFields = text("locked_fields").default("[]")
    val customFields = text("custom_fields").default("{}")
    val metadataRevision = long("metadata_revision").default(0L)
    val id = varchar("id", 36)
    val title = varchar("title", 512)
    val sortTitle = varchar("sort_title", 512)
    val groupKey = varchar("group_key", 128).uniqueIndex()
    val displayArtist = varchar("display_artist", 512).default("")
    val primaryArtistId = varchar("primary_artist_id", 36).nullable().index()
    val year = integer("year").nullable()
    val releaseDate = varchar("release_date", 32).nullable()
    val originalYear = integer("original_year").nullable()
    val originalDate = varchar("original_date", 32).nullable()
    val isCompilation = bool("is_compilation").default(false)
    val discTotal = integer("disc_total").default(1)
    val trackCount = integer("track_count").default(0)
    val totalDurationMs = long("total_duration_ms").default(0L)
    val artworkId = varchar("artwork_id", 36).nullable()
    val musicbrainzReleaseId = varchar("musicbrainz_release_id", 64).nullable().index()
    val musicbrainzReleaseGroupId = varchar("musicbrainz_release_group_id", 64).nullable()
    val createdAt = long("created_at")
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)
}

object TracksTable : Table("tracks") {
    val lockedFields = text("locked_fields").default("[]")
    val customFields = text("custom_fields").default("{}")
    val metadataRevision = long("metadata_revision").default(0L)
    val metadataOverrides = text("metadata_overrides").default("{}")
    val id = varchar("id", 36)
    val libraryId = varchar("library_id", 36).index()
    val relativePath = varchar("relative_path", 1024)
    val directoryPath = varchar("directory_path", 1024).default("").index()
    val mediaType = varchar("media_type", 16).default("MUSIC")
    val storageType = varchar("storage_type", 16).default("LOCAL")
    val externalItemId = varchar("external_item_id", 255).nullable()

    val fileSize = long("file_size").default(0L)
    val fileMtimeMs = long("file_mtime_ms").default(0L)
    val sidecarStamp = text("sidecar_stamp").nullable()
    val fileQuickHash = varchar("file_quick_hash", 64).nullable().index()
    val missingSince = long("missing_since").nullable().index()

    val title = varchar("title", 512)
    val sortTitle = varchar("sort_title", 512)
    val albumId = varchar("album_id", 36).nullable().index()
    val displayArtist = varchar("display_artist", 512).default("")
    val displayAlbumArtist = varchar("display_album_artist", 512).nullable()
    val trackNumber = integer("track_number").nullable()
    val trackTotal = integer("track_total").nullable()
    val discNumber = integer("disc_number").default(1)
    val discTotal = integer("disc_total").nullable()
    val discSubtitle = varchar("disc_subtitle", 255).nullable()
    val year = integer("year").nullable()
    val releaseDate = varchar("release_date", 32).nullable()
    val originalYear = integer("original_year").nullable()
    val bpm = integer("bpm").nullable()
    val comment = text("comment").nullable()
    val grouping = varchar("grouping", 255).nullable()
    val musicbrainzRecordingId = varchar("musicbrainz_recording_id", 64).nullable().index()
    val musicbrainzTrackId = varchar("musicbrainz_track_id", 64).nullable()

    val durationMs = long("duration_ms").default(0L)
    val bitrateKbps = integer("bitrate_kbps").default(0)
    val sampleRate = integer("sample_rate").nullable()
    val bitDepth = integer("bit_depth").nullable()
    val channels = integer("channels").nullable()
    val containerFormat = varchar("container_format", 32).default("UNKNOWN")
    val codec = varchar("codec", 32).default("UNKNOWN")
    val mimeType = varchar("mime_type", 64).default("application/octet-stream")
    val isLossless = bool("is_lossless").default(false)

    val rgTrackGain = double("rg_track_gain").nullable()
    val rgTrackPeak = double("rg_track_peak").nullable()
    val rgAlbumGain = double("rg_album_gain").nullable()
    val rgAlbumPeak = double("rg_album_peak").nullable()

    val artworkId = varchar("artwork_id", 36).nullable()
    val hasEmbeddedCover = bool("has_embedded_cover").default(false)
    val hasLyrics = bool("has_lyrics").default(false)
    val metadataSource = varchar("metadata_source", 32).default("FILE_TAG")
    val writebackStatus = varchar("writeback_status", 24).default("SYNCED")
    val lastWrittenAt = long("last_written_at").nullable()
    val createdAt = long("created_at").index()
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)

    init {
        uniqueIndex("uq_tracks_library_path", libraryId, relativePath)
        index("idx_tracks_library_external", false, libraryId, externalItemId)
    }
}

object TrackArtistsTable : Table("track_artists") {
    val trackId = varchar("track_id", 36).index()
    val artistId = varchar("artist_id", 36).index()
    val role = varchar("role", 32).default("ARTIST")
    val subRole = varchar("sub_role", 64).nullable()
    val position = integer("position").default(0)
}

object AlbumArtistsTable : Table("album_artists") {
    val albumId = varchar("album_id", 36).index()
    val artistId = varchar("artist_id", 36).index()
    val role = varchar("role", 32).default("ALBUM_ARTIST")
    val position = integer("position").default(0)
}

object GenresTable : Table("genres") {
    val id = varchar("id", 36)
    val name = varchar("name", 128)
    val normalizedName = varchar("normalized_name", 128).uniqueIndex()
    val trackCount = integer("track_count").default(0)
    val albumCount = integer("album_count").default(0)

    override val primaryKey = PrimaryKey(id)
}

object TrackGenresTable : Table("track_genres") {
    val trackId = varchar("track_id", 36).index()
    val genreId = varchar("genre_id", 36).index()

    override val primaryKey = PrimaryKey(trackId, genreId)
}

object AlbumGenresTable : Table("album_genres") {
    val albumId = varchar("album_id", 36).index()
    val genreId = varchar("genre_id", 36).index()

    override val primaryKey = PrimaryKey(albumId, genreId)
}

object ArtworksTable : Table("artworks") {
    val id = varchar("id", 36)
    val contentHash = varchar("content_hash", 64).uniqueIndex()
    val mimeType = varchar("mime_type", 64)
    val width = integer("width").nullable()
    val height = integer("height").nullable()
    val fileSize = long("file_size").default(0L)
    val storagePath = varchar("storage_path", 512)
    val sourceType = varchar("source_type", 24).default("EMBEDDED")
    val createdAt = long("created_at")

    override val primaryKey = PrimaryKey(id)
}

object LyricsTable : Table("lyrics") {
    val id = varchar("id", 36)
    val trackId = varchar("track_id", 36).index()
    val lang = varchar("lang", 16).default("und")
    val format = varchar("format", 16).default("PLAIN")
    val isSynced = bool("is_synced").default(false)
    val content = text("content")
    val sourceType = varchar("source_type", 24).default("EMBEDDED")
    val providerId = varchar("provider_id", 128).nullable()
    val isPrimary = bool("is_primary").default(true)
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)
}

object TrackFingerprintsTable : Table("track_fingerprints") {
    val trackId = varchar("track_id", 36)
    val fingerprint = text("fingerprint").nullable()
    val fingerprintDurationSec = integer("fingerprint_duration_sec").nullable()
    val acoustidId = varchar("acoustid_id", 64).nullable().index()
    val audioStreamHash = varchar("audio_stream_hash", 64).nullable().index()
    val computedAt = long("computed_at")

    override val primaryKey = PrimaryKey(trackId)
}

object ExternalMetadataLinksTable : Table("external_metadata_links") {
    val id = varchar("id", 36)
    val entityType = varchar("entity_type", 16)
    val entityId = varchar("entity_id", 36)
    val providerId = varchar("provider_id", 64)
    val externalId = varchar("external_id", 255)
    val confidence = double("confidence").nullable()
    val extraJson = text("extra_json").nullable()
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)

    init {
        uniqueIndex("uq_ext_meta_entity_provider", entityType, entityId, providerId)
    }
}

object ScanJobsTable : Table("scan_jobs") {
    val id = varchar("id", 36)
    val libraryId = varchar("library_id", 36).nullable().index()
    val scanType = varchar("scan_type", 24).default("INCREMENTAL")
    val status = varchar("status", 24).default("QUEUED").index()
    val triggerByUserId = varchar("trigger_by_user_id", 36).nullable()
    val totalFiles = integer("total_files").default(0)
    val scannedFiles = integer("scanned_files").default(0)
    val addedCount = integer("added_count").default(0)
    val updatedCount = integer("updated_count").default(0)
    val unchangedCount = integer("unchanged_count").default(0)
    val missingCount = integer("missing_count").default(0)
    val errorCount = integer("error_count").default(0)
    val startedAt = long("started_at").nullable()
    val finishedAt = long("finished_at").nullable()
    val errorMessage = text("error_message").nullable()

    override val primaryKey = PrimaryKey(id)
}

object ScanIssuesTable : Table("scan_issues") {
    val id = varchar("id", 36)
    val scanJobId = varchar("scan_job_id", 36).index()
    val libraryId = varchar("library_id", 36)
    val relativePath = varchar("relative_path", 1024)
    val severity = varchar("severity", 16).default("WARN")
    val code = varchar("code", 64)
    val message = text("message")
    val createdAt = long("created_at")

    override val primaryKey = PrimaryKey(id)
}

val AllLibraryTables: Array<Table> = arrayOf(
    MusicLibrariesTable,
    LibrarySettingsTable,
    ArtistsTable,
    AlbumsTable,
    TracksTable,
    TrackArtistsTable,
    AlbumArtistsTable,
    GenresTable,
    TrackGenresTable,
    AlbumGenresTable,
    ArtworksTable,
    LyricsTable,
    TrackFingerprintsTable,
    ExternalMetadataLinksTable,
    ScanJobsTable,
    ScanIssuesTable,
)
