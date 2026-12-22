package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.AuthStatusResponse
import com.youmy.auth.LoginRequest
import com.youmy.auth.Permission
import com.youmy.auth.RegisterRequest
import com.youmy.auth.UserListResponse
import com.youmy.auth.UserProfileResponse
import com.youmy.auth.UserRole
import com.youmy.common.ApiErrorResponse
import io.ktor.client.call.body
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import java.nio.file.Files
import java.sql.DriverManager
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class AuthTest {

    @Test
    fun `first user becomes ADMIN, subsequent user becomes USER when registration is open`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()

                val initialStatus = client.get("/api/v1/auth/status").body<AuthStatusResponse>()
                assertFalse(initialStatus.initialized)
                assertTrue(initialStatus.registrationEnabled)

                val adminRegisterResponse = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(
                        RegisterRequest(
                            username = "admin",
                            password = "StrongPassword123",
                            displayName = "Site Admin",
                            email = "Admin@Example.com",
                        ),
                    )
                }
                assertEquals(HttpStatusCode.Created, adminRegisterResponse.status)
                val adminAuth = adminRegisterResponse.body<AuthResponse>()
                assertEquals("Bearer", adminAuth.tokenType)
                assertEquals(UserRole.ADMIN, adminAuth.user.role)
                assertEquals(Permission.entries.toSet(), adminAuth.user.permissions)
                assertEquals("admin@example.com", adminAuth.user.email)
                assertTrue(adminAuth.accessToken.isNotBlank())

                val afterInitStatus = client.get("/api/v1/auth/status").body<AuthStatusResponse>()
                assertTrue(afterInitStatus.initialized)
                assertTrue(afterInitStatus.registrationEnabled)

                val userRegisterResponse = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(
                        RegisterRequest(
                            username = "listener01",
                            password = "ListenerPassword123",
                            email = "listener01@example.com",
                        ),
                    )
                }
                assertEquals(HttpStatusCode.Created, userRegisterResponse.status)
                val userAuth = userRegisterResponse.body<AuthResponse>()
                assertEquals(UserRole.USER, userAuth.user.role)
                assertEquals(setOf(Permission.LIBRARY_READ), userAuth.user.permissions)
            }
        }

    @Test
    fun `closed registration allows first ADMIN and blocks subsequent registrations`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(
                dataDir = dataDir,
                overrides = mapOf("miusk.auth.allowRegistration" to "false"),
            ) {
                val client = jsonClient()

                val initialStatus = client.get("/api/v1/auth/status").body<AuthStatusResponse>()
                assertFalse(initialStatus.initialized)
                assertTrue(initialStatus.registrationEnabled)

                val firstResponse = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "rootadmin", password = "RootPassword123"))
                }
                assertEquals(HttpStatusCode.Created, firstResponse.status)
                assertEquals(UserRole.ADMIN, firstResponse.body<AuthResponse>().user.role)

                val afterInitStatus = client.get("/api/v1/auth/status").body<AuthStatusResponse>()
                assertTrue(afterInitStatus.initialized)
                assertFalse(afterInitStatus.registrationEnabled)

                val secondResponse = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "seconduser", password = "SecondPassword123"))
                }
                assertEquals(HttpStatusCode.Forbidden, secondResponse.status)
                assertEquals("REGISTRATION_DISABLED", secondResponse.body<ApiErrorResponse>().code)
            }
        }

    @Test
    fun `registration validates input and rejects duplicate username and email`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()

                val shortPwd = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "alice", password = "short"))
                }
                assertEquals(HttpStatusCode.BadRequest, shortPwd.status)
                assertEquals("VALIDATION_ERROR", shortPwd.body<ApiErrorResponse>().code)

                val badUsername = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "bad user!", password = "ValidPassword123"))
                }
                assertEquals(HttpStatusCode.BadRequest, badUsername.status)
                assertEquals("VALIDATION_ERROR", badUsername.body<ApiErrorResponse>().code)

                val badEmail = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "alice", password = "ValidPassword123", email = "not-an-email"))
                }
                assertEquals(HttpStatusCode.BadRequest, badEmail.status)
                assertEquals("VALIDATION_ERROR", badEmail.body<ApiErrorResponse>().code)

                val first = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(
                        RegisterRequest(
                            username = "Alice",
                            password = "ValidPassword123",
                            email = "alice@example.com",
                        ),
                    )
                }
                assertEquals(HttpStatusCode.Created, first.status)

                val dupUsername = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "alice", password = "AnotherPassword123"))
                }
                assertEquals(HttpStatusCode.Conflict, dupUsername.status)
                assertEquals("USERNAME_TAKEN", dupUsername.body<ApiErrorResponse>().code)

                val dupEmail = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(
                        RegisterRequest(
                            username = "alice2",
                            password = "AnotherPassword123",
                            email = "ALICE@EXAMPLE.COM",
                        ),
                    )
                }
                assertEquals(HttpStatusCode.Conflict, dupEmail.status)
                assertEquals("EMAIL_TAKEN", dupEmail.body<ApiErrorResponse>().code)
            }
        }

    @Test
    fun `login supports username and email and rejects invalid credentials`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()

                client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(
                        RegisterRequest(
                            username = "miuskUser",
                            password = "CorrectPassword123",
                            email = "user@miusk.local",
                        ),
                    )
                }

                val byUsername = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "MIUSKUSER", password = "CorrectPassword123"))
                }
                assertEquals(HttpStatusCode.OK, byUsername.status)
                assertTrue(byUsername.body<AuthResponse>().accessToken.isNotBlank())

                val byEmail = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "USER@miusk.local", password = "CorrectPassword123"))
                }
                assertEquals(HttpStatusCode.OK, byEmail.status)
                assertTrue(byEmail.body<AuthResponse>().accessToken.isNotBlank())

                val wrongPassword = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "miuskUser", password = "WrongPassword123"))
                }
                assertEquals(HttpStatusCode.Unauthorized, wrongPassword.status)
                assertEquals("INVALID_CREDENTIALS", wrongPassword.body<ApiErrorResponse>().code)

                val unknownUser = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "ghost", password = "WrongPassword123"))
                }
                assertEquals(HttpStatusCode.Unauthorized, unknownUser.status)
                assertEquals("INVALID_CREDENTIALS", unknownUser.body<ApiErrorResponse>().code)
            }
        }

    @Test
    fun `route guards enforce authentication and RBAC roles`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()

                val unauthMe = client.get("/api/v1/auth/me")
                assertEquals(HttpStatusCode.Unauthorized, unauthMe.status)
                val unauthMeBody = unauthMe.body<ApiErrorResponse>()
                assertEquals("UNAUTHORIZED", unauthMeBody.code)
                assertNotNull(unauthMeBody.requestId)

                val badTokenMe = client.get("/api/v1/auth/me") {
                    bearerAuth("not-a-valid-jwt")
                }
                assertEquals(HttpStatusCode.Unauthorized, badTokenMe.status)
                assertEquals("UNAUTHORIZED", badTokenMe.body<ApiErrorResponse>().code)

                val unauthAdmin = client.get("/api/v1/admin/users")
                assertEquals(HttpStatusCode.Unauthorized, unauthAdmin.status)
                assertEquals("UNAUTHORIZED", unauthAdmin.body<ApiErrorResponse>().code)

                val adminAuth = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "admin", password = "AdminPassword123"))
                }.body<AuthResponse>()

                val userAuth = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "member", password = "MemberPassword123"))
                }.body<AuthResponse>()

                val userMe = client.get("/api/v1/auth/me") {
                    bearerAuth(userAuth.accessToken)
                }
                assertEquals(HttpStatusCode.OK, userMe.status)
                assertEquals("member", userMe.body<UserProfileResponse>().username)

                val adminMe = client.get("/api/v1/auth/me") {
                    bearerAuth(adminAuth.accessToken)
                }
                assertEquals(HttpStatusCode.OK, adminMe.status)
                assertEquals(UserRole.ADMIN, adminMe.body<UserProfileResponse>().role)

                val forbiddenAdmin = client.get("/api/v1/admin/users") {
                    bearerAuth(userAuth.accessToken)
                }
                assertEquals(HttpStatusCode.Forbidden, forbiddenAdmin.status)
                val forbiddenBody = forbiddenAdmin.body<ApiErrorResponse>()
                assertEquals("FORBIDDEN", forbiddenBody.code)
                assertNotNull(forbiddenBody.requestId)

                val allowedAdmin = client.get("/api/v1/admin/users") {
                    bearerAuth(adminAuth.accessToken)
                }
                assertEquals(HttpStatusCode.OK, allowedAdmin.status)
                val users = allowedAdmin.body<UserListResponse>().users
                assertEquals(2, users.size)
                assertEquals(listOf("admin", "member"), users.map { it.username })
            }
        }

    @Test
    fun `sqlite uses WAL mode and auto-generated jwt secret persists across restarts`() =
        withTempDataDir { dataDir ->
            var issuedToken = ""
            testMiuskApplication(
                dataDir = dataDir,
                overrides = mapOf("miusk.auth.jwtSecret" to ""),
            ) {
                val client = jsonClient()
                val auth = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "persistAdmin", password = "PersistPassword123"))
                }.body<AuthResponse>()
                issuedToken = auth.accessToken
            }

            val dbFile = dataDir.resolve("miusk.db")
            val secretFile = dataDir.resolve(".jwt-secret")
            assertTrue(Files.exists(dbFile), "Expected SQLite DB file at $dbFile")
            assertTrue(Files.exists(secretFile), "Expected persisted JWT secret at $secretFile")

            DriverManager.getConnection("jdbc:sqlite:${dbFile.toAbsolutePath()}").use { conn ->
                conn.createStatement().use { stmt ->
                    stmt.executeQuery("PRAGMA journal_mode;").use { rs ->
                        assertTrue(rs.next())
                        assertEquals("wal", rs.getString(1).lowercase())
                    }
                }
            }

            testMiuskApplication(
                dataDir = dataDir,
                overrides = mapOf("miusk.auth.jwtSecret" to ""),
            ) {
                val client = jsonClient()
                val meResponse = client.get("/api/v1/auth/me") {
                    bearerAuth(issuedToken)
                }
                assertEquals(HttpStatusCode.OK, meResponse.status)
                assertEquals("persistAdmin", meResponse.body<UserProfileResponse>().username)
            }
        }

    @Test
    fun `concurrent initial registrations promote exactly one ADMIN`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()
                val responses = coroutineScope {
                    (1..6).map { index ->
                        async {
                            client.post("/api/v1/auth/register") {
                                contentType(ContentType.Application.Json)
                                setBody(
                                    RegisterRequest(
                                        username = "user$index",
                                        password = "Password$index$index$index!",
                                    ),
                                )
                            }
                        }
                    }.awaitAll()
                }

                assertTrue(responses.all { it.status == HttpStatusCode.Created })
                val roles = responses.map { it.body<AuthResponse>().user.role }
                assertEquals(1, roles.count { it == UserRole.ADMIN })
                assertEquals(5, roles.count { it == UserRole.USER })
            }
        }
}
