package com.youmy.auth

import com.auth0.jwt.JWT
import com.auth0.jwt.JWTVerifier
import com.auth0.jwt.algorithms.Algorithm
import com.youmy.config.AuthConfig
import com.youmy.config.PathsConfig
import org.slf4j.LoggerFactory
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.PosixFilePermissions
import java.security.SecureRandom
import java.time.Instant
import java.util.Base64
import java.util.Date
import java.util.UUID

data class IssuedToken(
    val token: String,
    val expiresIn: Long,
)

class JwtService(
    private val authConfig: AuthConfig,
    pathsConfig: PathsConfig,
) {
    private val logger = LoggerFactory.getLogger(JwtService::class.java)
    private val secret: String = resolveSecret(authConfig, pathsConfig)
    private val algorithm: Algorithm = Algorithm.HMAC256(secret)

    val verifier: JWTVerifier = JWT.require(algorithm)
        .withIssuer(authConfig.jwtIssuer)
        .withAudience(authConfig.jwtAudience)
        .build()

    fun generateToken(user: User, sessionId: String): IssuedToken {
        val now = Instant.now()
        val expiresAt = now.plusSeconds(authConfig.accessTokenTtlSeconds)
        val token = JWT.create()
            .withJWTId(UUID.randomUUID().toString())
            .withIssuer(authConfig.jwtIssuer)
            .withAudience(authConfig.jwtAudience)
            .withSubject(user.id)
            .withIssuedAt(Date.from(now))
            .withExpiresAt(Date.from(expiresAt))
            .withClaim("username", user.username)
            .withClaim("role", user.role.name)
            .withClaim("sid", sessionId)
            .withClaim("ver", user.tokenVersion)
            .sign(algorithm)
        return IssuedToken(
            token = token,
            expiresIn = authConfig.accessTokenTtlSeconds,
        )
    }

    private fun resolveSecret(authConfig: AuthConfig, pathsConfig: PathsConfig): String {
        if (authConfig.jwtSecret.isNotBlank()) {
            if (authConfig.jwtSecret.toByteArray(Charsets.UTF_8).size < 32) {
                logger.warn("Configured JWT secret is shorter than 32 bytes; consider using a stronger secret")
            }
            return authConfig.jwtSecret
        }

        val secretFile = Path.of(pathsConfig.dataDir).resolve(".jwt-secret").toAbsolutePath().normalize()
        if (Files.exists(secretFile)) {
            val persisted = Files.readString(secretFile, Charsets.UTF_8).trim()
            if (persisted.isNotEmpty()) {
                logger.info("Loaded persisted JWT secret from data directory")
                return persisted
            }
        }

        val bytes = ByteArray(32)
        SecureRandom().nextBytes(bytes)
        val generated = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

        secretFile.parent?.let { Files.createDirectories(it) }
        Files.writeString(secretFile, generated, Charsets.UTF_8)
        try {
            Files.setPosixFilePermissions(secretFile, PosixFilePermissions.fromString("rw-------"))
        } catch (_: UnsupportedOperationException) {
            // Non-POSIX filesystem (e.g. Windows)
        }
        logger.info("Generated and persisted JWT secret in data directory")
        return generated
    }
}
