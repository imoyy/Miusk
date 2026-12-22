package com.youmy.auth

import com.youmy.common.ForbiddenException
import com.youmy.common.UnauthorizedException
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.createRouteScopedPlugin
import io.ktor.server.application.install
import io.ktor.server.auth.AuthenticationChecked
import io.ktor.server.auth.authenticate
import io.ktor.server.auth.principal
import io.ktor.server.routing.Route
import io.ktor.server.routing.RouteSelector
import io.ktor.server.routing.RouteSelectorEvaluation
import io.ktor.server.routing.RoutingResolveContext

const val JWT_AUTH_NAME = "auth-jwt"

class RouteGuardConfig {
    var allowedRoles: Set<UserRole> = emptySet()
    var requiredPermissions: Set<Permission> = emptySet()
}

val MiuskRouteGuard = createRouteScopedPlugin(
    name = "MiuskRouteGuard",
    createConfiguration = ::RouteGuardConfig,
) {
    val allowedRoles = pluginConfig.allowedRoles
    val requiredPermissions = pluginConfig.requiredPermissions

    on(AuthenticationChecked) { call ->
        if (call.response.isCommitted) return@on

        val principal = call.principal<UserPrincipal>()
            ?: throw UnauthorizedException("Authentication required")

        if (allowedRoles.isNotEmpty() && principal.role !in allowedRoles) {
            throw ForbiddenException("Insufficient role permissions")
        }

        if (requiredPermissions.isNotEmpty() && !principal.permissions.containsAll(requiredPermissions)) {
            throw ForbiddenException("Missing required permissions")
        }
    }
}

private class GuardRouteSelector(private val description: String) : RouteSelector() {
    override suspend fun evaluate(context: RoutingResolveContext, segmentIndex: Int): RouteSelectorEvaluation =
        RouteSelectorEvaluation.Transparent

    override fun toString(): String = "($description)"
}

fun Route.requireAuth(build: Route.() -> Unit): Route =
    authenticate(JWT_AUTH_NAME, build = build)

fun Route.guardRoles(vararg roles: UserRole, build: Route.() -> Unit): Route {
    val guardRoute = createChild(GuardRouteSelector("roles:${roles.joinToString(",") { it.name }}"))
    guardRoute.install(MiuskRouteGuard) {
        allowedRoles = roles.toSet()
    }
    guardRoute.build()
    return guardRoute
}

fun Route.guardPermissions(vararg permissions: Permission, build: Route.() -> Unit): Route {
    val guardRoute = createChild(GuardRouteSelector("permissions:${permissions.joinToString(",") { it.name }}"))
    guardRoute.install(MiuskRouteGuard) {
        requiredPermissions = permissions.toSet()
    }
    guardRoute.build()
    return guardRoute
}

fun Route.requireRoles(vararg roles: UserRole, build: Route.() -> Unit): Route =
    requireAuth {
        guardRoles(*roles, build = build)
    }

fun Route.requirePermissions(vararg permissions: Permission, build: Route.() -> Unit): Route =
    requireAuth {
        guardPermissions(*permissions, build = build)
    }

fun ApplicationCall.currentUser(): UserPrincipal =
    principal<UserPrincipal>() ?: throw UnauthorizedException("Authentication required")
