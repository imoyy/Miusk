package com.youmy.auth

import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.auth.authenticate
import io.ktor.server.response.respondText
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route

fun Route.configureSubsonicRoutes() {
    route("/rest") {
        authenticate(SUBSONIC_AUTH_NAME) {
            /**
             * OpenSubsonic ping endpoint for client connectivity and credential verification.
             */
            get("/ping") { call.respondSubsonicPing() }
            post("/ping") { call.respondSubsonicPing() }
            get("/ping.view") { call.respondSubsonicPing() }
            post("/ping.view") { call.respondSubsonicPing() }

            /**
             * Declares supported OpenSubsonic protocol extensions (including apiKeyAuthentication).
             */
            get("/getOpenSubsonicExtensions") { call.respondSubsonicExtensions() }
            post("/getOpenSubsonicExtensions") { call.respondSubsonicExtensions() }
            get("/getOpenSubsonicExtensions.view") { call.respondSubsonicExtensions() }
            post("/getOpenSubsonicExtensions.view") { call.respondSubsonicExtensions() }
        }
    }
}

private suspend fun ApplicationCall.respondSubsonicPing() {
    val format = request.queryParameters["f"]?.lowercase() ?: "xml"
    if (format == "json") {
        val body = """{"subsonic-response":{"status":"ok","version":"$SUBSONIC_API_VERSION","type":"miusk","serverVersion":"$MIUSK_SERVER_VERSION","openSubsonic":true}}"""
        respondText(body, ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val body = """<?xml version="1.0" encoding="UTF-8"?><subsonic-response xmlns="http://subsonic.org/restapi" status="ok" version="$SUBSONIC_API_VERSION" type="miusk" serverVersion="$MIUSK_SERVER_VERSION" openSubsonic="true"/>"""
        respondText(body, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}

private suspend fun ApplicationCall.respondSubsonicExtensions() {
    val format = request.queryParameters["f"]?.lowercase() ?: "xml"
    if (format == "json") {
        val body = """{"subsonic-response":{"status":"ok","version":"$SUBSONIC_API_VERSION","type":"miusk","serverVersion":"$MIUSK_SERVER_VERSION","openSubsonic":true,"openSubsonicExtensions":[{"name":"apiKeyAuthentication","versions":[1]}]}}"""
        respondText(body, ContentType.Application.Json, HttpStatusCode.OK)
    } else {
        val body = """<?xml version="1.0" encoding="UTF-8"?><subsonic-response xmlns="http://subsonic.org/restapi" status="ok" version="$SUBSONIC_API_VERSION" type="miusk" serverVersion="$MIUSK_SERVER_VERSION" openSubsonic="true"><openSubsonicExtensions name="apiKeyAuthentication"><versions>1</versions></openSubsonicExtensions></subsonic-response>"""
        respondText(body, ContentType.Application.Xml, HttpStatusCode.OK)
    }
}
