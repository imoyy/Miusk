package com.youmy.subsonic

import com.youmy.auth.SUBSONIC_AUTH_NAME
import com.youmy.auth.subsonicParams
import com.youmy.common.NotFoundApiException
import com.youmy.common.ValidationException
import com.youmy.library.ArtworkStore
import com.youmy.library.AudioHeadContent
import com.youmy.library.LockedFileAudioContent
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.OutgoingContent
import io.ktor.server.application.ApplicationCall
import io.ktor.server.auth.authenticate
import io.ktor.server.http.content.LocalFileContent
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.head
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import java.nio.file.Files

fun Route.configureSubsonicRoutes(subsonicService: SubsonicService) {
    route("/rest") {
        authenticate(SUBSONIC_AUTH_NAME) {
            /**
             * OpenSubsonic ping endpoint for client connectivity and credential verification.
             */
            subsonicGetPost("/ping") {
                call.respondSubsonicPing()
            }

            /**
             * Declares supported OpenSubsonic protocol extensions.
             */
            subsonicGetPost("/getOpenSubsonicExtensions") {
                call.respondSubsonicExtensions(subsonicService.supportedExtensions())
            }

            /**
             * Returns all artists grouped alphabetically into Subsonic index buckets.
             */
            subsonicGetPost("/getArtists") {
                handleSubsonic(call) {
                    val musicFolderId = call.subsonicParams()["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() }
                    val payload = subsonicService.getArtists(musicFolderId)
                    call.respondSubsonicArtists(payload)
                }
            }

            /**
             * Returns a filtered, sorted list of ID3 albums.
             */
            subsonicGetPost("/getAlbumList2") {
                handleSubsonic(call) {
                    val params = call.subsonicParams()
                    val typeRaw = params["type"]?.trim()?.takeIf { it.isNotEmpty() }
                    val size = params["size"]?.toIntOrNull() ?: 10
                    val offset = params["offset"]?.toIntOrNull() ?: 0
                    val fromYear = params["fromYear"]?.toIntOrNull()
                    val toYear = params["toYear"]?.toIntOrNull()
                    val genre = params["genre"]
                    val musicFolderId = params["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() }
                    val albums = subsonicService.getAlbumList2(
                        typeRaw = typeRaw,
                        size = size,
                        offset = offset,
                        fromYear = fromYear,
                        toYear = toYear,
                        genre = genre,
                        musicFolderId = musicFolderId,
                    )
                    call.respondSubsonicAlbumList2(albums)
                }
            }

            /**
             * Returns details for a single ID3 album including ordered track listing.
             */
            subsonicGetPost("/getAlbum") {
                handleSubsonic(call) {
                    val albumId = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                    val album = subsonicService.getAlbum(albumId)
                    call.respondSubsonicAlbum(album)
                }
            }

            /**
             * Searches artists, albums, and songs (empty query returns paginated full catalog).
             */
            subsonicGetPost("/search3") {
                handleSubsonic(call) {
                    val params = call.subsonicParams()
                    val rawQuery = params["query"]
                    val result = subsonicService.search3(
                        rawQuery = rawQuery,
                        artistCount = params["artistCount"]?.toIntOrNull() ?: 20,
                        artistOffset = params["artistOffset"]?.toIntOrNull() ?: 0,
                        albumCount = params["albumCount"]?.toIntOrNull() ?: 20,
                        albumOffset = params["albumOffset"]?.toIntOrNull() ?: 0,
                        songCount = params["songCount"]?.toIntOrNull() ?: 20,
                        songOffset = params["songOffset"]?.toIntOrNull() ?: 0,
                        musicFolderId = params["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() },
                    )
                    call.respondSubsonicSearchResult3(result)
                }
            }

            /**
             * Serves cover artwork by artwork, album, track, or artist id with optional square-bounding resize.
             */
            subsonicMediaEndpoint(
                path = "/getCoverArt",
                getHandler = {
                    handleSubsonic(call) {
                        val params = call.subsonicParams()
                        val id = params["id"]?.trim()?.takeIf { it.isNotEmpty() }
                            ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                        val size = params["size"]?.toIntOrNull()
                        val resolved = subsonicService.resolveCoverArt(id, size)
                        applyCoverArtSecurityHeaders(call, resolved.etag)
                        if (matchesIfNoneMatch(call.request.headers[HttpHeaders.IfNoneMatch], resolved.etag)) {
                            call.respond(HttpStatusCode.NotModified)
                            return@handleSubsonic
                        }
                        val safeMime = ArtworkStore.normalizeSafeMimeOrNull(resolved.mimeType)
                        val contentType = if (safeMime != null) {
                            parseContentTypeSafe(safeMime, ContentType.Application.OctetStream)
                        } else {
                            call.response.header(HttpHeaders.ContentDisposition, "attachment")
                            ContentType.Application.OctetStream
                        }
                        when (resolved) {
                            is ResolvedCoverArt.OriginalFile ->
                                call.respond(LocalFileContent(resolved.path.toFile(), contentType))
                            is ResolvedCoverArt.ScaledBytes ->
                                call.respondBytes(resolved.bytes, contentType, HttpStatusCode.OK)
                        }
                    }
                },
                headHandler = {
                    handleSubsonic(call) {
                        val params = call.subsonicParams()
                        val id = params["id"]?.trim()?.takeIf { it.isNotEmpty() }
                            ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                        val size = params["size"]?.toIntOrNull()
                        val resolved = subsonicService.resolveCoverArt(id, size)
                        applyCoverArtSecurityHeaders(call, resolved.etag)
                        if (matchesIfNoneMatch(call.request.headers[HttpHeaders.IfNoneMatch], resolved.etag)) {
                            call.respond(HttpStatusCode.NotModified)
                            return@handleSubsonic
                        }
                        val safeMime = ArtworkStore.normalizeSafeMimeOrNull(resolved.mimeType)
                        val contentType = if (safeMime != null) {
                            parseContentTypeSafe(safeMime, ContentType.Application.OctetStream)
                        } else {
                            call.response.header(HttpHeaders.ContentDisposition, "attachment")
                            ContentType.Application.OctetStream
                        }
                        val contentLength = when (resolved) {
                            is ResolvedCoverArt.OriginalFile -> Files.size(resolved.path)
                            is ResolvedCoverArt.ScaledBytes -> resolved.bytes.size.toLong()
                        }
                        call.respond(
                            object : OutgoingContent.NoContent() {
                                override val status: HttpStatusCode = HttpStatusCode.OK
                                override val contentType: ContentType = contentType
                                override val contentLength: Long = contentLength
                            },
                        )
                    }
                },
            )

            /**
             * Streams audio bytes with HTTP Range support (206 Partial Content).
             */
            subsonicMediaEndpoint(
                path = "/stream",
                getHandler = {
                    handleSubsonic(call) {
                        val trackId = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                            ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                        val stream = subsonicService.resolveStream(trackId)
                        val contentType = parseContentTypeSafe(stream.mimeType, ContentType.Application.OctetStream)
                        call.respond(
                            LockedFileAudioContent(
                                path = stream.path,
                                contentType = contentType,
                                contentLength = stream.fileSize,
                                lockManager = subsonicService.fileLockManager,
                                coroutineScope = call,
                                etag = stream.etag,
                                lastModifiedMs = stream.lastModifiedMs,
                                fileName = stream.fileName,
                            ),
                        )
                    }
                },
                headHandler = {
                    handleSubsonic(call) {
                        val trackId = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                            ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                        val stream = subsonicService.resolveStream(trackId)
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
                },
            )
        }
    }
}

private fun Route.subsonicGetPost(
    path: String,
    handler: suspend io.ktor.server.routing.RoutingContext.() -> Unit,
) {
    get(path, handler)
    post(path, handler)
    get("$path.view", handler)
    post("$path.view", handler)
}

private fun Route.subsonicMediaEndpoint(
    path: String,
    getHandler: suspend io.ktor.server.routing.RoutingContext.() -> Unit,
    headHandler: suspend io.ktor.server.routing.RoutingContext.() -> Unit,
) {
    get(path, getHandler)
    post(path, getHandler)
    head(path, headHandler)
    get("$path.view", getHandler)
    post("$path.view", getHandler)
    head("$path.view", headHandler)
}

private suspend fun handleSubsonic(
    call: ApplicationCall,
    block: suspend () -> Unit,
) {
    try {
        block()
    } catch (ex: SubsonicApiException) {
        call.respondSubsonicError(ex.code, ex.message)
    } catch (ex: NotFoundApiException) {
        call.respondSubsonicError(70, ex.message)
    } catch (ex: ValidationException) {
        call.respondSubsonicError(10, ex.message)
    }
}

private fun applyCoverArtSecurityHeaders(call: ApplicationCall, etag: String) {
    call.response.header(HttpHeaders.ETag, etag)
    call.response.header(HttpHeaders.CacheControl, "private, max-age=31536000, immutable")
    call.response.header("X-Content-Type-Options", "nosniff")
    call.response.header("Content-Security-Policy", "default-src 'none'; sandbox")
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
