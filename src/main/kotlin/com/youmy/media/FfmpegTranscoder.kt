package com.youmy.media

import com.youmy.config.TranscodeConfig
import com.youmy.tagger.ContainerFormat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.slf4j.LoggerFactory
import java.io.IOException
import java.io.InputStream
import java.nio.file.Path
import java.util.concurrent.TimeUnit

enum class AudioFormat(val encoder: String, val muxer: String, val mime: String) {
    MP3("libmp3lame", "mp3", ContainerFormat.MP3.defaultMimeType),
    OPUS("libopus", "opus", ContainerFormat.OGG_OPUS.defaultMimeType),
}

data class TranscodeRequest(val format: AudioFormat, val kbps: Int, val offsetSeconds: Int)

class TranscodeException(message: String) : RuntimeException(message)

class FfmpegTranscoder(
    private val config: TranscodeConfig,
) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val slots = Semaphore(config.concurrency.coerceAtLeast(1))
    val formats = if (config.concurrency == 0) emptySet() else detectFormats()

    private fun detectFormats(): Set<AudioFormat> {
        try {
            val probe = ProcessBuilder(config.ffmpegPath, "-hide_banner", "-encoders")
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start()
            try {
                probe.onExit().orTimeout(5, TimeUnit.SECONDS).exceptionally { probe.destroyForcibly() }
                val output = probe.inputStream.bufferedReader().use { it.readText() }
                if (probe.waitFor() == 0) {
                    val available = AudioFormat.entries.filterTo(mutableSetOf()) { " ${it.encoder} " in output }
                    if (available.isNotEmpty()) {
                        log.info("FFmpeg audio formats: {}", available)
                        return available
                    }
                }
            } finally {
                if (probe.isAlive) probe.destroyForcibly()
            }
        } catch (e: IOException) {
            log.warn("Cannot run FFmpeg: {}", e.message)
            return emptySet()
        }
        log.warn("No supported FFmpeg audio encoder found, using direct streaming only")
        return emptySet()
    }

    suspend fun stream(path: Path, request: TranscodeRequest, consume: suspend (InputStream) -> Unit) {
        if (request.format !in formats) throw TranscodeException("Audio encoder unavailable")
        if (!slots.tryAcquire()) throw TranscodeException("All audio encoders are busy")
        try {
            withContext(Dispatchers.IO) {
                val process = try {
                    ProcessBuilder(command(path, request)).redirectError(ProcessBuilder.Redirect.DISCARD).start()
                } catch (e: IOException) {
                    log.warn("Cannot start FFmpeg: {}", e.message)
                    throw TranscodeException("Cannot start audio encoder")
                }
                try {
                    val output = process.inputStream.buffered()
                    // Await blocking reads in child jobs so cancellation can kill the process and unblock the pipe.
                    output.mark(1)
                    val first = async { output.read() }
                    val byte = withTimeoutOrNull(15_000) { first.await() }
                    if (byte == null || byte < 0) throw TranscodeException("Audio encoder produced no output")
                    output.reset()
                    async { consume(output) }.await()
                    if (!process.waitFor(2, TimeUnit.SECONDS)) {
                        log.warn("FFmpeg did not exit after closing the output stream")
                    } else if (process.exitValue() != 0) {
                        log.warn("FFmpeg exited with code {}", process.exitValue())
                    }
                } finally {
                    if (process.isAlive) process.destroyForcibly()
                    process.inputStream.close()
                }
            }
        } finally {
            slots.release()
        }
    }

    private fun command(path: Path, request: TranscodeRequest) = buildList {
        addAll(listOf(config.ffmpegPath, "-nostdin", "-loglevel", "error", "-protocol_whitelist", "file"))
        addAll(listOf("-format_whitelist", "mp3,flac,mov,ogg,wav,dsf,aac,aiff,ape,wv,asf"))
        if (request.offsetSeconds > 0) addAll(listOf("-ss", request.offsetSeconds.toString()))
        addAll(listOf("-i", path.toString(), "-map", "0:a:0", "-map_metadata", "-1", "-map_chapters", "-1"))
        addAll(listOf("-ac", "2", "-c:a", request.format.encoder, "-b:a", "${request.kbps}k"))
        when (request.format) {
            AudioFormat.OPUS -> addAll(listOf("-ar", "48000", "-vbr", "off", "-page_duration", "100000"))
            AudioFormat.MP3 -> {
                val sampleRate = if (request.kbps < 32) "24000" else "48000"
                addAll(listOf("-ar", sampleRate, "-write_xing", "0", "-id3v2_version", "0"))
            }
        }
        addAll(listOf("-f", request.format.muxer, "pipe:1"))
    }
}
