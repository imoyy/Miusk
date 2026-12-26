package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.RegisterRequest
import com.youmy.library.AlbumDetailResponse
import com.youmy.library.ArtistDetailResponse
import com.youmy.library.ArtistPageResponse
import com.youmy.library.ArtistSplitConfig
import com.youmy.library.ArtworkSourceType
import com.youmy.library.ArtworkStore
import com.youmy.library.CreateLibraryRequest
import com.youmy.library.GenreListResponse
import com.youmy.library.LibraryListResponse
import com.youmy.library.LibraryStatsResponse
import com.youmy.library.LyricsListResponse
import com.youmy.library.ScanJobDetailResponse
import com.youmy.library.ScanJobResponse
import com.youmy.library.ScanStatus
import com.youmy.library.ScanType
import com.youmy.library.SearchResponse
import com.youmy.library.TrackDetailResponse
import com.youmy.library.TrackPageResponse
import com.youmy.library.TriggerScanRequest
import com.youmy.config.AppConfig
import com.youmy.db.DatabaseFactory
import com.youmy.library.AllLibraryTables
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.head
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.prepareGet
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.config.MapApplicationConfig
import io.ktor.utils.io.readUTF8Line
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.nio.file.Path
import java.sql.DriverManager
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class LibraryRoutesTest {
    @Test
    fun `library scan, rbac, search, metadata detail, and http range streaming work end to end`() = withTempDataDir { tempDir ->
        val musicDir = tempDir.resolve("music")
        val cacheDir = tempDir.resolve("cache")
        Files.createDirectories(musicDir)
        Files.createDirectories(cacheDir)

        val wavBytes = buildTestWav(
            title = "千里之外",
            artist = "周杰伦 / 费玉清",
            album = "依然范特西",
            year = "2006",
            genre = "Pop",
        )
        val wavFile = musicDir.resolve("far_away.wav")
        Files.write(wavFile, wavBytes)
        Files.writeString(
            musicDir.resolve("far_away.lrc"),
            "[00:01.00]屋檐如悬崖 风铃如沧海\n",
            Charsets.UTF_8,
        )

        testMiuskApplication(
            dataDir = tempDir.resolve("data"),
            overrides = mapOf(
                "miusk.paths.musicDir" to musicDir.toAbsolutePath().toString(),
                "miusk.paths.cacheDir" to cacheDir.toAbsolutePath().toString(),
            ),
        ) {
            val client = jsonClient()

            // First user is ADMIN; second user is regular USER.
            val adminAuth = client.post("/api/v1/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest("admin", "StrongPass123!"))
            }.body<AuthResponse>()
            val userAuth = client.post("/api/v1/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest("listener", "StrongPass123!"))
            }.body<AuthResponse>()

            // Default local library exists immediately.
            val libraries = client.get("/api/v1/libraries") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.also {
                assertEquals(HttpStatusCode.OK, it.status)
            }.body<LibraryListResponse>()
            assertEquals(1, libraries.libraries.size)
            val libId = libraries.libraries.first().id

            // RBAC: regular USER cannot create library or trigger scan.
            val userCreateStatus = client.post("/api/v1/libraries") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
                contentType(ContentType.Application.Json)
                setBody(CreateLibraryRequest(name = "Denied", rootUri = tempDir.resolve("other").toString()))
            }.status
            assertEquals(HttpStatusCode.Forbidden, userCreateStatus)

            val userScanStatus = client.post("/api/v1/libraries/$libId/scan") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
                contentType(ContentType.Application.Json)
                setBody(TriggerScanRequest())
            }.status
            assertEquals(HttpStatusCode.Forbidden, userScanStatus)

            // ADMIN updates artist split config and verifies persistence.
            val customSplit = ArtistSplitConfig(
                enabled = true,
                separators = listOf(" / ", ";", "、"),
                whitelist = listOf("AC/DC"),
                splitBracketedFeatures = true,
            )
            val updatedSplit = client.put("/api/v1/libraries/settings/artist-split") {
                header(HttpHeaders.Authorization, "Bearer ${adminAuth.accessToken}")
                contentType(ContentType.Application.Json)
                setBody(customSplit)
            }.also {
                assertEquals(HttpStatusCode.OK, it.status)
            }.body<ArtistSplitConfig>()
            assertEquals(customSplit.separators, updatedSplit.separators)

            // ADMIN triggers scan and polls until COMPLETED.
            val scanJob = client.post("/api/v1/libraries/$libId/scan") {
                header(HttpHeaders.Authorization, "Bearer ${adminAuth.accessToken}")
                contentType(ContentType.Application.Json)
                setBody(TriggerScanRequest())
            }.also {
                assertEquals(HttpStatusCode.Accepted, it.status)
            }.body<ScanJobResponse>()

            val finalDetail = awaitScan(client, adminAuth.accessToken, scanJob.id)
            assertEquals(ScanStatus.COMPLETED, finalDetail.job.status)
            assertEquals(1, finalDetail.job.addedCount)

            // Stats reflect split artists (2) while preserving 1 track and 1 album.
            val stats = client.get("/api/v1/library/stats") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<LibraryStatsResponse>()
            assertEquals(1L, stats.trackCount)
            assertEquals(1L, stats.albumCount)
            assertEquals(2L, stats.artistCount)

            // Track page & detail.
            val trackPage = client.get("/api/v1/tracks") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<TrackPageResponse>()
            assertEquals(1L, trackPage.total)
            val track = trackPage.items.first()
            assertEquals("千里之外", track.title)
            assertEquals("周杰伦 / 费玉清", track.displayArtist)

            val trackDetail = client.get("/api/v1/tracks/${track.id}") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<TrackDetailResponse>()
            assertEquals(2, trackDetail.credits.size)
            assertEquals(1, trackDetail.lyrics.size)
            assertTrue(trackDetail.lyrics.first().isSynced)
            assertNotNull(trackDetail.album)

            val albumDetail = client.get("/api/v1/albums/${trackDetail.album.id}") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<AlbumDetailResponse>()
            assertEquals("依然范特西", albumDetail.album.title)
            assertEquals(1, albumDetail.tracks.size)

            val artistId = trackDetail.credits.first().artistId
            val artistDetail = client.get("/api/v1/artists/$artistId") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<ArtistDetailResponse>()
            assertEquals(1, artistDetail.tracks.size)

            val genres = client.get("/api/v1/genres") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<GenreListResponse>()
            assertEquals(1, genres.genres.size)
            assertEquals("Pop", genres.genres.first().name)

            // Search: 3+ char FTS5 trigram and 2-char CJK LIKE fallback.
            val ftsSearch = client.get("/api/v1/search?q=周杰伦") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<SearchResponse>()
            assertTrue(ftsSearch.artists.any { it.name == "周杰伦" })
            assertTrue(ftsSearch.tracks.any { it.id == track.id })

            val shortSearch = client.get("/api/v1/search?q=千里") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }.body<SearchResponse>()
            assertTrue(shortSearch.tracks.any { it.id == track.id })

            // HTTP Range streaming: 206 Partial Content.
            val partialResponse = client.get("/api/v1/tracks/${track.id}/stream") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
                header(HttpHeaders.Range, "bytes=0-15")
            }
            assertEquals(HttpStatusCode.PartialContent, partialResponse.status)
            assertEquals("bytes", partialResponse.headers[HttpHeaders.AcceptRanges])
            assertEquals("bytes 0-15/${wavBytes.size}", partialResponse.headers[HttpHeaders.ContentRange])
            val slice = partialResponse.readRawBytes()
            assertEquals(16, slice.size)
            assertEquals("RIFF", String(slice, 0, 4, Charsets.US_ASCII))

            // HEAD request returns Content-Length and Accept-Ranges.
            val headResponse = client.head("/api/v1/tracks/${track.id}/stream") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
            }
            assertEquals(HttpStatusCode.OK, headResponse.status)
            assertEquals("bytes", headResponse.headers[HttpHeaders.AcceptRanges])
            assertEquals(wavBytes.size.toString(), headResponse.headers[HttpHeaders.ContentLength])

            // Out-of-bounds Range returns 416 Range Not Satisfiable.
            val invalidRange = client.get("/api/v1/tracks/${track.id}/stream") {
                header(HttpHeaders.Authorization, "Bearer ${userAuth.accessToken}")
                header(HttpHeaders.Range, "bytes=999999-1000000")
            }
            assertEquals(HttpStatusCode.RequestedRangeNotSatisfiable, invalidRange.status)

            // OpenAPI endpoint remains healthy with SSE route ignored.
            val openApiResponse = client.get("/openapi")
            assertEquals(HttpStatusCode.OK, openApiResponse.status)
        }
    }

    private suspend fun awaitScan(client: HttpClient, token: String, id: String): ScanJobDetailResponse {
        repeat(250) {
            val detail = client.get("/api/v1/libraries/scans/$id") {
                header(HttpHeaders.Authorization, "Bearer $token")
            }.body<ScanJobDetailResponse>()
            if (detail.job.finishedAt != null) return detail
            delay(20)
        }
        error("Scan $id did not finish")
    }

    private inner class LibraryFixture(val client: HttpClient, val music: Path, val token: String, val id: String) {
        val scanPath = "/api/v1/libraries/$id/scan"

        suspend inline fun <reified T> get(path: String): T = client.get("/api/v1/$path") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }.body()

        suspend fun trigger(request: TriggerScanRequest) = client.post(scanPath) {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(request)
        }

        suspend fun scan(request: TriggerScanRequest = TriggerScanRequest(), expected: ScanStatus = ScanStatus.COMPLETED): ScanJobResponse {
            val response = trigger(request)
            assertEquals(HttpStatusCode.Accepted, response.status)
            val job = awaitScan(client, token, response.body<ScanJobResponse>().id).job
            assertEquals(expected, job.status, job.errorMessage)
            return job
        }

        fun execute(sql: String) {
            DriverManager.getConnection("jdbc:sqlite:${music.parent.resolve("data/miusk.db")}").use { db ->
                db.createStatement().use { it.execute(sql) }
            }
        }
    }

    private fun withLibrary(block: suspend LibraryFixture.() -> Unit) = withTempDataDir { temp ->
        val music = Files.createDirectories(temp.resolve("music"))
        Files.write(music.resolve("one.wav"), buildTestWav("First song", "Artist One", "Album One", "2020", "Pop"))
        val config = mapOf(
            "miusk.paths.musicDir" to music.toString(),
            "miusk.paths.cacheDir" to temp.resolve("cache").toString(),
        )
        testMiuskApplication(temp.resolve("data"), config) {
            val client = jsonClient()
            val auth = client.post("/api/v1/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest("admin", "StrongPass123!"))
            }.body<AuthResponse>()
            val libraries = client.get("/api/v1/libraries") {
                header(HttpHeaders.Authorization, "Bearer ${auth.accessToken}")
            }.body<LibraryListResponse>()
            LibraryFixture(client, music, auth.accessToken, libraries.libraries.single().id).block()
        }
    }

    @Test
    fun `target scans isolate files and reject ambiguous scope`() = withLibrary {
        val dir = Files.createDirectory(music.resolve("disc"))
        Files.copy(music.resolve("one.wav"), dir.resolve("two.wav"))
        assertEquals(2, scan().addedCount)
        for (request in listOf(
            TriggerScanRequest(ScanType.FULL, "disc"),
            TriggerScanRequest(ScanType.INCREMENTAL, "disc"),
            TriggerScanRequest(ScanType.TARGET_PATH),
            TriggerScanRequest(ScanType.TARGET_PATH, "../outside"),
        )) {
            assertEquals(HttpStatusCode.BadRequest, trigger(request).status)
        }
        val malformed = client.post(scanPath) {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody("{")
        }
        assertEquals(HttpStatusCode.BadRequest, malformed.status)
        Files.delete(music.resolve("one.wav"))
        val partial = scan(TriggerScanRequest(ScanType.TARGET_PATH, "disc"))
        assertEquals(1, partial.totalFiles)
        assertEquals(0, partial.missingCount)
        assertEquals(2L, get<TrackPageResponse>("tracks").total)
        assertEquals(1, scan().missingCount)
        assertEquals(1L, get<TrackPageResponse>("tracks").total)
    }

    @Test
    fun `sidecar additions changes removals and moves refresh metadata on the same track`() = withLibrary {
        scan()
        val track = get<TrackPageResponse>("tracks").items.single()
        val path = "tracks/${track.id}"
        val lrc = music.resolve("one.lrc")
        val cover = music.resolve("folder.jpg")
        Files.writeString(lrc, "first")
        Files.write(cover, byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte(), 1))
        assertEquals(1, scan(TriggerScanRequest(ScanType.TARGET_PATH, "one.wav")).updatedCount)
        val first = get<TrackDetailResponse>(path)
        assertEquals("first", first.lyrics.single().content)
        assertNotNull(first.track.artworkId)
        assertEquals(1, scan().unchangedCount)
        Files.writeString(lrc, "second")
        assertEquals(1, scan().updatedCount)
        assertEquals("second", get<TrackDetailResponse>(path).lyrics.single().content)
        Files.write(cover, byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte(), 2, 3))
        assertEquals(1, scan().updatedCount)
        val updated = get<TrackDetailResponse>(path)
        assertNotEquals(first.track.artworkId, updated.track.artworkId)
        assertEquals(updated.track.artworkId, updated.album?.artworkId)
        Files.delete(cover)
        Files.delete(lrc)
        assertEquals(1, scan().updatedCount)
        val cleared = get<TrackDetailResponse>(path)
        assertNull(cleared.track.artworkId)
        assertNull(cleared.album?.artworkId)
        assertTrue(cleared.lyrics.isEmpty())
        val dir = Files.createDirectory(music.resolve("new"))
        Files.move(music.resolve("one.wav"), dir.resolve("moved.wav"))
        Files.writeString(dir.resolve("moved.lrc"), "moved")
        assertEquals(1, scan().updatedCount)
        assertEquals("moved", get<TrackDetailResponse>(path).lyrics.single().content)
    }

    @Test
    fun `index failure rolls back catalog batch and rebuild restores search without audio files`() = withLibrary {
        scan()
        val original = get<TrackPageResponse>("tracks").items.single()
        execute("DROP TABLE library_search_fts")
        Files.write(music.resolve("two.wav"), buildTestWav("Second track", "Artist Two", "Other", "2021", "Pop"))
        scan(expected = ScanStatus.FAILED)
        assertEquals(1L, get<TrackPageResponse>("tracks").total)
        Files.delete(music.resolve("one.wav"))
        val rebuild = "/api/v1/library/search/rebuild"
        val user = client.post("/api/v1/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("listener", "StrongPass123!"))
        }.body<AuthResponse>()
        assertEquals(HttpStatusCode.Forbidden, client.post(rebuild) {
            header(HttpHeaders.Authorization, "Bearer ${user.accessToken}")
        }.status)
        repeat(2) {
            assertEquals(HttpStatusCode.OK, client.post(rebuild) {
                header(HttpHeaders.Authorization, "Bearer $token")
            }.status)
        }
        assertEquals(original.id, get<SearchResponse>("search?q=First").tracks.single().id)
        assertEquals(1, get<SearchResponse>("search?q=Album").albums.size)
        assertEquals(1, get<SearchResponse>("search?q=Artist").artists.size)
        assertEquals(1, scan().addedCount)
        assertTrue(get<SearchResponse>("search?q=First").tracks.isEmpty())
        assertEquals(1, get<SearchResponse>("search?q=Second").tracks.size)
    }

    @Test
    fun `startup finalizes abandoned jobs and preserves terminal jobs`() = withTempDataDir { temp ->
        testMiuskApplication(temp) { client.get("/health") }
        DriverManager.getConnection("jdbc:sqlite:${temp.resolve("miusk.db")}").use { db ->
            db.createStatement().use { statement ->
                statement.executeUpdate("""
                    INSERT INTO scan_jobs(id, status, scanned_files) VALUES
                    ('a', 'QUEUED', 0), ('b', 'RUNNING', 17), ('c', 'COMPLETED', 42)
                """.trimIndent())
            }
        }
        testMiuskApplication(temp) { client.get("/health") }
        DriverManager.getConnection("jdbc:sqlite:${temp.resolve("miusk.db")}").use { db ->
            db.createStatement().use { statement ->
                statement.executeQuery("SELECT * FROM scan_jobs ORDER BY id").use { rows ->
                    for (count in listOf(0, 17)) {
                        assertTrue(rows.next())
                        assertEquals("FAILED", rows.getString("status"))
                        assertEquals(count, rows.getInt("scanned_files"))
                        assertNotNull(rows.getString("error_message"))
                        assertTrue(rows.getLong("finished_at") > 0)
                    }
                    assertTrue(rows.next())
                    assertEquals("COMPLETED", rows.getString("status"))
                }
            }
        }
    }

    @Test
    fun `stream endpoint rejects symlink escaping library root`() = withLibrary {
        scan()
        val track = get<TrackPageResponse>("tracks").items.single()
        val secretFile = music.parent.resolve("secret.txt")
        Files.writeString(secretFile, "super-secret-data")
        val trackFile = music.resolve("one.wav")
        Files.delete(trackFile)
        val symlinkCreated = runCatching {
            Files.createSymbolicLink(trackFile, secretFile)
        }.isSuccess
        if (symlinkCreated) {
            val res = client.get("/api/v1/tracks/${track.id}/stream") {
                header(HttpHeaders.Authorization, "Bearer $token")
            }
            assertEquals(HttpStatusCode.NotFound, res.status)
            assertTrue(String(res.readRawBytes()).contains("TRACK_FILE_MISSING"))
        }
    }

    @Test
    fun `artwork thumbnails preserve aspect ratio and have separate cache validators`() = withLibrary {
        val cover = java.awt.image.BufferedImage(512, 256, java.awt.image.BufferedImage.TYPE_INT_RGB)
        javax.imageio.ImageIO.write(cover, "png", music.resolve("cover.png").toFile())
        scan()
        val artworkId = assertNotNull(get<TrackPageResponse>("tracks").items.single().artworkId)
        val url = "/api/v1/artworks/$artworkId"
        val original = client.get(url) { header(HttpHeaders.Authorization, "Bearer $token") }
        val originalTag = assertNotNull(original.headers[HttpHeaders.ETag])
        val thumbnail = client.get("$url?thumbnail=true") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header(HttpHeaders.IfNoneMatch, originalTag)
        }
        assertEquals(HttpStatusCode.OK, thumbnail.status)
        assertEquals("image/jpeg", thumbnail.headers[HttpHeaders.ContentType])
        val scaled = javax.imageio.ImageIO.read(thumbnail.readRawBytes().inputStream())
        assertEquals(128, scaled.width)
        assertEquals(64, scaled.height)
        val thumbnailTag = assertNotNull(thumbnail.headers[HttpHeaders.ETag])
        assertNotEquals(originalTag, thumbnailTag)
        val cached = client.get("$url?thumbnail=true") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header(HttpHeaders.IfNoneMatch, thumbnailTag)
        }
        assertEquals(HttpStatusCode.NotModified, cached.status)
    }

    @Test
    fun `artwork endpoint enforces safe mime headers, weak etag 304, and store self-heals deleted cache`() = withLibrary {
        val pngBytes = byteArrayOf(
            0x89.toByte(), 'P'.code.toByte(), 'N'.code.toByte(), 'G'.code.toByte(),
            0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
        )
        Files.write(music.resolve("cover.png"), pngBytes)
        scan()
        val track = get<TrackPageResponse>("tracks").items.single()
        val artworkId = assertNotNull(track.artworkId)

        val okRes = client.get("/api/v1/artworks/$artworkId") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, okRes.status)
        assertEquals("image/png", okRes.headers[HttpHeaders.ContentType])
        assertEquals("nosniff", okRes.headers["X-Content-Type-Options"])
        assertEquals("default-src 'none'; sandbox", okRes.headers["Content-Security-Policy"])
        assertEquals("private, max-age=31536000, immutable", okRes.headers[HttpHeaders.CacheControl])
        val etag = assertNotNull(okRes.headers[HttpHeaders.ETag])

        val notModRes = client.get("/api/v1/artworks/$artworkId") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header(HttpHeaders.IfNoneMatch, "W/$etag")
        }
        assertEquals(HttpStatusCode.NotModified, notModRes.status)

        // Legacy unsafe MIME rows (e.g. image/svg+xml) must downgrade to octet-stream attachment.
        execute("UPDATE artworks SET mime_type = 'image/svg+xml' WHERE id = '$artworkId'")
        val svgRes = client.get("/api/v1/artworks/$artworkId") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, svgRes.status)
        assertEquals("application/octet-stream", svgRes.headers[HttpHeaders.ContentType])
        assertEquals("attachment", svgRes.headers[HttpHeaders.ContentDisposition])

        // ArtworkStore rejects SVG uploads and self-heals a deleted cached file.
        val tempDbDir = music.parent.resolve("data")
        val cacheDir = music.parent.resolve("cache")
        val cfg = AppConfig.from(MapApplicationConfig("miusk.paths.dataDir" to tempDbDir.toString()))
        DatabaseFactory.init(cfg, *AllLibraryTables).use { db ->
            val store = ArtworkStore(db, cacheDir.toString())
            runBlocking {
                assertNull(
                    store.store(
                        data = "<svg><script>alert(1)</script></svg>".toByteArray(),
                        mimeType = "image/svg+xml",
                        sourceType = ArtworkSourceType.EMBEDDED,
                    ),
                )
                assertNull(
                    store.store(
                        data = "<svg><script>alert(1)</script></svg>".toByteArray(),
                        mimeType = "image/jpeg",
                        sourceType = ArtworkSourceType.SIDECAR,
                    ),
                )
                val storedId = assertNotNull(
                    store.store(data = pngBytes, mimeType = "image/png", sourceType = ArtworkSourceType.SIDECAR),
                )
                val artworkFiles = Files.walk(cacheDir.resolve("artworks")).use { stream ->
                    stream.filter { Files.isRegularFile(it) }.toList()
                }
                assertTrue(artworkFiles.isNotEmpty())
                artworkFiles.forEach { Files.deleteIfExists(it) }
                val healedId = store.store(
                    data = pngBytes,
                    mimeType = "image/png",
                    sourceType = ArtworkSourceType.SIDECAR,
                )
                assertEquals(storedId, healedId)
                assertTrue(artworkFiles.any { Files.isRegularFile(it) })
            }
        }
    }

    @Test
    fun `track keeps the tagged artist credit while linking individual artists`() = withLibrary {
        fun frame(id: String, text: String): ByteArray {
            val payload = byteArrayOf(3) + text.toByteArray(Charsets.UTF_8)
            return id.toByteArray() + byteArrayOf(0, 0, 0, payload.size.toByte(), 0, 0) + payload
        }
        val frames = frame("TIT2", "Duet") + frame("TPE1", "Alpha feat. Beta") + frame("TXXX", "ARTISTS\u0000Alpha\u0000Beta")
        val header = "ID3".toByteArray() + byteArrayOf(4, 0, 0, 0, 0, 0, frames.size.toByte())
        Files.write(music.resolve("duet.mp3"), header + frames)

        scan()

        val track = get<TrackPageResponse>("tracks").items.single { it.title == "Duet" }
        assertEquals("Alpha feat. Beta", track.displayArtist)
        val credits = get<TrackDetailResponse>("tracks/${track.id}").credits
        assertEquals(listOf("Alpha", "Beta"), credits.map { it.name })
    }

    @Test
    fun `search escapes LIKE wildcards and supports multi-token cross-field queries`() = withLibrary {
        scan()
        assertTrue(get<SearchResponse>("search?q=%25").tracks.isEmpty())
        assertTrue(get<SearchResponse>("search?q=_").tracks.isEmpty())
        val multiToken = get<SearchResponse>("search?q=Artist+First")
        assertEquals(1, multiToken.tracks.size)
        val mixedShortAndLong = get<SearchResponse>("search?q=One+First")
        assertEquals(1, mixedShortAndLong.tracks.size)
    }

    @Test
    fun `sse scan event stream emits snapshot retry and terminal progress with monotonic ids`() = withLibrary {
        val observedIds = mutableListOf<String>()
        var sawSnapshot = false
        var sawRetry = false
        var sawCompleted = false

        coroutineScope {
            val streamJob = async {
                withTimeout(5000) {
                    client.prepareGet("/api/v1/libraries/scans/events") {
                        header(HttpHeaders.Authorization, "Bearer $token")
                    }.execute { response ->
                        assertEquals(HttpStatusCode.OK, response.status)
                        val channel = response.bodyAsChannel()
                        var currentEvent: String? = null
                        while (!sawCompleted) {
                            val line = channel.readUTF8Line() ?: break
                            when {
                                line.startsWith("retry: 3000") -> sawRetry = true
                                line.startsWith("event: ") -> currentEvent = line.removePrefix("event: ").trim()
                                line.startsWith("id: ") -> observedIds += line.removePrefix("id: ").trim()
                                line.startsWith("data: ") -> {
                                    if (currentEvent == "snapshot") sawSnapshot = true
                                    if (currentEvent == "scan_progress" && line.contains("\"COMPLETED\"")) {
                                        sawCompleted = true
                                    }
                                }
                            }
                        }
                    }
                }
            }
            delay(150)
            scan()
            streamJob.await()
        }

        assertTrue(sawSnapshot)
        assertTrue(sawRetry)
        assertTrue(sawCompleted)
        assertTrue(observedIds.isNotEmpty())
        assertEquals(observedIds.size, observedIds.distinct().size)
    }

    @Test
    fun `rbac blocks scan details for regular users, preserves manual lyrics, unifies album counts, and prunes orphans`() = withLibrary {
        val listener = client.post("/api/v1/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("regular-listener", "StrongPass123!"))
        }.body<AuthResponse>()

        // Regular users cannot read scan jobs or scan settings.
        assertEquals(
            HttpStatusCode.Forbidden,
            client.get("/api/v1/libraries/scans") {
                header(HttpHeaders.Authorization, "Bearer ${listener.accessToken}")
            }.status,
        )
        assertEquals(
            HttpStatusCode.Forbidden,
            client.get("/api/v1/libraries/settings/artist-split") {
                header(HttpHeaders.Authorization, "Bearer ${listener.accessToken}")
            }.status,
        )

        scan()
        // Without ALBUMARTIST tag, artist album_count must still match the album detail query (1).
        val artists = get<ArtistPageResponse>("artists")
        assertEquals(1, artists.items.single().albumCount)

        // Manual lyrics must survive a subsequent full rescan.
        val track = get<TrackPageResponse>("tracks").items.single()
        execute(
            """
            INSERT INTO lyrics (id, track_id, lang, format, is_synced, content, source_type, provider_id, is_primary, updated_at)
            VALUES ('manual-1', '${track.id}', 'zh', 'PLAIN', 0, 'Hand-written lyrics', 'MANUAL', NULL, 1, 1000)
            """.trimIndent(),
        )
        scan(TriggerScanRequest(ScanType.FULL))
        val detail = get<TrackDetailResponse>("tracks/${track.id}")
        assertTrue(detail.lyrics.any { it.sourceType.name == "MANUAL" && it.content == "Hand-written lyrics" })

        // Deleting the library prunes orphaned albums, artists, genres, and search index entries.
        val delRes = client.delete("/api/v1/libraries/$id") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, delRes.status)
        val stats = get<LibraryStatsResponse>("library/stats")
        assertEquals(0L, stats.trackCount)
        assertEquals(0L, stats.albumCount)
        assertEquals(0L, stats.artistCount)
        assertEquals(0L, stats.genreCount)
        assertTrue(get<SearchResponse>("search?q=Album").albums.isEmpty())
        assertTrue(get<SearchResponse>("search?q=Artist").artists.isEmpty())
    }

    @Test
    fun `symlinked library root directory is scanned normally`() = withTempDataDir { temp ->
        val realMusic = Files.createDirectories(temp.resolve("real-music"))
        Files.write(realMusic.resolve("linked.wav"), buildTestWav("Linked Song", "Linked Artist", "Linked Album", "2022", "Rock"))
        val linkRoot = temp.resolve("music-link")
        val linked = runCatching { Files.createSymbolicLink(linkRoot, realMusic) }.isSuccess
        if (!linked) return@withTempDataDir

        testMiuskApplication(
            temp.resolve("data"),
            mapOf("miusk.paths.musicDir" to linkRoot.toString()),
        ) {
            val client = jsonClient()
            val auth = client.post("/api/v1/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest("admin", "StrongPass123!"))
            }.body<AuthResponse>()
            val libs = client.get("/api/v1/libraries") {
                header(HttpHeaders.Authorization, "Bearer ${auth.accessToken}")
            }.body<LibraryListResponse>()
            val libId = libs.libraries.single().id
            val job = client.post("/api/v1/libraries/$libId/scan") {
                header(HttpHeaders.Authorization, "Bearer ${auth.accessToken}")
                contentType(ContentType.Application.Json)
                setBody(TriggerScanRequest(ScanType.FULL))
            }.body<ScanJobResponse>()

            var finalJob = job
            val deadline = System.currentTimeMillis() + 5_000L
            while (System.currentTimeMillis() < deadline &&
                (finalJob.status == ScanStatus.QUEUED || finalJob.status == ScanStatus.RUNNING)
            ) {
                delay(25)
                finalJob = client.get("/api/v1/libraries/scans/${job.id}") {
                    header(HttpHeaders.Authorization, "Bearer ${auth.accessToken}")
                }.body<ScanJobDetailResponse>().job
            }
            assertEquals(ScanStatus.COMPLETED, finalJob.status)
            assertEquals(1, finalJob.addedCount)
        }
    }

    @Test
    fun `sidecar eLRC preserves word timestamps intact and detects word-synced variants`() = withLibrary {
        val elrc = """
            [00:08.353] <00:08.353>Good <00:08.641>day <00:10.178>good <00:10.399>vibe<00:10.965>
            [00:08.353]美好的日子 愉悦的氛围
        """.trimIndent()
        Files.writeString(music.resolve("one.lrc"), elrc)
        scan()

        val track = get<TrackPageResponse>("tracks").items.single()
        val lyrics = get<LyricsListResponse>("tracks/${track.id}/lyrics").lyrics
        assertEquals(1, lyrics.size)
        val entry = lyrics.single()
        assertTrue(entry.isSynced)
        assertTrue(entry.isPrimary)
        assertEquals("LRC", entry.format)
        assertEquals(elrc, entry.content)

        assertTrue(com.youmy.library.scanner.LibraryScannerEngine.hasWordTimestamps(elrc))
        assertTrue(
            com.youmy.library.scanner.LibraryScannerEngine.hasWordTimestamps(
                "[00:12.520]ね[00:12.544]ぇ[00:13.096]",
            ),
        )
        assertFalse(
            com.youmy.library.scanner.LibraryScannerEngine.hasWordTimestamps(
                "[00:01.900]あなたの両腕を切り落として[00:13.540]",
            ),
        )
    }

    private fun buildTestWav(
        title: String,
        artist: String,
        album: String,
        year: String,
        genre: String,
    ): ByteArray {
        fun chunk(id: String, payload: ByteArray): ByteArray {
            val pad = payload.size and 1
            val buf = ByteBuffer.allocate(8 + payload.size + pad).order(ByteOrder.LITTLE_ENDIAN)
            buf.put(id.toByteArray(Charsets.US_ASCII))
            buf.putInt(payload.size)
            buf.put(payload)
            if (pad == 1) buf.put(0)
            return buf.array()
        }

        val fmt = ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN).apply {
            putShort(1) // PCM
            putShort(2) // stereo
            putInt(44100)
            putInt(44100 * 4)
            putShort(4)
            putShort(16)
        }.array()

        val pcmData = ByteArray(400)

        val infoOut = ByteArrayOutputStream().apply {
            write("INFO".toByteArray(Charsets.US_ASCII))
            write(chunk("INAM", title.toByteArray(Charsets.UTF_8)))
            write(chunk("IART", artist.toByteArray(Charsets.UTF_8)))
            write(chunk("IPRD", album.toByteArray(Charsets.UTF_8)))
            write(chunk("ICRD", year.toByteArray(Charsets.UTF_8)))
            write(chunk("IGNR", genre.toByteArray(Charsets.UTF_8)))
        }.toByteArray()

        val body = ByteArrayOutputStream().apply {
            write("WAVE".toByteArray(Charsets.US_ASCII))
            write(chunk("fmt ", fmt))
            write(chunk("data", pcmData))
            write(chunk("LIST", infoOut))
        }.toByteArray()

        return chunk("RIFF", body)
    }
}
