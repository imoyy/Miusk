package com.youmy.library

import com.youmy.library.scanner.AudioFileLockManager
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.OutgoingContent
import io.ktor.http.toHttpDate
import io.ktor.util.date.GMTDate
import io.ktor.utils.io.ByteReadChannel
import io.ktor.utils.io.writeFully
import io.ktor.utils.io.writer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import java.io.EOFException
import java.net.URLEncoder
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.nio.charset.StandardCharsets
import java.nio.file.Path
import java.nio.file.StandardOpenOption

/**
 * Streams a local audio file (or a byte range slice for Ktor PartialContent) using chunked reads.
 * Acquires the path-keyed read lock only during each synchronous FileChannel.read() call so the lock
 * is never held across coroutine suspension points.
 */
class LockedFileAudioContent(
    private val path: Path,
    override val contentType: ContentType,
    override val contentLength: Long,
    private val lockManager: AudioFileLockManager,
    private val coroutineScope: CoroutineScope,
    etag: String,
    lastModifiedMs: Long,
    fileName: String,
    attachment: Boolean = false,
) : OutgoingContent.ReadChannelContent() {
    override val headers: Headers = Headers.build {
        append(HttpHeaders.AcceptRanges, "bytes")
        append(HttpHeaders.ETag, etag)
        append(HttpHeaders.CacheControl, "private, max-age=3600")
        append(HttpHeaders.LastModified, formatHttpDate(lastModifiedMs))
        append(HttpHeaders.ContentDisposition, buildDisposition(fileName, attachment))
    }

    override fun readFrom(): ByteReadChannel =
        if (contentLength <= 0L) ByteReadChannel.Empty else readFrom(0L until contentLength)

    override fun readFrom(range: LongRange): ByteReadChannel {
        if (contentLength <= 0L || range.isEmpty()) return ByteReadChannel.Empty
        val start = range.first.coerceAtLeast(0L)
        val endInclusive = range.last.coerceAtMost(contentLength - 1L)
        if (start > endInclusive) return ByteReadChannel.Empty

        return coroutineScope.writer(Dispatchers.IO) {
            val fc = lockManager.withReadLock(path) {
                FileChannel.open(path, StandardOpenOption.READ)
            }
            fc.use { channelHandle ->
                val array = ByteArray(CHUNK_SIZE)
                val buffer = ByteBuffer.wrap(array)
                var pos = start
                while (pos <= endInclusive) {
                    val toRead = minOf(CHUNK_SIZE.toLong(), endInclusive - pos + 1L).toInt()
                    buffer.clear()
                    buffer.limit(toRead)
                    val read = lockManager.withReadLock(path) {
                        channelHandle.read(buffer, pos)
                    }
                    if (read <= 0) {
                        throw EOFException("Unexpected EOF while streaming audio file at offset $pos")
                    }
                    channel.writeFully(array, 0, read)
                    pos += read.toLong()
                }
            }
        }.channel
    }

    companion object {
        private const val CHUNK_SIZE = 64 * 1024

        internal fun formatHttpDate(epochMs: Long): String =
            GMTDate(epochMs).toHttpDate()

        internal fun buildDisposition(fileName: String, attachment: Boolean): String {
            val disposition = if (attachment) "attachment" else "inline"
            val asciiFallback = fileName.map { ch ->
                if (ch.code in 0x20..0x7E && ch != '"' && ch != '\\') ch else '_'
            }.joinToString("").ifBlank { "audio" }
            val encoded = URLEncoder.encode(fileName, StandardCharsets.UTF_8)
                .replace("+", "%20")
            return """$disposition; filename="$asciiFallback"; filename*=UTF-8''$encoded"""
        }
    }
}

/**
 * Header-only response for HEAD /api/v1/tracks/{id}/stream carrying accurate Content-Length.
 */
class AudioHeadContent(
    override val contentType: ContentType,
    override val contentLength: Long,
    etag: String,
    lastModifiedMs: Long,
    fileName: String,
    attachment: Boolean = false,
) : OutgoingContent.NoContent() {
    override val status: HttpStatusCode = HttpStatusCode.OK
    override val headers: Headers = Headers.build {
        append(HttpHeaders.AcceptRanges, "bytes")
        append(HttpHeaders.ETag, etag)
        append(HttpHeaders.CacheControl, "private, max-age=3600")
        append(HttpHeaders.LastModified, LockedFileAudioContent.formatHttpDate(lastModifiedMs))
        append(HttpHeaders.ContentDisposition, LockedFileAudioContent.buildDisposition(fileName, attachment))
    }
}
