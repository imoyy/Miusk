package com.youmy.collection

import org.jetbrains.exposed.v1.core.Table

object UserFavoritesTable : Table("user_favorites") {
    val userId = varchar("user_id", 36)
    val entityType = varchar("entity_type", 16)
    val entityId = varchar("entity_id", 36)
    val starredAt = long("starred_at")

    override val primaryKey = PrimaryKey(userId, entityType, entityId)

    init {
        index("idx_user_favorites_user_type_time", false, userId, entityType, starredAt)
    }
}

object UserTrackPlaysTable : Table("user_track_plays") {
    val userId = varchar("user_id", 36)
    val trackId = varchar("track_id", 36)
    val playCount = integer("play_count").default(0)
    val lastPlayedAt = long("last_played_at")

    override val primaryKey = PrimaryKey(userId, trackId)

    init {
        index("idx_user_track_plays_user_last", false, userId, lastPlayedAt)
        index("idx_user_track_plays_user_count", false, userId, playCount)
    }
}

object PlayHistoryTable : Table("play_history") {
    val id = varchar("id", 36)
    val userId = varchar("user_id", 36)
    val trackId = varchar("track_id", 36)
    val playedAt = long("played_at")

    override val primaryKey = PrimaryKey(id)

    init {
        index("idx_play_history_user_time", false, userId, playedAt)
    }
}

object PlaylistsTable : Table("playlists") {
    val id = varchar("id", 36)
    val ownerUserId = varchar("owner_user_id", 36).index()
    val name = varchar("name", 255)
    val comment = text("comment").nullable()
    val isPublic = bool("is_public").default(false)
    val coverArtId = varchar("cover_art_id", 36).nullable()
    val createdAt = long("created_at")
    val updatedAt = long("updated_at")

    override val primaryKey = PrimaryKey(id)
}

object PlaylistTracksTable : Table("playlist_tracks") {
    val playlistId = varchar("playlist_id", 36).index()
    val position = integer("position")
    val trackId = varchar("track_id", 36).index()
    val addedAt = long("added_at")

    override val primaryKey = PrimaryKey(playlistId, position)
}

val AllCollectionTables: Array<Table> = arrayOf(
    UserFavoritesTable,
    UserTrackPlaysTable,
    PlayHistoryTable,
    PlaylistsTable,
    PlaylistTracksTable,
)
