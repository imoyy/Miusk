package com.youmy.auth

import com.youmy.common.ClientIpResolver
import com.youmy.common.ValidationException
import com.youmy.plugins.AUTH_PUBLIC_RATE_LIMIT
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.plugins.ratelimit.rateLimit
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.response.header
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.route

fun Route.configureAuthRoutes(
    authService: AuthService,
    clientIpResolver: ClientIpResolver = ClientIpResolver(emptyList()),
) {
    route("/api/v1/auth") {
        /**
         * Returns initialization state and whether public user registration is currently enabled.
         */
        get("/status") {
            call.respond(
                status = HttpStatusCode.OK,
                message = authService.getStatus(),
            )
        }

        rateLimit(AUTH_PUBLIC_RATE_LIMIT) {
            /**
             * Registers a new user account. The first registered account is promoted to ADMIN atomically.
             */
            post("/register") {
                val request = call.receive<RegisterRequest>()
                val result = authService.register(request, call.toRequestContext(clientIpResolver))
                call.respond(
                    status = HttpStatusCode.Created,
                    message = result,
                )
            }

            /**
             * Authenticates a user by username or email and password, returning access and refresh tokens.
             */
            post("/login") {
                val request = call.receive<LoginRequest>()
                val result = authService.login(request, call.toRequestContext(clientIpResolver))
                call.respond(
                    status = HttpStatusCode.OK,
                    message = result,
                )
            }

            /**
             * Rotates a valid refresh token and issues a fresh access token pair.
             */
            post("/refresh") {
                val request = call.receive<RefreshTokenRequest>()
                val result = authService.refresh(request, call.toRequestContext(clientIpResolver))
                call.respond(
                    status = HttpStatusCode.OK,
                    message = result,
                )
            }
        }

        requireAuth {
            /**
             * Returns the profile and effective permissions of the currently authenticated user.
             */
            get("/me") {
                val principal = call.currentUser()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.getProfile(principal.userId),
                )
            }

            /** Returns the account avatar for its owner or a user administrator. */
            get("/avatars/{id}") {
                val id = call.parameters["id"] ?: throw ValidationException("Missing user id")
                val image = authService.avatar(call.currentUser(), id)
                call.response.header(HttpHeaders.CacheControl, "private, no-cache")
                if (image == null) call.respond(HttpStatusCode.NoContent)
                else call.respondBytes(image, ContentType.Image.JPEG)
            }

            /**
             * Updates the profile and uploaded avatar.
             */
            patch("/me") {
                val principal = call.currentUser()
                val request = call.receive<UpdateProfileRequest>()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.updateProfile(principal, request, call.toRequestContext(clientIpResolver)),
                )
            }

            /**
             * Changes password for the current user, revokes old sessions, and issues a new token pair.
             */
            post("/change-password") {
                val principal = call.currentUser()
                val request = call.receive<ChangePasswordRequest>()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.changePassword(principal, request, call.toRequestContext(clientIpResolver)),
                )
            }

            /**
             * Revokes the current session on the server.
             */
            post("/logout") {
                val principal = call.currentUser()
                authService.logout(principal, call.toRequestContext(clientIpResolver))
                call.respond(
                    status = HttpStatusCode.OK,
                    message = MessageResponse("Logged out"),
                )
            }

            /**
             * Lists active device sessions for the currently authenticated user.
             */
            get("/sessions") {
                val principal = call.currentUser()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.listSessions(principal),
                )
            }

            /**
             * Revokes a specific active session owned by the currently authenticated user.
             */
            delete("/sessions/{id}") {
                val principal = call.currentUser()
                val sessionId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("Session id is required")
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.revokeSession(principal, sessionId, call.toRequestContext(clientIpResolver)),
                )
            }

            /**
             * Revokes all active sessions except the current one.
             */
            post("/sessions/revoke-others") {
                val principal = call.currentUser()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.revokeOtherSessions(principal, call.toRequestContext(clientIpResolver)),
                )
            }

            /**
             * Returns OpenSubsonic credential status for the current user.
             */
            get("/subsonic/status") {
                val principal = call.currentUser()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.getSubsonicStatus(principal),
                )
            }

            /**
             * Sets or randomly generates an isolated Subsonic app password (encrypted with AES-256-GCM).
             */
            post("/subsonic/password") {
                val principal = call.currentUser()
                val request = call.receive<SetSubsonicPasswordRequest>()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.setSubsonicPassword(principal, request, call.toRequestContext(clientIpResolver)),
                )
            }

            /**
             * Clears the stored Subsonic app password for the current user.
             */
            delete("/subsonic/password") {
                val principal = call.currentUser()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.clearSubsonicPassword(principal, call.toRequestContext(clientIpResolver)),
                )
            }

            /**
             * Lists OpenSubsonic API keys owned by the current user.
             */
            get("/api-keys") {
                val principal = call.currentUser()
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.listApiKeys(principal),
                )
            }

            /**
             * Creates a new OpenSubsonic API key. The raw key is returned only once.
             */
            post("/api-keys") {
                val principal = call.currentUser()
                val request = call.receive<CreateApiKeyRequest>()
                call.respond(
                    status = HttpStatusCode.Created,
                    message = authService.createApiKey(principal, request, call.toRequestContext(clientIpResolver)),
                )
            }

            /**
             * Revokes an OpenSubsonic API key owned by the current user.
             */
            delete("/api-keys/{id}") {
                val principal = call.currentUser()
                val keyId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                    ?: throw ValidationException("API key id is required")
                call.respond(
                    status = HttpStatusCode.OK,
                    message = authService.revokeApiKey(principal, keyId, call.toRequestContext(clientIpResolver)),
                )
            }
        }
    }

    route("/api/v1/admin") {
        requireRoles(UserRole.ADMIN) {
            guardPermissions(Permission.USERS_MANAGE) {
                /**
                 * Lists all registered user accounts.
                 */
                get("/users") {
                    call.respond(
                        status = HttpStatusCode.OK,
                        message = authService.listUsers(),
                    )
                }

                /**
                 * Creates a new user account as an administrator.
                 */
                post("/users") {
                    val principal = call.currentUser()
                    val request = call.receive<AdminCreateUserRequest>()
                    call.respond(
                        status = HttpStatusCode.Created,
                        message = authService.createUserByAdmin(principal, request, call.toRequestContext(clientIpResolver)),
                    )
                }

                /**
                 * Updates user profile, role, or active status (protects the last active ADMIN).
                 */
                patch("/users/{id}") {
                    val principal = call.currentUser()
                    val userId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                        ?: throw ValidationException("User id is required")
                    val request = call.receive<AdminUpdateUserRequest>()
                    call.respond(
                        status = HttpStatusCode.OK,
                        message = authService.updateUserByAdmin(principal, userId, request, call.toRequestContext(clientIpResolver)),
                    )
                }

                /**
                 * Resets a user's password and revokes all of their active sessions.
                 */
                post("/users/{id}/reset-password") {
                    val principal = call.currentUser()
                    val userId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                        ?: throw ValidationException("User id is required")
                    val request = call.receive<AdminResetPasswordRequest>()
                    call.respond(
                        status = HttpStatusCode.OK,
                        message = authService.resetUserPasswordByAdmin(
                            principal,
                            userId,
                            request,
                            call.toRequestContext(clientIpResolver),
                        ),
                    )
                }

                /**
                 * Deletes a user account and associated sessions/API keys (forbids deleting self or last ADMIN).
                 */
                delete("/users/{id}") {
                    val principal = call.currentUser()
                    val userId = call.parameters["id"]?.takeIf { it.isNotBlank() }
                        ?: throw ValidationException("User id is required")
                    call.respond(
                        status = HttpStatusCode.OK,
                        message = authService.deleteUserByAdmin(principal, userId, call.toRequestContext(clientIpResolver)),
                    )
                }

                /**
                 * Lists recent authentication and user management audit logs.
                 */
                get("/audit-logs") {
                    val limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 100
                    val includeTokenRefresh =
                        call.request.queryParameters["includeTokenRefresh"]?.toBooleanStrictOrNull() ?: true
                    call.respond(
                        status = HttpStatusCode.OK,
                        message = authService.listAuditLogs(limit, includeTokenRefresh),
                    )
                }
            }
        }
    }
}

private fun ApplicationCall.toRequestContext(clientIpResolver: ClientIpResolver): RequestContext {
    val ip = clientIpResolver.resolve(this)
    val ua = request.headers[HttpHeaders.UserAgent]?.take(255)
    return RequestContext(ipAddress = ip, userAgent = ua)
}
