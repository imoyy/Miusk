package com.youmy.auth

import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.Parameters
import io.ktor.server.application.ApplicationCall
import io.ktor.server.auth.AuthenticationConfig
import io.ktor.server.auth.AuthenticationContext
import io.ktor.server.auth.AuthenticationFailedCause
import io.ktor.server.auth.AuthenticationProvider
import io.ktor.server.request.contentType
import io.ktor.server.request.receiveParameters
import io.ktor.server.response.respondText
import io.ktor.util.AttributeKey

const val SUBSONIC_AUTH_NAME = "auth-subsonic"
const val SUBSONIC_API_VERSION = "1.16.1"
const val MIUSK_SERVER_VERSION = "1.0.0"
private const val API_KEY_TOUCH_INTERVAL_MS = 60_000L

internal val SubsonicParamsKey = AttributeKey<Parameters>("subsonic-params")

internal fun ApplicationCall.subsonicParams(): Parameters =
    attributes.getOrNull(SubsonicParamsKey) ?: request.queryParameters

class SubsonicAuthenticationProvider internal constructor(
    config: Config,
) : AuthenticationProvider(config) {

    private val userRepository = config.userRepository
    private val apiKeyRepository = config.apiKeyRepository
    private val subsonicCrypto = config.subsonicCrypto

    override suspend fun onAuthenticate(context: AuthenticationContext) {
        val call = context.call
        val params = extractSubsonicParams(call)
        val format = params["f"]?.lowercase() ?: "xml"

        val apiKey = params["apiKey"]?.trim()?.takeIf { it.isNotEmpty() }
        if (apiKey != null) {
            val now = System.currentTimeMillis()
            val keyRecord = apiKeyRepository.findActiveByHash(TokenCrypto.sha256Hex(apiKey), now)
            val user = keyRecord?.let { userRepository.findById(it.userId) }
            if (keyRecord != null && user != null && user.isActive) {
                if (keyRecord.lastUsedAt == null || now - keyRecord.lastUsedAt >= API_KEY_TOUCH_INTERVAL_MS) {
                    apiKeyRepository.touchLastUsed(keyRecord.id, now)
                }
                context.principal(
                    SubsonicPrincipal(
                        userId = user.id,
                        username = user.username,
                        role = user.role,
                        authMethod = SubsonicAuthMethod.API_KEY,
                        apiKeyId = keyRecord.id,
                    ),
                )
                return
            }
            failSubsonicAuth(context, format, code = 44, message = "Invalid API key")
            return
        }

        val username = params["u"]?.trim()?.takeIf { it.isNotEmpty() }
        val token = params["t"]?.trim()?.takeIf { it.isNotEmpty() }
        val salt = params["s"]?.takeIf { it.isNotEmpty() }
        val passwordParam = params["p"]?.takeIf { it.isNotEmpty() }

        if (username == null || ((token == null || salt == null) && passwordParam == null)) {
            failSubsonicAuth(
                context,
                format,
                code = 10,
                message = "Required authentication parameter is missing",
            )
            return
        }

        val user = userRepository.findByUsername(username)
        val encrypted = user?.subsonicCredentialEnc
        if (user == null || !user.isActive || encrypted.isNullOrBlank()) {
            failSubsonicAuth(
                context,
                format,
                code = 40,
                message = "Wrong username or password",
            )
            return
        }

        val plainSubsonicPassword = subsonicCrypto.decrypt(encrypted)
        if (plainSubsonicPassword == null) {
            failSubsonicAuth(
                context,
                format,
                code = 40,
                message = "Wrong username or password",
            )
            return
        }

        if (token != null && salt != null) {
            val expected = TokenCrypto.md5Hex(plainSubsonicPassword + salt)
            if (TokenCrypto.constantTimeEquals(expected.lowercase(), token.lowercase())) {
                context.principal(
                    SubsonicPrincipal(
                        userId = user.id,
                        username = user.username,
                        role = user.role,
                        authMethod = SubsonicAuthMethod.TOKEN,
                    ),
                )
                return
            }
        } else if (passwordParam != null) {
            val candidate = if (passwordParam.startsWith("enc:", ignoreCase = true)) {
                TokenCrypto.decodeHex(passwordParam.substring(4))
            } else {
                passwordParam
            }
            if (candidate != null && TokenCrypto.constantTimeEquals(plainSubsonicPassword, candidate)) {
                context.principal(
                    SubsonicPrincipal(
                        userId = user.id,
                        username = user.username,
                        role = user.role,
                        authMethod = SubsonicAuthMethod.PASSWORD,
                    ),
                )
                return
            }
        }

        failSubsonicAuth(
            context,
            format,
            code = 40,
            message = "Wrong username or password",
        )
    }

    private suspend fun extractSubsonicParams(call: ApplicationCall): Parameters {
        val query = call.request.queryParameters
        val merged = if (call.request.contentType().match(ContentType.Application.FormUrlEncoded)) {
            val formParams = runCatching { call.receiveParameters() }.getOrNull()
            if (formParams != null && !formParams.isEmpty()) {
                Parameters.build {
                    appendAll(query)
                    appendAll(formParams)
                }
            } else {
                query
            }
        } else {
            query
        }
        call.attributes.put(SubsonicParamsKey, merged)
        return merged
    }

    private fun failSubsonicAuth(
        context: AuthenticationContext,
        format: String,
        code: Int,
        message: String,
    ) {
        context.challenge("SubsonicAuth", AuthenticationFailedCause.InvalidCredentials) { challenge, challengeCall ->
            val safeMessage = if (format == "json") {
                message.replace("\\", "\\\\").replace("\"", "\\\"")
            } else {
                message.replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;")
                    .replace("\"", "&quot;")
            }
            if (format == "json") {
                val payload = """{"subsonic-response":{"status":"failed","version":"$SUBSONIC_API_VERSION","type":"miusk","serverVersion":"$MIUSK_SERVER_VERSION","openSubsonic":true,"error":{"code":$code,"message":"$safeMessage"}}}"""
                challengeCall.respondText(payload, ContentType.Application.Json, HttpStatusCode.OK)
            } else {
                val payload = """<?xml version="1.0" encoding="UTF-8"?><subsonic-response xmlns="http://subsonic.org/restapi" status="failed" version="$SUBSONIC_API_VERSION" type="miusk" serverVersion="$MIUSK_SERVER_VERSION" openSubsonic="true"><error code="$code" message="$safeMessage"/></subsonic-response>"""
                challengeCall.respondText(payload, ContentType.Application.Xml, HttpStatusCode.OK)
            }
            challenge.complete()
        }
    }

    class Config internal constructor(
        name: String?,
        internal val userRepository: UserRepository,
        internal val apiKeyRepository: ApiKeyRepository,
        internal val subsonicCrypto: SubsonicCrypto,
    ) : AuthenticationProvider.Config(name)
}

fun AuthenticationConfig.subsonic(
    name: String? = SUBSONIC_AUTH_NAME,
    userRepository: UserRepository,
    apiKeyRepository: ApiKeyRepository,
    subsonicCrypto: SubsonicCrypto,
) {
    val provider = SubsonicAuthenticationProvider(
        SubsonicAuthenticationProvider.Config(
            name = name,
            userRepository = userRepository,
            apiKeyRepository = apiKeyRepository,
            subsonicCrypto = subsonicCrypto,
        ),
    )
    register(provider)
}
