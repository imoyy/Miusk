package com.youmy.subsonic

import com.youmy.auth.subsonicParams
import com.youmy.library.AudioHeadContent
import com.youmy.library.LockedFileAudioContent
import com.youmy.library.ResolvedAudioStream
import com.youmy.media.AudioFormat
import com.youmy.media.FfmpegTranscoder
import com.youmy.media.TranscodeException
import com.youmy.media.TranscodeRequest
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.Parameters
import io.ktor.http.content.OutgoingContent
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.httpMethod
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytesWriter
import io.ktor.utils.io.writeFully
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal fun Parameters.transcodeRequest(
    source: ResolvedAudioStream,
    available: Set<AudioFormat>,
): TranscodeRequest? {
    fun nonNegative(name: String): Int {
        val raw = this[name]?.trim()?.takeIf { it.isNotEmpty() } ?: return 0
        return raw.toIntOrNull()?.takeIf { it >= 0 } ?: throw SubsonicApiException(10, "Invalid '$name'")
    }

    val format = this["format"]?.trim()?.lowercase().orEmpty()
    if (format == "raw") return null
    val limit = nonNegative("maxBitRate")
    val offset = nonNegative("timeOffset")
    if (offset > 0 && source.durationMs > 0 && offset * 1000L >= source.durationMs) {
        throw SubsonicApiException(10, "Offset exceeds song duration")
    }
    val reduce = limit > 0 && (source.bitrateKbps <= 0 || source.bitrateKbps > limit)
    val target = when (format) {
        "mp3" -> AudioFormat.MP3
        "opus" -> AudioFormat.OPUS
        else -> {
            if (!reduce && offset == 0) return null
            if (AudioFormat.MP3 in available) AudioFormat.MP3 else AudioFormat.OPUS
        }
    }
    if (!reduce && offset == 0 && source.mimeType == target.mime) return null
    if (target !in available) throw SubsonicApiException(0, "Requested audio encoder unavailable")
    val rate = if (limit == 0) 192 else limit.coerceAtMost(320)
    if (rate < 8) throw SubsonicApiException(10, "Minimum audio bitrate is 8 kbps")
    // MP3 has discrete CBR rates. Never round a client's upper bound upwards.
    val kbps = if (target == AudioFormat.MP3) {
        listOf(8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320).last { it <= rate }
    } else rate
    return TranscodeRequest(target, kbps, offset)
}

internal suspend fun ApplicationCall.respondAudio(
    service: SubsonicService,
    transcoder: FfmpegTranscoder,
    download: Boolean,
) {
    val params = subsonicParams()
    val id = params["id"]?.trim()?.takeIf { it.isNotEmpty() }
        ?: throw SubsonicApiException(10, "Required parameter 'id' is missing")
    val source = service.resolveStream(id)
    val head = request.httpMethod == HttpMethod.Head
    val plan = if (download) null else params.transcodeRequest(source, transcoder.formats)
    if (plan == null) {
        val type = runCatching { ContentType.parse(source.mimeType) }.getOrDefault(ContentType.Application.OctetStream)
        if (head) {
            respond(AudioHeadContent(type, source.fileSize, source.etag, source.lastModifiedMs, source.fileName, download))
        } else {
            respond(
                LockedFileAudioContent(
                    path = source.path,
                    contentType = type,
                    contentLength = source.fileSize,
                    lockManager = service.fileLockManager,
                    coroutineScope = this,
                    etag = source.etag,
                    lastModifiedMs = source.lastModifiedMs,
                    fileName = source.fileName,
                    attachment = download,
                ),
            )
        }
        return
    }

    val type = ContentType.parse(plan.format.mime)
    response.header(HttpHeaders.AcceptRanges, "none")
    response.header(HttpHeaders.CacheControl, "private, no-store")
    if (head) {
        respond(object : OutgoingContent.NoContent() {
            override val status = HttpStatusCode.OK
            override val contentType = type
        })
        return
    }
    try {
        transcoder.stream(source.path, plan) { input ->
            respondBytesWriter(contentType = type) {
                val buffer = ByteArray(32 * 1024)
                while (true) {
                    val count = withContext(Dispatchers.IO) { input.read(buffer) }
                    if (count < 0) break
                    writeFully(buffer, 0, count)
                    flush()
                }
            }
        }
    } catch (e: TranscodeException) {
        throw SubsonicApiException(0, e.message ?: "Transcoding failed")
    }
}
