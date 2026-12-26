package com.youmy.auth

import com.youmy.common.ValidationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.util.Base64
import javax.imageio.ImageIO
import javax.imageio.stream.MemoryCacheImageInputStream

internal object Avatars {
    private const val MAX_BYTES = 192 * 1024
    private const val SIZE = 256
    private val dispatcher = Dispatchers.IO.limitedParallelism(4)
    private data class Cached(val image: ByteArray?, val expiresAt: Long)
    private val cache = LinkedHashMap<String, Cached>()

    suspend fun upload(encoded: String): ByteArray = withContext(dispatcher) {
        if (encoded.isEmpty()) return@withContext byteArrayOf()
        if (encoded.length > MAX_BYTES * 4 / 3) invalidImage()
        val bytes = try {
            Base64.getDecoder().decode(encoded)
        } catch (_: IllegalArgumentException) {
            invalidImage()
        }
        normalizedJpeg(bytes) ?: invalidImage()
    }

    private fun invalidImage(): Nothing = throw ValidationException("Invalid avatar image", "INVALID_AVATAR")

    suspend fun gravatar(email: String): ByteArray? = withContext(dispatcher) {
        val hash = TokenCrypto.sha256Hex(email.trim().lowercase())
        val cached = synchronized(cache) { cache[hash] }
        if (cached != null && cached.expiresAt > System.currentTimeMillis()) return@withContext cached.image

        val image = try {
            download(hash)
        } catch (_: IOException) {
            null
        }
        val ttl = if (image == null) 5 * 60_000L else 60 * 60_000L
        synchronized(cache) {
            cache[hash] = Cached(image, System.currentTimeMillis() + ttl)
            if (cache.size > 128) cache.remove(cache.keys.first())
        }
        image
    }

    private fun download(hash: String): ByteArray? {
        val url = URI.create("https://gravatar.com/avatar/$hash?s=$SIZE&d=404").toURL()
        val connection = url.openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 2000
            connection.readTimeout = 3000
            connection.instanceFollowRedirects = false
            connection.setRequestProperty("Accept", "image/jpeg, image/png")
            if (connection.responseCode != 200) return null
            val bytes = connection.inputStream.use { it.readNBytes(MAX_BYTES + 1) }
            return normalizedJpeg(bytes)
        } finally {
            connection.disconnect()
        }
    }

    // Check dimensions before decoding. Re-encode so no source metadata is stored or served.
    private fun normalizedJpeg(bytes: ByteArray): ByteArray? {
        if (bytes.size !in 1..MAX_BYTES) return null
        return try {
            val source = MemoryCacheImageInputStream(bytes.inputStream()).use { input ->
                val reader = ImageIO.getImageReaders(input).asSequence().firstOrNull() ?: return null
                try {
                    if (reader.formatName.lowercase() !in setOf("jpeg", "png")) return null
                    reader.setInput(input, true, true)
                    val side = reader.getWidth(0)
                    if (side !in 1..SIZE || reader.getHeight(0) != side) return null
                    reader.read(0)
                } finally {
                    reader.dispose()
                }
            }
            val image = BufferedImage(source.width, source.height, BufferedImage.TYPE_INT_RGB)
            val graphics = image.createGraphics()
            try {
                graphics.drawImage(source, 0, 0, Color.WHITE, null)
            } finally {
                graphics.dispose()
            }
            val out = ByteArrayOutputStream()
            if (ImageIO.write(image, "jpeg", out)) out.toByteArray() else null
        } catch (_: IOException) {
            null
        } catch (_: IllegalArgumentException) {
            null
        }
    }
}
