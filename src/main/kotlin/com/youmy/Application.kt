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
import com.youmy.auth.UsersTable
import com.youmy.config.AppConfig
import com.youmy.db.DatabaseFactory
import com.youmy.plugins.configureHttp
import com.youmy.plugins.configureMonitoring
import com.youmy.plugins.configureOpenApi
import com.youmy.plugins.configureRateLimiting
import com.youmy.plugins.configureRouting
import com.youmy.plugins.configureSecurity
import com.youmy.plugins.configureSerialization
import com.youmy.plugins.configureStatusPages
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopped

fun main(args: Array<String>) {
    io.ktor.server.netty.EngineMain.main(args)
}

fun Application.module() {
    val appConfig = AppConfig.from(environment.config)
    val databaseManager = DatabaseFactory.init(
        appConfig,
        UsersTable,
        UserSessionsTable,
        UserApiKeysTable,
        AuthAuditLogsTable,
    )
    monitor.subscribe(ApplicationStopped) {
        databaseManager.close()
    }

    val userRepository = ExposedUserRepository(databaseManager)
    val sessionRepository = ExposedSessionRepository(databaseManager)
    val apiKeyRepository = ExposedApiKeyRepository(databaseManager)
    val auditLogRepository = ExposedAuditLogRepository(databaseManager)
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

    configureSerialization()
    configureMonitoring()
    configureStatusPages()
    configureHttp(appConfig)
    configureRateLimiting(appConfig)
    configureSecurity(
        config = appConfig,
        jwtService = jwtService,
        userRepository = userRepository,
        sessionRepository = sessionRepository,
        apiKeyRepository = apiKeyRepository,
        subsonicCrypto = subsonicCrypto,
    )
    configureRouting(appConfig, authService)
    configureOpenApi(appConfig)
}
