package com.youmy

import com.youmy.auth.AuthResponse
import com.youmy.auth.CreateApiKeyRequest
import com.youmy.auth.CreatedApiKeyResponse
import com.youmy.auth.RegisterRequest
import com.youmy.collection.CreatePlaylistRequest
import com.youmy.collection.FavoritesResponse
import com.youmy.collection.PlaylistDetailResponse
import com.youmy.collection.PlaylistListResponse
import com.youmy.collection.ScrobbleRequest
import com.youmy.library.LibraryListResponse
import com.youmy.library.ScanJobDetailResponse
import com.youmy.library.ScanJobResponse
import com.youmy.library.ScanStatus
import com.youmy.library.TrackPageResponse
import com.youmy.library.TriggerScanRequest
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.head
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import kotlinx.coroutines.delay
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.nio.file.Path
import javax.imageio.ImageIO
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class OpenSubsonicFullClientTest {

    @Test
    fun `handshake browse genres random songs and lyrics work end to end`() =
        withTempDataDir { tempDir ->
            val (musicDir, cacheDir) = seedTestLibrary(tempDir)
            testMiuskApplication(
                dataDir = tempDir.resolve("data"),
                overrides = mapOf(
                    "miusk.paths.musicDir" to musicDir.toAbsolutePath().toString(),
                    "miusk.paths.cacheDir" to cacheDir.toAbsolutePath().toString(),
                ),
            ) {
                val client = jsonClient()
                val (adminAuth, adminKey) = registerWithApiKey(client, "admin", "AdminClient")
                val (_, userKey) = registerWithApiKey(client, "member", "MemberClient")
                val libId = scanDefaultLibrary(client, adminAuth.accessToken)

                // Extensions include songLyrics v1
                val extJson = parseSubsonicJson(
                    client.get("/rest/getOpenSubsonicExtensions?apiKey=$adminKey&f=json").bodyAsText(),
                )
                assertTrue(
                    extJson["openSubsonicExtensions"]!!.jsonArray.any {
                        it.jsonObject["name"]!!.jsonPrimitive.content == "songLyrics"
                    },
                )

                // getLicense
                val license = parseSubsonicJson(
                    client.get("/rest/getLicense?apiKey=$adminKey&f=json").bodyAsText(),
                )["license"]!!.jsonObject
                assertTrue(license["valid"]!!.jsonPrimitive.boolean)

                // getUser: self, admin viewing another, member blocked from viewing another (code=50)
                val selfUser = parseSubsonicJson(
                    client.get("/rest/getUser?apiKey=$userKey&f=json").bodyAsText(),
                )["user"]!!.jsonObject
                assertEquals("member", selfUser["username"]!!.jsonPrimitive.content)
                assertFalse(selfUser["adminRole"]!!.jsonPrimitive.boolean)
                assertTrue(selfUser["streamRole"]!!.jsonPrimitive.boolean)

                val adminViewsMember = parseSubsonicJson(
                    client.get("/rest/getUser?apiKey=$adminKey&f=json&username=member").bodyAsText(),
                )["user"]!!.jsonObject
                assertEquals("member", adminViewsMember["username"]!!.jsonPrimitive.content)

                val memberViewsAdmin = parseSubsonicJson(
                    client.get("/rest/getUser?apiKey=$userKey&f=json&username=admin").bodyAsText(),
                    expectOk = false,
                )
                assertEquals(50, memberViewsAdmin["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                // getMusicFolders
                val folders = parseSubsonicJson(
                    client.get("/rest/getMusicFolders?apiKey=$adminKey&f=json").bodyAsText(),
                )["musicFolders"]!!.jsonObject["musicFolder"]!!.jsonArray
                assertEquals(1, folders.size)
                assertEquals(libId, folders.single().jsonObject["id"]!!.jsonPrimitive.content)

                // getGenres: JSON uses "value", XML uses element text
                val genresJson = parseSubsonicJson(
                    client.get("/rest/getGenres?apiKey=$adminKey&f=json").bodyAsText(),
                )["genres"]!!.jsonObject["genre"]!!.jsonArray
                assertEquals(
                    listOf("Jazz", "Pop"),
                    genresJson.map { it.jsonObject["value"]!!.jsonPrimitive.content },
                )
                val genresXml = client.get("/rest/getGenres.view?apiKey=$adminKey").bodyAsText()
                assertTrue(genresXml.contains(">Jazz</genre>"))
                assertTrue(genresXml.contains("songCount=\"2\""))

                // getArtists -> getArtist (with albums)
                val coltraneId = findArtistId(client, adminKey, "John Coltrane")
                val artistDetail = parseSubsonicJson(
                    client.get("/rest/getArtist?apiKey=$adminKey&f=json&id=$coltraneId").bodyAsText(),
                )["artist"]!!.jsonObject
                assertEquals("John Coltrane", artistDetail["name"]!!.jsonPrimitive.content)
                val blueTrainAlbumId = artistDetail["album"]!!.jsonArray.single().jsonObject["id"]!!.jsonPrimitive.content

                val missingArtist = parseSubsonicJson(
                    client.get("/rest/getArtist?apiKey=$adminKey&f=json&id=nope").bodyAsText(),
                    expectOk = false,
                )
                assertEquals(70, missingArtist["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                // getAlbum -> getSong
                val albumJson = parseSubsonicJson(
                    client.get("/rest/getAlbum?apiKey=$adminKey&f=json&id=$blueTrainAlbumId").bodyAsText(),
                )["album"]!!.jsonObject
                val blueTrackId = albumJson["song"]!!.jsonArray
                    .first { it.jsonObject["title"]!!.jsonPrimitive.content == "Blue Train" }
                    .jsonObject["id"]!!.jsonPrimitive.content

                val songJson = parseSubsonicJson(
                    client.get("/rest/getSong?apiKey=$adminKey&f=json&id=$blueTrackId").bodyAsText(),
                )["song"]!!.jsonObject
                assertEquals("Blue Train", songJson["title"]!!.jsonPrimitive.content)

                // getRandomSongs & getSongsByGenre
                val randomJazz = parseSubsonicJson(
                    client.get("/rest/getRandomSongs?apiKey=$adminKey&f=json&genre=jazz&fromYear=1950&toYear=1960&size=5").bodyAsText(),
                )["randomSongs"]!!.jsonObject["song"]!!.jsonArray
                assertEquals(2, randomJazz.size)

                val popSongs = parseSubsonicJson(
                    client.get("/rest/getSongsByGenre?apiKey=$adminKey&f=json&genre=Pop&count=5").bodyAsText(),
                )["songsByGenre"]!!.jsonObject["song"]!!.jsonArray
                assertEquals(1, popSongs.size)

                val missingGenre = parseSubsonicJson(
                    client.get("/rest/getSongsByGenre?apiKey=$adminKey&f=json").bodyAsText(),
                    expectOk = false,
                )
                assertEquals(10, missingGenre["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                // getLyricsBySongId: LRC offset (-500ms) & multi-timestamp sorting
                val lyricsList = parseSubsonicJson(
                    client.get("/rest/getLyricsBySongId?apiKey=$adminKey&f=json&id=$blueTrackId").bodyAsText(),
                )["lyricsList"]!!.jsonObject["structuredLyrics"]!!.jsonArray
                assertEquals(1, lyricsList.size)
                val structured = lyricsList.single().jsonObject
                assertTrue(structured["synced"]!!.jsonPrimitive.boolean)
                val lines = structured["line"]!!.jsonArray
                assertEquals(3, lines.size)
                assertEquals(500L, lines[0].jsonObject["start"]!!.jsonPrimitive.long)
                assertEquals("First and chorus", lines[0].jsonObject["value"]!!.jsonPrimitive.content)
                assertEquals(2750L, lines[1].jsonObject["start"]!!.jsonPrimitive.long)
                assertEquals("Second line", lines[1].jsonObject["value"]!!.jsonPrimitive.content)
                assertEquals(5000L, lines[2].jsonObject["start"]!!.jsonPrimitive.long)

                val lyricsXml = client.get("/rest/getLyricsBySongId.view?apiKey=$adminKey&id=$blueTrackId").bodyAsText()
                assertTrue(lyricsXml.contains("synced=\"true\""))
                assertTrue(lyricsXml.contains("<line start=\"500\">First and chorus</line>"))
            }
        }

    @Test
    fun `getLyricsBySongId strips inline eLRC word timestamps and handles trailing end timestamps`() =
        withTempDataDir { tempDir ->
            val musicDir = Files.createDirectories(tempDir.resolve("music"))
            val cacheDir = Files.createDirectories(tempDir.resolve("cache"))
            Files.write(
                musicDir.resolve("elrc-song.wav"),
                buildTestWav("ELRC Song", "Artist", "Album", "2024", "Pop"),
            )
            Files.writeString(
                musicDir.resolve("elrc-song.lrc"),
                """
                [tool:LDDC v0.9.2]
                [00:01.900]あなたの両腕を切り落として[00:13.540]
                [00:08.353] <00:08.353>Good <00:08.641>day <00:10.178>good <00:10.399>vibe<00:10.965>
                [00:08.353]美好的日子 愉悦的氛围
                [00:12.520]ね[00:12.544]ぇ[00:13.096] [00:13.096]こ[00:13.307]の[00:13.521]
                """.trimIndent(),
            )

            testMiuskApplication(
                dataDir = tempDir.resolve("data"),
                overrides = mapOf(
                    "miusk.paths.musicDir" to musicDir.toAbsolutePath().toString(),
                    "miusk.paths.cacheDir" to cacheDir.toAbsolutePath().toString(),
                ),
            ) {
                val client = jsonClient()
                val (adminAuth, adminKey) = registerWithApiKey(client, "admin", "subsonic-elrc")
                scanDefaultLibrary(client, adminAuth.accessToken)

                val trackId = client.get("/api/v1/tracks") {
                    bearerAuth(adminAuth.accessToken)
                }.body<TrackPageResponse>().items.single().id

                val lyricsList = parseSubsonicJson(
                    client.get("/rest/getLyricsBySongId?apiKey=$adminKey&f=json&id=$trackId").bodyAsText(),
                )["lyricsList"]!!.jsonObject["structuredLyrics"]!!.jsonArray
                assertEquals(1, lyricsList.size)
                val structured = lyricsList.single().jsonObject
                assertTrue(structured["synced"]!!.jsonPrimitive.boolean)
                val lines = structured["line"]!!.jsonArray
                assertEquals(4, lines.size)
                assertEquals(1900L, lines[0].jsonObject["start"]!!.jsonPrimitive.long)
                assertEquals("あなたの両腕を切り落として", lines[0].jsonObject["value"]!!.jsonPrimitive.content)
                assertEquals(8353L, lines[1].jsonObject["start"]!!.jsonPrimitive.long)
                assertEquals("Good day good vibe", lines[1].jsonObject["value"]!!.jsonPrimitive.content)
                assertEquals(8353L, lines[2].jsonObject["start"]!!.jsonPrimitive.long)
                assertEquals("美好的日子 愉悦的氛围", lines[2].jsonObject["value"]!!.jsonPrimitive.content)
                assertEquals(12520L, lines[3].jsonObject["start"]!!.jsonPrimitive.long)
                assertEquals("ねぇ この", lines[3].jsonObject["value"]!!.jsonPrimitive.content)
            }
        }

    @Test
    fun `favorites scrobble playlists and rest interop work end to end`() =
        withTempDataDir { tempDir ->
            val (musicDir, cacheDir) = seedTestLibrary(tempDir)
            testMiuskApplication(
                dataDir = tempDir.resolve("data"),
                overrides = mapOf(
                    "miusk.paths.musicDir" to musicDir.toAbsolutePath().toString(),
                    "miusk.paths.cacheDir" to cacheDir.toAbsolutePath().toString(),
                ),
            ) {
                val client = jsonClient()
                val (adminAuth, adminKey) = registerWithApiKey(client, "admin", "AdminClient")
                val (userAuth, userKey) = registerWithApiKey(client, "member", "MemberClient")
                scanDefaultLibrary(client, adminAuth.accessToken)

                val coltraneId = findArtistId(client, adminKey, "John Coltrane")
                val blueTrainAlbumId = parseSubsonicJson(
                    client.get("/rest/getArtist?apiKey=$adminKey&f=json&id=$coltraneId").bodyAsText(),
                )["artist"]!!.jsonObject["album"]!!.jsonArray.single().jsonObject["id"]!!.jsonPrimitive.content

                val albumSongs = parseSubsonicJson(
                    client.get("/rest/getAlbum?apiKey=$adminKey&f=json&id=$blueTrainAlbumId").bodyAsText(),
                )["album"]!!.jsonObject["song"]!!.jsonArray
                val blueTrackId = albumSongs.first { it.jsonObject["title"]!!.jsonPrimitive.content == "Blue Train" }
                    .jsonObject["id"]!!.jsonPrimitive.content
                val lazyTrackId = albumSongs.first { it.jsonObject["title"]!!.jsonPrimitive.content == "Lazy Bird" }
                    .jsonObject["id"]!!.jsonPrimitive.content

                val popSong = parseSubsonicJson(
                    client.get("/rest/getSongsByGenre?apiKey=$adminKey&f=json&genre=Pop&count=5").bodyAsText(),
                )["songsByGenre"]!!.jsonObject["song"]!!.jsonArray.single().jsonObject
                val dawnTrackId = popSong["id"]!!.jsonPrimitive.content
                val sunriseAlbumId = popSong["albumId"]!!.jsonPrimitive.content

                // star / unstar / getStarred2 + multi-user isolation
                client.post("/rest/star") {
                    contentType(ContentType.Application.FormUrlEncoded)
                    setBody("apiKey=$adminKey&f=json&id=$blueTrackId&albumId=$blueTrainAlbumId&artistId=$coltraneId")
                }.also { parseSubsonicJson(it.bodyAsText()) }

                val adminStarred = parseSubsonicJson(
                    client.get("/rest/getStarred2?apiKey=$adminKey&f=json").bodyAsText(),
                )["starred2"]!!.jsonObject
                assertEquals(1, adminStarred["artist"]!!.jsonArray.size)
                assertEquals(1, adminStarred["album"]!!.jsonArray.size)
                assertEquals(1, adminStarred["song"]!!.jsonArray.size)
                assertNotNull(adminStarred["song"]!!.jsonArray.single().jsonObject["starred"])

                val memberStarred = parseSubsonicJson(
                    client.get("/rest/getStarred2?apiKey=$userKey&f=json").bodyAsText(),
                )["starred2"]!!.jsonObject
                assertEquals(0, memberStarred["artist"]!!.jsonArray.size)
                assertEquals(0, memberStarred["album"]!!.jsonArray.size)
                assertEquals(0, memberStarred["song"]!!.jsonArray.size)

                val starredAlbums = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$adminKey&f=json&type=starred").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray
                assertEquals(blueTrainAlbumId, starredAlbums.single().jsonObject["id"]!!.jsonPrimitive.content)

                val restFavs = client.get("/api/v1/favorites") {
                    bearerAuth(adminAuth.accessToken)
                }.body<FavoritesResponse>()
                assertEquals(1, restFavs.tracks.size)
                assertEquals(1, restFavs.albums.size)
                assertEquals(1, restFavs.artists.size)

                client.get("/rest/unstar?apiKey=$adminKey&f=json&id=$blueTrackId")
                    .also { parseSubsonicJson(it.bodyAsText()) }
                val songAfterUnstar = parseSubsonicJson(
                    client.get("/rest/getSong?apiKey=$adminKey&f=json&id=$blueTrackId").bodyAsText(),
                )["song"]!!.jsonObject
                assertNull(songAfterUnstar["starred"])

                // scrobble: submission=false ignored; submission=true increments and updates frequent/recent
                client.get("/rest/scrobble?apiKey=$adminKey&f=json&id=$blueTrackId&submission=false")
                    .also { parseSubsonicJson(it.bodyAsText()) }
                assertNull(
                    parseSubsonicJson(
                        client.get("/rest/getSong?apiKey=$adminKey&f=json&id=$blueTrackId").bodyAsText(),
                    )["song"]!!.jsonObject["playCount"],
                )

                client.get("/rest/scrobble?apiKey=$adminKey&f=json&id=$blueTrackId&time=1700000001000&submission=true")
                client.get("/rest/scrobble?apiKey=$adminKey&f=json&id=$blueTrackId&time=1700000002000&submission=true")
                client.post("/api/v1/scrobble") {
                    bearerAuth(adminAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(ScrobbleRequest(trackId = dawnTrackId, playedAtMs = 1_700_000_009_000L, submission = true))
                }.also { assertEquals(HttpStatusCode.OK, it.status) }

                val playedBlue = parseSubsonicJson(
                    client.get("/rest/getSong?apiKey=$adminKey&f=json&id=$blueTrackId").bodyAsText(),
                )["song"]!!.jsonObject
                assertEquals(2, playedBlue["playCount"]!!.jsonPrimitive.int)
                assertNotNull(playedBlue["played"])

                val frequentIds = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$adminKey&f=json&type=frequent").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content }
                assertEquals(listOf(blueTrainAlbumId, sunriseAlbumId), frequentIds)

                val recentIds = parseSubsonicJson(
                    client.get("/rest/getAlbumList2?apiKey=$adminKey&f=json&type=recent").bodyAsText(),
                )["albumList2"]!!.jsonObject["album"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content }
                assertEquals(listOf(sunriseAlbumId, blueTrainAlbumId), recentIds)

                // Playlists lifecycle + privacy + cover fallback + REST interop
                val createdPlaylist = parseSubsonicJson(
                    client.post("/rest/createPlaylist") {
                        contentType(ContentType.Application.FormUrlEncoded)
                        setBody("apiKey=$adminKey&f=json&name=FavoritesMix&songId=$blueTrackId&songId=$lazyTrackId&songId=$dawnTrackId")
                    }.bodyAsText(),
                )["playlist"]!!.jsonObject
                val playlistId = createdPlaylist["id"]!!.jsonPrimitive.content
                assertEquals(3, createdPlaylist["songCount"]!!.jsonPrimitive.int)

                val playlistCover = client.get("/rest/getCoverArt?apiKey=$adminKey&id=$playlistId")
                assertEquals(HttpStatusCode.OK, playlistCover.status)
                assertNotNull(playlistCover.headers[HttpHeaders.ETag])

                val memberCoverUrl = "/rest/getCoverArt?apiKey=$userKey&id=$playlistId&f=json"
                val denied = parseSubsonicJson(client.get(memberCoverUrl).bodyAsText(), expectOk = false)
                assertEquals(50, denied["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)
                assertNull(client.head(memberCoverUrl).headers[HttpHeaders.ETag])

                val memberGetPrivate = parseSubsonicJson(
                    client.get("/rest/getPlaylist?apiKey=$userKey&f=json&id=$playlistId").bodyAsText(),
                    expectOk = false,
                )
                assertEquals(50, memberGetPrivate["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                client.post("/rest/updatePlaylist") {
                    contentType(ContentType.Application.FormUrlEncoded)
                    setBody("apiKey=$adminKey&f=json&playlistId=$playlistId&name=PublicMix&comment=Night&public=true&songIndexToRemove=0&songIdToAdd=$blueTrackId")
                }.also { parseSubsonicJson(it.bodyAsText()) }

                assertNotNull(client.get(memberCoverUrl).headers[HttpHeaders.ETag])
                val memberGetPublic = parseSubsonicJson(
                    client.get("/rest/getPlaylist?apiKey=$userKey&f=json&id=$playlistId").bodyAsText(),
                )["playlist"]!!.jsonObject
                assertEquals("PublicMix", memberGetPublic["name"]!!.jsonPrimitive.content)
                assertEquals(
                    listOf(lazyTrackId, dawnTrackId, blueTrackId),
                    memberGetPublic["entry"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content },
                )

                val memberModify = parseSubsonicJson(
                    client.get("/rest/updatePlaylist?apiKey=$userKey&f=json&playlistId=$playlistId&name=Hack").bodyAsText(),
                    expectOk = false,
                )
                assertEquals(50, memberModify["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)

                val restList = client.get("/api/v1/playlists") {
                    bearerAuth(userAuth.accessToken)
                }.body<PlaylistListResponse>()
                assertEquals(1, restList.playlists.size)

                val restCreated = client.post("/api/v1/playlists") {
                    bearerAuth(userAuth.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(CreatePlaylistRequest(name = "MemberList", trackIds = listOf(dawnTrackId)))
                }.body<PlaylistDetailResponse>()
                assertEquals(1, restCreated.tracks.size)

                val replaced = parseSubsonicJson(
                    client.post("/rest/createPlaylist") {
                        contentType(ContentType.Application.FormUrlEncoded)
                        setBody("apiKey=$adminKey&f=json&playlistId=$playlistId&songId=$dawnTrackId")
                    }.bodyAsText(),
                )["playlist"]!!.jsonObject
                assertEquals(1, replaced["songCount"]!!.jsonPrimitive.int)

                client.get("/rest/deletePlaylist?apiKey=$adminKey&f=json&id=$playlistId")
                    .also { parseSubsonicJson(it.bodyAsText()) }
                assertEquals(
                    HttpStatusCode.OK,
                    client.delete("/api/v1/playlists/${restCreated.playlist.id}") {
                        bearerAuth(userAuth.accessToken)
                    }.status,
                )
                val afterDelete = parseSubsonicJson(
                    client.get("/rest/getPlaylist?apiKey=$adminKey&f=json&id=$playlistId").bodyAsText(),
                    expectOk = false,
                )
                assertEquals(70, afterDelete["error"]!!.jsonObject["code"]!!.jsonPrimitive.int)
            }
        }

    @Test
    fun `playlist edits use visible indexes and deleting the owner removes public playlists`() =
        withTempDataDir { temp ->
            val (music, _) = seedTestLibrary(temp)
            testMiuskApplication(temp.resolve("data"), mapOf("miusk.paths.musicDir" to music.toString())) {
                val client = jsonClient()
                val (admin, _) = registerWithApiKey(client, "admin", "Admin")
                val (owner, key) = registerWithApiKey(client, "owner", "Owner")
                scanDefaultLibrary(client, admin.accessToken)
                val songs = parseSubsonicJson(
                    client.get("/rest/getRandomSongs?apiKey=$key&f=json").bodyAsText(),
                )["randomSongs"]!!.jsonObject["song"]!!.jsonArray.associate {
                    it.jsonObject["title"]!!.jsonPrimitive.content to it.jsonObject["id"]!!.jsonPrimitive.content
                }
                val ids = listOf("Blue Train", "Lazy Bird", "Dawn").map { songs.getValue(it) }
                val playlist = client.post("/api/v1/playlists") {
                    bearerAuth(owner.accessToken)
                    contentType(ContentType.Application.Json)
                    setBody(CreatePlaylistRequest("Mix", isPublic = true, trackIds = ids))
                }.body<PlaylistDetailResponse>().playlist
                suspend fun tracks() = client.get("/api/v1/playlists/${playlist.id}") {
                    bearerAuth(admin.accessToken)
                }.body<PlaylistDetailResponse>().tracks.map { it.id }

                val blue = music.resolve("Jazz/01_blue.wav")
                val bytes = Files.readAllBytes(blue)
                Files.delete(blue)
                scanDefaultLibrary(client, admin.accessToken)
                assertEquals(ids.drop(1), tracks())
                parseSubsonicJson(
                    client.get("/rest/updatePlaylist?apiKey=$key&f=json&playlistId=${playlist.id}&songIndexToRemove=1").bodyAsText(),
                )
                assertEquals(listOf(ids[1]), tracks())
                Files.write(blue, bytes)
                scanDefaultLibrary(client, admin.accessToken)
                assertEquals(ids.take(2), tracks())

                val deleted = client.delete("/api/v1/admin/users/${owner.user.id}") { bearerAuth(admin.accessToken) }
                assertEquals(HttpStatusCode.OK, deleted.status)
                val remaining = client.get("/api/v1/playlists") { bearerAuth(admin.accessToken) }.body<PlaylistListResponse>()
                assertTrue(remaining.playlists.isEmpty())
            }
        }

    @Test
    fun `folder search and favorites include albums beyond the first 500`() = withTempDataDir { temp ->
        val music = Files.createDirectories(temp.resolve("music"))
        for (index in 0..500) {
            val name = "Record${index.toString().padStart(3, '0')}"
            Files.write(music.resolve("$index.wav"), buildTestWav(name, "Artist", name, "2020", "Jazz"))
        }
        testMiuskApplication(temp.resolve("data"), mapOf("miusk.paths.musicDir" to music.toString())) {
            val client = jsonClient()
            val (admin, key) = registerWithApiKey(client, "admin", "Admin")
            val folder = scanDefaultLibrary(client, admin.accessToken)
            val params = "apiKey=$key&f=json&musicFolderId=$folder"
            val albums = parseSubsonicJson(
                client.get("/rest/getAlbumList2?$params&type=alphabeticalByName&offset=500").bodyAsText(),
            )["albumList2"]!!.jsonObject["album"]!!.jsonArray
            val id = albums.single().jsonObject["id"]!!.jsonPrimitive.content
            parseSubsonicJson(client.get("/rest/star?apiKey=$key&f=json&albumId=$id").bodyAsText())
            val starred = parseSubsonicJson(client.get("/rest/getStarred2?$params").bodyAsText())
            val favorite = starred["starred2"]!!.jsonObject["album"]!!.jsonArray.single()
            assertEquals(id, favorite.jsonObject["id"]!!.jsonPrimitive.content)
            val result = parseSubsonicJson(client.get("/rest/search3?$params&query=Record500").bodyAsText())
            val match = result["searchResult3"]!!.jsonObject["album"]!!.jsonArray.single()
            assertEquals(id, match.jsonObject["id"]!!.jsonPrimitive.content)

            val lastPage = parseSubsonicJson(
                client.get("/rest/search3?$params&query=Record&albumOffset=500&artistCount=0&songCount=0").bodyAsText(),
            )
            assertEquals(1, lastPage["searchResult3"]!!.jsonObject["album"]!!.jsonArray.size)
        }
    }

    @Test
    fun `purged albums no longer occupy starred pages`() = withTempDataDir { temp ->
        val (music, _) = seedTestLibrary(temp)
        val config = mapOf("miusk.paths.musicDir" to music.toString(), "miusk.library.missingGraceHours" to "0")
        testMiuskApplication(temp.resolve("data"), config) {
            val client = jsonClient()
            val (admin, key) = registerWithApiKey(client, "admin", "Admin")
            scanDefaultLibrary(client, admin.accessToken)
            suspend fun albumIds(query: String): List<String> = parseSubsonicJson(
                client.get("/rest/getAlbumList2?apiKey=$key&f=json&$query").bodyAsText(),
            )["albumList2"]!!.jsonObject["album"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content }

            val ids = albumIds("type=alphabeticalByName")
            assertEquals(2, ids.size)
            for (id in ids) {
                parseSubsonicJson(client.get("/rest/star?apiKey=$key&f=json&albumId=$id").bodyAsText())
            }
            val first = albumIds("type=starred&size=1").single()
            if (first == ids.first()) {
                Files.delete(music.resolve("Jazz/01_blue.wav"))
                Files.delete(music.resolve("Jazz/02_lazy.wav"))
            } else {
                Files.delete(music.resolve("Pop/01_dawn.wav"))
            }
            scanDefaultLibrary(client, admin.accessToken)
            assertEquals(ids - first, albumIds("type=starred&size=1"))
        }
    }

    private fun seedTestLibrary(tempDir: Path): Pair<Path, Path> {
        val musicDir = Files.createDirectories(tempDir.resolve("music"))
        val cacheDir = Files.createDirectories(tempDir.resolve("cache"))

        val jazzDir = Files.createDirectories(musicDir.resolve("Jazz"))
        Files.write(jazzDir.resolve("01_blue.wav"), buildTestWav("Blue Train", "John Coltrane", "Blue Train", "1957", "Jazz"))
        Files.write(jazzDir.resolve("02_lazy.wav"), buildTestWav("Lazy Bird", "John Coltrane", "Blue Train", "1957", "Jazz"))
        Files.write(jazzDir.resolve("cover.png"), buildTestPng(64, 64))
        Files.writeString(
            jazzDir.resolve("01_blue.lrc"),
            """
            [ti:Blue Train]
            [ar:John Coltrane]
            [offset:500]
            [00:01.00][00:05.50]First and chorus
            [00:03.25]Second line
            """.trimIndent(),
            Charsets.UTF_8,
        )

        val popDir = Files.createDirectories(musicDir.resolve("Pop"))
        Files.write(popDir.resolve("01_dawn.wav"), buildTestWav("Dawn", "Alice Keys", "Sunrise", "2022", "Pop"))
        Files.writeString(popDir.resolve("01_dawn.txt"), "Plain lyric line one\nPlain lyric line two", Charsets.UTF_8)
        return musicDir to cacheDir
    }

    private suspend fun registerWithApiKey(
        client: HttpClient,
        username: String,
        keyName: String,
    ): Pair<AuthResponse, String> {
        val auth = client.post("/api/v1/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest(username, "StrongPass123!"))
        }.body<AuthResponse>()
        val apiKey = client.post("/api/v1/auth/api-keys") {
            bearerAuth(auth.accessToken)
            contentType(ContentType.Application.Json)
            setBody(CreateApiKeyRequest(name = keyName))
        }.body<CreatedApiKeyResponse>().rawKey
        return auth to apiKey
    }

    private suspend fun scanDefaultLibrary(client: HttpClient, token: String): String {
        val libId = client.get("/api/v1/libraries") {
            bearerAuth(token)
        }.body<LibraryListResponse>().libraries.single().id
        val job = client.post("/api/v1/libraries/$libId/scan") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(TriggerScanRequest())
        }.body<ScanJobResponse>()

        var current = job
        val deadline = System.currentTimeMillis() + 15_000L
        while (System.currentTimeMillis() < deadline &&
            (current.status == ScanStatus.QUEUED || current.status == ScanStatus.RUNNING)
        ) {
            delay(25)
            current = client.get("/api/v1/libraries/scans/${job.id}") {
                bearerAuth(token)
            }.body<ScanJobDetailResponse>().job
        }
        assertEquals(ScanStatus.COMPLETED, current.status)
        return libId
    }

    private suspend fun findArtistId(client: HttpClient, apiKey: String, name: String): String =
        parseSubsonicJson(
            client.get("/rest/getArtists?apiKey=$apiKey&f=json").bodyAsText(),
        )["artists"]!!.jsonObject["index"]!!.jsonArray
            .flatMap { it.jsonObject["artist"]!!.jsonArray }
            .first { it.jsonObject["name"]!!.jsonPrimitive.content == name }
            .jsonObject["id"]!!.jsonPrimitive.content

    private fun parseSubsonicJson(raw: String, expectOk: Boolean = true) =
        Json.parseToJsonElement(raw).jsonObject["subsonic-response"]!!.jsonObject.also { env ->
            assertEquals(if (expectOk) "ok" else "failed", env["status"]!!.jsonPrimitive.content)
            assertEquals(true, env["openSubsonic"]!!.jsonPrimitive.boolean)
        }

    private fun buildTestPng(width: Int, height: Int): ByteArray {
        val img = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
        val g = img.createGraphics()
        try {
            g.color = Color(92, 107, 192)
            g.fillRect(0, 0, width, height)
        } finally {
            g.dispose()
        }
        return ByteArrayOutputStream().also { out ->
            assertTrue(ImageIO.write(img, "png", out))
        }.toByteArray()
    }

    private fun buildTestWav(
        title: String,
        artist: String,
        album: String,
        year: String,
        genre: String,
    ): ByteArray {
        fun chunk(id: String, payload: ByteArray): ByteArray {
            val pad = payload.size and 1
            val buf = ByteBuffer.allocate(8 + payload.size + pad).order(ByteOrder.LITTLE_ENDIAN)
            buf.put(id.toByteArray(Charsets.US_ASCII))
            buf.putInt(payload.size)
            buf.put(payload)
            if (pad == 1) buf.put(0)
            return buf.array()
        }

        val fmt = ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN).apply {
            putShort(1)
            putShort(2)
            putInt(44100)
            putInt(44100 * 4)
            putShort(4)
            putShort(16)
        }.array()

        val pcmData = ByteArray(400)
        val infoOut = ByteArrayOutputStream().apply {
            write("INFO".toByteArray(Charsets.US_ASCII))
            write(chunk("INAM", title.toByteArray(Charsets.UTF_8)))
            write(chunk("IART", artist.toByteArray(Charsets.UTF_8)))
            write(chunk("IPRD", album.toByteArray(Charsets.UTF_8)))
            write(chunk("ICRD", year.toByteArray(Charsets.UTF_8)))
            write(chunk("IGNR", genre.toByteArray(Charsets.UTF_8)))
        }.toByteArray()

        val body = ByteArrayOutputStream().apply {
            write("WAVE".toByteArray(Charsets.US_ASCII))
            write(chunk("fmt ", fmt))
            write(chunk("data", pcmData))
            write(chunk("LIST", infoOut))
        }.toByteArray()

        return chunk("RIFF", body)
    }
}
