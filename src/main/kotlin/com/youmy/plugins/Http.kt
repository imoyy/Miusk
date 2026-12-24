package com.youmy.plugins

import com.youmy.config.AppConfig
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.plugins.cors.routing.CORS
import io.ktor.server.plugins.defaultheaders.DefaultHeaders
import io.ktor.server.plugins.partialcontent.PartialContent
import io.ktor.server.sse.SSE

fun Application.configureHttp(config: AppConfig) {
    install(CORS) {
        allowMethod(HttpMethod.Options)
        allowMethod(HttpMethod.Get)
        allowMethod(HttpMethod.Post)
        allowMethod(HttpMethod.Put)
        allowMethod(HttpMethod.Delete)
        allowMethod(HttpMethod.Patch)
        allowMethod(HttpMethod.Head)

        allowHeader(HttpHeaders.Authorization)
        allowHeader(HttpHeaders.ContentType)
        allowHeader(HttpHeaders.Accept)
        allowHeader(HttpHeaders.Range)
        allowHeader(HttpHeaders.IfNoneMatch)
        allowHeader(HttpHeaders.IfRange)
        allowHeader(HttpHeaders.XRequestId)

        exposeHeader(HttpHeaders.ContentLength)
        exposeHeader(HttpHeaders.ContentRange)
        exposeHeader(HttpHeaders.AcceptRanges)
        exposeHeader(HttpHeaders.ETag)
        exposeHeader(HttpHeaders.CacheControl)
        exposeHeader(HttpHeaders.XRequestId)

        val hosts = config.cors.allowedHosts
        if (hosts.isEmpty() || hosts.contains("*")) {
            anyHost()
        } else {
            hosts.forEach { rawHost ->
                when {
                    rawHost.startsWith("http://", ignoreCase = true) -> {
                        allowHost(rawHost.removePrefix("http://"), schemes = listOf("http"))
                    }
                    rawHost.startsWith("https://", ignoreCase = true) -> {
                        allowHost(rawHost.removePrefix("https://"), schemes = listOf("https"))
                    }
                    else -> {
                        allowHost(rawHost, schemes = listOf("http", "https"))
                    }
                }
            }
            allowCredentials = config.cors.allowCredentials
        }
    }

    install(DefaultHeaders) {
        header("X-Engine", "Ktor")
        header("X-Content-Type-Options", "nosniff")
        header("X-Frame-Options", "SAMEORIGIN")
        header("Referrer-Policy", "strict-origin-when-cross-origin")
    }

    install(PartialContent) {
        maxRangeCount = 10
    }

    install(SSE)
}
