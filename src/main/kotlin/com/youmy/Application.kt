package com.youmy

import com.youmy.config.AppConfig
import com.youmy.plugins.configureHttp
import com.youmy.plugins.configureMonitoring
import com.youmy.plugins.configureOpenApi
import com.youmy.plugins.configureRouting
import com.youmy.plugins.configureSerialization
import com.youmy.plugins.configureStatusPages
import io.ktor.server.application.Application

fun main(args: Array<String>) {
    io.ktor.server.netty.EngineMain.main(args)
}

fun Application.module() {
    val appConfig = AppConfig.from(environment.config)
    configureSerialization()
    configureMonitoring()
    configureStatusPages()
    configureHttp(appConfig)
    configureRouting(appConfig)
    configureOpenApi(appConfig)
}
