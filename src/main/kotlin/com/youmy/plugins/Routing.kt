package com.youmy.plugins

import com.youmy.auth.AuthService
import com.youmy.auth.configureAuthRoutes
import com.youmy.collection.CollectionService
import com.youmy.collection.configureCollectionRoutes
import com.youmy.common.ClientIpResolver
import com.youmy.common.HealthResponse
import com.youmy.config.AppConfig
import com.youmy.library.LibraryService
import com.youmy.library.configureLibraryRoutes
import com.youmy.media.FfmpegTranscoder
import com.youmy.subsonic.SubsonicService
import com.youmy.subsonic.configureSubsonicRoutes
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.response.respond
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.routing

fun Application.configureRouting(
    config: AppConfig,
    authService: AuthService,
    libraryService: LibraryService,
    collectionService: CollectionService,
    subsonicService: SubsonicService,
    clientIpResolver: ClientIpResolver = ClientIpResolver(config.http.trustedProxies),
) {
    routing {
        /**
         * Root endpoint returning a plain service identifier.
         */
        get("/") {
            call.respondText("Miusk Server", status = HttpStatusCode.OK)
        }

        /**
         * Health check endpoint for Docker and load balancer probes.
         */
        get("/health") {
            call.respond(
                status = HttpStatusCode.OK,
                message = HealthResponse(
                    status = "UP",
                    service = "miusk",
                    version = config.openApi.version,
                ),
            )
        }

        configureAuthRoutes(authService, clientIpResolver)
        configureLibraryRoutes(libraryService)
        configureCollectionRoutes(collectionService)
        configureSubsonicRoutes(subsonicService, FfmpegTranscoder(config.transcode))
    }
}
