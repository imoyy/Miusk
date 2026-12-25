package com.youmy.config

import io.ktor.server.config.ApplicationConfig

data class AppConfig(
    val paths: PathsConfig,
    val http: HttpConfig = HttpConfig(emptyList()),
    val cors: CorsConfig,
    val openApi: OpenApiConfig,
    val database: DatabaseConfig,
    val auth: AuthConfig,
    val library: LibraryConfig,
    val transcode: TranscodeConfig,
) {
    companion object {
        private val DEFAULT_ARTIST_SEPARATORS = listOf(
            ";",
            "；",
            " / ",
            "／",
            "、",
            " feat. ",
            " ft. ",
            " featuring ",
        )

        private val DEFAULT_ARTIST_SPLIT_WHITELIST = listOf(
            "AC/DC",
            "Simon & Garfunkel",
            "Earth, Wind & Fire",
            "Tyler, The Creator",
            "Guns N' Roses",
            "B'z",
            "24/7",
        )

        fun from(config: ApplicationConfig): AppConfig = AppConfig(
            paths = PathsConfig(
                musicDir = config.propertyOrNull("miusk.paths.musicDir")?.getString() ?: "./volumes/music",
                dataDir = config.propertyOrNull("miusk.paths.dataDir")?.getString() ?: "./volumes/data",
                pluginsDir = config.propertyOrNull("miusk.paths.pluginsDir")?.getString() ?: "./volumes/plugins",
                cacheDir = config.propertyOrNull("miusk.paths.cacheDir")?.getString() ?: "./volumes/cache",
            ),
            http = HttpConfig(
                trustedProxies = config.propertyOrNull("miusk.http.trustedProxies")
                    ?.getString()
                    ?.split(',')
                    ?.map { it.trim() }
                    ?.filter { it.isNotEmpty() }
                    ?: emptyList(),
            ),
            cors = CorsConfig(
                allowedHosts = config.propertyOrNull("miusk.cors.allowedHosts")
                    ?.getString()
                    ?.split(',')
                    ?.map { it.trim() }
                    ?.filter { it.isNotEmpty() }
                    ?.takeIf { it.isNotEmpty() }
                    ?: listOf("*"),
                allowCredentials = config.propertyOrNull("miusk.cors.allowCredentials")
                    ?.getString()
                    ?.toBooleanStrictOrNull()
                    ?: false,
            ),
            openApi = OpenApiConfig(
                enabled = config.propertyOrNull("miusk.openApi.enabled")
                    ?.getString()
                    ?.toBooleanStrictOrNull()
                    ?: true,
                title = config.propertyOrNull("miusk.openApi.title")?.getString() ?: "Miusk API",
                version = config.propertyOrNull("miusk.openApi.version")?.getString() ?: "1.0.0-SNAPSHOT",
                description = config.propertyOrNull("miusk.openApi.description")?.getString()
                    ?: "OpenSubsonic-compatible self-hosted music streaming & management API",
            ),
            database = DatabaseConfig(
                url = config.propertyOrNull("miusk.database.url")?.getString()?.trim().orEmpty(),
                maxPoolSize = (config.propertyOrNull("miusk.database.maxPoolSize")
                    ?.getString()
                    ?.toIntOrNull()
                    ?: 4)
                    .coerceAtLeast(1),
            ),
            auth = AuthConfig(
                jwtSecret = config.propertyOrNull("miusk.auth.jwtSecret")?.getString()?.trim().orEmpty(),
                jwtIssuer = config.propertyOrNull("miusk.auth.jwtIssuer")?.getString()?.trim()
                    ?.takeIf { it.isNotEmpty() } ?: "miusk",
                jwtAudience = config.propertyOrNull("miusk.auth.jwtAudience")?.getString()?.trim()
                    ?.takeIf { it.isNotEmpty() } ?: "miusk-api",
                jwtRealm = config.propertyOrNull("miusk.auth.jwtRealm")?.getString()?.trim()
                    ?.takeIf { it.isNotEmpty() } ?: "Miusk",
                accessTokenTtlSeconds = (config.propertyOrNull("miusk.auth.accessTokenTtlSeconds")
                    ?.getString()
                    ?.toLongOrNull()
                    ?: 900L)
                    .coerceAtLeast(60L),
                refreshTokenTtlSeconds = (config.propertyOrNull("miusk.auth.refreshTokenTtlSeconds")
                    ?.getString()
                    ?.toLongOrNull()
                    ?: 2_592_000L)
                    .coerceAtLeast(300L),
                allowRegistration = config.propertyOrNull("miusk.auth.allowRegistration")
                    ?.getString()
                    ?.toBooleanStrictOrNull()
                    ?: true,
                bcryptCost = (config.propertyOrNull("miusk.auth.bcryptCost")
                    ?.getString()
                    ?.toIntOrNull()
                    ?: 12)
                    .coerceIn(4, 15),
                subsonicEncryptionKey = config.propertyOrNull("miusk.auth.subsonicEncryptionKey")
                    ?.getString()
                    ?.trim()
                    .orEmpty(),
                rateLimitEnabled = config.propertyOrNull("miusk.auth.rateLimitEnabled")
                    ?.getString()
                    ?.toBooleanStrictOrNull()
                    ?: true,
                rateLimitMaxRequests = (config.propertyOrNull("miusk.auth.rateLimitMaxRequests")
                    ?.getString()
                    ?.toIntOrNull()
                    ?: 20)
                    .coerceAtLeast(1),
                rateLimitWindowSeconds = (config.propertyOrNull("miusk.auth.rateLimitWindowSeconds")
                    ?.getString()
                    ?.toLongOrNull()
                    ?: 60L)
                    .coerceAtLeast(1L),
            ),
            transcode = TranscodeConfig(
                ffmpegPath = config.propertyOrNull("miusk.transcode.ffmpegPath")?.getString()?.trim()
                    ?.takeIf { it.isNotEmpty() } ?: "ffmpeg",
                concurrency = (config.propertyOrNull("miusk.transcode.concurrency")?.getString()?.toIntOrNull() ?: 2)
                    .coerceIn(0, 32),
            ),
            library = LibraryConfig(
                scanConcurrency = (config.propertyOrNull("miusk.library.scanConcurrency")
                    ?.getString()
                    ?.toIntOrNull()
                    ?: 4)
                    .coerceIn(1, 32),
                scanBatchSize = (config.propertyOrNull("miusk.library.scanBatchSize")
                    ?.getString()
                    ?.toIntOrNull()
                    ?: 150)
                    .coerceIn(10, 1000),
                missingGraceHours = (config.propertyOrNull("miusk.library.missingGraceHours")
                    ?.getString()
                    ?.toIntOrNull()
                    ?: 24)
                    .coerceIn(0, 8760),
                artistSeparators = config.propertyOrNull("miusk.library.artistSeparators")
                    ?.getString()
                    ?.split("||")
                    ?.filter { it.isNotEmpty() }
                    ?.takeIf { it.isNotEmpty() }
                    ?: DEFAULT_ARTIST_SEPARATORS,
                artistSplitWhitelist = config.propertyOrNull("miusk.library.artistSplitWhitelist")
                    ?.getString()
                    ?.split("||")
                    ?.map { it.trim() }
                    ?.filter { it.isNotEmpty() }
                    ?.takeIf { it.isNotEmpty() }
                    ?: DEFAULT_ARTIST_SPLIT_WHITELIST,
            ),
        )
    }
}

data class PathsConfig(
    val musicDir: String,
    val dataDir: String,
    val pluginsDir: String,
    val cacheDir: String,
)

data class HttpConfig(
    val trustedProxies: List<String>,
)

data class CorsConfig(
    val allowedHosts: List<String>,
    val allowCredentials: Boolean,
)

data class OpenApiConfig(
    val enabled: Boolean,
    val title: String,
    val version: String,
    val description: String,
)

data class DatabaseConfig(
    val url: String,
    val maxPoolSize: Int,
)

data class AuthConfig(
    val jwtSecret: String,
    val jwtIssuer: String,
    val jwtAudience: String,
    val jwtRealm: String,
    val accessTokenTtlSeconds: Long,
    val refreshTokenTtlSeconds: Long,
    val allowRegistration: Boolean,
    val bcryptCost: Int,
    val subsonicEncryptionKey: String,
    val rateLimitEnabled: Boolean,
    val rateLimitMaxRequests: Int,
    val rateLimitWindowSeconds: Long,
)

data class TranscodeConfig(
    val ffmpegPath: String,
    val concurrency: Int,
)

data class LibraryConfig(
    val scanConcurrency: Int,
    val scanBatchSize: Int,
    val missingGraceHours: Int,
    val artistSeparators: List<String>,
    val artistSplitWhitelist: List<String>,
)
