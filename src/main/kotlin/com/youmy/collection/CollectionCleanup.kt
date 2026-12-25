package com.youmy.collection

import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.inSubQuery
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.select

internal fun JdbcTransaction.deleteUserCollections(userId: String) {
    val playlists = PlaylistsTable.select(PlaylistsTable.id).where { PlaylistsTable.ownerUserId eq userId }
    PlaylistTracksTable.deleteWhere { PlaylistTracksTable.playlistId inSubQuery playlists }
    PlaylistsTable.deleteWhere { PlaylistsTable.ownerUserId eq userId }
    UserFavoritesTable.deleteWhere { UserFavoritesTable.userId eq userId }
    UserTrackPlaysTable.deleteWhere { UserTrackPlaysTable.userId eq userId }
    PlayHistoryTable.deleteWhere { PlayHistoryTable.userId eq userId }
}

internal fun JdbcTransaction.deleteTrackCollections(trackIds: List<String>) {
    PlaylistTracksTable.deleteWhere { PlaylistTracksTable.trackId inList trackIds }
    UserTrackPlaysTable.deleteWhere { UserTrackPlaysTable.trackId inList trackIds }
    PlayHistoryTable.deleteWhere { PlayHistoryTable.trackId inList trackIds }
    deleteFavorites(FavoriteEntityType.TRACK, trackIds)
}

internal fun JdbcTransaction.deleteFavorites(type: FavoriteEntityType, ids: List<String>) {
    UserFavoritesTable.deleteWhere {
        (UserFavoritesTable.entityType eq type.name) and (UserFavoritesTable.entityId inList ids)
    }
}
