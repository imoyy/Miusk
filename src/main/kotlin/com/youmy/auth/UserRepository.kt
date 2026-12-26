package com.youmy.auth

import com.youmy.collection.deleteUserCollections
import com.youmy.common.ConflictException
import com.youmy.common.ForbiddenException
import com.youmy.common.NotFoundApiException
import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import java.util.UUID

interface UserRepository {
    suspend fun avatar(userId: String): ByteArray?
    suspend fun count(): Long
    suspend fun findById(id: String): User?
    suspend fun findByUsername(username: String): User?
    suspend fun findByEmail(email: String): User?
    suspend fun listAll(): List<User>
    suspend fun createUserAtomically(
        username: String,
        displayName: String,
        email: String?,
        passwordHash: String,
        allowSubsequentRegistration: Boolean,
    ): User

    suspend fun createUserByAdmin(
        username: String,
        displayName: String,
        email: String?,
        passwordHash: String,
        role: UserRole,
        isActive: Boolean,
    ): User

    suspend fun updateProfile(
        userId: String,
        displayName: String?,
        email: String?,
        clearEmail: Boolean,
        avatar: ByteArray?,
    ): User

    suspend fun updatePasswordAndBumpVersion(
        userId: String,
        newPasswordHash: String,
        revokeAllSessions: Boolean,
    ): User

    suspend fun updateByAdmin(
        targetUserId: String,
        displayName: String?,
        email: String?,
        clearEmail: Boolean,
        role: UserRole?,
        isActive: Boolean?,
    ): User

    suspend fun deleteByAdmin(targetUserId: String): User
    suspend fun updateLastLoginAt(userId: String, timestamp: Long)
    suspend fun updateSubsonicCredential(userId: String, encryptedCredential: String?): User
}

class ExposedUserRepository(
    private val dbManager: DatabaseManager,
) : UserRepository {

    override suspend fun avatar(userId: String): ByteArray? = dbManager.dbRead {
        UserAvatarsTable.selectAll().where { UserAvatarsTable.userId eq userId }
            .singleOrNull()?.get(UserAvatarsTable.jpeg)
    }

    override suspend fun count(): Long = dbManager.dbRead {
        UsersTable.selectAll().count()
    }

    override suspend fun findById(id: String): User? = dbManager.dbRead {
        UsersTable.selectAll()
            .where { UsersTable.id eq id }
            .singleOrNull()
            ?.toUser()
    }

    override suspend fun findByUsername(username: String): User? = dbManager.dbRead {
        val normalized = username.trim().lowercase()
        UsersTable.selectAll()
            .where { UsersTable.usernameNormalized eq normalized }
            .singleOrNull()
            ?.toUser()
    }

    override suspend fun findByEmail(email: String): User? = dbManager.dbRead {
        val normalized = email.trim().lowercase()
        UsersTable.selectAll()
            .where { UsersTable.email eq normalized }
            .singleOrNull()
            ?.toUser()
    }

    override suspend fun listAll(): List<User> = dbManager.dbRead {
        UsersTable.selectAll()
            .orderBy(UsersTable.createdAt to SortOrder.ASC)
            .map { it.toUser() }
    }

    override suspend fun createUserAtomically(
        username: String,
        displayName: String,
        email: String?,
        passwordHash: String,
        allowSubsequentRegistration: Boolean,
    ): User = dbManager.dbWrite {
        val existingCount = UsersTable.selectAll().count()
        val assignedRole = if (existingCount == 0L) {
            UserRole.ADMIN
        } else {
            if (!allowSubsequentRegistration) {
                throw ForbiddenException(
                    message = "Public registration is disabled",
                    code = "REGISTRATION_DISABLED",
                )
            }
            UserRole.USER
        }

        insertUserInternal(
            username = username,
            displayName = displayName,
            email = email,
            passwordHash = passwordHash,
            role = assignedRole,
            isActive = true,
        )
    }

    override suspend fun createUserByAdmin(
        username: String,
        displayName: String,
        email: String?,
        passwordHash: String,
        role: UserRole,
        isActive: Boolean,
    ): User = dbManager.dbWrite {
        insertUserInternal(
            username = username,
            displayName = displayName,
            email = email,
            passwordHash = passwordHash,
            role = role,
            isActive = isActive,
        )
    }

    override suspend fun updateProfile(
        userId: String,
        displayName: String?,
        email: String?,
        clearEmail: Boolean,
        avatar: ByteArray?,
    ): User = dbManager.dbWrite {
        val existing = UsersTable.selectAll()
            .where { UsersTable.id eq userId }
            .singleOrNull()
            ?.toUser()
            ?: throw NotFoundApiException("User not found", "USER_NOT_FOUND")

        val nextEmail = when {
            clearEmail -> null
            email != null -> email
            else -> existing.email
        }

        if (nextEmail != null && nextEmail != existing.email) {
            val emailTaken = UsersTable.selectAll()
                .where { (UsersTable.email eq nextEmail) and (UsersTable.id neq userId) }
                .count() > 0
            if (emailTaken) {
                throw ConflictException("Email is already registered", "EMAIL_TAKEN")
            }
        }

        // null leaves the avatar untouched, an empty payload removes it.
        if (avatar != null) {
            UserAvatarsTable.deleteWhere { UserAvatarsTable.userId eq userId }
            if (avatar.isNotEmpty()) {
                UserAvatarsTable.insert {
                    it[UserAvatarsTable.userId] = userId
                    it[UserAvatarsTable.jpeg] = avatar
                }
            }
        }
        val hasAvatar = avatar?.isNotEmpty() ?: existing.hasAvatar
        val nextDisplayName = displayName ?: existing.displayName
        val now = System.currentTimeMillis()
        UsersTable.update({ UsersTable.id eq userId }) {
            it[UsersTable.hasAvatar] = hasAvatar
            it[UsersTable.displayName] = nextDisplayName
            it[UsersTable.email] = nextEmail
            it[UsersTable.updatedAt] = now
        }

        existing.copy(
            hasAvatar = hasAvatar,
            displayName = nextDisplayName,
            email = nextEmail,
            updatedAt = now,
        )
    }

    override suspend fun updatePasswordAndBumpVersion(
        userId: String,
        newPasswordHash: String,
        revokeAllSessions: Boolean,
    ): User = dbManager.dbWrite {
        val existing = UsersTable.selectAll()
            .where { UsersTable.id eq userId }
            .singleOrNull()
            ?.toUser()
            ?: throw NotFoundApiException("User not found", "USER_NOT_FOUND")

        val now = System.currentTimeMillis()
        val nextVersion = existing.tokenVersion + 1
        UsersTable.update({ UsersTable.id eq userId }) {
            it[UsersTable.passwordHash] = newPasswordHash
            it[UsersTable.tokenVersion] = nextVersion
            it[UsersTable.updatedAt] = now
        }

        if (revokeAllSessions) {
            UserSessionsTable.update({
                (UserSessionsTable.userId eq userId) and UserSessionsTable.revokedAt.isNull()
            }) {
                it[UserSessionsTable.revokedAt] = now
            }
        }

        existing.copy(
            passwordHash = newPasswordHash,
            tokenVersion = nextVersion,
            updatedAt = now,
        )
    }

    override suspend fun updateByAdmin(
        targetUserId: String,
        displayName: String?,
        email: String?,
        clearEmail: Boolean,
        role: UserRole?,
        isActive: Boolean?,
    ): User = dbManager.dbWrite {
        val existing = UsersTable.selectAll()
            .where { UsersTable.id eq targetUserId }
            .singleOrNull()
            ?.toUser()
            ?: throw NotFoundApiException("User not found", "USER_NOT_FOUND")

        val nextRole = role ?: existing.role
        val nextActive = isActive ?: existing.isActive
        val wasActiveAdmin = existing.role == UserRole.ADMIN && existing.isActive
        val willBeActiveAdmin = nextRole == UserRole.ADMIN && nextActive
        if (wasActiveAdmin && !willBeActiveAdmin) {
            val activeAdminCount = UsersTable.selectAll()
                .where { (UsersTable.role eq UserRole.ADMIN.name) and (UsersTable.isActive eq true) }
                .count()
            if (activeAdminCount <= 1L) {
                throw ConflictException(
                    message = "Cannot disable or demote the last active administrator",
                    code = "LAST_ADMIN_PROTECTED",
                )
            }
        }

        val nextEmail = when {
            clearEmail -> null
            email != null -> email
            else -> existing.email
        }

        if (nextEmail != null && nextEmail != existing.email) {
            val emailTaken = UsersTable.selectAll()
                .where { (UsersTable.email eq nextEmail) and (UsersTable.id neq targetUserId) }
                .count() > 0
            if (emailTaken) {
                throw ConflictException("Email is already registered", "EMAIL_TAKEN")
            }
        }

        val nextDisplayName = displayName ?: existing.displayName
        val shouldRevokeSessions = (existing.role != nextRole) || (existing.isActive && !nextActive)
        val nextVersion = if (shouldRevokeSessions) existing.tokenVersion + 1 else existing.tokenVersion
        val now = System.currentTimeMillis()

        UsersTable.update({ UsersTable.id eq targetUserId }) {
            it[UsersTable.displayName] = nextDisplayName
            it[UsersTable.email] = nextEmail
            it[UsersTable.role] = nextRole.name
            it[UsersTable.isActive] = nextActive
            it[UsersTable.tokenVersion] = nextVersion
            it[UsersTable.updatedAt] = now
        }

        if (shouldRevokeSessions) {
            UserSessionsTable.update({
                (UserSessionsTable.userId eq targetUserId) and UserSessionsTable.revokedAt.isNull()
            }) {
                it[UserSessionsTable.revokedAt] = now
            }
        }

        existing.copy(
            displayName = nextDisplayName,
            email = nextEmail,
            role = nextRole,
            isActive = nextActive,
            tokenVersion = nextVersion,
            updatedAt = now,
        )
    }

    override suspend fun deleteByAdmin(targetUserId: String): User = dbManager.dbWrite {
        val existing = UsersTable.selectAll()
            .where { UsersTable.id eq targetUserId }
            .singleOrNull()
            ?.toUser()
            ?: throw NotFoundApiException("User not found", "USER_NOT_FOUND")

        if (existing.role == UserRole.ADMIN && existing.isActive) {
            val activeAdminCount = UsersTable.selectAll()
                .where { (UsersTable.role eq UserRole.ADMIN.name) and (UsersTable.isActive eq true) }
                .count()
            if (activeAdminCount <= 1L) {
                throw ConflictException(
                    message = "Cannot delete the last active administrator",
                    code = "LAST_ADMIN_PROTECTED",
                )
            }
        }

        UserAvatarsTable.deleteWhere { userId eq targetUserId }
        deleteUserCollections(targetUserId)
        UserSessionsTable.deleteWhere { UserSessionsTable.userId eq targetUserId }
        UserApiKeysTable.deleteWhere { UserApiKeysTable.userId eq targetUserId }
        UsersTable.deleteWhere { UsersTable.id eq targetUserId }
        existing
    }

    override suspend fun updateLastLoginAt(userId: String, timestamp: Long) {
        dbManager.dbWrite {
            UsersTable.update({ UsersTable.id eq userId }) {
                it[UsersTable.lastLoginAt] = timestamp
                it[UsersTable.updatedAt] = timestamp
            }
        }
    }

    override suspend fun updateSubsonicCredential(
        userId: String,
        encryptedCredential: String?,
    ): User = dbManager.dbWrite {
        val existing = UsersTable.selectAll()
            .where { UsersTable.id eq userId }
            .singleOrNull()
            ?.toUser()
            ?: throw NotFoundApiException("User not found", "USER_NOT_FOUND")

        val now = System.currentTimeMillis()
        UsersTable.update({ UsersTable.id eq userId }) {
            it[UsersTable.subsonicCredentialEnc] = encryptedCredential
            it[UsersTable.updatedAt] = now
        }

        existing.copy(
            subsonicCredentialEnc = encryptedCredential,
            updatedAt = now,
        )
    }

    private fun insertUserInternal(
        username: String,
        displayName: String,
        email: String?,
        passwordHash: String,
        role: UserRole,
        isActive: Boolean,
    ): User {
        val normalizedUsername = username.lowercase()
        val usernameExists = UsersTable.selectAll()
            .where { UsersTable.usernameNormalized eq normalizedUsername }
            .count() > 0
        if (usernameExists) {
            throw ConflictException(
                message = "Username is already taken",
                code = "USERNAME_TAKEN",
            )
        }

        if (email != null) {
            val emailExists = UsersTable.selectAll()
                .where { UsersTable.email eq email }
                .count() > 0
            if (emailExists) {
                throw ConflictException(
                    message = "Email is already registered",
                    code = "EMAIL_TAKEN",
                )
            }
        }

        val now = System.currentTimeMillis()
        val id = UUID.randomUUID().toString()
        UsersTable.insert {
            it[UsersTable.id] = id
            it[UsersTable.username] = username
            it[UsersTable.usernameNormalized] = normalizedUsername
            it[UsersTable.displayName] = displayName
            it[UsersTable.email] = email
            it[UsersTable.passwordHash] = passwordHash
            it[UsersTable.role] = role.name
            it[UsersTable.isActive] = isActive
            it[UsersTable.tokenVersion] = 0
            it[UsersTable.lastLoginAt] = null
            it[UsersTable.subsonicCredentialEnc] = null
            it[UsersTable.createdAt] = now
            it[UsersTable.updatedAt] = now
        }

        return User(
            id = id,
            username = username,
            displayName = displayName,
            email = email,
            passwordHash = passwordHash,
            role = role,
            isActive = isActive,
            tokenVersion = 0,
            lastLoginAt = null,
            subsonicCredentialEnc = null,
            createdAt = now,
            updatedAt = now,
        )
    }

    private fun ResultRow.toUser(): User = User(
        id = this[UsersTable.id],
        hasAvatar = this[UsersTable.hasAvatar],
        username = this[UsersTable.username],
        displayName = this[UsersTable.displayName],
        email = this[UsersTable.email],
        passwordHash = this[UsersTable.passwordHash],
        role = UserRole.valueOf(this[UsersTable.role]),
        isActive = this[UsersTable.isActive],
        tokenVersion = this[UsersTable.tokenVersion],
        lastLoginAt = this[UsersTable.lastLoginAt],
        subsonicCredentialEnc = this[UsersTable.subsonicCredentialEnc],
        createdAt = this[UsersTable.createdAt],
        updatedAt = this[UsersTable.updatedAt],
    )
}
