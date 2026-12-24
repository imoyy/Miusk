package com.youmy.library

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.LikePattern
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

internal fun escapeLikePattern(raw: String): String = buildString(raw.length) {
    for (ch in raw) {
        if (ch == '\\' || ch == '%' || ch == '_') append('\\')
        append(ch)
    }
}

private fun sanitizeSearchQuery(raw: String): String {
    val cleaned = buildString(minOf(raw.length, 256)) {
        for (ch in raw) {
            if (length >= 256) break
            if (ch == '\u0000' || Character.isISOControl(ch)) continue
            append(ch)
        }
    }
    return cleaned.trim()
}

// Both the rebuild and incremental writes project the same committed catalog fields.
// A null id set is reserved for a full rebuild after clearing the index.
// Deletes go through the indexed library_search_docs rowid mapping table to avoid O(N^2) FTS5 scans.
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
    val docSource = when (type) {
        SearchEntityType.ARTIST -> "SELECT id, name AS title, '' AS subtitle, name || ' ' || sort_name AS search_text FROM artists"
        SearchEntityType.ALBUM -> """
            SELECT id, title, display_artist AS subtitle, title || ' ' || sort_title || ' ' || display_artist AS search_text
            FROM albums
        """.trimIndent()
        SearchEntityType.TRACK -> """
            SELECT id, title, display_artist AS subtitle, title || ' ' || sort_title || ' ' || display_artist
                || ' ' || COALESCE(display_album_artist, '') || ' ' || COALESCE((
                    SELECT title FROM albums WHERE albums.id = tracks.album_id
                ), '') AS search_text
            FROM tracks WHERE missing_since IS NULL
        """.trimIndent()
    }
    if (ids == null) {
        exec("INSERT OR IGNORE INTO library_search_docs(entity_type, entity_id) SELECT '${type.name}', id FROM ($source)")
        exec(
            """
            INSERT INTO library_search_fts(rowid, entity_type, entity_id, title, subtitle, search_text)
            SELECT d.doc_id, '${type.name}', documents.id, documents.title, documents.subtitle, documents.search_text
            FROM ($docSource) AS documents
            JOIN library_search_docs d
                ON d.entity_type = '${type.name}' AND d.entity_id = documents.id
            """.trimIndent(),
        )
        return
    }
    val conn = connection.connection as java.sql.Connection
    for (chunk in ids.chunked(500)) {
        val placeholders = chunk.joinToString(",") { "?" }
        val statements = listOf(
            """
            DELETE FROM library_search_fts
            WHERE rowid IN (
                SELECT doc_id FROM library_search_docs
                WHERE entity_type = '${type.name}' AND entity_id IN ($placeholders)
            )
            """.trimIndent(),
            "DELETE FROM library_search_docs WHERE entity_type = '${type.name}' AND entity_id IN ($placeholders)",
            "INSERT OR IGNORE INTO library_search_docs(entity_type, entity_id) SELECT '${type.name}', id FROM ($source) WHERE id IN ($placeholders)",
            """
            INSERT INTO library_search_fts(rowid, entity_type, entity_id, title, subtitle, search_text)
            SELECT d.doc_id, '${type.name}', documents.id, documents.title, documents.subtitle, documents.search_text
            FROM ($docSource) AS documents
            JOIN library_search_docs d
                ON d.entity_type = '${type.name}' AND d.entity_id = documents.id
            WHERE documents.id IN ($placeholders)
            """.trimIndent(),
        )
        for (sql in statements) {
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
        db.dbWrite {
            createIndexTables()
            val conn = connection.connection as java.sql.Connection
            val docCount = conn.queryLong("SELECT COUNT(*) FROM library_search_docs")
            val ftsCount = conn.queryLong("SELECT COUNT(*) FROM library_search_fts")
            if (docCount == 0L && ftsCount > 0L) {
                rebuildInTransaction()
            }
        }
    }

    private fun java.sql.Connection.queryLong(sql: String): Long =
        createStatement().use { stmt ->
            stmt.executeQuery(sql).use { rs -> if (rs.next()) rs.getLong(1) else 0L }
        }

    private fun JdbcTransaction.createIndexTables() {
        exec(
            """
            CREATE TABLE IF NOT EXISTS library_search_docs (
                doc_id INTEGER PRIMARY KEY AUTOINCREMENT,
                entity_type TEXT NOT NULL,
                entity_id TEXT NOT NULL,
                UNIQUE(entity_type, entity_id)
            )
            """.trimIndent(),
        )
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

    private fun JdbcTransaction.rebuildInTransaction() {
        exec("DELETE FROM library_search_fts")
        exec("DELETE FROM library_search_docs")
        for (type in SearchEntityType.entries) syncSearchIndex(type)
    }

    override suspend fun rebuild() {
        db.dbWrite {
            createIndexTables()
            rebuildInTransaction()
        }
    }

    override suspend fun search(query: String, entityType: SearchEntityType?, limit: Int): List<SearchHit> {
        val sanitized = sanitizeSearchQuery(query)
        if (sanitized.isEmpty()) return emptyList()
        val safeLimit = limit.coerceIn(1, 200)

        val tokens = sanitized.split(WHITESPACE_REGEX).filter { it.isNotEmpty() }
        if (tokens.isEmpty()) return emptyList()

        // SQLite FTS5 trigram tokenizer requires at least 3 Unicode code points per term;
        // fall back to escaped LIKE multi-term AND queries when any term is 1-2 code points.
        if (tokens.any { it.codePointCount(0, it.length) < 3 }) {
            return likeFallbackSearch(db, tokens, entityType, safeLimit)
        }

        val matchQuery = tokens.joinToString(" ") { "\"" + it.replace("\"", "\"\"") + "\"" }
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
                stmt.setString(1, matchQuery)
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

    companion object {
        private val WHITESPACE_REGEX = Regex("\\s+")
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
        val sanitized = sanitizeSearchQuery(query)
        if (sanitized.isEmpty()) return emptyList()
        val tokens = sanitized.split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (tokens.isEmpty()) return emptyList()
        return likeFallbackSearch(db, tokens, entityType, limit.coerceIn(1, 200))
    }
}

private suspend fun likeFallbackSearch(
    db: DatabaseManager,
    tokens: List<String>,
    entityType: SearchEntityType?,
    limit: Int,
): List<SearchHit> {
    val patterns = tokens.map { LikePattern("%${escapeLikePattern(it.lowercase())}%", escapeChar = '\\') }
    return db.dbRead {
        val results = mutableListOf<SearchHit>()
        if (entityType == null || entityType == SearchEntityType.ARTIST) {
            val predicate = patterns
                .map { pattern ->
                    (ArtistsTable.name.lowerCase() like pattern) or
                        (ArtistsTable.sortName.lowerCase() like pattern)
                }
                .reduce { acc, op -> acc and op }
            ArtistsTable.selectAll()
                .where { predicate }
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
            val predicate = patterns
                .map { pattern ->
                    (AlbumsTable.title.lowerCase() like pattern) or
                        (AlbumsTable.sortTitle.lowerCase() like pattern) or
                        (AlbumsTable.displayArtist.lowerCase() like pattern)
                }
                .reduce { acc, op -> acc and op }
            AlbumsTable.selectAll()
                .where { predicate }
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
            val termPredicates = patterns
                .map { pattern ->
                    (TracksTable.title.lowerCase() like pattern) or
                        (TracksTable.sortTitle.lowerCase() like pattern) or
                        (TracksTable.displayArtist.lowerCase() like pattern) or
                        (TracksTable.displayAlbumArtist.lowerCase() like pattern)
                }
                .reduce { acc, op -> acc and op }
            val predicate: Op<Boolean> = TracksTable.missingSince.isNull() and termPredicates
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
