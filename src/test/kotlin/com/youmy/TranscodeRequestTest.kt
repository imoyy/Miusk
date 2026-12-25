package com.youmy

import com.youmy.library.ResolvedAudioStream
import com.youmy.media.AudioFormat
import com.youmy.media.TranscodeRequest
import com.youmy.subsonic.SubsonicApiException
import com.youmy.subsonic.transcodeRequest
import io.ktor.http.parseQueryString
import java.nio.file.Path
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

class TranscodeRequestTest {
    private val source = ResolvedAudioStream(
        path = Path.of("track.mp3"),
        fileSize = 1_600_000,
        bitrateKbps = 128,
        durationMs = 100_000,
        lastModifiedMs = 0,
        mimeType = "audio/mpeg",
        fileName = "track.mp3",
        etag = "test",
    )

    private fun plan(query: String) = parseQueryString(query).transcodeRequest(source, AudioFormat.entries.toSet())

    @Test
    fun `direct streams avoid re-encoding and raw wins over bitrate limits`() {
        assertNull(plan(""))
        assertNull(plan("maxBitRate=&timeOffset=&format="))
        assertNull(plan("format=raw&maxBitRate=64"))
        assertNull(plan("format=mp3&maxBitRate=128"))
        assertNull(plan("maxBitRate=0"))
        assertNull(plan("maxBitRate=192"))
    }

    @Test
    fun `bitrate caps round down and offsets force transcoding`() {
        assertEquals(TranscodeRequest(AudioFormat.MP3, 96, 0), plan("maxBitRate=100"))
        assertEquals(TranscodeRequest(AudioFormat.OPUS, 100, 2), plan("format=opus&maxBitRate=100&timeOffset=2"))
        assertEquals(TranscodeRequest(AudioFormat.MP3, 192, 1), plan("timeOffset=1"))
    }

    @Test
    fun `invalid limits and out of bounds offsets fail before encoding`() {
        for (query in listOf("maxBitRate=bad", "maxBitRate=7", "timeOffset=-1", "timeOffset=100")) {
            assertEquals(10, assertFailsWith<SubsonicApiException> { plan(query) }.code)
        }
    }
}
