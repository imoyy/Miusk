package com.youmy.collection

import com.youmy.library.AlbumResponse
import com.youmy.library.ArtistResponse
import com.youmy.library.TrackResponse
import kotlinx.serialization.Serializable

@Serializable
enum class FavoriteEntityType {
    TRACK,
    ALBUM,
    ARTIST,
}

data class TrackPlayStat(
    val playCount: Int,
    val lastPlayedAt: Long,
)

data class AlbumPlayStat(
    val playCount: Int,
    val lastPlayedAt: Long,
)

data class TrackPlayEntry(
    val trackId: String,
    val playCount: Int,
    val lastPlayedAt: Long,
)

data class AlbumPlayEntry(
    val albumId: String,
    val playCount: Int,
    val lastPlayedAt: Long,
)

data class PlaylistRecord(
    val id: String,
    val ownerUserId: String,
    val name: String,
    val comment: String?,
    val isPublic: Boolean,
    val coverArtId: String?,
    val createdAt: Long,
    val updatedAt: Long,
)

data class PlaylistSummary(
    val playlist: PlaylistRecord,
    val ownerUsername: String,
    val songCount: Int,
    val totalDurationMs: Long,
    val coverArtId: String?,
)

data class PlaylistTrackEntry(
    val position: Int,
    val trackId: String,
    val addedAt: Long,
)

@Serializable
data class ScrobbleRequest(
    val trackId: String,
    val playedAtMs: Long? = null,
    val submission: Boolean = true,
)

@Serializable
data class CreatePlaylistRequest(
    val name: String,
    val comment: String? = null,
    val isPublic: Boolean = false,
    val trackIds: List<String> = emptyList(),
)

@Serializable
data class UpdatePlaylistRequest(
    val name: String? = null,
    val comment: String? = null,
    val isPublic: Boolean? = null,
    val addTrackIds: List<String> = emptyList(),
    val removePositions: List<Int> = emptyList(),
)

@Serializable
data class PlaylistResponse(
    val id: String,
    val ownerUserId: String,
    val ownerUsername: String,
    val name: String,
    val comment: String? = null,
    val isPublic: Boolean,
    val songCount: Int,
    val totalDurationMs: Long,
    val coverArtId: String? = null,
    val coverArtUrl: String? = null,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class PlaylistListResponse(
    val playlists: List<PlaylistResponse>,
)

@Serializable
data class PlaylistDetailResponse(
    val playlist: PlaylistResponse,
    val tracks: List<TrackResponse>,
)

@Serializable
data class FavoritesResponse(
    val artists: List<ArtistResponse>,
    val albums: List<AlbumResponse>,
    val tracks: List<TrackResponse>,
)

@Serializable
data class PlayedTrackResponse(
    val track: TrackResponse,
    val albumTitle: String? = null,
    val playCount: Int,
    val lastPlayedAt: Long,
)

@Serializable
data class PlayedAlbumResponse(
    val album: AlbumResponse,
    val playCount: Int,
    val lastPlayedAt: Long,
)

@Serializable
data class PlayedTrackPageResponse(
    val items: List<PlayedTrackResponse>,
    val total: Long,
    val limit: Int,
    val offset: Long,
)

@Serializable
data class PlayedAlbumPageResponse(
    val items: List<PlayedAlbumResponse>,
    val total: Long,
    val limit: Int,
    val offset: Long,
)

fun PlaylistSummary.toResponse(): PlaylistResponse = PlaylistResponse(
    id = playlist.id,
    ownerUserId = playlist.ownerUserId,
    ownerUsername = ownerUsername,
    name = playlist.name,
    comment = playlist.comment,
    isPublic = playlist.isPublic,
    songCount = songCount,
    totalDurationMs = totalDurationMs,
    coverArtId = coverArtId,
    coverArtUrl = coverArtId?.let { "/api/v1/artworks/$it" },
    createdAt = playlist.createdAt,
    updatedAt = playlist.updatedAt,
)
