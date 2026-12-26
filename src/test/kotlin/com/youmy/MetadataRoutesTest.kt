package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.RegisterRequest
import com.youmy.config.AppConfig
import com.youmy.db.DatabaseFactory
import com.youmy.library.AlbumDetailResponse
import com.youmy.library.AllLibraryTables
import com.youmy.library.GenreListResponse
import com.youmy.library.MetadataSource
import com.youmy.library.ScanType
import com.youmy.library.SearchResponse
import com.youmy.library.TrackDetailResponse
import com.youmy.library.TrackPageResponse
import com.youmy.library.TriggerScanRequest
import com.youmy.library.WritebackStatus
import com.youmy.library.metadata.MetadataService
import com.youmy.library.metadata.ScrapingMode
import com.youmy.library.metadata.ScrapingPolicy
import com.youmy.library.metadata.TrackMetadata
import io.ktor.client.call.body
import io.ktor.client.request.header
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.config.MapApplicationConfig
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.*

class MetadataRoutesTest {
    private suspend fun LibraryFixture.edit(path: String, json: String, bearer: String = token) =
        client.patch("/api/v1/$path") {
            header(HttpHeaders.Authorization, "Bearer $bearer")
            contentType(ContentType.Application.Json)
            setBody(json)
        }

    @Test
    fun `metadata edits protect fields through rescans and moves and restore latest tags`() = withLibrary {
        scan()
        val track = get<TrackPageResponse>("tracks").items.single()
        val path = "tracks/" + track.id + "/metadata"
        val original = get<TrackMetadata>(path)
        val bytes = Files.readAllBytes(music.resolve("one.wav"))
        val patch = """{"revision":0,"changes":{"title":"Updated","genres":["Jazz","jazz"],"discTotal":3,
            "custom.MOOD":["Relaxed","Quiet"]},"lock":["year"],"clear":["comment"]}"""
        val response = edit(path, patch)
        assertEquals(HttpStatusCode.OK, response.status)
        val saved = response.body<TrackMetadata>()
        assertTrue("custom.MOOD" in saved.lockedFields && "comment" in saved.lockedFields)
        assertEquals(original.values["title"], saved.fileValues["title"])
        assertEquals(HttpStatusCode.Conflict, edit(path, patch).status)
        assertTrue(bytes.contentEquals(Files.readAllBytes(music.resolve("one.wav"))))
        assertEquals(track.id, get<SearchResponse>("search?q=Updated").tracks.single().id)
        assertTrue(get<SearchResponse>("search?q=First").tracks.isEmpty())
        val album = get<AlbumDetailResponse>("albums/" + track.albumId)
        assertEquals(3, album.album.discTotal)
        assertEquals("Jazz", album.genres.single().name)
        assertEquals(1, album.genres.single().albumCount)
        Files.write(music.resolve("one.wav"), buildTestWav("External title", "Artist One", "Album One", "2024", "Rock"))
        scan(TriggerScanRequest(ScanType.FULL))
        Files.move(music.resolve("one.wav"), music.resolve("renamed.wav"))
        assertEquals(1, scan().updatedCount)
        val after = get<TrackMetadata>(path)
        assertEquals(JsonPrimitive("Updated"), after.values["title"])
        assertEquals(JsonPrimitive("External title"), after.fileValues["title"])
        assertEquals(JsonPrimitive(2020), after.values["year"])
        assertEquals(JsonPrimitive("2020"), after.values["releaseDate"])
        assertEquals(JsonPrimitive("2024"), after.fileValues["releaseDate"])
        assertEquals(JsonPrimitive(2024), after.fileValues["year"])
        assertEquals(saved.values["custom.MOOD"], after.values["custom.MOOD"])
        assertEquals("Jazz", get<GenreListResponse>("genres").genres.single().name)
        val unlocked = edit(path, """{"revision":${after.revision},"unlock":["title"]}""").body<TrackMetadata>()
        assertEquals(after.values["title"], unlocked.values["title"])
        assertEquals(after.fileValues["year"], unlocked.fileValues["year"])
        val restored = edit(path, """{"revision":${unlocked.revision},"restore":["title","year","genres","custom.MOOD"]}""")
            .body<TrackMetadata>()
        assertEquals(JsonPrimitive("External title"), restored.values["title"])
        assertEquals(JsonPrimitive("External title"), restored.values["sortTitle"])
        assertEquals(JsonPrimitive(2024), restored.values["year"])
        assertTrue("custom.MOOD" !in restored.values)
        assertEquals("Rock", get<GenreListResponse>("genres").genres.single().name)
    }

    @Test
    fun `metadata validates patch operations protects writes and rolls back on index failure`() = withLibrary {
        scan()
        val path = "tracks/" + get<TrackPageResponse>("tracks").items.single().id + "/metadata"
        val user = client.post("/api/v1/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("listener", "StrongPass123!"))
        }.body<AuthResponse>()
        val patch = """{"revision":0,"changes":{"title":"Forbidden"}}"""
        assertEquals(HttpStatusCode.Forbidden, edit(path, patch, user.accessToken).status)
        val policy = client.put("/api/v1/libraries/settings/scraping-policy") {
            header(HttpHeaders.Authorization, "Bearer ${user.accessToken}")
            contentType(ContentType.Application.Json)
            setBody(ScrapingPolicy(ScrapingMode.PREFER_ONLINE))
        }
        assertEquals(HttpStatusCode.Forbidden, policy.status)
        for (body in listOf(
            """"lock":["title"],"unlock":["title"]""", """"changes":{"fileSize":1}""",
            """"clear":["title"]""", """"changes":{"releaseDate":"2023-02-29"}""",
            """"changes":{"discNumber":4,"discTotal":2}""", """"changes":{"custom.NAME":"bad"}""",
            """"clear":["bpm"],"typo":true""",
        )) assertEquals(HttpStatusCode.BadRequest, edit(path, """{"revision":0,$body}""").status, body)
        val before = get<TrackMetadata>(path)
        execute("DROP TABLE library_search_fts")
        assertEquals(HttpStatusCode.InternalServerError, edit(path, patch).status)
        assertEquals(before, get<TrackMetadata>(path))
    }

    @Test
    fun `global scraping policy supports field overrides but cannot bypass locks`() = withLibrary {
        scan()
        val path = "libraries/settings/scraping-policy"
        assertEquals(ScrapingMode.DISABLED, get<ScrapingPolicy>(path).mode)
        val policy = ScrapingPolicy(ScrapingMode.PREFER_ONLINE, mapOf(
            "custom.MOOD" to ScrapingMode.DISABLED, "year" to ScrapingMode.FILL_MISSING,
        ))
        assertEquals(HttpStatusCode.OK, client.put("/api/v1/$path") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(policy)
        }.status)
        assertEquals(policy, get<ScrapingPolicy>(path))
        val track = "tracks/" + get<TrackPageResponse>("tracks").items.single().id + "/metadata"
        val locked = edit(track, """{"revision":0,"lock":["title"]}""").body<TrackMetadata>()
        assertTrue(!policy.allows("title", locked))
        assertTrue(!policy.allows("custom.MOOD", locked))
        assertTrue(!policy.allows("year", locked))
        assertTrue(policy.allows("comment", locked))
    }

    @Test
    fun `scraping candidates honor persisted policy locks and file precedence`() = withLibrary {
        scan()
        val trackId = get<TrackPageResponse>("tracks").items.single().id
        val path = "tracks/$trackId/metadata"
        val cfg = AppConfig.from(MapApplicationConfig("miusk.paths.dataDir" to music.parent.resolve("data").toString()))
        val candidates = buildJsonObject {
            put("title", "Scraped")
            put("bpm", 128)
            put("comment", "Note")
            put("custom.MOOD", JsonArray(listOf(JsonPrimitive("Calm"))))
        }
        val saved = edit(path, """{"revision":0,"clear":["comment"],"lock":["custom.MOOD"]}""").body<TrackMetadata>()
        suspend fun scrape() = DatabaseFactory.init(cfg, *AllLibraryTables).use { db ->
            MetadataService(db).applyScrape(trackId, candidates)
        }
        suspend fun policy(mode: ScrapingMode) {
            val response = client.put("/api/v1/libraries/settings/scraping-policy") {
                header(HttpHeaders.Authorization, "Bearer $token")
                contentType(ContentType.Application.Json)
                setBody(ScrapingPolicy(mode, mapOf("sortTitle" to ScrapingMode.DISABLED)))
            }
            assertEquals(HttpStatusCode.OK, response.status)
        }
        assertEquals(saved, scrape())
        policy(ScrapingMode.FILL_MISSING)
        val filled = scrape()
        assertEquals(saved.values["title"], filled.values["title"])
        assertEquals(JsonPrimitive(128), filled.values["bpm"])
        assertEquals(MetadataSource.PLUGIN_SCRAPE, filled.sources["bpm"])
        policy(ScrapingMode.PREFER_ONLINE)
        val online = scrape()
        assertEquals(JsonPrimitive("Scraped"), online.values["title"])
        assertEquals(saved.values["sortTitle"], online.values["sortTitle"])
        assertEquals(JsonNull, online.values["comment"])
        assertTrue("custom.MOOD" !in online.values)
        scan(TriggerScanRequest(ScanType.FULL))
        assertEquals(online.values, get<TrackMetadata>(path).values)
        policy(ScrapingMode.PREFER_FILE)
        scan(TriggerScanRequest(ScanType.FULL))
        val local = get<TrackMetadata>(path)
        assertEquals(saved.values["title"], local.values["title"])
        assertEquals(JsonPrimitive(128), local.values["bpm"])
        assertEquals(saved.lockedFields, local.lockedFields)
    }

    @Test
    fun `readonly metadata supports repeated edits derived values and concurrent writers`() = withLibrary {
        execute("UPDATE music_libraries SET is_readonly=1")
        scan()
        val trackId = get<TrackPageResponse>("tracks").items.single().id
        val path = "tracks/$trackId/metadata"
        val responses = coroutineScope {
            listOf("Alpha", "Beta").map { title ->
                async { edit(path, """{"revision":0,"changes":{"title":"$title"}}""").status }
            }.map { it.await() }
        }
        assertEquals(setOf(HttpStatusCode.OK, HttpStatusCode.Conflict), responses.toSet())
        val edited = edit(path, """{"revision":1,"changes":{"title":"The Example","year":2022}}""").body<TrackMetadata>()
        assertEquals(JsonPrimitive("Example"), edited.values["sortTitle"])
        assertEquals(JsonPrimitive("2022"), edited.values["releaseDate"])
        val detail = get<TrackDetailResponse>("tracks/$trackId")
        assertEquals(WritebackStatus.READ_ONLY, detail.track.writebackStatus)
        assertEquals(2020, detail.album?.year)
        Files.write(music.resolve("one.wav"), buildTestWav("An external change", "Artist One", "Album One", "2025", "Blues"))
        assertEquals(1, scan().updatedCount)
        val after = get<TrackMetadata>(path)
        assertEquals(JsonPrimitive(2022), after.values["year"])
        assertEquals(JsonPrimitive("2025"), after.fileValues["releaseDate"])
        assertEquals(JsonPrimitive("Example"), after.values["sortTitle"])
        assertEquals(JsonArray(listOf(JsonPrimitive("Blues"))), after.values["genres"])
    }

    @Test
    fun `legacy metadata columns migrate without rescan and locks survive reopening`() = withLibrary {
        scan()
        val track = get<TrackPageResponse>("tracks").items.single()
        val path = "tracks/${track.id}/metadata"
        val cfg = AppConfig.from(MapApplicationConfig("miusk.paths.dataDir" to music.parent.resolve("data").toString()))
        // Recreate the pre-metadata schema with existing artist, album and track rows.
        for (table in listOf("tracks", "artists", "albums")) {
            for (column in listOf("locked_fields", "custom_fields", "metadata_revision")) {
                execute("ALTER TABLE $table DROP COLUMN $column")
            }
        }
        execute("ALTER TABLE tracks DROP COLUMN metadata_overrides")
        DatabaseFactory.init(cfg, *AllLibraryTables).use { db ->
            val migrated = MetadataService(db).get(track.id)
            assertEquals(0L, migrated.revision)
            assertTrue(migrated.lockedFields.isEmpty())
            assertEquals(JsonPrimitive(track.title), migrated.values["title"])
        }
        val saved = edit(path, """{"revision":0,"changes":{"title":"Migrated","custom.情绪":["安静"]}}""")
            .body<TrackMetadata>()
        DatabaseFactory.init(cfg, *AllLibraryTables).use { db ->
            assertEquals(saved, MetadataService(db).get(track.id))
        }
        assertEquals(WritebackStatus.LIBRARY_ONLY, get<TrackDetailResponse>("tracks/${track.id}").track.writebackStatus)
    }
}
