package com.youmy

import com.youmy.common.ApiErrorResponse
import com.youmy.common.HealthResponse
import io.ktor.client.call.body
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.config.ApplicationConfig
import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.config.mergeWith
import io.ktor.server.testing.testApplication
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class ServerTest {

    @Test
    fun `root endpoint returns OK with default headers and request id`() = testApplication {
        configure()
        val response = client.get("/")

        assertEquals(HttpStatusCode.OK, response.status)
        assertEquals("nosniff", response.headers["X-Content-Type-Options"])
        assertNotNull(response.headers[HttpHeaders.XRequestId])
        assertFalse(response.headers[HttpHeaders.XRequestId].isNullOrBlank())
    }

    @Test
    fun `root endpoint echoes custom X-Request-Id header`() = testApplication {
        configure()
        val customId = "custom-trace-001"
        val response = client.get("/") {
            header(HttpHeaders.XRequestId, customId)
        }

        assertEquals(HttpStatusCode.OK, response.status)
        assertEquals(customId, response.headers[HttpHeaders.XRequestId])
    }

    @Test
    fun `health endpoint returns UP JSON response`() = testApplication {
        configure()
        val jsonClient = createClient {
            install(ContentNegotiation) {
                json()
            }
        }

        val response = jsonClient.get("/health")
        assertEquals(HttpStatusCode.OK, response.status)

        val body = response.body<HealthResponse>()
        assertEquals("UP", body.status)
        assertEquals("miusk", body.service)
    }

    @Test
    fun `non-existent endpoint returns structured 404 JSON error`() = testApplication {
        configure()
        val jsonClient = createClient {
            install(ContentNegotiation) {
                json()
            }
        }

        val response = jsonClient.get("/non-existent")
        assertEquals(HttpStatusCode.NotFound, response.status)

        val body = response.body<ApiErrorResponse>()
        assertEquals("NOT_FOUND", body.code)
        assertNotNull(body.requestId)
    }

    @Test
    fun `openapi and swagger endpoints are enabled by default`() = testApplication {
        configure()

        val openApiResponse = client.get("/openapi")
        assertEquals(HttpStatusCode.OK, openApiResponse.status)
        assertTrue(openApiResponse.contentType()?.match(ContentType.Application.Json) == true)
        val openApiBody = openApiResponse.bodyAsText()
        assertTrue(openApiBody.contains("\"Miusk API\""))
        assertTrue(openApiBody.contains("\"/health\""))

        assertEquals(HttpStatusCode.OK, client.get("/swagger").status)
    }

    @Test
    fun `openapi and swagger endpoints return 404 when disabled`() = testApplication {
        environment {
            config = ApplicationConfig("application.yaml").mergeWith(
                MapApplicationConfig("miusk.openApi.enabled" to "false")
            )
        }

        assertEquals(HttpStatusCode.NotFound, client.get("/openapi").status)
        assertEquals(HttpStatusCode.NotFound, client.get("/swagger").status)
    }
}
