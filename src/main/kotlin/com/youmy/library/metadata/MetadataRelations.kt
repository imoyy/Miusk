package com.youmy.library.metadata

import com.youmy.library.*
import com.youmy.library.scanner.ArtistNameSplitter
import com.youmy.tagger.CreditRole
import kotlinx.serialization.json.*
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.*
import java.util.UUID

internal val relationFields = setOf("artists", "albumTitle", "albumArtists", "artworkId")

internal fun ResultRow.albumRow() = this[TracksTable.albumId]?.let { album ->
    AlbumsTable.selectAll().where { AlbumsTable.id eq album }.singleOrNull()
}

internal fun ResultRow.artistNames(): List<String> {
    val track = this[TracksTable.id]
    return TrackArtistsTable.innerJoin(ArtistsTable, { artistId }, { ArtistsTable.id })
        .select(ArtistsTable.name).where {
            (TrackArtistsTable.trackId eq track) and (TrackArtistsTable.role eq CreditRole.ARTIST.name)
        }.orderBy(TrackArtistsTable.position).map { it[ArtistsTable.name] }
        .ifEmpty { listOf(this[TracksTable.displayArtist]).filter(String::isNotBlank) }
}

private fun JsonObject.names(key: String) = get(key)?.let { it as? JsonArray }
    .orEmpty().map { it.jsonPrimitive.content }

private fun List<String>.credits(role: CreditRole) = mapIndexed { index, name ->
    NormalizedCreditInput(name, ArtistNameSplitter.normalizeKey(name), ArtistNameSplitter.computeSortName(name),
        role, position = index)
}

internal fun NormalizedTrackInput.withRelations(values: JsonObject, previous: ResultRow, locks: Set<String>): NormalizedTrackInput {
    val artists = values.names("artists")
    val albumArtists = values.names("albumArtists")
    val title = values.text("albumTitle")
    val display = if ("artists" in locks) artists.joinToString(" / ") else displayArtist
    val albumDisplay = albumArtists.joinToString(" / ").ifBlank { null }
    val previousAlbum = previous.albumRow()
    val sameAlbum = title == previousAlbum?.get(AlbumsTable.title) &&
        albumDisplay == previous[TracksTable.displayAlbumArtist] &&
        (albumDisplay != null || display == previous[TracksTable.displayArtist])
    val group = title?.let {
        if (sameAlbum) previousAlbum?.get(AlbumsTable.groupKey)
        else ArtistNameSplitter.computeAlbumGroupKey(it, albumDisplay, artists.firstOrNull(), isCompilation, null)
    }
    return copy(
        displayArtist = display, displayAlbumArtist = albumDisplay,
        trackArtists = if ("artists" in locks) artists.credits(CreditRole.ARTIST) +
            trackArtists.filter { it.role != CreditRole.ARTIST } else trackArtists,
        albumArtists = if ("albumArtists" in locks) albumArtists.credits(CreditRole.ALBUM_ARTIST)
            else this.albumArtists,
        albumTitle = title, albumSortTitle = title, albumGroupKey = group,
        musicbrainzReleaseId = null, musicbrainzReleaseGroupId = null,
    )
}

internal fun JdbcTransaction.updateRelations(
    row: ResultRow, before: JsonObject, values: JsonObject, targetId: String?, fts: Boolean,
) {
    val track = row[TracksTable.id]
    val now = System.currentTimeMillis()
    val artists = values.names("artists")
    val albumArtists = values.names("albumArtists")
    val display = if (before["artists"] == values["artists"]) row[TracksTable.displayArtist] else artists.joinToString(" / ")
    val albumDisplay = albumArtists.joinToString(" / ").ifBlank { null }
    val cache = mutableMapOf<String, String>()
    val changedArtists = before["artists"] != values["artists"]
    if (changedArtists) {
        TrackArtistsTable.deleteWhere {
            (TrackArtistsTable.trackId eq track) and (TrackArtistsTable.role eq CreditRole.ARTIST.name)
        }
        for (credit in artists.credits(CreditRole.ARTIST)) {
            val artist = getOrCreateArtist(cache, credit, now)
            TrackArtistsTable.insert {
                it[trackId] = track
                it[artistId] = artist
                it[role] = credit.role.name
                it[position] = credit.position
            }
        }
    }
    val title = values.text("albumTitle")
    val regroup = targetId != null || before["albumTitle"] != values["albumTitle"] ||
        before["albumArtists"] != values["albumArtists"] || (changedArtists && albumDisplay == null)
    var album = row[TracksTable.albumId]
    if (regroup) {
        val compilation = row.albumRow()?.get(AlbumsTable.isCompilation) ?: false
        val artistText = albumDisplay ?: if (compilation) "Various Artists" else display
        album = if (title == null) null else {
            val group = ArtistNameSplitter.computeAlbumGroupKey(title, albumDisplay, artists.firstOrNull(), compilation, null)
            val existing = AlbumsTable.selectAll().where {
                if (targetId != null) AlbumsTable.id eq targetId else AlbumsTable.groupKey eq group
            }.singleOrNull()
            if (targetId != null && (existing == null || existing[AlbumsTable.title] != title ||
                    existing[AlbumsTable.displayArtist] != artistText)) invalid("Album changed")
            existing?.get(AlbumsTable.id) ?: run {
                val ids = albumArtists.credits(CreditRole.ALBUM_ARTIST).map { getOrCreateArtist(cache, it, now) }
                val primary = ids.firstOrNull() ?: artists.credits(CreditRole.ARTIST).firstOrNull()?.let {
                    getOrCreateArtist(cache, it, now)
                }
                val newId = UUID.randomUUID().toString()
                AlbumsTable.insert {
                    it[id] = newId
                    it[AlbumsTable.title] = title
                    it[sortTitle] = title
                    it[groupKey] = group
                    it[displayArtist] = artistText
                    it[primaryArtistId] = primary
                    it[year] = values.number("year")
                    it[releaseDate] = values.text("releaseDate")
                    it[originalYear] = values.number("originalYear")
                    it[isCompilation] = compilation
                    it[createdAt] = now
                    it[updatedAt] = now
                }
                ids.forEachIndexed { index, artist ->
                    AlbumArtistsTable.insert {
                        it[albumId] = newId
                        it[artistId] = artist
                        it[position] = index
                    }
                }
                newId
            }
        }
    }
    TracksTable.update({ TracksTable.id eq track }) {
        if (changedArtists) it[displayArtist] = display
        if (regroup) {
            it[albumId] = album
            it[displayAlbumArtist] = albumDisplay
        }
    }
    if (fts) {
        syncSearchIndex(SearchEntityType.ARTIST, cache.values)
        syncSearchIndex(SearchEntityType.ALBUM, listOfNotNull(album))
    }
}
