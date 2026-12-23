package com.youmy.library.scanner

import com.youmy.library.ArtistSplitConfig
import java.security.MessageDigest
import java.text.Normalizer

object ArtistNameSplitter {
    private val WHITESPACE_REGEX = Regex("""\s+""")
    private val BRACKETED_FEAT_REGEX = Regex(
        """\s*[(\[（【]\s*(?:feat\.?|ft\.?|featuring)\s+([^)\]）】]+)\s*[)\]）】]""",
        RegexOption.IGNORE_CASE,
    )

    fun split(rawValues: List<String>, config: ArtistSplitConfig): List<String> {
        val cleanedInputs = rawValues.map { it.trim() }.filter { it.isNotEmpty() }
        if (cleanedInputs.isEmpty()) return emptyList()
        if (!config.enabled) return cleanedInputs.distinct()

        val sortedWhitelist = config.whitelist
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .sortedByDescending { it.length }

        val sortedSeparators = config.separators
            .filter { it.isNotEmpty() }
            .sortedByDescending { it.length }

        val splitRegex = if (sortedSeparators.isNotEmpty()) {
            val pattern = sortedSeparators.joinToString("|") { Regex.escape(it) }
            Regex(pattern, RegexOption.IGNORE_CASE)
        } else {
            null
        }

        val result = linkedSetOf<String>()
        for (raw in cleanedInputs) {
            val extras = mutableListOf<String>()
            val baseText = if (config.splitBracketedFeatures) {
                BRACKETED_FEAT_REGEX.replace(raw) { match ->
                    extras += match.groupValues[1]
                    " "
                }.trim()
            } else {
                raw
            }

            splitSingle(baseText, sortedWhitelist, splitRegex).forEach { result += it }
            for (extra in extras) {
                splitSingle(extra, sortedWhitelist, splitRegex).forEach { result += it }
            }
        }
        return result.toList()
    }

    private fun splitSingle(
        input: String,
        whitelist: List<String>,
        splitRegex: Regex?,
    ): List<String> {
        val trimmed = input.trim()
        if (trimmed.isEmpty()) return emptyList()
        if (splitRegex == null) return listOf(trimmed)

        val placeholders = mutableMapOf<String, String>()
        var protected = trimmed
        whitelist.forEachIndexed { idx, entry ->
            val token = "\u0000W${idx}\u0000"
            val pattern = Regex(Regex.escape(entry), RegexOption.IGNORE_CASE)
            if (pattern.containsMatchIn(protected)) {
                protected = pattern.replace(protected) { match ->
                    placeholders[token] = match.value
                    token
                }
            }
        }

        return protected.split(splitRegex)
            .map { part ->
                var restored = part.trim()
                placeholders.forEach { (token, original) ->
                    restored = restored.replace(token, original)
                }
                restored.trim()
            }
            .filter { it.isNotEmpty() }
    }

    fun normalizeKey(value: String): String {
        val nfkc = Normalizer.normalize(value, Normalizer.Form.NFKC)
        return nfkc.trim().replace(WHITESPACE_REGEX, " ").lowercase()
    }

    fun computeSortName(value: String): String {
        val trimmed = value.trim()
        if (trimmed.length > 4 && trimmed.startsWith("The ", ignoreCase = true)) {
            return trimmed.substring(4).trim()
        }
        return trimmed
    }

    fun computeAlbumGroupKey(
        albumTitle: String,
        albumArtist: String?,
        primaryArtist: String?,
        isCompilation: Boolean,
        musicBrainzReleaseId: String?,
    ): String {
        val seed = if (!musicBrainzReleaseId.isNullOrBlank()) {
            "mb:${musicBrainzReleaseId.trim().lowercase()}"
        } else {
            val artistKey = when {
                !albumArtist.isNullOrBlank() -> normalizeKey(albumArtist)
                isCompilation -> "various artists"
                !primaryArtist.isNullOrBlank() -> normalizeKey(primaryArtist)
                else -> ""
            }
            "tag:${normalizeKey(albumTitle)}|$artistKey"
        }
        val digest = MessageDigest.getInstance("SHA-256").digest(seed.toByteArray(Charsets.UTF_8))
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) {
            sb.append(Character.forDigit((b.toInt() shr 4) and 0xF, 16))
            sb.append(Character.forDigit(b.toInt() and 0xF, 16))
        }
        return sb.toString()
    }
}
