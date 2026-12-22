package com.youmy.config

import io.ktor.server.config.ApplicationConfig

data class AppConfig(
    val paths: PathsConfig,
    val cors: CorsConfig,
    val openApi: OpenApiConfig,
) {
    companion object {
        fun from(config: ApplicationConfig): AppConfig = AppConfig(
            paths = PathsConfig(
                musicDir = config.propertyOrNull("miusk.paths.musicDir")?.getString() ?: "./volumes/music",
                dataDir = config.propertyOrNull("miusk.paths.dataDir")?.getString() ?: "./volumes/data",
                pluginsDir = config.propertyOrNull("miusk.paths.pluginsDir")?.getString() ?: "./volumes/plugins",
                cacheDir = config.propertyOrNull("miusk.paths.cacheDir")?.getString() ?: "./volumes/cache",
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
        )
    }
}

data class PathsConfig(
    val musicDir: String,
    val dataDir: String,
    val pluginsDir: String,
    val cacheDir: String,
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
