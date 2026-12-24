package com.youmy.library.scanner

import com.youmy.library.MusicLibrary
import com.youmy.library.ScanIssueSeverity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.IOException
import java.nio.file.FileVisitResult
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.SimpleFileVisitor
import java.nio.file.attribute.BasicFileAttributes

class LocalFsLibraryScanner : LibrarySourceScanner {
    private val sidecarCoverBasenames = listOf("cover", "folder", "front", "album")
    private val sidecarCoverExts = setOf("jpg", "jpeg", "png", "webp")

    override suspend fun discover(
        library: MusicLibrary,
        supportedExtensions: Set<String>,
        targetSubPath: String?,
    ): DiscoveryResult = withContext(Dispatchers.IO) {
        val rootPath = Path.of(library.rootUri).toAbsolutePath().normalize()
        val realRoot = runCatching { rootPath.toRealPath() }.getOrNull()
        if (realRoot == null || !Files.isDirectory(realRoot)) {
            return@withContext DiscoveryResult(
                rootAccessible = false,
                files = emptyList(),
                issues = listOf(
                    DiscoveryIssue(
                        relativePath = "",
                        severity = ScanIssueSeverity.WARN,
                        code = "LIBRARY_ROOT_MISSING",
                        message = "Library directory is missing or inaccessible: $rootPath",
                    ),
                ),
            )
        }

        val scanStart = if (!targetSubPath.isNullOrBlank()) {
            val resolved = runCatching { realRoot.resolve(targetSubPath).normalize() }.getOrNull()
            val realTarget = resolved?.takeIf { it.startsWith(realRoot) }
                ?.let { runCatching { it.toRealPath() }.getOrNull() }
            if (realTarget == null || !realTarget.startsWith(realRoot) || !Files.exists(realTarget)) {
                return@withContext DiscoveryResult(
                    rootAccessible = true,
                    files = emptyList(),
                    issues = listOf(
                        DiscoveryIssue(
                            relativePath = targetSubPath,
                            severity = ScanIssueSeverity.WARN,
                            code = "TARGET_PATH_INVALID",
                            message = "Target scan path does not exist inside library root: $targetSubPath",
                        ),
                    ),
                )
            }
            realTarget
        } else {
            realRoot
        }

        val targetFile = scanStart.takeIf { Files.isRegularFile(it) }
        val normalizedExts = supportedExtensions.map { it.lowercase() }.toSet()
        val files = mutableListOf<DiscoveredFile>()
        val issues = mutableListOf<DiscoveryIssue>()
        val failedDirectoryPrefixes = linkedSetOf<String>()
        data class Sidecar(val path: Path, val stamp: String)
        fun sidecar(path: Path, attrs: BasicFileAttributes): Sidecar {
            val name = path.fileName.toString()
            return Sidecar(path, "${name.length}:$name:${attrs.size()}:${attrs.lastModifiedTime()}")
        }
        val dirCoverCache = mutableMapOf<Path, Sidecar>()
        val dirLrcMap = mutableMapOf<Path, MutableMap<String, Sidecar>>()
        val dirAudioMap = mutableMapOf<Path, MutableList<Triple<Path, Long, Long>>>()

        // Collect sidecar files per directory while walking without following symlinks (prevents cycles).
        Files.walkFileTree(
            targetFile?.parent ?: scanStart,
            emptySet(),
            Int.MAX_VALUE,
            object : SimpleFileVisitor<Path>() {
                override fun preVisitDirectory(dir: Path, attrs: BasicFileAttributes): FileVisitResult {
                    ensureActive()
                    if (targetFile != null && dir != targetFile.parent) return FileVisitResult.SKIP_SUBTREE
                    if (dir != realRoot && isHidden(dir)) {
                        return FileVisitResult.SKIP_SUBTREE
                    }
                    return FileVisitResult.CONTINUE
                }

                override fun visitFile(file: Path, attrs: BasicFileAttributes): FileVisitResult {
                    ensureActive()
                    if (!attrs.isRegularFile || isHidden(file)) return FileVisitResult.CONTINUE
                    val fileName = file.fileName?.toString() ?: return FileVisitResult.CONTINUE
                    val dot = fileName.lastIndexOf('.')
                    if (dot <= 0) return FileVisitResult.CONTINUE
                    val stem = fileName.substring(0, dot).lowercase()
                    val ext = fileName.substring(dot + 1).lowercase()
                    val parent = file.parent ?: return FileVisitResult.CONTINUE

                    when {
                        ext in normalizedExts && (targetFile == null || file == targetFile) -> {
                            dirAudioMap.getOrPut(parent) { mutableListOf() } +=
                                Triple(file, attrs.size(), attrs.lastModifiedTime().toMillis())
                        }
                        ext in sidecarCoverExts && stem in sidecarCoverBasenames -> {
                            val existing = dirCoverCache[parent]
                            if (existing == null || coverPriority(stem) < coverPriority(existing.path.fileName.toString().substringBeforeLast('.').lowercase())) {
                                dirCoverCache[parent] = sidecar(file, attrs)
                            }
                        }
                        ext == "lrc" -> {
                            dirLrcMap.getOrPut(parent) { mutableMapOf() }.putIfAbsent(stem, sidecar(file, attrs))
                        }
                    }
                    return FileVisitResult.CONTINUE
                }

                override fun postVisitDirectory(dir: Path, exc: IOException?): FileVisitResult {
                    if (exc != null) {
                        val relDir = toRelative(realRoot, dir)
                        failedDirectoryPrefixes += relDir
                        issues += DiscoveryIssue(
                            relativePath = relDir,
                            severity = ScanIssueSeverity.WARN,
                            code = "DIRECTORY_READ_ERROR",
                            message = exc.message ?: "Failed to read directory",
                        )
                    }
                    val cover = dirCoverCache.remove(dir)
                    val lrcs = dirLrcMap.remove(dir)
                    val audioInDir = dirAudioMap.remove(dir) ?: return FileVisitResult.CONTINUE
                    for ((audioPath, size, mtimeMs) in audioInDir) {
                        val rel = toRelative(realRoot, audioPath)
                        val relDir = rel.substringBeforeLast('/', "")
                        val stem = audioPath.fileName.toString().substringBeforeLast('.').lowercase()
                        ensureActive()
                        val lyrics = lrcs?.get(stem)
                        files += DiscoveredFile(
                            relativePath = rel,
                            directoryPath = relDir,
                            absolutePath = audioPath,
                            size = size,
                            mtimeMs = mtimeMs,
                            sidecarStamp = "${cover?.stamp.orEmpty()}|${lyrics?.stamp.orEmpty()}",
                            sidecarCoverPath = cover?.path,
                            sidecarLyricsPath = lyrics?.path,
                        )
                    }
                    return FileVisitResult.CONTINUE
                }

                override fun visitFileFailed(file: Path, exc: IOException): FileVisitResult {
                    val rel = toRelative(realRoot, file)
                    failedDirectoryPrefixes += rel
                    issues += DiscoveryIssue(
                        relativePath = rel,
                        severity = ScanIssueSeverity.WARN,
                        code = "FILE_ACCESS_ERROR",
                        message = exc.message ?: "Failed to access file",
                    )
                    return FileVisitResult.CONTINUE
                }
            },
        )

        DiscoveryResult(
            rootAccessible = true,
            files = files,
            issues = issues,
            failedDirectoryPrefixes = failedDirectoryPrefixes,
        )
    }

    private fun isHidden(path: Path): Boolean {
        val name = path.fileName?.toString() ?: return false
        return name.startsWith('.')
    }

    private fun coverPriority(stem: String): Int =
        sidecarCoverBasenames.indexOf(stem).let { if (it >= 0) it else Int.MAX_VALUE }

    private fun toRelative(root: Path, target: Path): String =
        runCatching { root.relativize(target).toString().replace('\\', '/') }
            .getOrDefault(target.fileName?.toString().orEmpty())
}
