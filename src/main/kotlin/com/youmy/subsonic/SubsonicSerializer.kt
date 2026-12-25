package com.youmy.subsonic

import com.youmy.auth.MIUSK_SERVER_VERSION
import com.youmy.auth.SUBSONIC_API_VERSION
import com.youmy.auth.subsonicParams
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.response.respondText
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

internal fun ApplicationCall.subsonicFormat(): String =
    if (subsonicParams()["f"]?.trim()?.equals("json", ignoreCase = true) == true) "json" else "xml"

internal suspend fun ApplicationCall.respondSubsonicError(code: Int, message: String) {
    if (subsonicFormat() == "json") {
        val payload = buildJsonEnvelope(status = "failed") {
            putJsonObject("error") {
                put("code", code)
                put("message", message)
            }
        }
        respondText(payload.toString(), ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val xml = buildXmlEnvelope(status = "failed") {
            appendEmptyElement("error", "code" to code.toString(), "message" to message)
        }
        respondText(xml, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

internal suspend fun ApplicationCall.respondSubsonicPing() {
    if (subsonicFormat() == "json") {
        respondText(buildJsonEnvelope().toString(), ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        respondText(buildXmlEnvelope(), ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

internal suspend fun ApplicationCall.respondSubsonicExtensions(extensions: List<SubsonicExtension>) {
    if (subsonicFormat() == "json") {
        val payload = buildJsonEnvelope {
            putJsonArray("openSubsonicExtensions") {
                for (ext in extensions) {
                    add(
                        buildJsonObject {
                            put("name", ext.name)
                            putJsonArray("versions") {
                                ext.versions.forEach { add(kotlinx.serialization.json.JsonPrimitive(it)) }
                            }
                        },
                    )
                }
            }
        }
        respondText(payload.toString(), ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val xml = buildXmlEnvelope {
            for (ext in extensions) {
                element("openSubsonicExtensions", "name" to ext.name) {
                    for (ver in ext.versions) {
                        textElement("versions", ver.toString())
                    }
                }
            }
        }
        respondText(xml, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

internal suspend fun ApplicationCall.respondSubsonicArtists(payload: SubsonicArtistsPayload) {
    if (subsonicFormat() == "json") {
        val json = buildJsonEnvelope {
            putJsonObject("artists") {
                put("ignoredArticles", payload.ignoredArticles)
                putJsonArray("index") {
                    for (index in payload.indices) {
                        add(
                            buildJsonObject {
                                put("name", index.name)
                                putJsonArray("artist") {
                                    index.artists.forEach { add(it.toJson()) }
                                }
                            },
                        )
                    }
                }
            }
        }
        respondText(json.toString(), ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val xml = buildXmlEnvelope {
            element("artists", "ignoredArticles" to payload.ignoredArticles) {
                for (index in payload.indices) {
                    element("index", "name" to index.name) {
                        index.artists.forEach { writeArtistXml(it) }
                    }
                }
            }
        }
        respondText(xml, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

internal suspend fun ApplicationCall.respondSubsonicAlbumList2(albums: List<SubsonicAlbumId3>) {
    if (subsonicFormat() == "json") {
        val json = buildJsonEnvelope {
            putJsonObject("albumList2") {
                putJsonArray("album") {
                    albums.forEach { add(it.toJson(includeSongs = false)) }
                }
            }
        }
        respondText(json.toString(), ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val xml = buildXmlEnvelope {
            element("albumList2") {
                albums.forEach { writeAlbumXml(it, includeSongs = false) }
            }
        }
        respondText(xml, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

internal suspend fun ApplicationCall.respondSubsonicAlbum(album: SubsonicAlbumId3) {
    if (subsonicFormat() == "json") {
        val json = buildJsonEnvelope {
            put("album", album.toJson(includeSongs = true))
        }
        respondText(json.toString(), ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val xml = buildXmlEnvelope {
            writeAlbumXml(album, includeSongs = true)
        }
        respondText(xml, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

internal suspend fun ApplicationCall.respondSubsonicSearchResult3(result: SubsonicSearchResult3) {
    if (subsonicFormat() == "json") {
        val json = buildJsonEnvelope {
            putJsonObject("searchResult3") {
                putJsonArray("artist") {
                    result.artists.forEach { add(it.toJson()) }
                }
                putJsonArray("album") {
                    result.albums.forEach { add(it.toJson(includeSongs = false)) }
                }
                putJsonArray("song") {
                    result.songs.forEach { add(it.toJson()) }
                }
            }
        }
        respondText(json.toString(), ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val xml = buildXmlEnvelope {
            element("searchResult3") {
                result.artists.forEach { writeArtistXml(it) }
                result.albums.forEach { writeAlbumXml(it, includeSongs = false) }
                result.songs.forEach { writeChildXml("song", it) }
            }
        }
        respondText(xml, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

private fun buildJsonEnvelope(
    status: String = "ok",
    extra: JsonObjectBuilder.() -> Unit = {},
): JsonObject = buildJsonObject {
    putJsonObject("subsonic-response") {
        put("status", status)
        put("version", SUBSONIC_API_VERSION)
        put("type", "miusk")
        put("serverVersion", MIUSK_SERVER_VERSION)
        put("openSubsonic", true)
        extra()
    }
}

private fun SubsonicArtistId3.toJson(): JsonObject = buildJsonObject {
    put("id", id)
    put("name", name)
    coverArt?.let { put("coverArt", it) }
    put("albumCount", albumCount)
    musicBrainzId?.let { put("musicBrainzId", it) }
    sortName?.let { put("sortName", it) }
}

private fun SubsonicAlbumId3.toJson(includeSongs: Boolean): JsonObject = buildJsonObject {
    put("id", id)
    put("name", name)
    artist?.let { put("artist", it) }
    artistId?.let { put("artistId", it) }
    coverArt?.let { put("coverArt", it) }
    put("songCount", songCount)
    put("duration", duration)
    put("created", created)
    year?.let { put("year", it) }
    genre?.let { put("genre", it) }
    put("isCompilation", isCompilation)
    sortName?.let { put("sortName", it) }
    displayArtist?.let { put("displayArtist", it) }
    musicBrainzId?.let { put("musicBrainzId", it) }
    put("genres", genres.toGenreJsonArray())
    put("artists", artists.toArtistRefJsonArray())
    if (includeSongs) {
        putJsonArray("song") {
            songs.orEmpty().forEach { add(it.toJson()) }
        }
    }
}

private fun SubsonicChild.toJson(): JsonObject = buildJsonObject {
    put("id", id)
    parent?.let { put("parent", it) }
    put("isDir", isDir)
    put("title", title)
    album?.let { put("album", it) }
    artist?.let { put("artist", it) }
    track?.let { put("track", it) }
    year?.let { put("year", it) }
    genre?.let { put("genre", it) }
    coverArt?.let { put("coverArt", it) }
    put("size", size)
    put("contentType", contentType)
    put("suffix", suffix)
    put("duration", duration)
    bitRate?.let { put("bitRate", it) }
    put("path", path)
    discNumber?.let { put("discNumber", it) }
    put("created", created)
    albumId?.let { put("albumId", it) }
    artistId?.let { put("artistId", it) }
    put("type", type)
    put("mediaType", mediaType)
    put("isVideo", isVideo)
    bpm?.let { put("bpm", it) }
    comment?.let { put("comment", it) }
    sortName?.let { put("sortName", it) }
    musicBrainzId?.let { put("musicBrainzId", it) }
    channelCount?.let { put("channelCount", it) }
    samplingRate?.let { put("samplingRate", it) }
    bitDepth?.let { put("bitDepth", it) }
    displayArtist?.let { put("displayArtist", it) }
    displayAlbumArtist?.let { put("displayAlbumArtist", it) }
    put("artists", artists.toArtistRefJsonArray())
    put("albumArtists", albumArtists.toArtistRefJsonArray())
    put("genres", genres.toGenreJsonArray())
    replayGain?.takeIf { it.hasAny() }?.let { rg ->
        putJsonObject("replayGain") {
            rg.trackGain?.let { put("trackGain", it) }
            rg.trackPeak?.let { put("trackPeak", it) }
            rg.albumGain?.let { put("albumGain", it) }
            rg.albumPeak?.let { put("albumPeak", it) }
        }
    }
}

private fun List<String>.toGenreJsonArray(): JsonArray = buildJsonArray {
    forEach { name ->
        add(buildJsonObject { put("name", name) })
    }
}

private fun List<SubsonicArtistRef>.toArtistRefJsonArray(): JsonArray = buildJsonArray {
    forEach { ref ->
        add(
            buildJsonObject {
                put("id", ref.id)
                put("name", ref.name)
            },
        )
    }
}

private fun buildXmlEnvelope(
    status: String = "ok",
    body: XmlBuilder.() -> Unit = {},
): String {
    val builder = XmlBuilder()
    builder.appendDeclaration()
    builder.element(
        "subsonic-response",
        "xmlns" to "http://subsonic.org/restapi",
        "status" to status,
        "version" to SUBSONIC_API_VERSION,
        "type" to "miusk",
        "serverVersion" to MIUSK_SERVER_VERSION,
        "openSubsonic" to "true",
        body = body,
    )
    return builder.toString()
}

private fun XmlBuilder.writeArtistXml(artist: SubsonicArtistId3) {
    appendEmptyElement(
        "artist",
        "id" to artist.id,
        "name" to artist.name,
        "coverArt" to artist.coverArt,
        "albumCount" to artist.albumCount.toString(),
        "musicBrainzId" to artist.musicBrainzId,
        "sortName" to artist.sortName,
    )
}

private fun XmlBuilder.writeAlbumXml(album: SubsonicAlbumId3, includeSongs: Boolean) {
    val attrs = arrayOf(
        "id" to album.id,
        "name" to album.name,
        "artist" to album.artist,
        "artistId" to album.artistId,
        "coverArt" to album.coverArt,
        "songCount" to album.songCount.toString(),
        "duration" to album.duration.toString(),
        "created" to album.created,
        "year" to album.year?.toString(),
        "genre" to album.genre,
        "isCompilation" to album.isCompilation.toString(),
        "sortName" to album.sortName,
        "displayArtist" to album.displayArtist,
        "musicBrainzId" to album.musicBrainzId,
    )
    val hasChildren = album.genres.isNotEmpty() || album.artists.isNotEmpty() || (includeSongs && !album.songs.isNullOrEmpty())
    if (!hasChildren) {
        appendEmptyElement("album", *attrs)
        return
    }
    element("album", *attrs) {
        album.genres.forEach { g -> appendEmptyElement("genres", "name" to g) }
        album.artists.forEach { ref -> appendEmptyElement("artists", "id" to ref.id, "name" to ref.name) }
        if (includeSongs) {
            album.songs.orEmpty().forEach { writeChildXml("song", it) }
        }
    }
}

private fun XmlBuilder.writeChildXml(tag: String, child: SubsonicChild) {
    val rg = child.replayGain?.takeIf { it.hasAny() }
    val attrs = arrayOf(
        "id" to child.id,
        "parent" to child.parent,
        "isDir" to child.isDir.toString(),
        "title" to child.title,
        "album" to child.album,
        "artist" to child.artist,
        "track" to child.track?.toString(),
        "year" to child.year?.toString(),
        "genre" to child.genre,
        "coverArt" to child.coverArt,
        "size" to child.size.toString(),
        "contentType" to child.contentType,
        "suffix" to child.suffix,
        "duration" to child.duration.toString(),
        "bitRate" to child.bitRate?.toString(),
        "path" to child.path,
        "discNumber" to child.discNumber?.toString(),
        "created" to child.created,
        "albumId" to child.albumId,
        "artistId" to child.artistId,
        "type" to child.type,
        "mediaType" to child.mediaType,
        "isVideo" to child.isVideo.toString(),
        "bpm" to child.bpm?.toString(),
        "comment" to child.comment,
        "sortName" to child.sortName,
        "musicBrainzId" to child.musicBrainzId,
        "channelCount" to child.channelCount?.toString(),
        "samplingRate" to child.samplingRate?.toString(),
        "bitDepth" to child.bitDepth?.toString(),
        "displayArtist" to child.displayArtist,
        "displayAlbumArtist" to child.displayAlbumArtist,
    )
    val hasChildren = child.genres.isNotEmpty() || child.artists.isNotEmpty() || child.albumArtists.isNotEmpty() || rg != null
    if (!hasChildren) {
        appendEmptyElement(tag, *attrs)
        return
    }
    element(tag, *attrs) {
        child.artists.forEach { ref -> appendEmptyElement("artists", "id" to ref.id, "name" to ref.name) }
        child.albumArtists.forEach { ref -> appendEmptyElement("albumArtists", "id" to ref.id, "name" to ref.name) }
        child.genres.forEach { g -> appendEmptyElement("genres", "name" to g) }
        rg?.let {
            appendEmptyElement(
                "replayGain",
                "trackGain" to it.trackGain?.toString(),
                "trackPeak" to it.trackPeak?.toString(),
                "albumGain" to it.albumGain?.toString(),
                "albumPeak" to it.albumPeak?.toString(),
            )
        }
    }
}

private class XmlBuilder {
    private val sb = StringBuilder(256)

    fun appendDeclaration() {
        sb.append("""<?xml version="1.0" encoding="UTF-8"?>""")
    }

    fun appendEmptyElement(name: String, vararg attrs: Pair<String, String?>) {
        sb.append('<').append(name)
        appendAttrs(attrs)
        sb.append("/>")
    }

    fun element(name: String, vararg attrs: Pair<String, String?>, body: XmlBuilder.() -> Unit) {
        val childBuilder = XmlBuilder()
        childBuilder.body()
        sb.append('<').append(name)
        appendAttrs(attrs)
        if (childBuilder.sb.isEmpty()) {
            sb.append("/>")
        } else {
            sb.append('>').append(childBuilder.sb).append("</").append(name).append('>')
        }
    }

    fun textElement(name: String, text: String) {
        sb.append('<').append(name).append('>')
        appendEscaped(text)
        sb.append("</").append(name).append('>')
    }

    private fun appendAttrs(attrs: Array<out Pair<String, String?>>) {
        for ((key, value) in attrs) {
            if (value == null) continue
            sb.append(' ').append(key).append("=\"")
            appendEscaped(value)
            sb.append('"')
        }
    }

    private fun appendEscaped(raw: String) {
        for (ch in raw) {
            when (ch) {
                '&' -> sb.append("&amp;")
                '<' -> sb.append("&lt;")
                '>' -> sb.append("&gt;")
                '"' -> sb.append("&quot;")
                '\'' -> sb.append("&apos;")
                '\t', '\n', '\r' -> sb.append(ch)
                else -> if (ch.code >= 0x20 && ch.code != 0xFFFE && ch.code != 0xFFFF) {
                    sb.append(ch)
                }
            }
        }
    }

    override fun toString(): String = sb.toString()
}
