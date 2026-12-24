package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.RegisterRequest
import com.youmy.library.AlbumDetailResponse
import com.youmy.library.ArtistDetailResponse
import com.youmy.library.ArtistSplitConfig
import com.youmy.library.CreateLibraryRequest
import com.youmy.library.GenreListResponse
import com.youmy.library.LibraryListResponse
import com.youmy.library.LibraryStatsResponse
import com.youmy.library.ScanJobDetailResponse
import com.youmy.library.ScanJobResponse
import com.youmy.library.ScanStatus
import com.youmy.library.SearchResponse
import com.youmy.library.TrackDetailResponse
import com.youmy.library.TrackPageResponse
import com.youmy.library.TriggerScanRequest
import io.ktor.client.call.body
import io.ktor.client.request.get
import io.ktor.client.request.head
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.readRawBytes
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
import kotlin.test.assertNotNull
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

            var finalDetail: ScanJobDetailResponse? = null
            repeat(50) {
                val detail = client.get("/api/v1/libraries/scans/${scanJob.id}") {
                    header(HttpHeaders.Authorization, "Bearer ${adminAuth.accessToken}")
                }.body<ScanJobDetailResponse>()
                if (detail.job.status == ScanStatus.COMPLETED || detail.job.status == ScanStatus.FAILED) {
                    finalDetail = detail
                    return@repeat
                }
                delay(50)
            }
            assertNotNull(finalDetail, "Scan job should finish within timeout")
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
