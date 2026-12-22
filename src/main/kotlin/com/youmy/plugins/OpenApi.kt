package com.youmy.plugins

import com.youmy.config.AppConfig
import io.ktor.http.ContentType
import io.ktor.openapi.OpenApiDoc
import io.ktor.openapi.OpenApiInfo
import io.ktor.server.application.Application
import io.ktor.server.plugins.swagger.swaggerUI
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.openapi.OpenApiDocSource
import io.ktor.server.routing.routing
import io.ktor.server.routing.routingRoot

fun Application.configureOpenApi(config: AppConfig) {
    if (!config.openApi.enabled) return

    val docInfo = OpenApiInfo(
        title = config.openApi.title,
        version = config.openApi.version,
        description = config.openApi.description,
    )
    val docSource = OpenApiDocSource.Routing(ContentType.Application.Json) {
        routingRoot.descendants()
    }
    val cachedSpec by lazy {
        docSource.read(this, OpenApiDoc(info = docInfo))
    }

    routing {
        /** @ignore */
        get("/openapi") {
            val spec = cachedSpec
            call.respondText(text = spec.content, contentType = spec.contentType)
        }

        swaggerUI(path = "swagger") {
            info = docInfo
            source = docSource
        }
    }
}
