package com.youmy.library

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.UUID

class ArtworkStore(
    private val db: DatabaseManager,
    cacheDir: String,
) {
    private val rootDir: Path = Path.of(cacheDir).resolve("artworks").toAbsolutePath().normalize()

    suspend fun store(
        data: ByteArray,
        mimeType: String,
        width: Int? = null,
        height: Int? = null,
        sourceType: ArtworkSourceType,
    ): String {
        val hash = sha256Hex(data)
        val existingId = db.dbRead {
            ArtworksTable
                .selectAll()
                .where { ArtworksTable.contentHash eq hash }
                .firstOrNull()
                ?.get(ArtworksTable.id)
        }
        if (existingId != null) return existingId

        val ext = extensionForMime(mimeType)
        val relativePath = "${hash.substring(0, 2)}/${hash.substring(2, 4)}/$hash.$ext"
        val targetPath = rootDir.resolve(relativePath)
        if (!Files.exists(targetPath)) {
            targetPath.parent?.let { Files.createDirectories(it) }
            val tempFile = targetPath.parent.resolve(".tmp-${UUID.randomUUID()}.$ext")
            Files.write(tempFile, data)
            try {
                Files.move(tempFile, targetPath, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
            } catch (_: Exception) {
                Files.move(tempFile, targetPath, StandardCopyOption.REPLACE_EXISTING)
            }
        }

        val now = System.currentTimeMillis()
        val newId = UUID.randomUUID().toString()
        return db.dbWrite {
            val raceExisting = ArtworksTable
                .selectAll()
                .where { ArtworksTable.contentHash eq hash }
                .firstOrNull()
                ?.get(ArtworksTable.id)
            if (raceExisting != null) {
                raceExisting
            } else {
                ArtworksTable.insert {
                    it[id] = newId
                    it[contentHash] = hash
                    it[ArtworksTable.mimeType] = mimeType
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

    fun resolvePath(storagePath: String): Path =
        rootDir.resolve(storagePath).normalize()

    private fun extensionForMime(mimeType: String): String = when (mimeType.lowercase()) {
        "image/jpeg", "image/jpg" -> "jpg"
        "image/png" -> "png"
        "image/webp" -> "webp"
        "image/gif" -> "gif"
        "image/bmp" -> "bmp"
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
}
