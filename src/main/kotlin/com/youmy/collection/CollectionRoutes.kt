package com.youmy.collection

import com.youmy.auth.MessageResponse
import com.youmy.auth.Permission
import com.youmy.auth.currentUser
import com.youmy.auth.requirePermissions
import com.youmy.common.ValidationException
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.route

fun Route.configureCollectionRoutes(collectionService: CollectionService) {
    route("/api/v1") {
        requirePermissions(Permission.LIBRARY_READ) {
            /**
             * Returns all favorited artists, albums, and tracks for the current user.
             */
            get("/favorites") {
                val principal = call.currentUser()
                call.respond(HttpStatusCode.OK, collectionService.getFavorites(principal.userId))
            }

            /**
             * Marks a track, album, or artist as favorite for the current user.
             */
            post("/favorites/{entityType}/{entityId}") {
                val principal = call.currentUser()
                val entityType = parseFavoriteEntityType(call.parameters["entityType"])
                val entityId = call.parameters["entityId"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("entityId is required")
                collectionService.star(principal.userId, entityType, entityId)
                call.respond(HttpStatusCode.OK, MessageResponse("Added to favorites"))
            }

            /**
             * Removes a track, album, or artist from the current user's favorites.
             */
            delete("/favorites/{entityType}/{entityId}") {
                val principal = call.currentUser()
                val entityType = parseFavoriteEntityType(call.parameters["entityType"])
                val entityId = call.parameters["entityId"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("entityId is required")
                collectionService.unstar(principal.userId, entityType, entityId)
                call.respond(HttpStatusCode.OK, MessageResponse("Removed from favorites"))
            }

            /**
             * Reports playback of a track (records play count and history when submission=true).
             */
            post("/scrobble") {
                val principal = call.currentUser()
                val request = call.receive<ScrobbleRequest>()
                collectionService.scrobble(principal.userId, request)
                call.respond(HttpStatusCode.OK, MessageResponse("Scrobble recorded"))
            }

            /**
             * Lists playlists owned by the current user plus public playlists from other users.
             */
            get("/playlists") {
                val principal = call.currentUser()
                call.respond(HttpStatusCode.OK, collectionService.listPlaylists(principal))
            }

            /**
             * Creates a new playlist for the current user.
             */
            post("/playlists") {
                val principal = call.currentUser()
                val request = call.receive<CreatePlaylistRequest>()
                call.respond(HttpStatusCode.Created, collectionService.createPlaylist(principal, request))
            }

            /**
             * Returns a playlist summary and its ordered tracks.
             */
            get("/playlists/{id}") {
                val principal = call.currentUser()
                val playlistId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Playlist id is required")
                call.respond(HttpStatusCode.OK, collectionService.getPlaylistDetail(principal, playlistId))
            }

            /**
             * Updates playlist metadata and optionally appends or removes tracks.
             */
            patch("/playlists/{id}") {
                val principal = call.currentUser()
                val playlistId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Playlist id is required")
                val request = call.receive<UpdatePlaylistRequest>()
                call.respond(HttpStatusCode.OK, collectionService.updatePlaylist(principal, playlistId, request))
            }

            /**
             * Deletes a playlist owned by the current user.
             */
            delete("/playlists/{id}") {
                val principal = call.currentUser()
                val playlistId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Playlist id is required")
                collectionService.deletePlaylist(principal, playlistId)
                call.respond(HttpStatusCode.OK, MessageResponse("Playlist deleted"))
            }
        }
    }
}

private fun parseFavoriteEntityType(raw: String?): FavoriteEntityType {
    val normalized = raw?.trim()?.uppercase()
        ?: throw ValidationException("entityType is required")
    return runCatching { FavoriteEntityType.valueOf(normalized) }
        .getOrElse { throw ValidationException("Invalid entityType: $raw") }
}
