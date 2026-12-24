package com.youmy.library.scanner

import com.youmy.library.ScanPhase
import com.youmy.library.ScanProgressEvent
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.onSubscription
import kotlinx.coroutines.launch

sealed interface ScanStreamItem {
    data class Snapshot(val activeScans: List<ScanProgressEvent>) : ScanStreamItem
    data class Progress(val sequence: Long, val event: ScanProgressEvent) : ScanStreamItem
}

/**
 * Broadcasts live scan progress events for Ktor SSE streaming and stores latest snapshots per library.
 * Uses DROP_OLDEST overflow handling so a slow SSE consumer cannot drop terminal events for everyone.
 */
class ScanEventBus {
    private data class SequencedScanEvent(
        val sequence: Long,
        val event: ScanProgressEvent,
    )

    private val stateLock = Any()
    private var sequenceCounter = 0L

    private val _events = MutableSharedFlow<SequencedScanEvent>(
        extraBufferCapacity = 256,
        onBufferOverflow = BufferOverflow.DROP_OLDEST,
    )

    private val _activeByLibrary = MutableStateFlow<Map<String, ScanProgressEvent>>(emptyMap())
    val activeByLibrary: StateFlow<Map<String, ScanProgressEvent>> = _activeByLibrary.asStateFlow()

    fun publish(event: ScanProgressEvent) {
        val isTerminal = event.phase == ScanPhase.COMPLETED ||
            event.phase == ScanPhase.FAILED ||
            event.phase == ScanPhase.CANCELLED
        synchronized(stateLock) {
            val seq = ++sequenceCounter
            val current = _activeByLibrary.value
            _activeByLibrary.value = if (isTerminal) {
                current - event.libraryId
            } else {
                current + (event.libraryId to event)
            }
            _events.tryEmit(SequencedScanEvent(sequence = seq, event = event))
        }
    }

    /**
     * Subscribes before taking the active snapshot so fast scans completing in between are never missed.
     */
    fun subscribe(libraryId: String? = null): Flow<ScanStreamItem> = channelFlow {
        val live = Channel<SequencedScanEvent>(
            capacity = 128,
            onBufferOverflow = BufferOverflow.DROP_OLDEST,
        )
        val subscribed = CompletableDeferred<Unit>()
        val collector = launch {
            _events
                .onSubscription { subscribed.complete(Unit) }
                .collect { item ->
                    if (libraryId == null || item.event.libraryId == libraryId) {
                        live.trySend(item)
                    }
                }
        }
        try {
            subscribed.await()
            val (snapshotSeq, activeScans) = synchronized(stateLock) {
                val all = _activeByLibrary.value.values.toList()
                val filtered = if (libraryId != null) all.filter { it.libraryId == libraryId } else all
                sequenceCounter to filtered
            }
            send(ScanStreamItem.Snapshot(activeScans))
            for (item in live) {
                if (item.sequence <= snapshotSeq) continue
                send(ScanStreamItem.Progress(item.sequence, item.event))
            }
        } finally {
            collector.cancel()
            live.close()
        }
    }

    fun clearActive(libraryId: String) {
        synchronized(stateLock) {
            _activeByLibrary.value -= libraryId
        }
    }
}
