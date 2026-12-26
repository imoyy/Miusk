package com.youmy.library.metadata

import com.youmy.library.*
import com.youmy.library.scanner.ArtistNameSplitter
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.*
import java.util.UUID

internal fun JdbcTransaction.refreshAlbumOrder(album: String) {
    exec("""UPDATE albums SET
        artwork_id = (SELECT t.artwork_id FROM tracks t WHERE t.album_id = albums.id
            AND t.missing_since IS NULL AND t.artwork_id IS NOT NULL
            ORDER BY t.has_embedded_cover DESC, t.disc_number, t.track_number, t.id LIMIT 1),
        disc_total = COALESCE((SELECT MAX(COALESCE(t.disc_total, t.disc_number)) FROM tracks t
            WHERE t.album_id = albums.id AND t.missing_since IS NULL), 1)
        WHERE id = ?""", listOf(AlbumsTable.id.columnType to album))
}

internal fun JdbcTransaction.replaceGenres(id: String, album: String?, names: List<String>) {
    val affected = TrackGenresTable.selectAll().where { TrackGenresTable.trackId eq id }
        .mapTo(mutableSetOf()) { it[TrackGenresTable.genreId] }
    TrackGenresTable.deleteWhere { TrackGenresTable.trackId eq id }
    for (name in names) {
        val norm = ArtistNameSplitter.normalizeKey(name)
        val gid = GenresTable.selectAll().where { GenresTable.normalizedName eq norm }.singleOrNull()?.get(GenresTable.id)
            ?: UUID.randomUUID().toString().also { newId ->
                GenresTable.insert {
                    it[GenresTable.id] = newId
                    it[GenresTable.name] = name
                    it[normalizedName] = norm
                }
            }
        affected += gid
        TrackGenresTable.insert {
            it[trackId] = id
            it[genreId] = gid
        }
    }
    if (album != null) {
        AlbumGenresTable.deleteWhere { AlbumGenresTable.albumId eq album }
        exec("""INSERT INTO album_genres(album_id, genre_id)
            SELECT DISTINCT t.album_id, tg.genre_id FROM tracks t JOIN track_genres tg ON tg.track_id=t.id
            WHERE t.album_id=? AND t.missing_since IS NULL""", listOf(AlbumsTable.id.columnType to album))
    }
    for (gid in affected) {
        val arg = listOf(GenresTable.id.columnType to gid)
        exec("""UPDATE genres SET
            track_count=(SELECT COUNT(*) FROM track_genres tg JOIN tracks t ON t.id=tg.track_id
                WHERE tg.genre_id=genres.id AND t.missing_since IS NULL),
            album_count=(SELECT COUNT(*) FROM album_genres ag JOIN albums a ON a.id=ag.album_id
                WHERE ag.genre_id=genres.id AND a.track_count>0) WHERE id=?""", arg)
        exec("""DELETE FROM genres WHERE id=? AND NOT EXISTS (SELECT 1 FROM track_genres WHERE genre_id=genres.id)
            AND NOT EXISTS (SELECT 1 FROM album_genres WHERE genre_id=genres.id)""", arg)
    }
}
