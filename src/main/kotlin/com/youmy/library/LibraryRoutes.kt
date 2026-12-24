package com.youmy.library

import com.youmy.auth.MessageResponse
import com.youmy.auth.Permission
import com.youmy.auth.currentUser
import com.youmy.auth.requirePermissions
import com.youmy.common.ValidationException
import com.youmy.library.scanner.SequencedScanEvent
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.http.content.LocalFileContent
import io.ktor.server.request.receive
import io.ktor.server.request.receiveText
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.head
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import io.ktor.server.sse.heartbeat
import io.ktor.server.sse.sse
import io.ktor.sse.ServerSentEvent
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.onSubscription
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.time.Duration.Companion.seconds

private val sseJson = Json {
    encodeDefaults = true
    ignoreUnknownKeys = true
}

fun Route.configureLibraryRoutes(libraryService: LibraryService) {
    route("/api/v1") {
        requirePermissions(Permission.LIBRARY_READ) {
            /**
             * Returns aggregate music library statistics and active scan count.
             */
            get("/library/stats") {
                call.respond(HttpStatusCode.OK, libraryService.getStats())
            }

            /**
             * Lists all configured music libraries with track counts and scanning status.
             */
            get("/libraries") {
                call.respond(HttpStatusCode.OK, libraryService.listLibraries())
            }

            /**
             * Lists recent scan jobs and currently active scan snapshots.
             */
            get("/libraries/scans") {
                val libraryId = call.request.queryParameters["libraryId"]?.takeIf { it.isNotBlank() }
                val limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 20
                call.respond(HttpStatusCode.OK, libraryService.listScanJobs(libraryId, limit))
            }

            /**
             * Returns details for a specific scan job, optionally including reported issues.
             */
            get("/libraries/scans/{jobId}") {
                val jobId = call.parameters["jobId"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Scan job id is required")
                val includeIssues = call.request.queryParameters["includeIssues"]?.toBooleanStrictOrNull() ?: true
                val issuesLimit = call.request.queryParameters["issuesLimit"]?.toIntOrNull() ?: 200
                call.respond(HttpStatusCode.OK, libraryService.getScanJobDetail(jobId, includeIssues, issuesLimit))
            }

            /**
             * Lists warning/error issues captured during a specific scan job.
             */
            get("/libraries/scans/{jobId}/issues") {
                val jobId = call.parameters["jobId"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Scan job id is required")
                val limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 200
                call.respond(HttpStatusCode.OK, libraryService.listScanIssues(jobId, limit))
            }

            /**
             * Returns current smart artist name splitting rules (separators and whitelist).
             */
            get("/libraries/settings/artist-split") {
                call.respond(HttpStatusCode.OK, libraryService.getArtistSplitConfig())
            }

            /** @ignore */
            sse("/libraries/scans/events") {
                val libraryIdFilter = call.request.queryParameters["libraryId"]?.takeIf { it.isNotBlank() }
                heartbeat {
                    period = 15.seconds
                    event = ServerSentEvent(comments = "heartbeat")
                }

                // Subscribe before taking the snapshot so fast scans completing in between are never missed.
                val liveChannel = Channel<SequencedScanEvent>(
                    capacity = 128,
                    onBufferOverflow = BufferOverflow.DROP_OLDEST,
                )
                val subscribed = CompletableDeferred<Unit>()
                val collectorJob = launch {
                    libraryService.sequencedScanEvents
                        .onSubscription { subscribed.complete(Unit) }
                        .collect { item ->
                            if (libraryIdFilter == null || item.event.libraryId == libraryIdFilter) {
                                liveChannel.trySend(item)
                            }
                        }
                }
                try {
                    subscribed.await()
                    val snapshot = libraryService.activeScanSnapshotWithSequence(libraryIdFilter)
                    send(
                        ServerSentEvent(
                            data = sseJson.encodeToString(ScanEventSnapshot(snapshot.activeScans)),
                            event = "snapshot",
                            retry = 3000L,
                        ),
                    )
                    for (item in liveChannel) {
                        if (item.sequence <= snapshot.sequence) continue
                        send(
                            ServerSentEvent(
                                data = sseJson.encodeToString(item.event),
                                event = "scan_progress",
                                id = "${item.event.jobId}-${item.sequence}",
                            ),
                        )
                    }
                } finally {
                    collectorJob.cancel()
                    liveChannel.close()
                }
            }

            /**
             * Queries tracks with optional filtering, sorting, and pagination.
             */
            get("/tracks") {
                val filter = TrackQueryFilter(
                    libraryId = call.request.queryParameters["libraryId"]?.takeIf { it.isNotBlank() },
                    albumId = call.request.queryParameters["albumId"]?.takeIf { it.isNotBlank() },
                    artistId = call.request.queryParameters["artistId"]?.takeIf { it.isNotBlank() },
                    genreId = call.request.queryParameters["genreId"]?.takeIf { it.isNotBlank() },
                    query = call.request.queryParameters["q"]?.takeIf { it.isNotBlank() },
                    includeMissing = call.request.queryParameters["includeMissing"]?.toBooleanStrictOrNull() ?: false,
                    sort = call.request.queryParameters["sort"]?.takeIf { it.isNotBlank() } ?: "title",
                    descending = call.request.queryParameters["order"]?.equals("desc", ignoreCase = true) ?: false,
                    limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 50,
                    offset = call.request.queryParameters["offset"]?.toLongOrNull() ?: 0L,
                )
                call.respond(HttpStatusCode.OK, libraryService.queryTracks(filter))
            }

            /**
             * Returns detailed track metadata including album summary, contributor credits, genres, and lyrics.
             */
            get("/tracks/{id}") {
                val trackId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Track id is required")
                call.respond(HttpStatusCode.OK, libraryService.getTrackDetail(trackId))
            }

            /**
             * Returns all stored lyrics variants for a track.
             */
            get("/tracks/{id}/lyrics") {
                val trackId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Track id is required")
                call.respond(HttpStatusCode.OK, libraryService.getTrackLyrics(trackId))
            }

            /**
             * Streams raw local audio bytes with HTTP Range support (206 Partial Content).
             */
            get("/tracks/{id}/stream") {
                val trackId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Track id is required")
                val stream = libraryService.resolveTrackStream(trackId)
                val contentType = parseContentTypeSafe(stream.mimeType, ContentType.Application.OctetStream)
                call.respond(
                    LockedFileAudioContent(
                        path = stream.path,
                        contentType = contentType,
                        contentLength = stream.fileSize,
                        lockManager = libraryService.fileLockManager,
                        coroutineScope = call,
                        etag = stream.etag,
                        lastModifiedMs = stream.lastModifiedMs,
                        fileName = stream.fileName,
                    ),
                )
            }

            /**
             * Returns audio stream headers (Content-Length, Accept-Ranges, Content-Type, ETag) without body.
             */
            head("/tracks/{id}/stream") {
                val trackId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Track id is required")
                val stream = libraryService.resolveTrackStream(trackId)
                val contentType = parseContentTypeSafe(stream.mimeType, ContentType.Application.OctetStream)
                call.respond(
                    AudioHeadContent(
                        contentType = contentType,
                        contentLength = stream.fileSize,
                        etag = stream.etag,
                        lastModifiedMs = stream.lastModifiedMs,
                        fileName = stream.fileName,
                    ),
                )
            }

            /**
             * Queries albums with optional artist, genre, or year filters and pagination.
             */
            get("/albums") {
                val filter = AlbumQueryFilter(
                    artistId = call.request.queryParameters["artistId"]?.takeIf { it.isNotBlank() },
                    genreId = call.request.queryParameters["genreId"]?.takeIf { it.isNotBlank() },
                    year = call.request.queryParameters["year"]?.toIntOrNull(),
                    sort = call.request.queryParameters["sort"]?.takeIf { it.isNotBlank() } ?: "title",
                    descending = call.request.queryParameters["order"]?.equals("desc", ignoreCase = true) ?: false,
                    limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 50,
                    offset = call.request.queryParameters["offset"]?.toLongOrNull() ?: 0L,
                )
                call.respond(HttpStatusCode.OK, libraryService.queryAlbums(filter))
            }

            /**
             * Returns album details including album artists, genres, and ordered track listing.
             */
            get("/albums/{id}") {
                val albumId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Album id is required")
                call.respond(HttpStatusCode.OK, libraryService.getAlbumDetail(albumId))
            }

            /**
             * Queries artists with sorting and pagination.
             */
            get("/artists") {
                val filter = ArtistQueryFilter(
                    sort = call.request.queryParameters["sort"]?.takeIf { it.isNotBlank() } ?: "name",
                    descending = call.request.queryParameters["order"]?.equals("desc", ignoreCase = true) ?: false,
                    limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 50,
                    offset = call.request.queryParameters["offset"]?.toLongOrNull() ?: 0L,
                )
                call.respond(HttpStatusCode.OK, libraryService.queryArtists(filter))
            }

            /**
             * Returns artist details along with associated albums and tracks.
             */
            get("/artists/{id}") {
                val artistId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Artist id is required")
                call.respond(HttpStatusCode.OK, libraryService.getArtistDetail(artistId))
            }

            /**
             * Lists all genres with aggregated track and album counts.
             */
            get("/genres") {
                call.respond(HttpStatusCode.OK, libraryService.listGenres())
            }

            /**
             * Performs full-text search (FTS5 trigram with LIKE fallback for 1-2 character terms).
             */
            get("/search") {
                val query = call.request.queryParameters["q"].orEmpty()
                val rawType = call.request.queryParameters["type"]?.trim()?.uppercase()
                val entityType = if (!rawType.isNullOrEmpty()) {
                    runCatching { SearchEntityType.valueOf(rawType) }
                        .getOrElse { throw ValidationException("Invalid search type: $rawType") }
                } else {
                    null
                }
                val limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 30
                call.respond(HttpStatusCode.OK, libraryService.search(query, entityType, limit))
            }

            /**
             * Serves content-addressed cover artwork with immutable caching and ETag revalidation.
             */
            get("/artworks/{id}") {
                val artworkId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Artwork id is required")
                val resolved = libraryService.resolveArtwork(artworkId)
                val etag = "\"${resolved.record.contentHash}\""
                call.response.header(HttpHeaders.ETag, etag)
                call.response.header(HttpHeaders.CacheControl, "private, max-age=31536000, immutable")
                call.response.header("X-Content-Type-Options", "nosniff")
                call.response.header("Content-Security-Policy", "default-src 'none'; sandbox")
                if (matchesIfNoneMatch(call.request.headers[HttpHeaders.IfNoneMatch], etag)) {
                    call.respond(HttpStatusCode.NotModified)
                    return@get
                }
                val safeMime = ArtworkStore.normalizeSafeMimeOrNull(resolved.record.mimeType)
                val contentType = if (safeMime != null) {
                    parseContentTypeSafe(safeMime, ContentType.Application.OctetStream)
                } else {
                    call.response.header(HttpHeaders.ContentDisposition, "attachment")
                    ContentType.Application.OctetStream
                }
                call.respond(LocalFileContent(resolved.path.toFile(), contentType))
            }
        }

        requirePermissions(Permission.LIBRARY_SCAN) {
            /** Rebuilds the search index from all libraries without reading audio files. */
            post("/library/search/rebuild") {
                libraryService.rebuildSearchIndex()
                call.respond(HttpStatusCode.OK, MessageResponse("Search index rebuilt"))
            }

            /**
             * Registers a new music library root directory.
             */
            post("/libraries") {
                val request = call.receive<CreateLibraryRequest>()
                call.respond(HttpStatusCode.Created, libraryService.createLibrary(request))
            }

            /**
             * Updates a music library's name, root path, readonly flag, or enabled status.
             */
            patch("/libraries/{id}") {
                val libraryId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Library id is required")
                val request = call.receive<UpdateLibraryRequest>()
                call.respond(HttpStatusCode.OK, libraryService.updateLibrary(libraryId, request))
            }

            /**
             * Deletes a music library and removes its indexed catalog entries (files on disk are untouched).
             */
            delete("/libraries/{id}") {
                val libraryId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Library id is required")
                libraryService.deleteLibrary(libraryId)
                call.respond(HttpStatusCode.OK, MessageResponse("Library deleted"))
            }

            /**
             * Triggers an asynchronous library scan job.
             */
            post("/libraries/{id}/scan") {
                val principal = call.currentUser()
                val libraryId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Library id is required")
                val body = call.receiveText()
                val request = if (body.isBlank()) TriggerScanRequest() else Json.decodeFromString<TriggerScanRequest>(body)
                call.respond(HttpStatusCode.Accepted, libraryService.triggerScan(libraryId, request, principal))
            }

            /**
             * Requests cancellation of an active scan job for a library.
             */
            post("/libraries/{id}/scan/cancel") {
                val libraryId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Library id is required")
                libraryService.cancelScan(libraryId)
                call.respond(HttpStatusCode.OK, MessageResponse("Scan cancellation requested"))
            }

            /**
             * Updates smart artist name splitting rules used during future scans.
             */
            put("/libraries/settings/artist-split") {
                val config = call.receive<ArtistSplitConfig>()
                call.respond(HttpStatusCode.OK, libraryService.updateArtistSplitConfig(config))
            }
        }
    }
}

private fun parseContentTypeSafe(raw: String, fallback: ContentType): ContentType =
    runCatching { ContentType.parse(raw) }.getOrDefault(fallback)

private fun matchesIfNoneMatch(headerValue: String?, currentEtag: String): Boolean {
    if (headerValue.isNullOrBlank()) return false
    val normalizedCurrent = currentEtag.removePrefix("W/")
    return headerValue.split(',').any { rawCandidate ->
        val candidate = rawCandidate.trim()
        candidate == "*" || candidate.removePrefix("W/") == normalizedCurrent
    }
}
