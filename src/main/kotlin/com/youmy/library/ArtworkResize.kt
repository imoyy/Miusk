package com.youmy.library

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.nio.file.Path
import javax.imageio.ImageIO
import kotlin.math.roundToInt

private const val MAX_DECODE_DIMENSION = 8192
// Bound simultaneous full-resolution decodes when a page requests many covers.
private val artworkDispatcher = Dispatchers.IO.limitedParallelism(2)

internal data class ScaledArtwork(val bytes: ByteArray, val mimeType: String, val etag: String)

internal suspend fun resizeCoverArtOrNull(
    path: Path,
    maxSide: Int,
    contentHash: String,
): ScaledArtwork? = withContext(artworkDispatcher) {
    try {
        val file = path.toFile()
        val (origW, origH) = ImageIO.createImageInputStream(file).use { input ->
            if (input == null) return@withContext null
            val readers = ImageIO.getImageReaders(input)
            if (!readers.hasNext()) return@withContext null
            val reader = readers.next()
            try {
                reader.setInput(input, true, true)
                reader.getWidth(0) to reader.getHeight(0)
            } finally {
                reader.dispose()
            }
        }
        if (origW <= 0 || origH <= 0) return@withContext null
        if (origW > MAX_DECODE_DIMENSION || origH > MAX_DECODE_DIMENSION) return@withContext null
        if (maxOf(origW, origH) <= maxSide) return@withContext null

        val src = ImageIO.read(file) ?: return@withContext null
        val scale = maxSide.toDouble() / maxOf(origW, origH).toDouble()
        val targetW = (origW * scale).roundToInt().coerceAtLeast(1)
        val targetH = (origH * scale).roundToInt().coerceAtLeast(1)
        val hasAlpha = src.colorModel.hasAlpha()
        val imageType = if (hasAlpha) BufferedImage.TYPE_INT_ARGB else BufferedImage.TYPE_INT_RGB

        val resized = BufferedImage(targetW, targetH, imageType)
        val g2d = resized.createGraphics()
        try {
            g2d.setRenderingHint(
                RenderingHints.KEY_INTERPOLATION,
                RenderingHints.VALUE_INTERPOLATION_BILINEAR,
            )
            g2d.setRenderingHint(
                RenderingHints.KEY_RENDERING,
                RenderingHints.VALUE_RENDER_QUALITY,
            )
            g2d.drawImage(src, 0, 0, targetW, targetH, null)
        } finally {
            g2d.dispose()
        }

        val format = if (hasAlpha) "png" else "jpeg"
        val mime = if (hasAlpha) "image/png" else "image/jpeg"
        val out = ByteArrayOutputStream()
        if (!ImageIO.write(resized, format, out)) return@withContext null

        ScaledArtwork(
            bytes = out.toByteArray(),
            mimeType = mime,
            etag = "\"$contentHash-s$maxSide\"",
        )
    } catch (_: java.io.IOException) {
        null
    } catch (_: IllegalArgumentException) {
        null
    }
}
