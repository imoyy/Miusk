package com.youmy

import io.ktor.client.HttpClient
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.config.ApplicationConfig
import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.config.mergeWith
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import java.nio.file.Files
import java.nio.file.Path

internal const val TEST_JWT_SECRET = "miusk-test-jwt-secret-key-at-least-32-bytes-long"

internal fun withTempDataDir(block: (Path) -> Unit) {
    val tempDir = Files.createTempDirectory("miusk-test-")
    try {
        block(tempDir)
    } finally {
        tempDir.toFile().deleteRecursively()
    }
}

internal fun testMiuskApplication(
    dataDir: Path,
    overrides: Map<String, String> = emptyMap(),
    block: suspend ApplicationTestBuilder.() -> Unit,
) = testApplication {
    val baseProps = mutableMapOf(
        "miusk.paths.dataDir" to dataDir.toAbsolutePath().toString(),
        "miusk.paths.musicDir" to dataDir.resolve("music").toAbsolutePath().toString(),
        "miusk.paths.cacheDir" to dataDir.resolve("cache").toAbsolutePath().toString(),
        "miusk.paths.pluginsDir" to dataDir.resolve("plugins").toAbsolutePath().toString(),
        "miusk.auth.jwtSecret" to TEST_JWT_SECRET,
        "miusk.auth.bcryptCost" to "4",
        "miusk.auth.rateLimitEnabled" to "false",
    )
    baseProps.putAll(overrides)
    environment {
        config = ApplicationConfig("application.yaml").mergeWith(
            MapApplicationConfig(baseProps.entries.map { it.key to it.value }),
        )
    }
    block()
}

internal fun ApplicationTestBuilder.jsonClient(): HttpClient = createClient {
    install(ContentNegotiation) {
        json(
            Json {
                ignoreUnknownKeys = true
                encodeDefaults = true
            },
        )
    }
}
