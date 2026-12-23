package com.youmy.plugins

import com.youmy.config.AppConfig
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.plugins.origin
import io.ktor.server.plugins.ratelimit.RateLimit
import io.ktor.server.plugins.ratelimit.RateLimitName
import kotlin.time.Duration.Companion.seconds

val AUTH_PUBLIC_RATE_LIMIT = RateLimitName("auth-public")

fun Application.configureRateLimiting(config: AppConfig) {
    install(RateLimit) {
        register(AUTH_PUBLIC_RATE_LIMIT) {
            val limit = if (config.auth.rateLimitEnabled) config.auth.rateLimitMaxRequests else 100_000
            val window = config.auth.rateLimitWindowSeconds.seconds
            rateLimiter(limit = limit, refillPeriod = window)
            requestKey { call ->
                call.request.headers["X-Forwarded-For"]
                    ?.substringBefore(',')
                    ?.trim()
                    ?.takeIf { it.isNotEmpty() }
                    ?: call.request.origin.remoteHost
            }
        }
    }
}
