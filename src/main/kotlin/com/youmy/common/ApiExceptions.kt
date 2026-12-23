package com.youmy.common

import io.ktor.http.HttpStatusCode

open class ApiException(
    val status: HttpStatusCode,
    val code: String,
    override val message: String,
) : RuntimeException(message)

class ValidationException(
    message: String,
    code: String = "VALIDATION_ERROR",
) : ApiException(HttpStatusCode.BadRequest, code, message)

class UnauthorizedException(
    message: String = "Authentication required",
    code: String = "UNAUTHORIZED",
) : ApiException(HttpStatusCode.Unauthorized, code, message)

class ForbiddenException(
    message: String = "Insufficient permissions",
    code: String = "FORBIDDEN",
) : ApiException(HttpStatusCode.Forbidden, code, message)

class ConflictException(
    message: String,
    code: String = "CONFLICT",
) : ApiException(HttpStatusCode.Conflict, code, message)

class NotFoundApiException(
    message: String,
    code: String = "NOT_FOUND",
) : ApiException(HttpStatusCode.NotFound, code, message)
