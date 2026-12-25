import { useEffect, useMemo, useRef, useState } from 'react'
import type { ScanEventSnapshot, ScanProgressEvent } from '@miusk/shared'

export type ScanStreamConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'closed'

const TERMINAL_PHASES = new Set<ScanProgressEvent['phase']>([
  'COMPLETED',
  'FAILED',
  'CANCELLED',
])

function toLibraryMap(
  events: ScanProgressEvent[],
): Map<string, ScanProgressEvent> {
  const map = new Map<string, ScanProgressEvent>()
  for (const event of events) {
    if (!TERMINAL_PHASES.has(event.phase)) {
      map.set(event.libraryId, event)
    }
  }
  return map
}

export interface UseScanEventsOptions {
  enabled: boolean
  initialActiveScans: ScanProgressEvent[]
  onScanTerminal?: (event: ScanProgressEvent) => void
  onSnapshotSync?: () => void
}

export function useScanEvents({
  enabled,
  initialActiveScans,
  onScanTerminal,
  onSnapshotSync,
}: UseScanEventsOptions) {
  const [activeScanByLibrary, setActiveScanByLibrary] = useState<
    Map<string, ScanProgressEvent>
  >(() => toLibraryMap(initialActiveScans))
  const [connectionState, setConnectionState] =
    useState<ScanStreamConnectionState>(enabled ? 'connecting' : 'idle')

  const onTerminalRef = useRef(onScanTerminal)
  const onSnapshotSyncRef = useRef(onSnapshotSync)
  onTerminalRef.current = onScanTerminal
  onSnapshotSyncRef.current = onSnapshotSync

  useEffect(() => {
    if (!enabled) {
      setConnectionState('idle')
      return
    }

    setConnectionState('connecting')
    const source = new EventSource('/api/scans/events')

    source.onopen = () => {
      setConnectionState('connected')
    }

    source.addEventListener('snapshot', (message) => {
      try {
        const snapshot = JSON.parse(message.data) as ScanEventSnapshot
        const next = toLibraryMap(snapshot.activeScans ?? [])
        let lostActive = false
        setActiveScanByLibrary((prev) => {
          for (const libId of prev.keys()) {
            if (!next.has(libId)) {
              lostActive = true
              break
            }
          }
          return next
        })
        if (lostActive) {
          onSnapshotSyncRef.current?.()
        }
      } catch {
        // Ignore malformed snapshot frame
      }
    })

    source.addEventListener('scan_progress', (message) => {
      try {
        const event = JSON.parse(message.data) as ScanProgressEvent
        if (TERMINAL_PHASES.has(event.phase)) {
          setActiveScanByLibrary((prev) => {
            if (!prev.has(event.libraryId)) return prev
            const next = new Map(prev)
            next.delete(event.libraryId)
            return next
          })
          onTerminalRef.current?.(event)
        } else {
          setActiveScanByLibrary((prev) => {
            const next = new Map(prev)
            next.set(event.libraryId, event)
            return next
          })
        }
      } catch {
        // Ignore malformed progress frame
      }
    })

    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) {
        setConnectionState('closed')
      } else {
        setConnectionState('reconnecting')
      }
    }

    return () => {
      source.close()
    }
  }, [enabled])

  const activeScans = useMemo(
    () => Array.from(activeScanByLibrary.values()),
    [activeScanByLibrary],
  )

  return { activeScans, activeScanByLibrary, connectionState }
}
