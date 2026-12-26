package com.youmy.library.metadata

import com.youmy.common.ValidationException
import com.youmy.library.MetadataSource
import com.youmy.library.scanner.ArtistNameSplitter
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*
import java.time.DateTimeException
import java.time.LocalDate
import java.time.YearMonth

@Serializable
enum class ScrapingMode { DISABLED, FILL_MISSING, PREFER_FILE, PREFER_ONLINE }

@Serializable
data class ScrapingPolicy(
    val mode: ScrapingMode,
    val fields: Map<String, ScrapingMode> = emptyMap(),
) {
    fun allows(field: String, state: TrackMetadata): Boolean {
        if (mode == ScrapingMode.DISABLED || field in state.lockedFields) return false
        return when (fields[field] ?: mode) {
            ScrapingMode.DISABLED -> false
            ScrapingMode.PREFER_ONLINE -> true
            ScrapingMode.PREFER_FILE -> state.fileValues[field].emptyValue()
            ScrapingMode.FILL_MISSING -> state.values[field].emptyValue()
        }
    }
}

@Serializable
data class TrackMetadata(
    val revision: Long,
    val values: JsonObject,
    val fileValues: JsonObject,
    val lockedFields: Set<String>,
    val sources: Map<String, MetadataSource>,
)

@Serializable
data class MetadataPatch(
    val revision: Long,
    val changes: JsonObject = JsonObject(emptyMap()),
    val clear: Set<String> = emptySet(),
    val lock: Set<String> = emptySet(),
    val unlock: Set<String> = emptySet(),
    val restore: Set<String> = emptySet(),
    val targetAlbumId: String? = null,
) {
    fun fields(): Set<String> {
        val groups = listOf(changes.keys, clear, lock, unlock, restore)
        val all = groups.flatten()
        if (all.isEmpty() || all.size > 512 || all.distinct().size != all.size) invalid("Empty or conflicting operations")
        all.forEach(::checkField)
        return all.toSet()
    }
}

internal fun invalid(message: String): Nothing = throw ValidationException(message, "INVALID_METADATA")

private val customName = Regex("""custom\.[\p{L}\p{N}_][\p{L}\p{N}_.: -]{0,95}""")
private val textLimits = mapOf("albumTitle" to 512, "artworkId" to 36, "title" to 512, "sortTitle" to 512, "discSubtitle" to 255, "grouping" to 255, "comment" to 65536)
private val numeric = setOf("trackNumber", "trackTotal", "discNumber", "discTotal", "year", "originalYear", "bpm")
internal fun checkField(key: String) {
    if (key !in textLimits && key !in numeric && key !in setOf("genres", "releaseDate", "artists", "albumArtists") &&
        !(customName.matches(key) && key == key.trimEnd())) invalid("Unknown or read-only field: $key")
}

internal fun JsonElement?.emptyValue() = this == null || this == JsonNull ||
    (this is JsonArray && isEmpty()) || (this is JsonPrimitive && content.isBlank())

internal fun cleared(key: String): JsonElement = when (key) {
    "title", "sortTitle", "artists" -> invalid("$key cannot be cleared")
    "discNumber" -> JsonPrimitive(1)
    "genres", "albumArtists" -> JsonArray(emptyList())
    else -> JsonNull
}

internal fun checkedValue(key: String, value: JsonElement): JsonElement {
    fun text(element: JsonElement, limit: Int): String {
        if (element !is JsonPrimitive || !element.isString) invalid("Expected text for $key")
        return element.content.trim().also {
            if (it.isEmpty() || it.length > limit || '\u0000' in it) invalid("Invalid text for $key")
        }
    }
    if (key == "artists" || key == "albumArtists") {
        if (value !is JsonArray || value.size !in 1..64) invalid("Invalid artist list")
        val names = value.map { text(it, 255) }.distinctBy(ArtistNameSplitter::normalizeKey)
        if (names.joinToString(" / ").length > 512) invalid("Artist list too long")
        return JsonArray(names.map(::JsonPrimitive))
    }
    if (key in numeric) {
        val n = (value as? JsonPrimitive)?.takeUnless { it.isString }?.intOrNull
        val max = if (key == "year" || key == "originalYear") 9999 else 65535
        if (n == null || n !in 1..max) invalid("Invalid number for $key")
        return JsonPrimitive(n)
    }
    if (key == "genres" || key.startsWith("custom.")) {
        if (value !is JsonArray || value.size !in 1..128) invalid("Expected a non-empty list for $key")
        val strings = value.map { text(it, if (key == "genres") 128 else 4096) }
        val unique = if (key == "genres") strings.distinctBy(ArtistNameSplitter::normalizeKey) else strings
        return JsonArray(unique.map(::JsonPrimitive))
    }
    if (key == "releaseDate") {
        val date = text(value, 10)
        try {
            when (date.length) {
                4 -> Unit
                7 -> YearMonth.parse(date)
                10 -> LocalDate.parse(date)
                else -> invalid("Invalid release date")
            }
        } catch (_: DateTimeException) {
            invalid("Invalid release date")
        }
        if (!date.take(4).all(Char::isDigit) || date.take(4) == "0000") invalid("Invalid release year")
        return JsonPrimitive(date)
    }
    return JsonPrimitive(text(value, textLimits.getValue(key)))
}

@Serializable
internal data class TrackBatch(val ids: List<String>)

@Serializable
internal data class MetadataBatch(val patches: Map<String, MetadataPatch>)
