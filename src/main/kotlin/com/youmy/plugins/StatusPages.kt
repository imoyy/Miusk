package com.youmy.plugins

import com.youmy.common.ApiErrorResponse
import com.youmy.common.ApiException
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.application.log
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.plugins.NotFoundException
import io.ktor.server.plugins.callid.callId
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.response.respond
import io.ktor.util.cio.ChannelIOException
import io.ktor.utils.io.ClosedByteChannelException
import io.ktor.utils.io.ConnectionClosedException
import kotlinx.coroutines.CancellationException
import java.net.SocketException
import java.nio.channels.ClosedChannelException

fun Application.configureStatusPages() {
    install(StatusPages) {
        exception<BadRequestException> { call, cause ->
            call.application.log.debug("Bad request [callId=${call.callId}]", cause)
            call.respond(
                status = HttpStatusCode.BadRequest,
                message = ApiErrorResponse(
                    code = "BAD_REQUEST",
                    message = "Invalid request payload",
                    requestId = call.callId,
                ),
            )
        }

        exception<NotFoundException> { call, cause ->
            call.respond(
                status = HttpStatusCode.NotFound,
                message = ApiErrorResponse(
                    code = "NOT_FOUND",
                    message = cause.message ?: "Resource not found",
                    requestId = call.callId,
                ),
            )
        }

        exception<ApiException> { call, cause ->
            call.respond(
                status = cause.status,
                message = ApiErrorResponse(
                    code = cause.code,
                    message = cause.message,
                    requestId = call.callId,
                ),
            )
        }

        exception<Throwable> { call, cause ->
            if (cause.isClientDisconnect()) {
                call.application.log.debug("Client disconnected [callId=${call.callId}]", cause)
                return@exception
            }
            if (call.response.isCommitted) {
                call.application.log.error(
                    "Unhandled exception after response committed [callId=${call.callId}]",
                    cause,
                )
                return@exception
            }
            call.application.log.error("Unhandled exception [callId=${call.callId}]", cause)
            call.respond(
                status = HttpStatusCode.InternalServerError,
                message = ApiErrorResponse(
                    code = "INTERNAL_SERVER_ERROR",
                    message = "Internal server error",
                    requestId = call.callId,
                ),
            )
        }

        status(HttpStatusCode.NotFound) { call, status ->
            call.respond(
                status = status,
                message = ApiErrorResponse(
                    code = "NOT_FOUND",
                    message = "Endpoint not found",
                    requestId = call.callId,
                ),
            )
        }

        status(HttpStatusCode.TooManyRequests) { call, status ->
            call.respond(
                status = status,
                message = ApiErrorResponse(
                    code = "RATE_LIMITED",
                    message = "Too many requests, please try again later",
                    requestId = call.callId,
                ),
            )
        }
    }
}

internal fun Throwable.isClientDisconnect(): Boolean {
    var current: Throwable? = this
    var depth = 0
    while (current != null && depth < 16) {
        when (current) {
            is CancellationException,
            is ChannelIOException,
            is ConnectionClosedException,
            is ClosedChannelException,
            is SocketException -> return true
            is ClosedByteChannelException -> if (current.cause == null) return true
        }
        val next = current.cause
        if (next === current) break
        current = next
        depth++
    }
    return false
}
