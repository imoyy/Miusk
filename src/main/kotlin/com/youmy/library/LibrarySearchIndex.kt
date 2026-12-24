package com.youmy.library

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.sql.Types

interface LibrarySearchIndex {
    suspend fun initSchema()
    suspend fun rebuild()
    suspend fun search(query: String, entityType: SearchEntityType? = null, limit: Int = 50): List<SearchHit>
}

// Both the rebuild and incremental writes project the same committed catalog fields.
// A null id set is reserved for a full rebuild after clearing the index.
internal fun JdbcTransaction.syncSearchIndex(type: SearchEntityType, ids: Collection<String>? = null) {
    if (ids != null && ids.isEmpty()) return
    val source = when (type) {
        SearchEntityType.ARTIST -> "SELECT id, name, '', name || ' ' || sort_name FROM artists"
        SearchEntityType.ALBUM -> """
            SELECT id, title, display_artist, title || ' ' || sort_title || ' ' || display_artist
            FROM albums
        """.trimIndent()
        SearchEntityType.TRACK -> """
            SELECT id, title, display_artist, title || ' ' || sort_title || ' ' || display_artist
                || ' ' || COALESCE(display_album_artist, '') || ' ' || COALESCE((
                    SELECT title FROM albums WHERE albums.id = tracks.album_id
                ), '')
            FROM tracks WHERE missing_since IS NULL
        """.trimIndent()
    }
    val insert = """
        INSERT INTO library_search_fts(entity_type, entity_id, title, subtitle, search_text)
        SELECT '${type.name}', * FROM ($source) AS documents
    """.trimIndent()
    if (ids == null) {
        exec(insert)
        return
    }
    val conn = connection.connection as java.sql.Connection
    for (chunk in ids.chunked(500)) {
        val placeholders = chunk.joinToString(",") { "?" }
        val delete = "DELETE FROM library_search_fts WHERE entity_type = '${type.name}' AND entity_id IN ($placeholders)"
        for (sql in listOf(delete, "$insert WHERE id IN ($placeholders)")) {
            conn.prepareStatement(sql).use { statement ->
                chunk.forEachIndexed { index, id -> statement.setString(index + 1, id) }
                statement.executeUpdate()
            }
        }
    }
}

class SqliteFts5SearchIndex(
    private val db: DatabaseManager,
) : LibrarySearchIndex {
    override suspend fun initSchema() {
        db.dbWrite { createIndexTable() }
    }

    private fun JdbcTransaction.createIndexTable() {
        exec(
            """
            CREATE VIRTUAL TABLE IF NOT EXISTS library_search_fts USING fts5(
                entity_type UNINDEXED,
                entity_id UNINDEXED,
                title,
                subtitle,
                search_text,
                tokenize='trigram'
            )
            """.trimIndent(),
        )
    }

    override suspend fun rebuild() {
        db.dbWrite {
            createIndexTable()
            exec("DELETE FROM library_search_fts")
            for (type in SearchEntityType.entries) syncSearchIndex(type)
        }
    }

    override suspend fun search(query: String, entityType: SearchEntityType?, limit: Int): List<SearchHit> {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return emptyList()
        val safeLimit = limit.coerceIn(1, 200)

        // SQLite FTS5 trigram tokenizer requires at least 3 characters to match;
        // fall back to indexed LIKE queries for short 1-2 char terms (e.g. short CJK song titles).
        if (trimmed.length < 3) {
            return likeFallbackSearch(db, trimmed, entityType, safeLimit)
        }

        val escaped = "\"" + trimmed.replace("\"", "\"\"") + "\""
        return db.dbRead {
            val conn = connection.connection as java.sql.Connection
            val sql = if (entityType != null) {
                """
                SELECT entity_type, entity_id, title, subtitle
                FROM library_search_fts
                WHERE library_search_fts MATCH ? AND entity_type = ?
                ORDER BY bm25(library_search_fts)
                LIMIT ?
                """.trimIndent()
            } else {
                """
                SELECT entity_type, entity_id, title, subtitle
                FROM library_search_fts
                WHERE library_search_fts MATCH ?
                ORDER BY bm25(library_search_fts)
                LIMIT ?
                """.trimIndent()
            }
            conn.prepareStatement(sql).use { stmt ->
                stmt.setString(1, escaped)
                if (entityType != null) {
                    stmt.setString(2, entityType.name)
                    stmt.setObject(3, safeLimit, Types.INTEGER)
                } else {
                    stmt.setObject(2, safeLimit, Types.INTEGER)
                }
                stmt.executeQuery().use { rs ->
                    val hits = mutableListOf<SearchHit>()
                    while (rs.next()) {
                        val type = runCatching { SearchEntityType.valueOf(rs.getString(1)) }.getOrNull() ?: continue
                        hits += SearchHit(
                            entityType = type,
                            entityId = rs.getString(2),
                            title = rs.getString(3),
                            subtitle = rs.getString(4),
                        )
                    }
                    hits
                }
            }
        }
    }
}

/**
 * Portable non-FTS fallback for PostgreSQL or other JDBC databases.
 */
class SqlLikeSearchIndex(
    private val db: DatabaseManager,
) : LibrarySearchIndex {
    override suspend fun initSchema() = Unit
    override suspend fun rebuild() = Unit

    override suspend fun search(query: String, entityType: SearchEntityType?, limit: Int): List<SearchHit> {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return emptyList()
        return likeFallbackSearch(db, trimmed, entityType, limit.coerceIn(1, 200))
    }
}

private suspend fun likeFallbackSearch(
    db: DatabaseManager,
    query: String,
    entityType: SearchEntityType?,
    limit: Int,
): List<SearchHit> {
    val pattern = "%${query.lowercase()}%"
    return db.dbRead {
        val results = mutableListOf<SearchHit>()
        if (entityType == null || entityType == SearchEntityType.ARTIST) {
            ArtistsTable.selectAll()
                .where { ArtistsTable.name.lowerCase() like pattern }
                .limit(limit)
                .forEach { row ->
                    results += SearchHit(
                        entityType = SearchEntityType.ARTIST,
                        entityId = row[ArtistsTable.id],
                        title = row[ArtistsTable.name],
                        subtitle = "",
                    )
                }
        }
        if ((entityType == null || entityType == SearchEntityType.ALBUM) && results.size < limit) {
            AlbumsTable.selectAll()
                .where {
                    (AlbumsTable.title.lowerCase() like pattern) or
                        (AlbumsTable.displayArtist.lowerCase() like pattern)
                }
                .limit(limit - results.size)
                .forEach { row ->
                    results += SearchHit(
                        entityType = SearchEntityType.ALBUM,
                        entityId = row[AlbumsTable.id],
                        title = row[AlbumsTable.title],
                        subtitle = row[AlbumsTable.displayArtist],
                    )
                }
        }
        if ((entityType == null || entityType == SearchEntityType.TRACK) && results.size < limit) {
            val predicate: Op<Boolean> = TracksTable.missingSince.isNull() and (
                (TracksTable.title.lowerCase() like pattern) or
                    (TracksTable.displayArtist.lowerCase() like pattern)
                )
            TracksTable.selectAll()
                .where { predicate }
                .limit(limit - results.size)
                .forEach { row ->
                    results += SearchHit(
                        entityType = SearchEntityType.TRACK,
                        entityId = row[TracksTable.id],
                        title = row[TracksTable.title],
                        subtitle = row[TracksTable.displayArtist],
                    )
                }
        }
        results
    }
}
