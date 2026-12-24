package com.youmy.db

import com.youmy.config.AppConfig
import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.SchemaUtils
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.slf4j.LoggerFactory
import org.sqlite.SQLiteConfig
import org.sqlite.SQLiteDataSource
import java.nio.file.Files
import java.nio.file.Path

class DatabaseManager(
    val database: Database,
    private val dataSource: HikariDataSource,
    val isSqlite: Boolean,
) : AutoCloseable {
    private val writeMutex = Mutex()

    suspend fun <T> dbRead(block: JdbcTransaction.() -> T): T = withContext(Dispatchers.IO) {
        transaction(db = database, statement = block)
    }

    suspend fun <T> dbWrite(block: JdbcTransaction.() -> T): T = writeMutex.withLock {
        withContext(Dispatchers.IO) {
            transaction(db = database, statement = block)
        }
    }

    override fun close() {
        if (!dataSource.isClosed) {
            dataSource.close()
        }
    }
}

object DatabaseFactory {
    private val logger = LoggerFactory.getLogger(DatabaseFactory::class.java)

    fun init(config: AppConfig, vararg tables: Table): DatabaseManager {
        val resolvedUrl = resolveJdbcUrl(config)
        val isSqlite = resolvedUrl.startsWith("jdbc:sqlite:", ignoreCase = true)

        val hikariConfig = HikariConfig().apply {
            maximumPoolSize = config.database.maxPoolSize.coerceAtLeast(1)
            isAutoCommit = false
            poolName = if (isSqlite) "miusk-sqlite-pool" else "miusk-db-pool"
            if (isSqlite) {
                val sqliteConfig = SQLiteConfig().apply {
                    enforceForeignKeys(true)
                    setBusyTimeout(5000)
                    setJournalMode(SQLiteConfig.JournalMode.WAL)
                    setSynchronous(SQLiteConfig.SynchronousMode.NORMAL)
                }
                val sqliteDataSource = SQLiteDataSource(sqliteConfig).apply {
                    url = resolvedUrl
                }
                dataSource = sqliteDataSource
                transactionIsolation = "TRANSACTION_SERIALIZABLE"
            } else {
                jdbcUrl = resolvedUrl
            }
        }

        val dataSource = HikariDataSource(hikariConfig)
        val database = try {
            val db = Database.connect(dataSource)
            if (tables.isNotEmpty()) {
                transaction(db = db) {
                    SchemaUtils.createMissingTablesAndColumns(*tables)
                }
            }
            db
        } catch (t: Throwable) {
            runCatching { dataSource.close() }
            throw t
        }

        if (isSqlite) {
            logger.info("Initialized SQLite database (WAL mode, maxPoolSize={})", hikariConfig.maximumPoolSize)
        } else {
            logger.info("Initialized JDBC database (maxPoolSize={})", hikariConfig.maximumPoolSize)
        }

        return DatabaseManager(database = database, dataSource = dataSource, isSqlite = isSqlite)
    }

    private fun resolveJdbcUrl(config: AppConfig): String {
        val configuredUrl = config.database.url
        if (configuredUrl.isBlank()) {
            val dbPath = Path.of(config.paths.dataDir).resolve("miusk.db").toAbsolutePath().normalize()
            dbPath.parent?.let { Files.createDirectories(it) }
            return "jdbc:sqlite:$dbPath"
        }

        if (configuredUrl.startsWith("jdbc:sqlite:", ignoreCase = true)) {
            val target = configuredUrl.substringAfter(":", "").substringAfter(":", "")
            val isMemory = target.equals(":memory:", ignoreCase = true)
            val isUri = target.startsWith("file:", ignoreCase = true)
            if (target.isNotBlank() && !isMemory && !isUri) {
                val pathPart = target.substringBefore('?')
                if (pathPart.isNotBlank()) {
                    val dbPath = Path.of(pathPart).toAbsolutePath().normalize()
                    dbPath.parent?.let { Files.createDirectories(it) }
                }
            }
        }

        return configuredUrl
    }
}
