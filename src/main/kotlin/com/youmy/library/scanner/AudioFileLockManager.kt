package com.youmy.library.scanner

import java.nio.file.Path
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

/**
 * Striped path-keyed ReadWriteLock manager preventing races between concurrent HTTP Range reads,
 * scanner parsing, and future atomic tag write-back without unbounded lock-map growth.
 */
class AudioFileLockManager(
    stripeCount: Int = 256,
) {
    private val stripes = Array(stripeCount.coerceAtLeast(16)) { ReentrantReadWriteLock() }

    private fun lockFor(path: Path): ReentrantReadWriteLock {
        val key = path.toAbsolutePath().normalize().toString()
        val idx = (key.hashCode() and 0x7FFFFFFF) % stripes.size
        return stripes[idx]
    }

    fun <T> withReadLock(path: Path, block: () -> T): T =
        lockFor(path).read(block)

    fun <T> withWriteLock(path: Path, block: () -> T): T =
        lockFor(path).write(block)
}
