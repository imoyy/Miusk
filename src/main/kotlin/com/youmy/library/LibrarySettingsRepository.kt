package com.youmy.library

import com.youmy.config.LibraryConfig
import com.youmy.db.DatabaseManager
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.upsert

interface LibrarySettingsRepository {
    suspend fun getArtistSplitConfig(): ArtistSplitConfig
    suspend fun saveArtistSplitConfig(config: ArtistSplitConfig): ArtistSplitConfig
}

class ExposedLibrarySettingsRepository(
    private val db: DatabaseManager,
    private val defaults: LibraryConfig,
) : LibrarySettingsRepository {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    override suspend fun getArtistSplitConfig(): ArtistSplitConfig {
        val raw = db.dbRead {
            LibrarySettingsTable
                .selectAll()
                .where { LibrarySettingsTable.key eq KEY_ARTIST_SPLIT_CONFIG }
                .firstOrNull()
                ?.get(LibrarySettingsTable.valueJson)
        }
        if (raw != null) {
            runCatching { json.decodeFromString<ArtistSplitConfig>(raw) }.getOrNull()?.let { return it }
        }
        return ArtistSplitConfig(
            enabled = true,
            separators = defaults.artistSeparators,
            whitelist = defaults.artistSplitWhitelist,
            splitBracketedFeatures = true,
        )
    }

    override suspend fun saveArtistSplitConfig(config: ArtistSplitConfig): ArtistSplitConfig {
        val sanitized = config.copy(
            separators = config.separators.filter { it.isNotEmpty() }.distinct(),
            whitelist = config.whitelist.map { it.trim() }.filter { it.isNotEmpty() }.distinct(),
        )
        val encoded = json.encodeToString(sanitized)
        val now = System.currentTimeMillis()
        db.dbWrite {
            LibrarySettingsTable.upsert {
                it[key] = KEY_ARTIST_SPLIT_CONFIG
                it[valueJson] = encoded
                it[updatedAt] = now
            }
        }
        return sanitized
    }

    companion object {
        const val KEY_ARTIST_SPLIT_CONFIG = "artist_split_config"
    }
}
