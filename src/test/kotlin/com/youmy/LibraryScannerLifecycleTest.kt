package com.youmy

import com.youmy.config.AppConfig
import com.youmy.db.DatabaseFactory
import com.youmy.library.AllLibraryTables
import com.youmy.library.ArtworkStore
import com.youmy.library.ExposedLibraryCatalogRepository
import com.youmy.library.ExposedLibraryRepository
import com.youmy.library.ExposedLibrarySettingsRepository
import com.youmy.library.ExposedScanJobRepository
import com.youmy.library.LibrarySourceType
import com.youmy.library.MusicLibrary
import com.youmy.library.ScanStatus
import com.youmy.library.scanner.AudioFileLockManager
import com.youmy.library.scanner.DiscoveryResult
import com.youmy.library.scanner.LibraryScannerEngine
import com.youmy.library.scanner.LibrarySourceScanner
import com.youmy.library.scanner.ScanEventBus
import io.ktor.server.config.MapApplicationConfig
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class LibraryScannerLifecycleTest {
    @Test
    fun `cancellation persists terminal status before retry and shutdown waits for cleanup`() = withTempDataDir { temp ->
        val config = AppConfig.from(MapApplicationConfig("miusk.paths.dataDir" to temp.toString()))
        val source = object : LibrarySourceScanner {
            override suspend fun discover(
                library: MusicLibrary,
                supportedExtensions: Set<String>,
                targetSubPath: String?,
            ): DiscoveryResult {
                delay(Long.MAX_VALUE)
                error("Expected cancellation")
            }
        }
        DatabaseFactory.init(config, *AllLibraryTables).use { db ->
            val libraries = ExposedLibraryRepository(db)
            val jobs = ExposedScanJobRepository(db)
            val events = ScanEventBus()
            val engine = LibraryScannerEngine(
                libraryConfig = config.library,
                libraryRepository = libraries,
                settingsRepository = ExposedLibrarySettingsRepository(db, config.library),
                catalogRepository = ExposedLibraryCatalogRepository(db),
                scanJobRepository = jobs,
                artworkStore = ArtworkStore(db, temp.toString()),
                fileLockManager = AudioFileLockManager(),
                eventBus = events,
                sourceScanners = mapOf(LibrarySourceType.LOCAL_FS to source),
            )
            runBlocking {
                val id = libraries.ensureDefaultLocalLibrary(temp.toString()).id
                val last = engine.use {
                    val first = engine.triggerScan(id)
                    withTimeout(5000) {
                        while (events.activeByLibrary.value[id] == null) delay(5)
                    }
                    assertTrue(engine.cancelScan(id))
                    assertTrue(events.activeByLibrary.value.isEmpty())
                    val cancelled = assertNotNull(jobs.findJobById(first.id))
                    assertEquals(ScanStatus.CANCELLED, cancelled.status)
                    assertNotNull(cancelled.finishedAt)
                    engine.triggerScan(id)
                }
                assertEquals(ScanStatus.CANCELLED, jobs.findJobById(last.id)?.status)
                assertTrue(events.activeByLibrary.value.isEmpty())
            }
        }
    }
}
