package com.youmy.auth

import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route

fun Route.configureAuthRoutes(authService: AuthService) {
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

        /**
         * Registers a new user account. The first registered account is promoted to ADMIN atomically.
         */
        post("/register") {
            val request = call.receive<RegisterRequest>()
            val result = authService.register(request)
            call.respond(
                status = HttpStatusCode.Created,
                message = result,
            )
        }

        /**
         * Authenticates a user by username or email and password, returning a Bearer JWT token.
         */
        post("/login") {
            val request = call.receive<LoginRequest>()
            val result = authService.login(request)
            call.respond(
                status = HttpStatusCode.OK,
                message = result,
            )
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
        }
    }

    route("/api/v1/admin") {
        requireRoles(UserRole.ADMIN) {
            guardPermissions(Permission.USERS_MANAGE) {
                /**
                 * Lists all registered user accounts (requires ADMIN role and USERS_MANAGE permission).
                 */
                get("/users") {
                    call.respond(
                        status = HttpStatusCode.OK,
                        message = authService.listUsers(),
                    )
                }
            }
        }
    }
}
