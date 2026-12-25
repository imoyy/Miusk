package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.CreateApiKeyRequest
import com.youmy.auth.CreatedApiKeyResponse
import com.youmy.auth.RegisterRequest
import com.youmy.config.TranscodeConfig
import com.youmy.library.CreateLibraryRequest
import com.youmy.library.LibraryListResponse
import com.youmy.library.LibraryResponse
import com.youmy.library.ScanJobDetailResponse
import com.youmy.library.ScanJobResponse
import com.youmy.library.ScanStatus
import com.youmy.library.TrackPageResponse
import com.youmy.library.TriggerScanRequest
import com.youmy.media.AudioFormat
import com.youmy.media.FfmpegTranscoder
import com.youmy.media.TranscodeException
import com.youmy.media.TranscodeRequest
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.head
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assume.assumeTrue
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import javax.imageio.ImageIO
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class OpenSubsonicBrowseAndStreamTest {

    @Test
    fun `getArtists getAlbumList2 getAlbum search3 getCoverArt and stream work end to end`() =
        withTempDataDir { tempDir ->
            val musicDir1 = Files.createDirectories(tempDir.resolve("music-main"))
            val musicDir2 = Files.createDirectories(tempDir.resolve("music-extra"))
            val cacheDir = Files.createDirectories(tempDir.resolve("cache"))

            val albumADir = Files.createDirectories(musicDir1.resolve("BlueTrain"))
            val trackA1Bytes = buildTestWav("Blue Train", "John Coltrane", "Blue Train", "1957", "Jazz")
            val trackA2Bytes = buildTestWav("Moment's Notice", "John Coltrane", "Blue Train", "1957", "Jazz")
            Files.write(albumADir.resolve("01_blue_train.wav"), trackA1Bytes)
            Files.write(albumADir.resolve("02_moments_notice.wav"), trackA2Bytes)
            Files.write(albumADir.resolve("cover.png"), buildTestPng(128, 128))

            val albumBDir = Files.createDirectories(musicDir1.resolve("Alpha"))
            Files.write(
                albumBDir.resolve("01_dawn.wav"),
                buildTestWav("Dawn", "Alice Keys", "Alpha Album", "2020", "Pop"),
            )

            val albumCDir = Files.createDirectories(musicDir2.resolve("Chinese"))
            Files.write(
                albumCDir.resolve("01_qinghua.wav"),
                buildTestWav("青花瓷", "周杰伦", "我很忙", "2007", "Mandopop"),
            )

            testMiuskApplication(
                dataDir = tempDir.resolve("data"),
                overrides = mapOf(
                    "miusk.transcode.ffmpegPath" to tempDir.resolve("missing-ffmpeg").toString(),
                    "miusk.paths.musicDir" to musicDir1.toAbsolutePath().toString(),
                    "miusk.paths.cacheDir" to cacheDir.toAbsolutePath().toString(),
                ),
            ) {
                val client = jsonClient()

                val admin = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest("admin", "StrongPass123!"))
                }.body<AuthResponse>()

                val apiKey = client.post("/api/v1/auth/api-keys") {
                    bearerAuth(admin.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(CreateApiKeyRequest(name = "Symfonium"))
                }.body<CreatedApiKeyResponse>().rawKey

                val defaultLibId = client.get("/api/v1/libraries") {
                    bearerAuth(admin.accessToken)
                }.body<LibraryListResponse>().libraries.single().id

                val extraLibId = client.post("/api/v1/libraries") {
                    bearerAuth(admin.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(CreateLibraryRequest(name = "Extra", rootUri = musicDir2.toAbsolutePath().toString()))
                }.body<LibraryResponse>().id

                scanAndWait(client, admin.accessToken, defaultLibId)
                scanAndWait(client, admin.accessToken, extraLibId)

                // getOpenSubsonicExtensions includes apiKeyAuthentication and formPost
                val extJson = parseSubsonicJson(
                    client.get("/rest/getOpenSubsonicExtensions?apiKey=$apiKey&f=json").bodyAsText(),
                )
                val extNames = extJson["openSubsonicExtensions"]!!.jsonArray
                    .map { it.jsonObject["name"]!!.jsonPrimitive.content }
                assertTrue("apiKeyAuthentication" in extNames)
                assertTrue("formPost" in extNames)
                assertTrue("transcodeOffset" !in extNames)

                // getArtists JSON: A, J, and # (for 周杰伦)
                val artistsJson = parseSubsonicJson(
                    client.get("/rest/getArtists?apiKey=$apiKey&f=json").bodyAsText(),
                )
                val indices = artistsJson["artists"]!!.jsonObject["index"]!!.jsonArray
                val indexNames = indices.map { it.jsonObject["name"]!!.jsonPrimitive.content }
                assertEquals(listOf("A", "J", "#"), indexNames)

                // getArtists XML + .view + musicFolderId filter via POST form
                val filteredArtistsXml = client.post("/rest/getArtists.view") {
                    contentType(ContentType.Application.FormUrlEncoded)
                    setBody("apiKey=$apiKey&musicFolderId=$extraLibId")
                }.bodyAsText()
                assertTrue(filteredArtistsXml.contains("status=\"ok\""))
                assertTrue(filteredArtistsXml.contains("name=\"#\""))
                assertTrue(filteredArtistsXml.contains("周杰伦"))
                assertTrue(!filteredArtistsXml.contains("John Coltrane"))

                // getAlbumList2: alphabeticalByName
                val byName = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=alphabeticalByName&size=10").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(
                    listOf("Alpha Album", "Blue Train", "我很忙"),
                    byName.map { it.jsonObject["name"]!!.jsonPrimitive.content },
                )

                // getAlbumList2: alphabeticalByArtist
                val byArtist = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=alphabeticalByArtist&size=10").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(
                    listOf("Alice Keys", "John Coltrane", "周杰伦"),
                    byArtist.map { it.jsonObject["artist"]!!.jsonPrimitive.content },
                )

                // getAlbumList2: byYear asc and desc (fromYear > toYear)
                val byYearAsc = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=byYear&fromYear=1950&toYear=2010").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(
                    listOf(1957, 2007),
                    byYearAsc.map { it.jsonObject["year"]!!.jsonPrimitive.int },
                )
                val byYearDesc = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=byYear&fromYear=2010&toYear=1950").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(
                    listOf(2007, 1957),
                    byYearDesc.map { it.jsonObject["year"]!!.jsonPrimitive.int },
                )

                // getAlbumList2: byGenre & random & newest & starred
                val byGenre = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=byGenre&genre=jazz").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(1, byGenre.size)
                val blueTrainAlbumId = byGenre.single().jsonObject["id"]!!.jsonPrimitive.content
                val blueTrainCoverArtId = byGenre.single().jsonObject["coverArt"]!!.jsonPrimitive.content

                val randomList = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=random&size=2").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(2, randomList.size)

                val newestList = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=newest&size=2&offset=1").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(2, newestList.size)

                val starredList = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=starred").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(0, starredList.size)

                // getAlbumList2: missing/invalid type returns HTTP 200 + code=10
                val badTypeRes = client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=unknown")
                assertEquals(HttpStatusCode.OK, badTypeRes.status)
                val badTypeJson = parseSubsonicJson(badTypeRes.bodyAsText(), expectOk = false)
                assertEquals(10, badTypeJson["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                val missingYearRes = client.get("/rest/getAlbumList2?apiKey=$apiKey&f=json&type=byYear")
                assertEquals(HttpStatusCode.OK, missingYearRes.status)
                val missingYearJson = parseSubsonicJson(missingYearRes.bodyAsText(), expectOk = false)
                assertEquals(10, missingYearJson["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                // getAlbum JSON + XML
                val albumDetail = parseSubsonicJson(
                    client.get("/rest/getAlbum?apiKey=$apiKey&f=json&id=$blueTrainAlbumId").bodyAsText(),
                )["album"]!!.jsonObject
                assertEquals("Blue Train", albumDetail["name"]!!.jsonPrimitive.content)
                assertEquals(2, albumDetail["songCount"]!!.jsonPrimitive.int)
                val songs = albumDetail["song"]!!.jsonArray
                assertEquals(2, songs.size)
                val firstSongObj = songs.first().jsonObject
                val firstSongId = firstSongObj["id"]!!.jsonPrimitive.content
                assertEquals("Blue Train", firstSongObj["title"]!!.jsonPrimitive.content)
                assertEquals("wav", firstSongObj["suffix"]!!.jsonPrimitive.content)
                assertTrue(firstSongObj["genres"]!!.jsonArray.isNotEmpty())
                assertTrue(firstSongObj["artists"]!!.jsonArray.isNotEmpty())

                val albumXml = client.get("/rest/getAlbum.view?apiKey=$apiKey&id=$blueTrainAlbumId").bodyAsText()
                assertTrue(albumXml.contains("name=\"Blue Train\""))
                assertTrue(albumXml.contains("<song "))
                assertTrue(albumXml.contains("title=\"Moment&apos;s Notice\""))

                // getAlbum missing id returns HTTP 200 + code=70
                val missingAlbum = client.get("/rest/getAlbum?apiKey=$apiKey&f=json&id=non-existent")
                assertEquals(HttpStatusCode.OK, missingAlbum.status)
                assertEquals(
                    70,
                    parseSubsonicJson(missingAlbum.bodyAsText(), expectOk = false)["error"]!!
                        .jsonObject["code"]!!.jsonPrimitive.int,
                )

                // search3: missing query param -> code=10
                val missingQuery = client.get("/rest/search3?apiKey=$apiKey&f=json")
                assertEquals(HttpStatusCode.OK, missingQuery.status)
                assertEquals(
                    10,
                    parseSubsonicJson(missingQuery.bodyAsText(), expectOk = false)["error"]!!
                        .jsonObject["code"]!!.jsonPrimitive.int,
                )

                // search3: empty query & quoted empty query -> paginated full catalog
                val allSearch = parseSubsonicJson(
                    client.get("/rest/search3?apiKey=$apiKey&f=json&query=&artistCount=2&albumCount=0&songCount=2&songOffset=1").bodyAsText(),
                )["searchResult3"]!!.jsonObject
                assertEquals(2, allSearch["artist"]!!.jsonArray.size)
                assertEquals(0, allSearch["album"]!!.jsonArray.size)
                assertEquals(2, allSearch["song"]!!.jsonArray.size)

                val quotedEmpty = parseSubsonicJson(
                    client.get("/rest/search3?apiKey=$apiKey&f=json&query=%22%22&musicFolderId=$extraLibId").bodyAsText(),
                )["searchResult3"]!!.jsonObject
                assertEquals(1, quotedEmpty["album"]!!.jsonArray.size)
                assertEquals("我很忙", quotedEmpty["album"]!!.jsonArray.single().jsonObject["name"]!!.jsonPrimitive.content)

                // search3: short CJK query & English query
                val cjkSearch = parseSubsonicJson(
                    client.get("/rest/search3?apiKey=$apiKey&f=json&query=%E9%9D%92%E8%8A%B1").bodyAsText(),
                )["searchResult3"]!!.jsonObject
                assertEquals(1, cjkSearch["song"]!!.jsonArray.size)
                assertEquals("青花瓷", cjkSearch["song"]!!.jsonArray.single().jsonObject["title"]!!.jsonPrimitive.content)

                val enSearch = parseSubsonicJson(
                    client.get("/rest/search3?apiKey=$apiKey&f=json&query=Coltrane").bodyAsText(),
                )["searchResult3"]!!.jsonObject
                assertEquals(1, enSearch["artist"]!!.jsonArray.size)
                assertEquals(1, enSearch["album"]!!.jsonArray.size)
                assertEquals(2, enSearch["song"]!!.jsonArray.size)

                // getCoverArt: by artworkId, albumId fallback, trackId fallback, If-None-Match 304, resize size=48
                val coverRes = client.get("/rest/getCoverArt?apiKey=$apiKey&id=$blueTrainCoverArtId")
                assertEquals(HttpStatusCode.OK, coverRes.status)
                val coverEtag = coverRes.headers[HttpHeaders.ETag]
                assertNotNull(coverEtag)
                assertEquals("nosniff", coverRes.headers["X-Content-Type-Options"])

                val notModified = client.get("/rest/getCoverArt?apiKey=$apiKey&id=$blueTrainAlbumId") {
                    header(HttpHeaders.IfNoneMatch, coverEtag)
                }
                assertEquals(HttpStatusCode.NotModified, notModified.status)

                val trackCoverRes = client.get("/rest/getCoverArt?apiKey=$apiKey&id=$firstSongId")
                assertEquals(HttpStatusCode.OK, trackCoverRes.status)
                assertEquals(coverEtag, trackCoverRes.headers[HttpHeaders.ETag])

                val resizedRes = client.get("/rest/getCoverArt?apiKey=$apiKey&id=$blueTrainCoverArtId&size=48")
                assertEquals(HttpStatusCode.OK, resizedRes.status)
                val resizedEtag = resizedRes.headers[HttpHeaders.ETag]
                assertNotNull(resizedEtag)
                assertNotEquals(coverEtag, resizedEtag)
                val resizedImage = ImageIO.read(ByteArrayInputStream(resizedRes.readRawBytes()))
                assertNotNull(resizedImage)
                assertEquals(48, resizedImage.width)
                assertEquals(48, resizedImage.height)

                val missingCover = client.get("/rest/getCoverArt?apiKey=$apiKey&f=json&id=missing-cover")
                assertEquals(HttpStatusCode.OK, missingCover.status)
                assertEquals(
                    70,
                    parseSubsonicJson(missingCover.bodyAsText(), expectOk = false)["error"]!!
                        .jsonObject["code"]!!.jsonPrimitive.int,
                )

                // stream: GET 200 full bytes, Range 206 partial slice, HEAD Content-Length, missing id -> code=70
                val fullStream = client.get("/rest/stream?apiKey=$apiKey&id=$firstSongId")
                assertEquals(HttpStatusCode.OK, fullStream.status)
                assertEquals("bytes", fullStream.headers[HttpHeaders.AcceptRanges])
                assertContentEquals(trackA1Bytes, fullStream.readRawBytes())

                val rangeStream = client.get("/rest/stream?apiKey=$apiKey&id=$firstSongId") {
                    header(HttpHeaders.Range, "bytes=0-63")
                }
                assertEquals(HttpStatusCode.PartialContent, rangeStream.status)
                assertEquals("bytes 0-63/${trackA1Bytes.size}", rangeStream.headers[HttpHeaders.ContentRange])
                assertContentEquals(trackA1Bytes.copyOfRange(0, 64), rangeStream.readRawBytes())

                val headStream = client.head("/rest/stream?apiKey=$apiKey&id=$firstSongId")
                assertEquals(HttpStatusCode.OK, headStream.status)
                assertEquals(trackA1Bytes.size.toString(), headStream.headers[HttpHeaders.ContentLength])
                assertEquals("bytes", headStream.headers[HttpHeaders.AcceptRanges])

                val raw = client.get("/rest/stream?apiKey=$apiKey&id=$firstSongId&format=raw&maxBitRate=64")
                assertContentEquals(trackA1Bytes, raw.readRawBytes())
                val download = client.get("/rest/download.view?apiKey=$apiKey&id=$firstSongId&format=opus")
                assertTrue(download.headers[HttpHeaders.ContentDisposition]!!.startsWith("attachment"))
                assertContentEquals(trackA1Bytes, download.readRawBytes())
                val unavailable = client.get("/rest/stream?apiKey=$apiKey&id=$firstSongId&format=mp3&f=json")
                assertEquals(0, parseSubsonicJson(unavailable.bodyAsText(), false)["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                val missingStream = client.get("/rest/stream?apiKey=$apiKey&f=json&id=missing-track")
                assertEquals(HttpStatusCode.OK, missingStream.status)
                assertEquals(
                    70,
                    parseSubsonicJson(missingStream.bodyAsText(), expectOk = false)["error"]!!
                        .jsonObject["code"]!!.jsonPrimitive.int,
                )
            }
        }

    @Test
    fun `stream transcodes WAV to MP3 and Opus and seeks by seconds`() = withTempDataDir { temp ->
        val ffmpeg = System.getenv("MIUSK_FFMPEG_PATH") ?: "ffmpeg"
        val encoder = FfmpegTranscoder(TranscodeConfig(ffmpeg, 1))
        assumeTrue("Needs libmp3lame and libopus", encoder.formats.containsAll(AudioFormat.entries))
        val music = Files.createDirectories(temp.resolve("music"))
        Files.write(music.resolve("test song.wav"), buildTestWav("Song", "Artist", "Album", "2024", "Pop", 44100 * 4 * 3))
        testMiuskApplication(temp.resolve("data"), mapOf(
            "miusk.paths.musicDir" to music.toString(),
            "miusk.transcode.ffmpegPath" to ffmpeg,
            "miusk.transcode.concurrency" to "1",
        )) {
            val client = jsonClient()
            val token = client.post("/api/v1/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest("listener", "StrongPass123!"))
            }.body<AuthResponse>().accessToken
            val key = client.post("/api/v1/auth/api-keys") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(CreateApiKeyRequest(name = "Player"))
            }.body<CreatedApiKeyResponse>().rawKey
            val library = client.get("/api/v1/libraries") { bearerAuth(token) }.body<LibraryListResponse>().libraries.single()
            scanAndWait(client, token, library.id)
            val id = client.get("/api/v1/tracks") { bearerAuth(token) }.body<TrackPageResponse>().items.single().id
            val params = "apiKey=$key&id=$id&maxBitRate=96"
            val extensions = client.get("/rest/getOpenSubsonicExtensions?apiKey=$key&f=json")
            assertTrue(parseSubsonicJson(extensions.bodyAsText())["openSubsonicExtensions"]!!.jsonArray.any {
                it.jsonObject["name"]!!.jsonPrimitive.content == "transcodeOffset"
            })

            val head = client.head("/rest/stream?$params&format=opus")
            assertEquals("audio/ogg; codecs=opus", head.headers[HttpHeaders.ContentType])
            assertEquals("none", head.headers[HttpHeaders.AcceptRanges])
            assertNull(head.headers[HttpHeaders.ETag])

            val mp3 = client.get("/rest/stream.view?$params") { header(HttpHeaders.Range, "bytes=128-") }
            assertEquals(HttpStatusCode.OK, mp3.status)
            assertEquals("audio/mpeg", mp3.headers[HttpHeaders.ContentType])
            assertNull(mp3.headers[HttpHeaders.ContentRange])
            val bytes = mp3.readRawBytes()
            assertEquals(0xff, bytes.first().toInt() and 0xff)
            assertTrue(bytes.size in 35_000..38_000)
            val opus = client.post("/rest/stream") {
                contentType(ContentType.Application.FormUrlEncoded)
                setBody("$params&format=opus&timeOffset=2")
            }
            assertEquals("audio/ogg; codecs=opus", opus.headers[HttpHeaders.ContentType])
            val ogg = opus.readRawBytes()
            assertEquals("OggS", ogg.decodeToString(0, 4))
            assertTrue("OpusHead" in ogg.decodeToString(0, 64))
            assertTrue(ogg.size in 11_000..14_000)

            Files.write(music.resolve("test song.wav"), byteArrayOf(1, 2, 3))
            val invalid = client.get("/rest/stream?$params&format=mp3&f=json")
            val error = parseSubsonicJson(invalid.bodyAsText(), expectOk = false)["error"]!!.jsonObject
            assertEquals(0, error["code"]!!.jsonPrimitive.int)
        }
    }

    @Test
    fun `cancelling a stream releases its encoder slot`() = withTempDataDir { temp ->
        val ffmpeg = System.getenv("MIUSK_FFMPEG_PATH") ?: "ffmpeg"
        val encoder = FfmpegTranscoder(TranscodeConfig(ffmpeg, 1))
        assumeTrue("Needs libmp3lame", AudioFormat.MP3 in encoder.formats)
        val source = temp.resolve("track.wav")
        Files.write(source, buildTestWav("Song", "Artist", "Album", "2024", "Pop", 44100 * 4 * 5))
        val request = TranscodeRequest(AudioFormat.MP3, 320, 0)
        runBlocking {
            withTimeout(10_000) {
                val started = CompletableDeferred<Unit>()
                val active = launch {
                    encoder.stream(source, request) {
                        started.complete(Unit)
                        awaitCancellation()
                    }
                }
                started.await()
                assertFailsWith<TranscodeException> { encoder.stream(source, request) { error("Unexpected slot") } }
                active.cancelAndJoin()
                encoder.stream(source, request) { assertTrue(it.readBytes().isNotEmpty()) }
            }
        }
    }

    private suspend fun scanAndWait(client: HttpClient, token: String, libraryId: String) {
        val job = client.post("/api/v1/libraries/$libraryId/scan") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(TriggerScanRequest())
        }.body<ScanJobResponse>()

        var current = job
        val deadline = System.currentTimeMillis() + 5_000L
        while (System.currentTimeMillis() < deadline &&
            (current.status == ScanStatus.QUEUED || current.status == ScanStatus.RUNNING)
        ) {
            delay(25)
            current = client.get("/api/v1/libraries/scans/${job.id}") {
                bearerAuth(token)
            }.body<ScanJobDetailResponse>().job
        }
        assertEquals(ScanStatus.COMPLETED, current.status)
    }

    private fun parseSubsonicJson(raw: String, expectOk: Boolean = true) =
        Json.parseToJsonElement(raw).jsonObject["subsonic-response"]!!.jsonObject.also { env ->
            assertEquals(if (expectOk) "ok" else "failed", env["status"]!!.jsonPrimitive.content)
            assertEquals(true, env["openSubsonic"]!!.jsonPrimitive.content.toBooleanStrict())
        }

    private fun buildTestPng(width: Int, height: Int): ByteArray {
        val img = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
        val g = img.createGraphics()
        try {
            g.color = Color(42, 118, 210)
            g.fillRect(0, 0, width, height)
        } finally {
            g.dispose()
        }
        return ByteArrayOutputStream().also { out ->
            assertTrue(ImageIO.write(img, "png", out))
        }.toByteArray()
    }

    private fun buildTestWav(
        title: String,
        artist: String,
        album: String,
        year: String,
        genre: String,
        pcmBytes: Int = 400,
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

        val pcmData = ByteArray(pcmBytes)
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
