package com.youmy

import com.youmy.auth.AdminCreateUserRequest
import com.youmy.auth.AdminResetPasswordRequest
import com.youmy.auth.AdminUpdateUserRequest
import com.youmy.auth.ApiKeyListResponse
import com.youmy.auth.AuditLogListResponse
import com.youmy.auth.AuthResponse
import com.youmy.auth.ChangePasswordRequest
import com.youmy.auth.CreateApiKeyRequest
import com.youmy.auth.CreatedApiKeyResponse
import com.youmy.auth.LoginRequest
import com.youmy.auth.RefreshTokenRequest
import com.youmy.auth.RegisterRequest
import com.youmy.auth.RevokeSessionsResponse
import com.youmy.auth.SessionListResponse
import com.youmy.auth.SetSubsonicPasswordRequest
import com.youmy.auth.SubsonicCredentialStatusResponse
import com.youmy.auth.SubsonicPasswordResponse
import com.youmy.auth.TokenCrypto
import com.youmy.auth.UpdateProfileRequest
import com.youmy.auth.UserListResponse
import com.youmy.auth.UserProfileResponse
import com.youmy.auth.UserRole
import com.youmy.common.ApiErrorResponse
import com.youmy.common.ClientIpResolver
import io.ktor.client.call.body
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import java.sql.DriverManager
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class AuthLifecycleAndSubsonicTest {

    @Test
    fun `admin user CRUD enforces last-admin protection and forbids self deletion`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()

                val adminAuth = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "root", password = "RootPassword123"))
                }.body<AuthResponse>()

                // Last active admin cannot be demoted, disabled, or deleted
                val demoteLast = client.patch("/api/v1/admin/users/${adminAuth.user.id}") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(AdminUpdateUserRequest(role = UserRole.USER))
                }
                assertEquals(HttpStatusCode.Conflict, demoteLast.status)
                assertEquals("LAST_ADMIN_PROTECTED", demoteLast.body<ApiErrorResponse>().code)

                val disableLast = client.patch("/api/v1/admin/users/${adminAuth.user.id}") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(AdminUpdateUserRequest(isActive = false))
                }
                assertEquals(HttpStatusCode.Conflict, disableLast.status)
                assertEquals("LAST_ADMIN_PROTECTED", disableLast.body<ApiErrorResponse>().code)

                val deleteSelf = client.delete("/api/v1/admin/users/${adminAuth.user.id}") {
                    bearerAuth(adminAuth.accessToken)
                }
                assertEquals(HttpStatusCode.Conflict, deleteSelf.status)
                assertEquals("CANNOT_DELETE_SELF", deleteSelf.body<ApiErrorResponse>().code)

                // Admin creates user even when registration is closed by policy
                val createdRes = client.post("/api/v1/admin/users") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(
                        AdminCreateUserRequest(
                            username = "family01",
                            password = "FamilyPassword123",
                            displayName = "Family Member",
                            email = "family01@example.com",
                            role = UserRole.USER,
                            isActive = true,
                        ),
                    )
                }
                assertEquals(HttpStatusCode.Created, createdRes.status)
                val createdUser = createdRes.body<UserProfileResponse>()
                assertEquals(UserRole.USER, createdUser.role)

                val familyAuth = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "family01", password = "FamilyPassword123"))
                }.body<AuthResponse>()

                // Admin resets password -> old session token is immediately invalidated
                val resetRes = client.post("/api/v1/admin/users/${createdUser.id}/reset-password") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(AdminResetPasswordRequest(newPassword = "NewFamilyPassword123"))
                }
                assertEquals(HttpStatusCode.OK, resetRes.status)
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(familyAuth.accessToken) }.status,
                )

                val familyReLogin = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "family01", password = "NewFamilyPassword123"))
                }.body<AuthResponse>()

                // Admin disables user -> existing JWT immediately invalidated and login blocked
                val disableRes = client.patch("/api/v1/admin/users/${createdUser.id}") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(AdminUpdateUserRequest(isActive = false))
                }
                assertEquals(HttpStatusCode.OK, disableRes.status)
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(familyReLogin.accessToken) }.status,
                )
                assertEquals(
                    HttpStatusCode.Forbidden,
                    client.post("/api/v1/auth/login") {
                        contentType(ContentType.Application.Json)
                        setBody(LoginRequest(username = "family01", password = "NewFamilyPassword123"))
                    }.status,
                )

                // Delete user
                val deleteRes = client.delete("/api/v1/admin/users/${createdUser.id}") {
                    bearerAuth(adminAuth.accessToken)
                }
                assertEquals(HttpStatusCode.OK, deleteRes.status)
                val remaining = client.get("/api/v1/admin/users") {
                    bearerAuth(adminAuth.accessToken)
                }.body<UserListResponse>().users
                assertEquals(1, remaining.size)
            }
        }

    @Test
    fun `profile update, password change, refresh rotation, logout, and sessions work end to end`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()

                val auth1 = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "alice", password = "AlicePassword123"))
                }.body<AuthResponse>()

                val auth2 = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "alice", password = "AlicePassword123"))
                }.body<AuthResponse>()

                // Update profile
                val updated = client.patch("/api/v1/auth/me") {
                    bearerAuth(auth1.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(UpdateProfileRequest(displayName = "Alice Wang", email = "alice@miusk.local"))
                }.body<UserProfileResponse>()
                assertEquals("Alice Wang", updated.displayName)
                assertEquals("alice@miusk.local", updated.email)

                // Refresh token rotation
                val refreshed = client.post("/api/v1/auth/refresh") {
                    contentType(ContentType.Application.Json)
                    setBody(RefreshTokenRequest(refreshToken = auth1.refreshToken))
                }.body<AuthResponse>()
                assertNotEquals(auth1.refreshToken, refreshed.refreshToken)

                // Active sessions shows 2 devices
                val sessions = client.get("/api/v1/auth/sessions") {
                    bearerAuth(refreshed.accessToken)
                }.body<SessionListResponse>().sessions
                assertEquals(2, sessions.size)
                assertEquals(1, sessions.count { it.isCurrent })

                // Replaying an already-rotated refresh token must fail AND revoke the rotated session
                val replay = client.post("/api/v1/auth/refresh") {
                    contentType(ContentType.Application.Json)
                    setBody(RefreshTokenRequest(refreshToken = auth1.refreshToken))
                }
                assertEquals(HttpStatusCode.Unauthorized, replay.status)
                assertEquals("INVALID_REFRESH_TOKEN", replay.body<ApiErrorResponse>().code)
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(refreshed.accessToken) }.status,
                )

                // Re-authenticate device 1 to continue verifying revoke-others and password change
                val reLoginAfterReplay = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "alice", password = "AlicePassword123"))
                }.body<AuthResponse>()

                // Revoke other sessions kicks auth2 immediately
                val revokeOthers = client.post("/api/v1/auth/sessions/revoke-others") {
                    bearerAuth(reLoginAfterReplay.accessToken)
                }.body<RevokeSessionsResponse>()
                assertEquals(1, revokeOthers.revokedCount)
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(auth2.accessToken) }.status,
                )

                // Change password invalidates previous access token and returns fresh session
                val afterChange = client.post("/api/v1/auth/change-password") {
                    bearerAuth(reLoginAfterReplay.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(
                        ChangePasswordRequest(
                            currentPassword = "AlicePassword123",
                            newPassword = "AliceNewPassword456",
                        ),
                    )
                }.body<AuthResponse>()
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(reLoginAfterReplay.accessToken) }.status,
                )
                assertEquals(
                    HttpStatusCode.OK,
                    client.get("/api/v1/auth/me") { bearerAuth(afterChange.accessToken) }.status,
                )

                // Server-side logout revokes current JWT immediately
                assertEquals(
                    HttpStatusCode.OK,
                    client.post("/api/v1/auth/logout") { bearerAuth(afterChange.accessToken) }.status,
                )
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(afterChange.accessToken) }.status,
                )

                // Audit logs captured events
                val reLogin = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "alice", password = "AliceNewPassword456"))
                }.body<AuthResponse>()
                val logs = client.get("/api/v1/admin/audit-logs?limit=50") {
                    bearerAuth(reLogin.accessToken)
                }.body<AuditLogListResponse>().logs
                assertTrue(logs.any { it.eventType == "REGISTER" })
                assertTrue(logs.any { it.eventType == "PASSWORD_CHANGED" })
                assertTrue(logs.any { it.eventType == "LOGOUT" })
                assertTrue(logs.any { it.eventType == "TOKEN_REFRESHED" })

                val withoutRefresh = client.get("/api/v1/admin/audit-logs?limit=50&includeTokenRefresh=false") {
                    bearerAuth(reLogin.accessToken)
                }.body<AuditLogListResponse>().logs
                assertTrue(withoutRefresh.any { it.eventType == "LOGOUT" })
                assertTrue(withoutRefresh.none { it.eventType == "TOKEN_REFRESHED" })
            }
        }

    @Test
    fun `public auth routes enforce rate limit when enabled`() = withTempDataDir { dataDir ->
        testMiuskApplication(
            dataDir = dataDir,
            overrides = mapOf(
                "miusk.auth.rateLimitEnabled" to "true",
                "miusk.auth.rateLimitMaxRequests" to "3",
                "miusk.auth.rateLimitWindowSeconds" to "60",
            ),
        ) {
            val client = jsonClient()
            repeat(3) {
                val res = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "nobody", password = "WrongPassword123"))
                }
                assertEquals(HttpStatusCode.Unauthorized, res.status)
            }
            val limited = client.post("/api/v1/auth/login") {
                contentType(ContentType.Application.Json)
                setBody(LoginRequest(username = "nobody", password = "WrongPassword123"))
            }
            assertEquals(HttpStatusCode.TooManyRequests, limited.status)
            assertEquals("RATE_LIMITED", limited.body<ApiErrorResponse>().code)
        }
    }

    @Test
    fun `subsonic dual-track auth supports apiKey, token+salt, and isolated app password`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()

                val adminAuth = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "listener", password = "PrimaryPassword123"))
                }.body<AuthResponse>()

                // Primary login password must NOT work as Subsonic password
                val primaryFail = client.get("/rest/ping?u=listener&p=PrimaryPassword123&v=1.16.1&c=test&f=json")
                assertEquals(HttpStatusCode.OK, primaryFail.status)
                assertTrue(primaryFail.bodyAsText().contains("\"status\":\"failed\""))

                // Set isolated Subsonic password (auto-generated)
                val generated = client.post("/api/v1/auth/subsonic/password") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(SetSubsonicPasswordRequest())
                }.body<SubsonicPasswordResponse>()
                assertTrue(generated.subsonicPassword.length >= 16)

                // Token + salt auth (XML and JSON)
                val salt = "somesalt"
                val token = TokenCrypto.md5Hex(generated.subsonicPassword + salt)
                val pingXml = client.get("/rest/ping?u=listener&t=$token&s=$salt&v=1.16.1&c=test")
                assertEquals(HttpStatusCode.OK, pingXml.status)
                assertTrue(pingXml.bodyAsText().contains("status=\"ok\""))

                val pingJson = client.get("/rest/ping.view?u=listener&t=$token&s=$salt&v=1.16.1&c=test&f=json")
                assertEquals(HttpStatusCode.OK, pingJson.status)
                assertTrue(pingJson.bodyAsText().contains("\"status\":\"ok\""))

                // Hex-encoded password auth (enc:<hex>)
                val hexPwd = generated.subsonicPassword.toByteArray(Charsets.UTF_8)
                    .joinToString("") { "%02x".format(it) }
                val encRes = client.get("/rest/ping?u=listener&p=enc:$hexPwd&v=1.16.1&c=test&f=json")
                assertTrue(encRes.bodyAsText().contains("\"status\":\"ok\""))

                // Create OpenSubsonic API Key
                val createdKey = client.post("/api/v1/auth/api-keys") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(CreateApiKeyRequest(name = "Symfonium"))
                }.body<CreatedApiKeyResponse>()
                assertTrue(createdKey.rawKey.startsWith("msk_"))

                val extRes = client.get("/rest/getOpenSubsonicExtensions?apiKey=${createdKey.rawKey}&f=json")
                assertEquals(HttpStatusCode.OK, extRes.status)
                assertTrue(extRes.bodyAsText().contains("\"apiKeyAuthentication\""))

                // Isolation: Subsonic API key MUST NOT work on REST JWT routes
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(createdKey.rawKey) }.status,
                )
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/admin/users") { bearerAuth(createdKey.rawKey) }.status,
                )

                val status = client.get("/api/v1/auth/subsonic/status") {
                    bearerAuth(adminAuth.accessToken)
                }.body<SubsonicCredentialStatusResponse>()
                assertTrue(status.hasSubsonicPassword)
                assertEquals(1, status.activeApiKeyCount)

                // Revoke API key -> immediately stops working
                assertEquals(
                    HttpStatusCode.OK,
                    client.delete("/api/v1/auth/api-keys/${createdKey.apiKey.id}") {
                        bearerAuth(adminAuth.accessToken)
                    }.status,
                )
                val revokedPing = client.get("/rest/ping?apiKey=${createdKey.rawKey}&f=json")
                assertTrue(revokedPing.bodyAsText().contains("\"status\":\"failed\""))
                assertTrue(revokedPing.bodyAsText().contains("\"code\":44"))

                val keyList = client.get("/api/v1/auth/api-keys") {
                    bearerAuth(adminAuth.accessToken)
                }.body<ApiKeyListResponse>().apiKeys
                assertNotNull(keyList.first().revokedAt)
            }
        }

    @Test
    fun `legacy users table automatically migrates missing columns on startup`() =
        withTempDataDir { dataDir ->
            val dbPath = dataDir.resolve("miusk.db")
            DriverManager.getConnection("jdbc:sqlite:${dbPath.toAbsolutePath()}").use { conn ->
                conn.createStatement().use { stmt ->
                    stmt.executeUpdate(
                        """
                        CREATE TABLE users (
                            id VARCHAR(36) PRIMARY KEY,
                            username VARCHAR(64) NOT NULL,
                            username_normalized VARCHAR(64) NOT NULL UNIQUE,
                            display_name VARCHAR(128) NOT NULL,
                            email VARCHAR(255) UNIQUE,
                            password_hash VARCHAR(255) NOT NULL,
                            role VARCHAR(32) NOT NULL,
                            is_active BOOLEAN NOT NULL DEFAULT 1,
                            created_at BIGINT NOT NULL,
                            updated_at BIGINT NOT NULL
                        )
                        """.trimIndent(),
                    )
                }
            }

            testMiuskApplication(dataDir) {
                val client = jsonClient()
                val res = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "migratedAdmin", password = "MigratedPassword123"))
                }
                assertEquals(HttpStatusCode.Created, res.status)
                val auth = res.body<AuthResponse>()
                assertEquals(UserRole.ADMIN, auth.user.role)
                assertFalse(auth.user.hasSubsonicPassword)
            }
        }

    @Test
    fun `concurrent refresh token rotation allows only one winner and reuse revokes session`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()
                val adminAuth = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "raceAdmin", password = "StrongPassword123"))
                }.body<AuthResponse>()

                val results = coroutineScope {
                    (1..4).map {
                        async {
                            client.post("/api/v1/auth/refresh") {
                                contentType(ContentType.Application.Json)
                                setBody(RefreshTokenRequest(adminAuth.refreshToken))
                            }
                        }
                    }.awaitAll()
                }
                val winners = results.filter { it.status == HttpStatusCode.OK }
                val losers = results.filter { it.status == HttpStatusCode.Unauthorized }
                assertEquals(1, winners.size)
                assertEquals(3, losers.size)

                val winnerAuth = winners.single().body<AuthResponse>()

                // An explicit replay after rotation must always fail and revoke the session,
                // regardless of whether concurrent losers hit the CAS guard or reuse check.
                val replayRes = client.post("/api/v1/auth/refresh") {
                    contentType(ContentType.Application.Json)
                    setBody(RefreshTokenRequest(adminAuth.refreshToken))
                }
                assertEquals(HttpStatusCode.Unauthorized, replayRes.status)
                assertEquals(
                    HttpStatusCode.Unauthorized,
                    client.get("/api/v1/auth/me") { bearerAuth(winnerAuth.accessToken) }.status,
                )

                val freshLogin = client.post("/api/v1/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "raceAdmin", password = "StrongPassword123"))
                }.body<AuthResponse>()
                val logs = client.get("/api/v1/admin/audit-logs?limit=50") {
                    bearerAuth(freshLogin.accessToken)
                }.body<AuditLogListResponse>().logs
                assertTrue(logs.any { it.eventType == "TOKEN_REUSE_DETECTED" && !it.success })
            }
        }

    @Test
    fun `rate limiting ignores spoofed X-Forwarded-For unless proxy is trusted`() =
        withTempDataDir { untrustedDir ->
            testMiuskApplication(
                dataDir = untrustedDir,
                overrides = mapOf(
                    "miusk.auth.rateLimitEnabled" to "true",
                    "miusk.auth.rateLimitMaxRequests" to "2",
                    "miusk.auth.rateLimitWindowSeconds" to "60",
                ),
            ) {
                val client = jsonClient()
                val statuses = (1..3).map { idx ->
                    client.post("/api/v1/auth/login") {
                        header("X-Forwarded-For", "198.51.100.$idx")
                        contentType(ContentType.Application.Json)
                        setBody(LoginRequest(username = "nobody", password = "WrongPassword123"))
                    }.status
                }
                assertEquals(
                    listOf(HttpStatusCode.Unauthorized, HttpStatusCode.Unauthorized, HttpStatusCode.TooManyRequests),
                    statuses,
                )
            }
        }

    @Test
    fun `rate limiting uses rightmost untrusted X-Forwarded-For hop when proxy is trusted`() =
        withTempDataDir { trustedDir ->
            testMiuskApplication(
                dataDir = trustedDir,
                overrides = mapOf(
                    "miusk.auth.rateLimitEnabled" to "true",
                    "miusk.auth.rateLimitMaxRequests" to "2",
                    "miusk.auth.rateLimitWindowSeconds" to "60",
                    "miusk.http.trustedProxies" to "localhost,127.0.0.1,::1,10.0.0.0/8",
                ),
            ) {
                val client = jsonClient()
                // Same untrusted right-most client (203.0.113.10) with spoofed leftmost IPs shares one bucket.
                val statuses = (1..3).map { idx ->
                    client.post("/api/v1/auth/login") {
                        header("X-Forwarded-For", "198.51.100.$idx, 203.0.113.10, 10.0.0.5")
                        contentType(ContentType.Application.Json)
                        setBody(LoginRequest(username = "nobody", password = "WrongPassword123"))
                    }.status
                }
                assertEquals(
                    listOf(HttpStatusCode.Unauthorized, HttpStatusCode.Unauthorized, HttpStatusCode.TooManyRequests),
                    statuses,
                )

                // A distinct real client IP gets its own independent bucket.
                val otherClientStatus = client.post("/api/v1/auth/login") {
                    header("X-Forwarded-For", "203.0.113.20, 10.0.0.5")
                    contentType(ContentType.Application.Json)
                    setBody(LoginRequest(username = "nobody", password = "WrongPassword123"))
                }.status
                assertEquals(HttpStatusCode.Unauthorized, otherClientStatus)
            }
        }

    @Test
    fun `client ip resolver parses ipv4 ipv6 cidr in memory and rejects malformed literals`() {
        val resolver = ClientIpResolver(listOf("::1", "10.0.0.0/8", "fd00::/8"))
        assertTrue(resolver.isTrusted("localhost"))
        assertTrue(resolver.isTrusted("::1"))
        assertTrue(resolver.isTrusted("[::1]"))
        assertTrue(resolver.isTrusted("10.20.30.40"))
        assertTrue(resolver.isTrusted("::ffff:10.20.30.40"))
        assertTrue(resolver.isTrusted("fd12:3456::1"))
        assertFalse(resolver.isTrusted("192.168.1.1"))
        assertFalse(resolver.isTrusted("dead:beef:cafe"))
        assertFalse(resolver.isTrusted("999.999.999.999"))
        assertFalse(resolver.isTrusted("1.2.3.04"))
        assertNull(resolver.parseLiteralAddress("dead:beef:cafe"))
        assertNull(resolver.parseLiteralAddress("example.com"))
    }

    @Test
    fun `subsonic POST form parameters honor f=json`() =
        withTempDataDir { dataDir ->
            testMiuskApplication(dataDir) {
                val client = jsonClient()
                val adminAuth = client.post("/api/v1/auth/register") {
                    contentType(ContentType.Application.Json)
                    setBody(RegisterRequest(username = "subAdmin", password = "StrongPassword123"))
                }.body<AuthResponse>()

                val createdKey = client.post("/api/v1/auth/api-keys") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(CreateApiKeyRequest(name = "FormClient"))
                }.body<CreatedApiKeyResponse>()

                val formRes = client.post("/rest/ping") {
                    contentType(ContentType.Application.FormUrlEncoded)
                    setBody("apiKey=${createdKey.rawKey}&f=json")
                }
                assertEquals(HttpStatusCode.OK, formRes.status)
                assertTrue(formRes.bodyAsText().contains("\"status\":\"ok\""))
            }
        }

    @Test
    fun `corrupted subsonic key file fails closed instead of overwriting`() =
        withTempDataDir { dataDir ->
            val keyFile = dataDir.resolve(".subsonic-key")
            java.nio.file.Files.writeString(keyFile, "not-a-valid-32-byte-key")
            val ex = kotlin.test.assertFailsWith<IllegalStateException> {
                testMiuskApplication(dataDir) {
                    jsonClient().get("/health")
                }
            }
            assertTrue(ex.message?.contains("invalid or corrupted") == true)
            assertEquals("not-a-valid-32-byte-key", java.nio.file.Files.readString(keyFile))
        }
}
