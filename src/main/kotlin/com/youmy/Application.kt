package com.youmy

import com.youmy.auth.AuthAuditLogsTable
import com.youmy.auth.AuthService
import com.youmy.auth.BCryptPasswordHasher
import com.youmy.auth.ExposedApiKeyRepository
import com.youmy.auth.ExposedAuditLogRepository
import com.youmy.auth.ExposedSessionRepository
import com.youmy.auth.ExposedUserRepository
import com.youmy.auth.JwtService
import com.youmy.auth.SubsonicCrypto
import com.youmy.auth.UserApiKeysTable
import com.youmy.auth.UserSessionsTable
import com.youmy.auth.UserAvatarsTable
import com.youmy.auth.UsersTable
import com.youmy.collection.AllCollectionTables
import com.youmy.collection.CollectionService
import com.youmy.collection.ExposedCollectionRepository
import com.youmy.common.ClientIpResolver
import com.youmy.config.AppConfig
import com.youmy.db.DatabaseFactory
import com.youmy.library.AllLibraryTables
import com.youmy.library.ArtworkStore
import com.youmy.library.ExposedLibraryCatalogRepository
import com.youmy.library.ExposedLibraryRepository
import com.youmy.library.ExposedLibrarySettingsRepository
import com.youmy.library.ExposedScanJobRepository
import com.youmy.library.LibraryService
import com.youmy.library.metadata.MetadataService
import com.youmy.library.SqlLikeSearchIndex
import com.youmy.library.SqliteFts5SearchIndex
import com.youmy.library.scanner.AudioFileLockManager
import com.youmy.library.scanner.LibraryScannerEngine
import com.youmy.library.scanner.ScanEventBus
import com.youmy.plugins.configureHttp
import com.youmy.plugins.configureMonitoring
import com.youmy.plugins.configureOpenApi
import com.youmy.plugins.configureRateLimiting
import com.youmy.plugins.configureRouting
import com.youmy.plugins.configureSecurity
import com.youmy.plugins.configureSerialization
import com.youmy.plugins.configureStatusPages
import com.youmy.subsonic.SubsonicService
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopped
import kotlinx.coroutines.runBlocking

fun main(args: Array<String>) {
    io.ktor.server.netty.EngineMain.main(args)
}

fun Application.module() {
    val appConfig = AppConfig.from(environment.config)
    val databaseManager = DatabaseFactory.init(
        appConfig,
        UsersTable,
        UserAvatarsTable,
        UserSessionsTable,
        UserApiKeysTable,
        AuthAuditLogsTable,
        *AllLibraryTables,
        *AllCollectionTables,
    )

    val libraryRepository = ExposedLibraryRepository(databaseManager)
    val librarySettingsRepository = ExposedLibrarySettingsRepository(databaseManager, appConfig.library)
    val libraryCatalogRepository = ExposedLibraryCatalogRepository(databaseManager)
    val scanJobRepository = ExposedScanJobRepository(databaseManager)
    val artworkStore = ArtworkStore(databaseManager, appConfig.paths.cacheDir)
    val searchIndex = if (databaseManager.isSqlite) {
        SqliteFts5SearchIndex(databaseManager)
    } else {
        SqlLikeSearchIndex(databaseManager)
    }
    val fileLockManager = AudioFileLockManager()
    val scanEventBus = ScanEventBus()
    val scannerEngine = LibraryScannerEngine(
        libraryConfig = appConfig.library,
        libraryRepository = libraryRepository,
        settingsRepository = librarySettingsRepository,
        catalogRepository = libraryCatalogRepository,
        scanJobRepository = scanJobRepository,
        artworkStore = artworkStore,
        fileLockManager = fileLockManager,
        eventBus = scanEventBus,
    )
    val libraryService = LibraryService(
        metadata = MetadataService(databaseManager),
        libraryRepository = libraryRepository,
        settingsRepository = librarySettingsRepository,
        catalogRepository = libraryCatalogRepository,
        scanJobRepository = scanJobRepository,
        artworkStore = artworkStore,
        searchIndex = searchIndex,
        scannerEngine = scannerEngine,
        scanEventBus = scanEventBus,
        fileLockManager = fileLockManager,
    )
    try {
        runBlocking {
            scanJobRepository.recoverInterruptedJobs()
            searchIndex.initSchema()
            libraryRepository.ensureDefaultLocalLibrary(appConfig.paths.musicDir)
        }
    } catch (t: Throwable) {
        runCatching { scannerEngine.close() }
        runCatching { databaseManager.close() }
        throw t
    }
    monitor.subscribe(ApplicationStopped) {
        runCatching { scannerEngine.close() }
            .onFailure { environment.log.warn("Failed to close scanner engine", it) }
        runCatching { databaseManager.close() }
            .onFailure { environment.log.warn("Failed to close database manager", it) }
    }

    val userRepository = ExposedUserRepository(databaseManager)
    val sessionRepository = ExposedSessionRepository(databaseManager)
    val apiKeyRepository = ExposedApiKeyRepository(databaseManager)
    val auditLogRepository = ExposedAuditLogRepository(databaseManager)
    val collectionRepository = ExposedCollectionRepository(databaseManager)
    val collectionService = CollectionService(
        collectionRepository = collectionRepository,
        catalogRepository = libraryCatalogRepository,
    )
    val subsonicService = SubsonicService(
        libraryRepository = libraryRepository,
        catalogRepository = libraryCatalogRepository,
        searchIndex = searchIndex,
        libraryService = libraryService,
        userRepository = userRepository,
        collectionRepository = collectionRepository,
    )
    val passwordHasher = BCryptPasswordHasher(appConfig.auth.bcryptCost)
    val jwtService = JwtService(appConfig.auth, appConfig.paths)
    val subsonicCrypto = SubsonicCrypto(appConfig.auth, appConfig.paths)
    val authService = AuthService(
        authConfig = appConfig.auth,
        userRepository = userRepository,
        sessionRepository = sessionRepository,
        apiKeyRepository = apiKeyRepository,
        auditLogRepository = auditLogRepository,
        passwordHasher = passwordHasher,
        jwtService = jwtService,
        subsonicCrypto = subsonicCrypto,
    )

    val clientIpResolver = ClientIpResolver(appConfig.http.trustedProxies)

    configureSerialization()
    configureMonitoring()
    configureStatusPages()
    configureHttp(appConfig)
    configureRateLimiting(appConfig, clientIpResolver)
    configureSecurity(
        config = appConfig,
        jwtService = jwtService,
        userRepository = userRepository,
        sessionRepository = sessionRepository,
        apiKeyRepository = apiKeyRepository,
        subsonicCrypto = subsonicCrypto,
    )
    configureRouting(
        config = appConfig,
        authService = authService,
        libraryService = libraryService,
        collectionService = collectionService,
        subsonicService = subsonicService,
        clientIpResolver = clientIpResolver,
    )
    configureOpenApi(appConfig)
}
