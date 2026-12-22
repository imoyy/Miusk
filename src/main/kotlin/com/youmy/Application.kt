package com.youmy

import com.youmy.auth.AuthService
import com.youmy.auth.BCryptPasswordHasher
import com.youmy.auth.ExposedUserRepository
import com.youmy.auth.JwtService
import com.youmy.auth.UsersTable
import com.youmy.config.AppConfig
import com.youmy.db.DatabaseFactory
import com.youmy.plugins.configureHttp
import com.youmy.plugins.configureMonitoring
import com.youmy.plugins.configureOpenApi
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
    val databaseManager = DatabaseFactory.init(appConfig, UsersTable)
    monitor.subscribe(ApplicationStopped) {
        databaseManager.close()
    }

    val userRepository = ExposedUserRepository(databaseManager)
    val passwordHasher = BCryptPasswordHasher(appConfig.auth.bcryptCost)
    val jwtService = JwtService(appConfig.auth, appConfig.paths)
    val authService = AuthService(
        authConfig = appConfig.auth,
        userRepository = userRepository,
        passwordHasher = passwordHasher,
        jwtService = jwtService,
    )

    configureSerialization()
    configureMonitoring()
    configureStatusPages()
    configureHttp(appConfig)
    configureSecurity(appConfig, jwtService, userRepository)
    configureRouting(appConfig, authService)
    configureOpenApi(appConfig)
}
