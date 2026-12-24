package com.youmy.library.scanner

import com.youmy.library.MusicLibrary
import com.youmy.library.ScanIssueSeverity
import java.nio.file.Path

data class DiscoveredFile(
    val relativePath: String,
    val directoryPath: String,
    val absolutePath: Path,
    val size: Long,
    val mtimeMs: Long,
    val externalItemId: String? = null,
    val sidecarStamp: String = "",
    val sidecarCoverPath: Path? = null,
    val sidecarLyricsPath: Path? = null,
)

data class DiscoveryIssue(
    val relativePath: String,
    val severity: ScanIssueSeverity,
    val code: String,
    val message: String,
)

data class DiscoveryResult(
    val rootAccessible: Boolean,
    val files: List<DiscoveredFile>,
    val issues: List<DiscoveryIssue>,
    val failedDirectoryPrefixes: Set<String> = emptySet(),
)

/**
 * SPI for discovering audio files from a music library source.
 * Phase 1 implements [LocalFsLibraryScanner]; later PF4J plugins can supply WebDAV / RSS / remote scanners.
 */
interface LibrarySourceScanner {
    suspend fun discover(
        library: MusicLibrary,
        supportedExtensions: Set<String>,
        targetSubPath: String? = null,
    ): DiscoveryResult
}
