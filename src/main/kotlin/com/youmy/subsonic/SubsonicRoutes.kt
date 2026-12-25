package com.youmy.subsonic

import com.youmy.auth.SUBSONIC_AUTH_NAME
import com.youmy.auth.SubsonicPrincipal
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
import io.ktor.server.auth.principal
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
             * Returns server license details (always valid for self-hosted Miusk).
             */
            subsonicGetPost("/getLicense") {
                call.respondSubsonicLicense(subsonicService.getLicense())
            }

            /**
             * Returns details about the given user (or the authenticated caller).
             */
            subsonicGetPost("/getUser") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val username = call.subsonicParams()["username"]
                    call.respondSubsonicUser(subsonicService.getUser(principal, username))
                }
            }

            /**
             * Returns all enabled music folders (libraries).
             */
            subsonicGetPost("/getMusicFolders") {
                handleSubsonic(call) {
                    call.respondSubsonicMusicFolders(subsonicService.getMusicFolders())
                }
            }

            /**
             * Returns all genres with song and album counts.
             */
            subsonicGetPost("/getGenres") {
                handleSubsonic(call) {
                    call.respondSubsonicGenres(subsonicService.getGenres())
                }
            }

            /**
             * Returns all artists grouped alphabetically into Subsonic index buckets.
             */
            subsonicGetPost("/getArtists") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val musicFolderId = call.subsonicParams()["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() }
                    val payload = subsonicService.getArtists(principal.userId, musicFolderId)
                    call.respondSubsonicArtists(payload)
                }
            }

            /**
             * Returns details for a single ID3 artist including associated albums.
             */
            subsonicGetPost("/getArtist") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val artistId = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                    call.respondSubsonicArtist(subsonicService.getArtist(principal.userId, artistId))
                }
            }

            /**
             * Returns a filtered, sorted list of ID3 albums.
             */
            subsonicGetPost("/getAlbumList2") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    val typeRaw = params["type"]?.trim()?.takeIf { it.isNotEmpty() }
                    val size = params["size"]?.toIntOrNull() ?: 10
                    val offset = params["offset"]?.toIntOrNull() ?: 0
                    val fromYear = params["fromYear"]?.toIntOrNull()
                    val toYear = params["toYear"]?.toIntOrNull()
                    val genre = params["genre"]
                    val musicFolderId = params["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() }
                    val albums = subsonicService.getAlbumList2(
                        userId = principal.userId,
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
                    val principal = call.requireSubsonicPrincipal()
                    val albumId = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                    val album = subsonicService.getAlbum(principal.userId, albumId)
                    call.respondSubsonicAlbum(album)
                }
            }

            /**
             * Returns metadata for a single song.
             */
            subsonicGetPost("/getSong") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val songId = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                    call.respondSubsonicSong(subsonicService.getSong(principal.userId, songId))
                }
            }

            /**
             * Returns random songs matching optional genre, year range, and music folder filters.
             */
            subsonicGetPost("/getRandomSongs") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    val songs = subsonicService.getRandomSongs(
                        userId = principal.userId,
                        size = params["size"]?.toIntOrNull() ?: 10,
                        genre = params["genre"],
                        fromYear = params["fromYear"]?.toIntOrNull(),
                        toYear = params["toYear"]?.toIntOrNull(),
                        musicFolderId = params["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() },
                    )
                    call.respondSubsonicRandomSongs(songs)
                }
            }

            /**
             * Returns songs matching the requested genre name.
             */
            subsonicGetPost("/getSongsByGenre") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    val songs = subsonicService.getSongsByGenre(
                        userId = principal.userId,
                        genre = params["genre"],
                        count = params["count"]?.toIntOrNull() ?: 10,
                        offset = params["offset"]?.toIntOrNull() ?: 0,
                        musicFolderId = params["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() },
                    )
                    call.respondSubsonicSongsByGenre(songs)
                }
            }

            /**
             * Returns structured synced or unsynced lyrics for a song (OpenSubsonic songLyrics v1).
             */
            subsonicGetPost("/getLyricsBySongId") {
                handleSubsonic(call) {
                    val songId = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                    call.respondSubsonicLyricsList(subsonicService.getLyricsBySongId(songId))
                }
            }

            /**
             * Searches artists, albums, and songs (empty query returns paginated full catalog).
             */
            subsonicGetPost("/search3") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    val rawQuery = params["query"]
                    val result = subsonicService.search3(
                        userId = principal.userId,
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
             * Marks tracks, albums, or artists as starred for the current user.
             */
            subsonicGetPost("/star") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    subsonicService.star(
                        userId = principal.userId,
                        ids = params.getAll("id").orEmpty(),
                        albumIds = params.getAll("albumId").orEmpty(),
                        artistIds = params.getAll("artistId").orEmpty(),
                    )
                    call.respondSubsonicPing()
                }
            }

            /**
             * Removes stars from tracks, albums, or artists for the current user.
             */
            subsonicGetPost("/unstar") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    subsonicService.unstar(
                        userId = principal.userId,
                        ids = params.getAll("id").orEmpty(),
                        albumIds = params.getAll("albumId").orEmpty(),
                        artistIds = params.getAll("artistId").orEmpty(),
                    )
                    call.respondSubsonicPing()
                }
            }

            /**
             * Returns starred artists, albums, and songs for the current user.
             */
            subsonicGetPost("/getStarred2") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val musicFolderId = call.subsonicParams()["musicFolderId"]?.trim()?.takeIf { it.isNotEmpty() }
                    call.respondSubsonicStarred2(subsonicService.getStarred2(principal.userId, musicFolderId))
                }
            }

            /**
             * Reports playback of one or more tracks (records play count when submission=true).
             */
            subsonicGetPost("/scrobble") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    val ids = params.getAll("id").orEmpty()
                    val times = params.getAll("time").orEmpty().map { it.toLongOrNull() }
                    val submission = params["submission"]?.toBooleanStrictOrNull() ?: true
                    subsonicService.scrobble(principal.userId, ids, times, submission)
                    call.respondSubsonicPing()
                }
            }

            /**
             * Returns playlists visible to the current user.
             */
            subsonicGetPost("/getPlaylists") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val username = call.subsonicParams()["username"]
                    call.respondSubsonicPlaylists(subsonicService.getPlaylists(principal, username))
                }
            }

            /**
             * Returns a single playlist with its ordered song entries.
             */
            subsonicGetPost("/getPlaylist") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val id = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                    call.respondSubsonicPlaylist(subsonicService.getPlaylist(principal, id))
                }
            }

            /**
             * Creates a new playlist or replaces an existing playlist's songs.
             */
            subsonicGetPost("/createPlaylist") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    val playlist = subsonicService.createPlaylist(
                        principal = principal,
                        playlistId = params["playlistId"]?.trim()?.takeIf { it.isNotEmpty() },
                        name = params["name"],
                        songIds = params.getAll("songId").orEmpty(),
                    )
                    call.respondSubsonicPlaylist(playlist)
                }
            }

            /**
             * Updates playlist metadata and adds/removes songs by id or 0-based position.
             */
            subsonicGetPost("/updatePlaylist") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val params = call.subsonicParams()
                    val playlistId = params["playlistId"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'playlistId' is missing")
                    subsonicService.updatePlaylist(
                        principal = principal,
                        playlistId = playlistId,
                        name = params["name"],
                        comment = params["comment"],
                        isPublic = params["public"]?.toBooleanStrictOrNull(),
                        songIdsToAdd = params.getAll("songIdToAdd").orEmpty(),
                        songIndexesToRemove = params.getAll("songIndexToRemove").orEmpty().mapNotNull { it.toIntOrNull() },
                    )
                    call.respondSubsonicPing()
                }
            }

            /**
             * Deletes a playlist owned by the current user.
             */
            subsonicGetPost("/deletePlaylist") {
                handleSubsonic(call) {
                    val principal = call.requireSubsonicPrincipal()
                    val id = call.subsonicParams()["id"]?.trim()?.takeIf { it.isNotEmpty() }
                        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                    subsonicService.deletePlaylist(principal, id)
                    call.respondSubsonicPing()
                }
            }

            /**
             * Serves cover artwork by artwork, album, track, artist, or playlist id with optional resize.
             */
            subsonicMediaEndpoint(
                path = "/getCoverArt",
                getHandler = {
                    handleSubsonic(call) {
                        val params = call.subsonicParams()
                        val id = params["id"]?.trim()?.takeIf { it.isNotEmpty() }
                            ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
                        val size = params["size"]?.toIntOrNull()
                        val resolved = subsonicService.resolveCoverArt(call.requireSubsonicPrincipal(), id, size)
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
                        val resolved = subsonicService.resolveCoverArt(call.requireSubsonicPrincipal(), id, size)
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

private fun ApplicationCall.requireSubsonicPrincipal(): SubsonicPrincipal =
    principal<SubsonicPrincipal>()
        ?: throw SubsonicApiException(40, "Wrong username or password")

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
