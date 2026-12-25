package com.youmy.subsonic

import java.nio.file.Path

class SubsonicApiException(
    val code: Int,
    override val message: String,
) : RuntimeException(message)

data class SubsonicExtension(
    val name: String,
    val versions: List<Int>,
)

data class SubsonicLicense(
    val valid: Boolean = true,
    val email: String? = null,
    val licenseExpires: String = "2099-12-31T23:59:59Z",
)

data class SubsonicUser(
    val username: String,
    val email: String? = null,
    val scrobblingEnabled: Boolean = true,
    val adminRole: Boolean,
    val settingsRole: Boolean,
    val downloadRole: Boolean = true,
    val uploadRole: Boolean = false,
    val playlistRole: Boolean = true,
    val coverArtRole: Boolean,
    val commentRole: Boolean = false,
    val podcastRole: Boolean = false,
    val streamRole: Boolean = true,
    val jukeboxRole: Boolean = false,
    val shareRole: Boolean = false,
    val videoConversionRole: Boolean = false,
)

data class SubsonicMusicFolder(
    val id: String,
    val name: String,
)

data class SubsonicGenre(
    val value: String,
    val songCount: Int,
    val albumCount: Int,
)

data class SubsonicLyricsLine(
    val start: Long? = null,
    val value: String,
)

data class SubsonicStructuredLyrics(
    val displayArtist: String? = null,
    val displayTitle: String? = null,
    val lang: String = "und",
    val synced: Boolean,
    val lines: List<SubsonicLyricsLine>,
)

data class SubsonicArtistRef(
    val id: String,
    val name: String,
)

data class SubsonicReplayGain(
    val trackGain: Double? = null,
    val trackPeak: Double? = null,
    val albumGain: Double? = null,
    val albumPeak: Double? = null,
) {
    fun hasAny(): Boolean =
        trackGain != null || trackPeak != null || albumGain != null || albumPeak != null
}

data class SubsonicArtistId3(
    val id: String,
    val name: String,
    val coverArt: String? = null,
    val albumCount: Int,
    val starred: String? = null,
    val musicBrainzId: String? = null,
    val sortName: String? = null,
    val albums: List<SubsonicAlbumId3>? = null,
)

data class SubsonicArtistIndex(
    val name: String,
    val artists: List<SubsonicArtistId3>,
)

data class SubsonicArtistsPayload(
    val ignoredArticles: String,
    val indices: List<SubsonicArtistIndex>,
)

data class SubsonicChild(
    val id: String,
    val parent: String? = null,
    val isDir: Boolean = false,
    val title: String,
    val album: String? = null,
    val artist: String? = null,
    val track: Int? = null,
    val year: Int? = null,
    val genre: String? = null,
    val coverArt: String? = null,
    val size: Long,
    val contentType: String,
    val suffix: String,
    val duration: Int,
    val bitRate: Int? = null,
    val path: String,
    val discNumber: Int? = null,
    val created: String,
    val starred: String? = null,
    val playCount: Int? = null,
    val played: String? = null,
    val albumId: String? = null,
    val artistId: String? = null,
    val type: String = "music",
    val mediaType: String = "song",
    val isVideo: Boolean = false,
    val bpm: Int? = null,
    val comment: String? = null,
    val sortName: String? = null,
    val musicBrainzId: String? = null,
    val channelCount: Int? = null,
    val samplingRate: Int? = null,
    val bitDepth: Int? = null,
    val displayArtist: String? = null,
    val displayAlbumArtist: String? = null,
    val artists: List<SubsonicArtistRef> = emptyList(),
    val albumArtists: List<SubsonicArtistRef> = emptyList(),
    val genres: List<String> = emptyList(),
    val replayGain: SubsonicReplayGain? = null,
)

data class SubsonicAlbumId3(
    val id: String,
    val name: String,
    val artist: String? = null,
    val artistId: String? = null,
    val coverArt: String? = null,
    val songCount: Int,
    val duration: Int,
    val created: String,
    val starred: String? = null,
    val playCount: Int? = null,
    val played: String? = null,
    val year: Int? = null,
    val genre: String? = null,
    val isCompilation: Boolean = false,
    val sortName: String? = null,
    val displayArtist: String? = null,
    val musicBrainzId: String? = null,
    val genres: List<String> = emptyList(),
    val artists: List<SubsonicArtistRef> = emptyList(),
    val songs: List<SubsonicChild>? = null,
)

data class SubsonicSearchResult3(
    val artists: List<SubsonicArtistId3>,
    val albums: List<SubsonicAlbumId3>,
    val songs: List<SubsonicChild>,
)

data class SubsonicStarred2(
    val artists: List<SubsonicArtistId3>,
    val albums: List<SubsonicAlbumId3>,
    val songs: List<SubsonicChild>,
)

data class SubsonicPlaylist(
    val id: String,
    val name: String,
    val comment: String? = null,
    val owner: String,
    val public: Boolean,
    val songCount: Int,
    val duration: Int,
    val created: String,
    val changed: String,
    val coverArt: String? = null,
    val entries: List<SubsonicChild>? = null,
)

enum class SubsonicAlbumListType(val wireName: String) {
    RANDOM("random"),
    NEWEST("newest"),
    HIGHEST("highest"),
    FREQUENT("frequent"),
    RECENT("recent"),
    ALPHABETICAL_BY_NAME("alphabeticalByName"),
    ALPHABETICAL_BY_ARTIST("alphabeticalByArtist"),
    STARRED("starred"),
    BY_YEAR("byYear"),
    BY_GENRE("byGenre"),
    ;

    companion object {
        fun fromWire(raw: String): SubsonicAlbumListType? =
            entries.firstOrNull { it.wireName.equals(raw.trim(), ignoreCase = true) }
    }
}

sealed interface ResolvedCoverArt {
    val mimeType: String
    val etag: String

    data class OriginalFile(
        val path: Path,
        override val mimeType: String,
        override val etag: String,
    ) : ResolvedCoverArt

    data class ScaledBytes(
        val bytes: ByteArray,
        override val mimeType: String,
        override val etag: String,
    ) : ResolvedCoverArt
}
