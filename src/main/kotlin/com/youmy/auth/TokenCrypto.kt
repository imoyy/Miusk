package com.youmy.auth

import com.youmy.config.AuthConfig
import com.youmy.config.PathsConfig
import org.slf4j.LoggerFactory
import java.nio.ByteBuffer
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption
import java.nio.file.attribute.PosixFilePermissions
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

object TokenCrypto {
    private val secureRandom = SecureRandom()
    private val alphaNumChars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"

    fun sha256Hex(raw: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest(raw.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }

    fun md5Hex(raw: String): String =
        MessageDigest.getInstance("MD5")
            .digest(raw.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }

    fun constantTimeEquals(a: String, b: String): Boolean =
        MessageDigest.isEqual(
            a.toByteArray(Charsets.UTF_8),
            b.toByteArray(Charsets.UTF_8),
        )

    fun generateSecureToken(byteLength: Int = 32): String {
        val bytes = ByteArray(byteLength)
        secureRandom.nextBytes(bytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    fun generateAlphanumericPassword(length: Int = 20): String {
        val chars = CharArray(length)
        for (i in 0 until length) {
            chars[i] = alphaNumChars[secureRandom.nextInt(alphaNumChars.length)]
        }
        return String(chars)
    }

    fun decodeHex(hex: String): String? {
        if (hex.isEmpty() || hex.length % 2 != 0) return null
        return try {
            val bytes = ByteArray(hex.length / 2)
            for (i in bytes.indices) {
                val hi = Character.digit(hex[i * 2], 16)
                val lo = Character.digit(hex[i * 2 + 1], 16)
                if (hi < 0 || lo < 0) return null
                bytes[i] = ((hi shl 4) + lo).toByte()
            }
            String(bytes, Charsets.UTF_8)
        } catch (_: IllegalArgumentException) {
            null
        }
    }
}

internal fun writePrivateSecretFile(path: Path, content: String) {
    path.parent?.let { Files.createDirectories(it) }
    val bytes = content.toByteArray(Charsets.UTF_8)
    try {
        val attrs = PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------"))
        Files.newByteChannel(
            path,
            setOf(StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE),
            attrs,
        ).use { channel ->
            val buf = ByteBuffer.wrap(bytes)
            while (buf.hasRemaining()) channel.write(buf)
        }
    } catch (_: UnsupportedOperationException) {
        Files.write(path, bytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)
    }
}

class SubsonicCrypto(
    authConfig: AuthConfig,
    pathsConfig: PathsConfig,
) {
    private val logger = LoggerFactory.getLogger(SubsonicCrypto::class.java)
    private val secureRandom = SecureRandom()
    private val secretKey: SecretKeySpec = SecretKeySpec(resolveKeyBytes(authConfig, pathsConfig), "AES")

    fun encrypt(plainText: String): String {
        val iv = ByteArray(GCM_IV_BYTES)
        secureRandom.nextBytes(iv)
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))
        val cipherBytes = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val ivB64 = Base64.getEncoder().encodeToString(iv)
        val cipherB64 = Base64.getEncoder().encodeToString(cipherBytes)
        return "$FORMAT_PREFIX:$ivB64:$cipherB64"
    }

    fun decrypt(encoded: String): String? {
        val parts = encoded.split(':')
        if (parts.size != 3 || parts[0] != FORMAT_PREFIX) return null
        return try {
            val iv = Base64.getDecoder().decode(parts[1])
            val cipherBytes = Base64.getDecoder().decode(parts[2])
            val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))
            String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    private fun resolveKeyBytes(authConfig: AuthConfig, pathsConfig: PathsConfig): ByteArray {
        val configured = authConfig.subsonicEncryptionKey
        if (configured.isNotBlank()) {
            val decoded = try {
                Base64.getDecoder().decode(configured)
            } catch (_: IllegalArgumentException) {
                try {
                    Base64.getUrlDecoder().decode(configured)
                } catch (_: IllegalArgumentException) {
                    configured.toByteArray(Charsets.UTF_8)
                }
            }
            return if (decoded.size == 32) {
                decoded
            } else {
                logger.warn("Configured Subsonic encryption key is not 32 bytes; deriving 256-bit key via SHA-256")
                MessageDigest.getInstance("SHA-256").digest(decoded)
            }
        }

        val keyFile = Path.of(pathsConfig.dataDir).resolve(".subsonic-key").toAbsolutePath().normalize()
        if (Files.exists(keyFile)) {
            val persisted = Files.readString(keyFile, Charsets.UTF_8).trim()
            val decoded = if (persisted.isEmpty()) {
                null
            } else {
                runCatching { Base64.getUrlDecoder().decode(persisted) }.getOrNull()
            }
            if (decoded == null || decoded.size != 32) {
                throw IllegalStateException("Persisted Subsonic encryption key at $keyFile is invalid or corrupted")
            }
            logger.info("Loaded persisted Subsonic encryption key from data directory")
            return decoded
        }

        val bytes = ByteArray(32)
        secureRandom.nextBytes(bytes)
        val encoded = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
        writePrivateSecretFile(keyFile, encoded)
        logger.info("Generated and persisted Subsonic encryption key in data directory")
        return bytes
    }

    companion object {
        private const val FORMAT_PREFIX = "v1"
        private const val CIPHER_TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_IV_BYTES = 12
        private const val GCM_TAG_BITS = 128
    }
}
