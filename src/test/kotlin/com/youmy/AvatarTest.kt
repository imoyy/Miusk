package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.RegisterRequest
import com.youmy.auth.UpdateProfileRequest
import com.youmy.auth.UserProfileResponse
import io.ktor.client.call.body
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.util.Base64
import javax.imageio.ImageIO
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AvatarTest {
    @Test
    fun avatarLifecycle() = withTempDataDir { dataDir ->
        testMiuskApplication(dataDir) {
            val client = jsonClient()
            suspend fun register(name: String) = client.post("/api/v1/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest(name, "SamplePass9384!", email = "$name@example.org"))
            }.body<AuthResponse>()

            val admin = register("avatarAdmin")
            val owner = register("avatarOwner")
            val other = register("avatarOther")
            val path = "/api/v1/auth/avatars/${owner.user.id}"
            suspend fun update(request: UpdateProfileRequest) = client.patch("/api/v1/auth/me") {
                bearerAuth(owner.accessToken)
                contentType(ContentType.Application.Json)
                setBody(request)
            }

            val png = ByteArrayOutputStream()
            ImageIO.write(BufferedImage(256, 256, BufferedImage.TYPE_INT_RGB), "png", png)
            val encoded = Base64.getEncoder().encodeToString(png.toByteArray())
            val uploaded = update(UpdateProfileRequest(avatarBase64 = encoded)).body<UserProfileResponse>()
            assertTrue(uploaded.hasAvatar)
            val original = client.get(path) { bearerAuth(owner.accessToken) }
            assertEquals(ContentType.Image.JPEG, original.contentType())
            val jpeg = original.body<ByteArray>()
            assertEquals(256, ImageIO.read(jpeg.inputStream()).width)
            assertEquals(HttpStatusCode.Forbidden, client.get(path) { bearerAuth(other.accessToken) }.status)
            assertEquals(HttpStatusCode.Unauthorized, client.get(path).status)

            for (bad in listOf("%%%", "YWJj", "A".repeat(262145))) {
                assertEquals(HttpStatusCode.BadRequest, update(UpdateProfileRequest(avatarBase64 = bad)).status)
            }
            val renamed = update(UpdateProfileRequest(displayName = "Updated")).body<UserProfileResponse>()
            assertTrue(renamed.hasAvatar)
            assertContentEquals(jpeg, client.get(path) { bearerAuth(admin.accessToken) }.body<ByteArray>())

            val removed = update(UpdateProfileRequest(avatarBase64 = "", email = ""))
                .body<UserProfileResponse>()
            assertFalse(removed.hasAvatar)
            assertEquals(HttpStatusCode.NoContent, client.get(path) { bearerAuth(owner.accessToken) }.status)
        }
    }
}
