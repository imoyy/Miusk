package com.youmy.library.scanner

import com.youmy.library.ScanPhase
import com.youmy.library.ScanProgressEvent
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * Broadcasts live scan progress events for Ktor SSE streaming and stores latest snapshots per library.
 */
class ScanEventBus {
    private val _events = MutableSharedFlow<ScanProgressEvent>(extraBufferCapacity = 64)
    val events: SharedFlow<ScanProgressEvent> = _events.asSharedFlow()

    private val _activeByLibrary = MutableStateFlow<Map<String, ScanProgressEvent>>(emptyMap())
    val activeByLibrary: StateFlow<Map<String, ScanProgressEvent>> = _activeByLibrary.asStateFlow()

    fun publish(event: ScanProgressEvent) {
        val isTerminal = event.phase == ScanPhase.COMPLETED ||
            event.phase == ScanPhase.FAILED ||
            event.phase == ScanPhase.CANCELLED
        _activeByLibrary.update { current ->
            if (isTerminal) current - event.libraryId else current + (event.libraryId to event)
        }
        _events.tryEmit(event)
    }
}
