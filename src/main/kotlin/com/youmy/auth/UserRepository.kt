package com.youmy.auth

import com.youmy.common.ConflictException
import com.youmy.common.ForbiddenException
import com.youmy.db.DatabaseManager
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.util.UUID

interface UserRepository {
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
}

class ExposedUserRepository(
    private val dbManager: DatabaseManager,
) : UserRepository {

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
            it[UsersTable.role] = assignedRole.name
            it[UsersTable.isActive] = true
            it[UsersTable.createdAt] = now
            it[UsersTable.updatedAt] = now
        }

        User(
            id = id,
            username = username,
            displayName = displayName,
            email = email,
            passwordHash = passwordHash,
            role = assignedRole,
            isActive = true,
            createdAt = now,
            updatedAt = now,
        )
    }

    private fun ResultRow.toUser(): User = User(
        id = this[UsersTable.id],
        username = this[UsersTable.username],
        displayName = this[UsersTable.displayName],
        email = this[UsersTable.email],
        passwordHash = this[UsersTable.passwordHash],
        role = UserRole.valueOf(this[UsersTable.role]),
        isActive = this[UsersTable.isActive],
        createdAt = this[UsersTable.createdAt],
        updatedAt = this[UsersTable.updatedAt],
    )
}
