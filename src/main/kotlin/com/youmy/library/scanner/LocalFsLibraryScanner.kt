package com.youmy.library.scanner

import com.youmy.library.MusicLibrary
import com.youmy.library.ScanIssueSeverity
import kotlinx.coroutines.Dispatchers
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
        if (!Files.exists(rootPath) || !Files.isDirectory(rootPath)) {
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
            val resolved = rootPath.resolve(targetSubPath).normalize()
            if (!resolved.startsWith(rootPath) || !Files.exists(resolved)) {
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
            resolved
        } else {
            rootPath
        }

        val normalizedExts = supportedExtensions.map { it.lowercase() }.toSet()
        val files = mutableListOf<DiscoveredFile>()
        val issues = mutableListOf<DiscoveryIssue>()
        val dirCoverCache = mutableMapOf<Path, Path?>()
        val dirLrcMap = mutableMapOf<Path, Map<String, Path>>()

        val dirAudioMap = mutableMapOf<Path, MutableList<Triple<Path, Long, Long>>>()

        // Collect sidecar files per directory while walking without following symlinks (prevents cycles).
        Files.walkFileTree(
            scanStart,
            emptySet(),
            Int.MAX_VALUE,
            object : SimpleFileVisitor<Path>() {
                override fun preVisitDirectory(dir: Path, attrs: BasicFileAttributes): FileVisitResult {
                    if (dir != rootPath && isHidden(dir)) {
                        return FileVisitResult.SKIP_SUBTREE
                    }
                    return FileVisitResult.CONTINUE
                }

                override fun visitFile(file: Path, attrs: BasicFileAttributes): FileVisitResult {
                    if (!attrs.isRegularFile || isHidden(file)) return FileVisitResult.CONTINUE
                    val fileName = file.fileName?.toString() ?: return FileVisitResult.CONTINUE
                    val dot = fileName.lastIndexOf('.')
                    if (dot <= 0) return FileVisitResult.CONTINUE
                    val stem = fileName.substring(0, dot).lowercase()
                    val ext = fileName.substring(dot + 1).lowercase()
                    val parent = file.parent ?: return FileVisitResult.CONTINUE

                    when {
                        ext in normalizedExts -> {
                            dirAudioMap.getOrPut(parent) { mutableListOf() } +=
                                Triple(file, attrs.size(), attrs.lastModifiedTime().toMillis())
                        }
                        ext in sidecarCoverExts && stem in sidecarCoverBasenames -> {
                            val existing = dirCoverCache[parent]
                            if (existing == null || coverPriority(stem) < coverPriority(existing.fileName.toString().substringBeforeLast('.').lowercase())) {
                                dirCoverCache[parent] = file
                            }
                        }
                        ext == "lrc" -> {
                            val existing = dirLrcMap.getOrPut(parent) { mutableMapOf() } as MutableMap<String, Path>
                            existing.putIfAbsent(stem, file)
                        }
                    }
                    return FileVisitResult.CONTINUE
                }

                override fun postVisitDirectory(dir: Path, exc: IOException?): FileVisitResult {
                    if (exc != null) {
                        issues += DiscoveryIssue(
                            relativePath = toRelative(rootPath, dir),
                            severity = ScanIssueSeverity.WARN,
                            code = "DIRECTORY_READ_ERROR",
                            message = exc.message ?: "Failed to read directory",
                        )
                    }
                    val audioInDir = dirAudioMap.remove(dir) ?: return FileVisitResult.CONTINUE
                    val cover = dirCoverCache[dir]
                    val lrcs = dirLrcMap[dir]
                    for ((audioPath, size, mtimeMs) in audioInDir) {
                        val rel = toRelative(rootPath, audioPath)
                        val relDir = rel.substringBeforeLast('/', "")
                        val stem = audioPath.fileName.toString().substringBeforeLast('.').lowercase()
                        files += DiscoveredFile(
                            relativePath = rel,
                            directoryPath = relDir,
                            absolutePath = audioPath,
                            size = size,
                            mtimeMs = mtimeMs,
                            sidecarCoverPath = cover,
                            sidecarLyricsPath = lrcs?.get(stem),
                        )
                    }
                    return FileVisitResult.CONTINUE
                }

                override fun visitFileFailed(file: Path, exc: IOException): FileVisitResult {
                    issues += DiscoveryIssue(
                        relativePath = toRelative(rootPath, file),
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
