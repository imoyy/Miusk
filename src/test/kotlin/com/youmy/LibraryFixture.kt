package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.RegisterRequest
import com.youmy.library.LibraryListResponse
import com.youmy.library.ScanJobDetailResponse
import com.youmy.library.ScanJobResponse
import com.youmy.library.ScanStatus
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
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.nio.file.Path
import java.sql.DriverManager
import kotlin.test.assertEquals
import kotlinx.coroutines.delay

internal suspend fun awaitScan(client: HttpClient, token: String, id: String): ScanJobDetailResponse {
    repeat(250) {
        val detail = client.get("/api/v1/libraries/scans/$id") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }.body<ScanJobDetailResponse>()
        if (detail.job.finishedAt != null) return detail
        delay(20)
    }
    error("Scan $id did not finish")
}

internal class LibraryFixture(val client: HttpClient, val music: Path, val token: String, val id: String) {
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

internal fun withLibrary(block: suspend LibraryFixture.() -> Unit) = withTempDataDir { temp ->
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

internal fun buildTestWav(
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
