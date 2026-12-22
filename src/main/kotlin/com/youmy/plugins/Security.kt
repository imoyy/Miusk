package com.youmy.plugins

import com.youmy.auth.JWT_AUTH_NAME
import com.youmy.auth.JwtService
import com.youmy.auth.UserPrincipal
import com.youmy.auth.UserRepository
import com.youmy.common.ApiErrorResponse
import com.youmy.config.AppConfig
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.auth.Authentication
import io.ktor.server.auth.jwt.jwt
import io.ktor.server.plugins.callid.callId
import io.ktor.server.response.respond

fun Application.configureSecurity(
    config: AppConfig,
    jwtService: JwtService,
    userRepository: UserRepository,
) {
    install(Authentication) {
        jwt(JWT_AUTH_NAME) {
            realm = config.auth.jwtRealm
            verifier(jwtService.verifier)
            validate { credential ->
                val userId = credential.payload.subject?.takeIf { it.isNotBlank() } ?: return@validate null
                val user = userRepository.findById(userId) ?: return@validate null
                if (!user.isActive) return@validate null
                UserPrincipal(
                    userId = user.id,
                    username = user.username,
                    role = user.role,
                    permissions = user.role.permissions,
                )
            }
            challenge { _, _ ->
                call.respond(
                    status = HttpStatusCode.Unauthorized,
                    message = ApiErrorResponse(
                        code = "UNAUTHORIZED",
                        message = "Invalid or missing authentication token",
                        requestId = call.callId,
                    ),
                )
            }
        }
    }
}
