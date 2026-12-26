package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.RegisterRequest
import com.youmy.collection.PlayedAlbumPageResponse
import com.youmy.collection.PlayedTrackPageResponse
import com.youmy.collection.ScrobbleRequest
import com.youmy.common.ApiErrorResponse
import com.youmy.library.LibraryListResponse
import com.youmy.library.ScanJobDetailResponse
import com.youmy.library.ScanJobResponse
import com.youmy.library.ScanStatus
import com.youmy.library.ScanType
import com.youmy.library.TrackPageResponse
import com.youmy.library.TriggerScanRequest
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import kotlinx.coroutines.delay
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class CollectionPlayStatsTest {
    @Test
    fun `empty play history returns empty pages for all recent and frequent endpoints`() = withTempDataDir { tempDir ->
        testMiuskApplication(dataDir = tempDir.resolve("data")) {
            val client = jsonClient()
            val auth = registerUser(client, "listener_empty")

            val endpoints = listOf(
                "/api/v1/plays/recent/tracks",
                "/api/v1/plays/frequent/tracks",
            )
            for (path in endpoints) {
                val res = client.get(path) {
                    header(HttpHeaders.Authorization, "Bearer ${auth.accessToken}")
                }
                assertEquals(HttpStatusCode.OK, res.status)
                val body = res.body<PlayedTrackPageResponse>()
                assertTrue(body.items.isEmpty())
                assertEquals(0L, body.total)
                assertEquals(20, body.limit)
                assertEquals(0L, body.offset)
            }

            val albumEndpoints = listOf(
                "/api/v1/plays/recent/albums",
                "/api/v1/plays/frequent/albums",
            )
            for (path in albumEndpoints) {
                val res = client.get(path) {
                    header(HttpHeaders.Authorization, "Bearer ${auth.accessToken}")
                }
                assertEquals(HttpStatusCode.OK, res.status)
                val body = res.body<PlayedAlbumPageResponse>()
                assertTrue(body.items.isEmpty())
                assertEquals(0L, body.total)
                assertEquals(20, body.limit)
                assertEquals(0L, body.offset)
            }

            // Unauthenticated access is rejected.
            val unauth = client.get("/api/v1/plays/recent/tracks")
            assertEquals(HttpStatusCode.Unauthorized, unauth.status)
        }
    }

    @Test
    fun `recent and frequent endpoints deduplicate, sort accurately, isolate users, and enforce pagination bounds`() =
        withTempDataDir { tempDir ->
            val musicDir = tempDir.resolve("music")
            Files.createDirectories(musicDir)

            Files.write(
                musicDir.resolve("t1.wav"),
                buildTestWav(title = "Track Alpha", artist = "Artist One", album = "Album Dawn"),
            )
            Files.write(
                musicDir.resolve("t2.wav"),
                buildTestWav(title = "Track Beta", artist = "Artist One", album = "Album Dawn"),
            )
            Files.write(
                musicDir.resolve("t3.wav"),
                buildTestWav(title = "Track Gamma", artist = "Artist Two", album = "Album Dusk"),
            )

            testMiuskApplication(
                dataDir = tempDir.resolve("data"),
                overrides = mapOf("miusk.paths.musicDir" to musicDir.toAbsolutePath().toString()),
            ) {
                val client = jsonClient()
                val admin = registerUser(client, "admin_stats")
                val userA = registerUser(client, "user_a")
                val userB = registerUser(client, "user_b")

                scanDefaultLibrary(client, admin.accessToken)

                val tracks = client.get("/api/v1/tracks?sort=title&order=asc") {
                    header(HttpHeaders.Authorization, "Bearer ${admin.accessToken}")
                }.body<TrackPageResponse>().items
                assertEquals(3, tracks.size)
                val alpha = tracks.first { it.title == "Track Alpha" }
                val beta = tracks.first { it.title == "Track Beta" }
                val gamma = tracks.first { it.title == "Track Gamma" }

                // User A plays:
                // - Track Alpha (Album Dawn): 1000, 5000 (2 plays, last 5000)
                // - Track Beta (Album Dawn): 2000, 3000, 4000 (3 plays, last 4000) -> Album Dawn total 5 plays, last 5000
                // - Track Gamma (Album Dusk): 6000 (1 play, last 6000) -> Album Dusk total 1 play, last 6000
                // - Non-submission scrobble on Gamma at 9000 must not count.
                scrobble(client, userA.accessToken, alpha.id, 1_000L)
                scrobble(client, userA.accessToken, beta.id, 2_000L)
                scrobble(client, userA.accessToken, beta.id, 3_000L)
                scrobble(client, userA.accessToken, beta.id, 4_000L)
                scrobble(client, userA.accessToken, alpha.id, 5_000L)
                scrobble(client, userA.accessToken, gamma.id, 6_000L)
                scrobble(client, userA.accessToken, gamma.id, 9_000L, submission = false)

                // User B only plays Track Gamma 4 times.
                scrobble(client, userB.accessToken, gamma.id, 10_000L)
                scrobble(client, userB.accessToken, gamma.id, 11_000L)
                scrobble(client, userB.accessToken, gamma.id, 12_000L)
                scrobble(client, userB.accessToken, gamma.id, 13_000L)

                // 1. User A recent tracks: deduplicated, sorted by lastPlayedAt DESC -> [Gamma, Alpha, Beta]
                val recentTracksA = client.get("/api/v1/plays/recent/tracks") {
                    header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                }.also {
                    assertEquals(HttpStatusCode.OK, it.status)
                }.body<PlayedTrackPageResponse>()

                assertEquals(3L, recentTracksA.total)
                assertEquals(listOf(gamma.id, alpha.id, beta.id), recentTracksA.items.map { it.track.id })
                assertEquals(listOf(1, 2, 3), recentTracksA.items.map { it.playCount })
                assertEquals(listOf(6_000L, 5_000L, 4_000L), recentTracksA.items.map { it.lastPlayedAt })
                assertEquals("Album Dusk", recentTracksA.items[0].albumTitle)
                assertEquals("Album Dawn", recentTracksA.items[1].albumTitle)
                assertEquals("Artist Two", recentTracksA.items[0].track.displayArtist)

                // 2. User A frequent tracks: sorted by playCount DESC -> [Beta(3), Alpha(2), Gamma(1)]
                val frequentTracksA = client.get("/api/v1/plays/frequent/tracks") {
                    header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                }.also {
                    assertEquals(HttpStatusCode.OK, it.status)
                }.body<PlayedTrackPageResponse>()

                assertEquals(3L, frequentTracksA.total)
                assertEquals(listOf(beta.id, alpha.id, gamma.id), frequentTracksA.items.map { it.track.id })
                assertEquals(listOf(3, 2, 1), frequentTracksA.items.map { it.playCount })

                // 3. User A recent albums: deduplicated per album, sorted by max(lastPlayedAt) DESC -> [Dusk, Dawn]
                val recentAlbumsA = client.get("/api/v1/plays/recent/albums") {
                    header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                }.also {
                    assertEquals(HttpStatusCode.OK, it.status)
                }.body<PlayedAlbumPageResponse>()

                assertEquals(2L, recentAlbumsA.total)
                assertEquals(listOf("Album Dusk", "Album Dawn"), recentAlbumsA.items.map { it.album.title })
                assertEquals(listOf(1, 5), recentAlbumsA.items.map { it.playCount })
                assertEquals(listOf(6_000L, 5_000L), recentAlbumsA.items.map { it.lastPlayedAt })

                // 4. User A frequent albums: sorted by sum(playCount) DESC -> [Dawn(5), Dusk(1)]
                val frequentAlbumsA = client.get("/api/v1/plays/frequent/albums") {
                    header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                }.also {
                    assertEquals(HttpStatusCode.OK, it.status)
                }.body<PlayedAlbumPageResponse>()

                assertEquals(2L, frequentAlbumsA.total)
                assertEquals(listOf("Album Dawn", "Album Dusk"), frequentAlbumsA.items.map { it.album.title })
                assertEquals(listOf(5, 1), frequentAlbumsA.items.map { it.playCount })
                assertEquals(listOf(5_000L, 6_000L), frequentAlbumsA.items.map { it.lastPlayedAt })

                // 5. User data isolation: User B only sees Track Gamma / Album Dusk; Admin sees empty.
                val recentTracksB = client.get("/api/v1/plays/recent/tracks") {
                    header(HttpHeaders.Authorization, "Bearer ${userB.accessToken}")
                }.body<PlayedTrackPageResponse>()
                assertEquals(1L, recentTracksB.total)
                assertEquals(listOf(gamma.id), recentTracksB.items.map { it.track.id })
                assertEquals(4, recentTracksB.items.single().playCount)
                assertEquals(13_000L, recentTracksB.items.single().lastPlayedAt)

                val recentAlbumsB = client.get("/api/v1/plays/recent/albums") {
                    header(HttpHeaders.Authorization, "Bearer ${userB.accessToken}")
                }.body<PlayedAlbumPageResponse>()
                assertEquals(1L, recentAlbumsB.total)
                assertEquals("Album Dusk", recentAlbumsB.items.single().album.title)
                assertEquals(4, recentAlbumsB.items.single().playCount)

                val recentTracksAdmin = client.get("/api/v1/plays/recent/tracks") {
                    header(HttpHeaders.Authorization, "Bearer ${admin.accessToken}")
                }.body<PlayedTrackPageResponse>()
                assertEquals(0L, recentTracksAdmin.total)
                assertTrue(recentTracksAdmin.items.isEmpty())

                // 6. Pagination & limit upper-bound capping.
                val paged = client.get("/api/v1/plays/frequent/tracks?limit=1&offset=1") {
                    header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                }.also {
                    assertEquals(HttpStatusCode.OK, it.status)
                }.body<PlayedTrackPageResponse>()
                assertEquals(3L, paged.total)
                assertEquals(1, paged.limit)
                assertEquals(1L, paged.offset)
                assertEquals(listOf(alpha.id), paged.items.map { it.track.id })

                val capped = client.get("/api/v1/plays/recent/tracks?limit=999") {
                    header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                }.also {
                    assertEquals(HttpStatusCode.OK, it.status)
                }.body<PlayedTrackPageResponse>()
                assertEquals(100, capped.limit)
                assertEquals(3, capped.items.size)

                val beyondOffset = client.get("/api/v1/plays/recent/albums?limit=10&offset=50") {
                    header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                }.also {
                    assertEquals(HttpStatusCode.OK, it.status)
                }.body<PlayedAlbumPageResponse>()
                assertEquals(2L, beyondOffset.total)
                assertTrue(beyondOffset.items.isEmpty())

                // 7. Invalid limit / offset parameters return 400 VALIDATION_ERROR.
                val invalidQueries = listOf(
                    "/api/v1/plays/recent/tracks?limit=0",
                    "/api/v1/plays/recent/tracks?limit=-5",
                    "/api/v1/plays/recent/tracks?limit=abc",
                    "/api/v1/plays/frequent/tracks?offset=-1",
                    "/api/v1/plays/recent/albums?offset=xyz",
                    "/api/v1/plays/frequent/albums?limit=0&offset=-2",
                )
                for (path in invalidQueries) {
                    val res = client.get(path) {
                        header(HttpHeaders.Authorization, "Bearer ${userA.accessToken}")
                    }
                    assertEquals(HttpStatusCode.BadRequest, res.status, "Expected 400 for $path")
                    val err = res.body<ApiErrorResponse>()
                    assertEquals("VALIDATION_ERROR", err.code)
                }
            }
        }

    private suspend fun registerUser(client: HttpClient, username: String): AuthResponse =
        client.post("/api/v1/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest(username, "StrongPass123!"))
        }.also {
            assertEquals(HttpStatusCode.Created, it.status)
        }.body()

    private suspend fun scanDefaultLibrary(client: HttpClient, adminToken: String) {
        val libs = client.get("/api/v1/libraries") {
            header(HttpHeaders.Authorization, "Bearer $adminToken")
        }.body<LibraryListResponse>()
        val libId = libs.libraries.single().id
        val job = client.post("/api/v1/libraries/$libId/scan") {
            header(HttpHeaders.Authorization, "Bearer $adminToken")
            contentType(ContentType.Application.Json)
            setBody(TriggerScanRequest(ScanType.FULL))
        }.body<ScanJobResponse>()

        var current = job
        val deadline = System.currentTimeMillis() + 5_000L
        while (System.currentTimeMillis() < deadline &&
            (current.status == ScanStatus.QUEUED || current.status == ScanStatus.RUNNING)
        ) {
            delay(25)
            current = client.get("/api/v1/libraries/scans/${job.id}") {
                header(HttpHeaders.Authorization, "Bearer $adminToken")
            }.body<ScanJobDetailResponse>().job
        }
        assertEquals(ScanStatus.COMPLETED, current.status)
    }

    private suspend fun scrobble(
        client: HttpClient,
        token: String,
        trackId: String,
        playedAtMs: Long,
        submission: Boolean = true,
    ) {
        val res = client.post("/api/v1/scrobble") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(ScrobbleRequest(trackId = trackId, playedAtMs = playedAtMs, submission = submission))
        }
        assertEquals(HttpStatusCode.OK, res.status)
    }

    private fun buildTestWav(
        title: String,
        artist: String,
        album: String,
        year: String = "2024",
        genre: String = "Pop",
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
            putShort(1)
            putShort(2)
            putInt(44100)
            putInt(44100 * 4)
            putShort(4)
            putShort(16)
        }.array()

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
            write(chunk("data", ByteArray(400)))
            write(chunk("LIST", infoOut))
        }.toByteArray()

        return chunk("RIFF", body)
    }
}
