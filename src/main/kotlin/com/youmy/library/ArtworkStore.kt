package com.youmy.library

import com.youmy.db.DatabaseManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.io.IOException
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.UUID

class ArtworkStore(
    private val db: DatabaseManager,
    cacheDir: String,
) {
    private val rootDir: Path = Path.of(cacheDir).resolve("artworks").toAbsolutePath().normalize()

    /**
     * Persists a safe raster artwork image using content-addressed SHA-256 deduplication.
     * Returns null when data is empty, exceeds [MAX_ARTWORK_BYTES], or is not an allowed raster image.
     */
    suspend fun store(
        data: ByteArray,
        mimeType: String,
        width: Int? = null,
        height: Int? = null,
        sourceType: ArtworkSourceType,
    ): String? {
        if (data.isEmpty() || data.size > MAX_ARTWORK_BYTES) return null
        val safeMime = detectMimeFromBytes(data) ?: normalizeSafeMimeOrNull(mimeType) ?: return null

        val hash = sha256Hex(data)
        val existing = db.dbRead {
            ArtworksTable
                .selectAll()
                .where { ArtworksTable.contentHash eq hash }
                .firstOrNull()
                ?.let { it[ArtworksTable.id] to it[ArtworksTable.storagePath] }
        }
        if (existing != null) {
            ensureFileOnDisk(existing.second, data)
            return existing.first
        }

        val ext = extensionForMime(safeMime)
        val relativePath = "${hash.substring(0, 2)}/${hash.substring(2, 4)}/$hash.$ext"
        writeFileAtomically(relativePath, data, ext)

        val now = System.currentTimeMillis()
        val newId = UUID.randomUUID().toString()
        return db.dbWrite {
            val raceExisting = ArtworksTable
                .selectAll()
                .where { ArtworksTable.contentHash eq hash }
                .firstOrNull()
                ?.let { it[ArtworksTable.id] to it[ArtworksTable.storagePath] }
            if (raceExisting != null) {
                raceExisting.first
            } else {
                ArtworksTable.insert {
                    it[id] = newId
                    it[contentHash] = hash
                    it[ArtworksTable.mimeType] = safeMime
                    it[ArtworksTable.width] = width
                    it[ArtworksTable.height] = height
                    it[fileSize] = data.size.toLong()
                    it[storagePath] = relativePath
                    it[ArtworksTable.sourceType] = sourceType.name
                    it[createdAt] = now
                }
                newId
            }
        }
    }

    fun resolvePath(storagePath: String): Path {
        val resolved = rootDir.resolve(storagePath).normalize()
        require(resolved.startsWith(rootDir)) { "Artwork storage path escapes cache root" }
        return resolved
    }

    fun resolveExistingFile(storagePath: String): Path? {
        val candidate = runCatching { resolvePath(storagePath) }.getOrNull() ?: return null
        if (!Files.isRegularFile(candidate, LinkOption.NOFOLLOW_LINKS)) return null
        return try {
            val realRoot = rootDir.toRealPath()
            val realFile = candidate.toRealPath()
            if (realFile.startsWith(realRoot)) realFile else null
        } catch (_: IOException) {
            null
        }
    }

    private suspend fun ensureFileOnDisk(storagePath: String, data: ByteArray) {
        if (resolveExistingFile(storagePath) != null) return
        val ext = storagePath.substringAfterLast('.', "bin")
        writeFileAtomically(storagePath, data, ext)
    }

    private suspend fun writeFileAtomically(relativePath: String, data: ByteArray, ext: String) {
        withContext(Dispatchers.IO) {
            val targetPath = resolvePath(relativePath)
            if (Files.isRegularFile(targetPath, LinkOption.NOFOLLOW_LINKS)) return@withContext
            val parent = targetPath.parent ?: return@withContext
            Files.createDirectories(parent)
            val tempFile = parent.resolve(".tmp-${UUID.randomUUID()}.$ext")
            try {
                Files.write(tempFile, data)
                try {
                    Files.move(
                        tempFile,
                        targetPath,
                        StandardCopyOption.REPLACE_EXISTING,
                        StandardCopyOption.ATOMIC_MOVE,
                    )
                } catch (_: Exception) {
                    if (!Files.isRegularFile(targetPath, LinkOption.NOFOLLOW_LINKS)) {
                        Files.move(tempFile, targetPath, StandardCopyOption.REPLACE_EXISTING)
                    }
                }
            } finally {
                runCatching { Files.deleteIfExists(tempFile) }
            }
        }
    }

    private fun extensionForMime(mimeType: String): String = when (mimeType.lowercase()) {
        "image/jpeg" -> "jpg"
        "image/png" -> "png"
        "image/webp" -> "webp"
        "image/gif" -> "gif"
        "image/bmp" -> "bmp"
        "image/avif" -> "avif"
        else -> "bin"
    }

    private fun sha256Hex(data: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(data)
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) {
            sb.append(Character.forDigit((b.toInt() shr 4) and 0xF, 16))
            sb.append(Character.forDigit(b.toInt() and 0xF, 16))
        }
        return sb.toString()
    }

    companion object {
        const val MAX_ARTWORK_BYTES: Int = 16 * 1024 * 1024

        val SAFE_ARTWORK_MIMES: Set<String> = setOf(
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "image/bmp",
            "image/avif",
        )

        fun normalizeSafeMimeOrNull(raw: String?): String? {
            val normalized = raw
                ?.substringBefore(';')
                ?.trim()
                ?.lowercase()
                ?.let { if (it == "image/jpg") "image/jpeg" else it }
                ?: return null
            return normalized.takeIf { it in SAFE_ARTWORK_MIMES }
        }

        internal fun detectMimeFromBytes(data: ByteArray): String? {
            if (data.size >= 8 &&
                (data[0].toInt() and 0xFF) == 0x89 &&
                data[1].toInt() == 'P'.code &&
                data[2].toInt() == 'N'.code &&
                data[3].toInt() == 'G'.code &&
                data[4].toInt() == 0x0D &&
                data[5].toInt() == 0x0A &&
                data[6].toInt() == 0x1A &&
                data[7].toInt() == 0x0A
            ) {
                return "image/png"
            }
            if (data.size >= 3 &&
                (data[0].toInt() and 0xFF) == 0xFF &&
                (data[1].toInt() and 0xFF) == 0xD8 &&
                (data[2].toInt() and 0xFF) == 0xFF
            ) {
                return "image/jpeg"
            }
            if (data.size >= 12 &&
                matchesAscii(data, 0, "RIFF") &&
                matchesAscii(data, 8, "WEBP")
            ) {
                return "image/webp"
            }
            if (data.size >= 6 &&
                (matchesAscii(data, 0, "GIF87a") || matchesAscii(data, 0, "GIF89a"))
            ) {
                return "image/gif"
            }
            if (data.size >= 2 && data[0].toInt() == 'B'.code && data[1].toInt() == 'M'.code) {
                return "image/bmp"
            }
            if (data.size >= 12 &&
                matchesAscii(data, 4, "ftyp") &&
                (matchesAscii(data, 8, "avif") || matchesAscii(data, 8, "avis"))
            ) {
                return "image/avif"
            }
            return null
        }

        private fun matchesAscii(bytes: ByteArray, offset: Int, expected: String): Boolean {
            if (offset < 0 || expected.length > bytes.size - offset) return false
            for (i in expected.indices) {
                if ((bytes[offset + i].toInt() and 0xFF) != expected[i].code) return false
            }
            return true
        }
    }
}
