package com.youmy.library

import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.sql.Types

interface LibrarySearchIndex {
    suspend fun initSchema()
    suspend fun upsertDocuments(documents: List<SearchDocument>)
    suspend fun removeEntities(entityType: SearchEntityType, entityIds: List<String>)
    suspend fun search(query: String, entityType: SearchEntityType? = null, limit: Int = 50): List<SearchHit>
}

class SqliteFts5SearchIndex(
    private val db: DatabaseManager,
) : LibrarySearchIndex {
    override suspend fun initSchema() {
        db.dbWrite {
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
    }

    override suspend fun upsertDocuments(documents: List<SearchDocument>) {
        if (documents.isEmpty()) return
        db.dbWrite {
            val conn = connection.connection as java.sql.Connection
            conn.prepareStatement(
                "DELETE FROM library_search_fts WHERE entity_type = ? AND entity_id = ?",
            ).use { del ->
                for (doc in documents) {
                    del.setString(1, doc.entityType.name)
                    del.setString(2, doc.entityId)
                    del.addBatch()
                }
                del.executeBatch()
            }
            conn.prepareStatement(
                "INSERT INTO library_search_fts(entity_type, entity_id, title, subtitle, search_text) VALUES (?, ?, ?, ?, ?)",
            ).use { ins ->
                for (doc in documents) {
                    ins.setString(1, doc.entityType.name)
                    ins.setString(2, doc.entityId)
                    ins.setString(3, doc.title)
                    ins.setString(4, doc.subtitle)
                    ins.setString(5, doc.searchText)
                    ins.addBatch()
                }
                ins.executeBatch()
            }
        }
    }

    override suspend fun removeEntities(entityType: SearchEntityType, entityIds: List<String>) {
        if (entityIds.isEmpty()) return
        db.dbWrite {
            val conn = connection.connection as java.sql.Connection
            conn.prepareStatement(
                "DELETE FROM library_search_fts WHERE entity_type = ? AND entity_id = ?",
            ).use { del ->
                for (id in entityIds) {
                    del.setString(1, entityType.name)
                    del.setString(2, id)
                    del.addBatch()
                }
                del.executeBatch()
            }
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
    override suspend fun upsertDocuments(documents: List<SearchDocument>) = Unit
    override suspend fun removeEntities(entityType: SearchEntityType, entityIds: List<String>) = Unit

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
