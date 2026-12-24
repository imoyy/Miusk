package com.youmy.library.scanner

import com.youmy.library.ScanPhase
import com.youmy.library.ScanProgressEvent
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow

data class SequencedScanEvent(
    val sequence: Long,
    val event: ScanProgressEvent,
)

data class ScanSnapshotState(
    val sequence: Long,
    val activeScans: List<ScanProgressEvent>,
)

/**
 * Broadcasts live scan progress events for Ktor SSE streaming and stores latest snapshots per library.
 * Uses DROP_OLDEST overflow handling so a slow SSE consumer cannot drop terminal events for everyone.
 */
class ScanEventBus {
    private val stateLock = Any()
    private var sequenceCounter = 0L

    private val _sequencedEvents = MutableSharedFlow<SequencedScanEvent>(
        extraBufferCapacity = 256,
        onBufferOverflow = BufferOverflow.DROP_OLDEST,
    )
    val sequencedEvents: SharedFlow<SequencedScanEvent> = _sequencedEvents.asSharedFlow()

    private val _events = MutableSharedFlow<ScanProgressEvent>(
        extraBufferCapacity = 256,
        onBufferOverflow = BufferOverflow.DROP_OLDEST,
    )
    val events: SharedFlow<ScanProgressEvent> = _events.asSharedFlow()

    private val _activeByLibrary = MutableStateFlow<Map<String, ScanProgressEvent>>(emptyMap())
    val activeByLibrary: StateFlow<Map<String, ScanProgressEvent>> = _activeByLibrary.asStateFlow()

    fun publish(event: ScanProgressEvent) {
        val isTerminal = event.phase == ScanPhase.COMPLETED ||
            event.phase == ScanPhase.FAILED ||
            event.phase == ScanPhase.CANCELLED
        val seq = synchronized(stateLock) {
            val next = ++sequenceCounter
            val current = _activeByLibrary.value
            _activeByLibrary.value = if (isTerminal) {
                current - event.libraryId
            } else {
                current + (event.libraryId to event)
            }
            next
        }
        _sequencedEvents.tryEmit(SequencedScanEvent(sequence = seq, event = event))
        _events.tryEmit(event)
    }

    fun snapshotWithSequence(libraryId: String? = null): ScanSnapshotState = synchronized(stateLock) {
        val all = _activeByLibrary.value.values.toList()
        val filtered = if (libraryId != null) all.filter { it.libraryId == libraryId } else all
        ScanSnapshotState(sequence = sequenceCounter, activeScans = filtered)
    }

    fun clearActive(libraryId: String) {
        synchronized(stateLock) {
            _activeByLibrary.value -= libraryId
        }
    }
}
