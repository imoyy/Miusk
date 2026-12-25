package com.youmy.collection

import com.youmy.auth.UserPrincipal
import com.youmy.auth.UserRole
import com.youmy.common.ForbiddenException
import com.youmy.common.NotFoundApiException
import com.youmy.common.ValidationException
import com.youmy.library.LibraryCatalogRepository
import com.youmy.library.toResponse

class CollectionService(
    private val collectionRepository: CollectionRepository,
    private val catalogRepository: LibraryCatalogRepository,
) {
    suspend fun getFavorites(userId: String): FavoritesResponse {
        val artistIds = collectionRepository.listStarredIds(userId, FavoriteEntityType.ARTIST)
        val albumIds = collectionRepository.listStarredIds(userId, FavoriteEntityType.ALBUM)
        val trackIds = collectionRepository.listStarredIds(userId, FavoriteEntityType.TRACK)
        return FavoritesResponse(
            artists = catalogRepository.getArtistsByIds(artistIds).map { it.toResponse() },
            albums = catalogRepository.getAlbumsByIds(albumIds).map { it.toResponse() },
            tracks = catalogRepository.getTracksByIds(trackIds).map { it.toResponse() },
        )
    }

    suspend fun star(userId: String, entityType: FavoriteEntityType, entityId: String) {
        ensureEntityExists(entityType, entityId)
        collectionRepository.star(userId, entityType, listOf(entityId))
    }

    suspend fun unstar(userId: String, entityType: FavoriteEntityType, entityId: String) {
        collectionRepository.unstar(userId, entityType, listOf(entityId))
    }

    suspend fun scrobble(userId: String, request: ScrobbleRequest) {
        val trackId = request.trackId.trim()
        if (trackId.isEmpty()) {
            throw ValidationException("trackId is required")
        }
        val track = catalogRepository.getTrackById(trackId)
        if (track == null || track.missingSince != null) {
            throw NotFoundApiException("Track not found", "TRACK_NOT_FOUND")
        }
        if (request.submission) {
            val timestamp = request.playedAtMs?.takeIf { it > 0L } ?: System.currentTimeMillis()
            collectionRepository.recordPlay(userId, trackId, timestamp)
        }
    }

    suspend fun listPlaylists(principal: UserPrincipal): PlaylistListResponse {
        val playlists = collectionRepository.listVisiblePlaylists(viewerUserId = principal.userId)
        val summaries = collectionRepository.summarizePlaylists(playlists)
        return PlaylistListResponse(playlists = summaries.map { it.toResponse() })
    }

    suspend fun getPlaylistDetail(principal: UserPrincipal, playlistId: String): PlaylistDetailResponse {
        val playlist = collectionRepository.findPlaylistById(playlistId)
            ?: throw NotFoundApiException("Playlist not found", "PLAYLIST_NOT_FOUND")
        if (!playlist.isPublic && playlist.ownerUserId != principal.userId && principal.role != UserRole.ADMIN) {
            throw ForbiddenException("You do not have access to this playlist", "PLAYLIST_FORBIDDEN")
        }
        val summary = collectionRepository.summarizePlaylists(listOf(playlist)).single()
        val entries = collectionRepository.listPlaylistTrackEntries(playlistId)
        val tracksMap = catalogRepository.getTracksByIds(entries.map { it.trackId }.distinct()).associateBy { it.id }
        val orderedTracks = entries.mapNotNull { tracksMap[it.trackId]?.toResponse() }
        return PlaylistDetailResponse(
            playlist = summary.toResponse(),
            tracks = orderedTracks,
        )
    }

    suspend fun createPlaylist(principal: UserPrincipal, request: CreatePlaylistRequest): PlaylistDetailResponse {
        val name = request.name.trim()
        if (name.isEmpty() || name.length > 255) {
            throw ValidationException("Playlist name must be between 1 and 255 characters")
        }
        val comment = request.comment?.trim()?.takeIf { it.isNotEmpty() }
        val validTrackIds = filterExistingTrackIds(request.trackIds)
        val created = collectionRepository.createPlaylist(
            ownerUserId = principal.userId,
            name = name,
            comment = comment,
            isPublic = request.isPublic,
            trackIds = validTrackIds,
        )
        return getPlaylistDetail(principal, created.id)
    }

    suspend fun updatePlaylist(
        principal: UserPrincipal,
        playlistId: String,
        request: UpdatePlaylistRequest,
    ): PlaylistDetailResponse {
        val existing = collectionRepository.findPlaylistById(playlistId)
            ?: throw NotFoundApiException("Playlist not found", "PLAYLIST_NOT_FOUND")
        if (existing.ownerUserId != principal.userId && principal.role != UserRole.ADMIN) {
            throw ForbiddenException("Only the playlist owner can modify this playlist", "PLAYLIST_FORBIDDEN")
        }
        val name = request.name?.trim()?.also {
            if (it.isEmpty() || it.length > 255) {
                throw ValidationException("Playlist name must be between 1 and 255 characters")
            }
        }
        val validAddIds = filterExistingTrackIds(request.addTrackIds)
        collectionRepository.updatePlaylist(
            playlistId = playlistId,
            name = name,
            comment = request.comment,
            isPublic = request.isPublic,
            addTrackIds = validAddIds,
            removePositions = request.removePositions,
        ) ?: throw NotFoundApiException("Playlist not found", "PLAYLIST_NOT_FOUND")
        return getPlaylistDetail(principal, playlistId)
    }

    suspend fun deletePlaylist(principal: UserPrincipal, playlistId: String) {
        val existing = collectionRepository.findPlaylistById(playlistId)
            ?: throw NotFoundApiException("Playlist not found", "PLAYLIST_NOT_FOUND")
        if (existing.ownerUserId != principal.userId && principal.role != UserRole.ADMIN) {
            throw ForbiddenException("Only the playlist owner can delete this playlist", "PLAYLIST_FORBIDDEN")
        }
        collectionRepository.deletePlaylist(playlistId)
    }

    private suspend fun ensureEntityExists(entityType: FavoriteEntityType, entityId: String) {
        val exists = when (entityType) {
            FavoriteEntityType.TRACK -> catalogRepository.getTrackById(entityId)?.let { it.missingSince == null } ?: false
            FavoriteEntityType.ALBUM -> catalogRepository.getAlbumById(entityId) != null
            FavoriteEntityType.ARTIST -> catalogRepository.getArtistById(entityId) != null
        }
        if (!exists) {
            val (message, code) = when (entityType) {
                FavoriteEntityType.TRACK -> "Track not found" to "TRACK_NOT_FOUND"
                FavoriteEntityType.ALBUM -> "Album not found" to "ALBUM_NOT_FOUND"
                FavoriteEntityType.ARTIST -> "Artist not found" to "ARTIST_NOT_FOUND"
            }
            throw NotFoundApiException(message, code)
        }
    }

    private suspend fun filterExistingTrackIds(rawIds: List<String>): List<String> {
        if (rawIds.isEmpty()) return emptyList()
        val existingIds = catalogRepository.getTracksByIds(rawIds.distinct()).map { it.id }.toSet()
        return rawIds.filter { it in existingIds }
    }
}
