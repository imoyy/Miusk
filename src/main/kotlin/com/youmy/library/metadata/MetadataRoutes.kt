package com.youmy.library.metadata

import com.youmy.auth.Permission
import com.youmy.auth.currentUser
import com.youmy.auth.requirePermissions
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.*
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.*

private inline fun <reified T> decode(body: JsonObject): T = try {
    Json.decodeFromJsonElement<T>(body)
} catch (_: SerializationException) {
    invalid("Malformed metadata request")
}

internal fun Route.metadataRoutes(service: MetadataService) {
    requirePermissions(Permission.METADATA_EDIT) {
        post("/tracks/metadata/batch") {
            call.respond(service.getBatch(decode<TrackBatch>(call.receive()).ids))
        }
        patch("/tracks/metadata/batch") {
            call.respond(service.updateBatch(decode<MetadataBatch>(call.receive()).patches, call.currentUser()))
        }
        get("/tracks/{id}/metadata") {
            call.respond(service.get(call.parameters["id"]!!))
        }
        patch("/tracks/{id}/metadata") {
            call.respond(service.update(call.parameters["id"]!!, decode(call.receive()), call.currentUser()))
        }
        get("/libraries/settings/scraping-policy") {
            call.respond(service.policy())
        }
    }
    requirePermissions(Permission.SYSTEM_ADMIN) {
        put("/libraries/settings/scraping-policy") {
            call.respond(service.setPolicy(decode(call.receive()), call.currentUser()))
        }
    }
}
