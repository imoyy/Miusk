package com.youmy.plugins

import com.youmy.auth.ApiKeyRepository
import com.youmy.auth.JWT_AUTH_NAME
import com.youmy.auth.JwtService
import com.youmy.auth.SUBSONIC_AUTH_NAME
import com.youmy.auth.SessionRepository
import com.youmy.auth.SubsonicCrypto
import com.youmy.auth.UserPrincipal
import com.youmy.auth.UserRepository
import com.youmy.auth.subsonic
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
    sessionRepository: SessionRepository,
    apiKeyRepository: ApiKeyRepository,
    subsonicCrypto: SubsonicCrypto,
) {
    install(Authentication) {
        jwt(JWT_AUTH_NAME) {
            realm = config.auth.jwtRealm
            verifier(jwtService.verifier)
            validate { credential ->
                val userId = credential.payload.subject?.takeIf { it.isNotBlank() } ?: return@validate null
                val sessionId = credential.payload.getClaim("sid")?.asString()?.takeIf { it.isNotBlank() }
                    ?: return@validate null
                val tokenVersion = credential.payload.getClaim("ver")?.asInt() ?: return@validate null

                val user = userRepository.findById(userId) ?: return@validate null
                if (!user.isActive || user.tokenVersion != tokenVersion) return@validate null

                val session = sessionRepository.findById(sessionId) ?: return@validate null
                val now = System.currentTimeMillis()
                if (session.userId != user.id || session.revokedAt != null || session.expiresAt <= now) {
                    return@validate null
                }

                UserPrincipal(
                    userId = user.id,
                    username = user.username,
                    role = user.role,
                    permissions = user.role.permissions,
                    sessionId = session.id,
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

        subsonic(
            name = SUBSONIC_AUTH_NAME,
            userRepository = userRepository,
            apiKeyRepository = apiKeyRepository,
            subsonicCrypto = subsonicCrypto,
        )
    }
}
