import type { TrackResponse } from '@miusk/shared'

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const PLAYER_STORAGE_VERSION = 1
export const MAX_PERSISTED_QUEUE_LENGTH = 500
export const PROGRESS_PERSIST_INTERVAL_MS = 4000
export const MUTED_STORAGE_KEY = 'miusk.player.muted'

const QUEUE_FALLBACK_LIMITS = [
  MAX_PERSISTED_QUEUE_LENGTH,
  200,
  50,
  10,
  1,
] as const

export interface PersistedQueueWindow {
  start: number
  length: number
}

export interface PersistedQueueSnapshot {
  version: 1
  tracks: TrackResponse[]
  updatedAt: number
}

export interface PersistedCursorInput {
  currentIndex: number
  currentTrackId: string
  currentTime: number
  scrobbled: boolean
}

export interface PersistedCursorSnapshot extends PersistedCursorInput {
  version: 1
  updatedAt: number
}

export interface RestoredPlaybackState {
  queue: TrackResponse[]
  currentIndex: number
  currentTime: number
  scrobbled: boolean
}

export function getQueueStorageKey(userId: string): string {
  return `miusk.player.queue.v1:${userId}`
}

export function getCursorStorageKey(userId: string): string {
  return `miusk.player.cursor.v1:${userId}`
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function isStoredTrack(value: unknown): value is TrackResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    typeof record.title === 'string' &&
    typeof record.displayArtist === 'string' &&
    typeof record.durationMs === 'number' &&
    Number.isFinite(record.durationMs) &&
    record.durationMs >= 0 &&
    typeof record.streamUrl === 'string'
  )
}

export function readStoredMuted(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage)
  if (!target) return false
  try {
    return target.getItem(MUTED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function writeStoredMuted(
  muted: boolean,
  storage?: StorageLike | null,
): void {
  const target = resolveStorage(storage)
  if (!target) return
  try {
    target.setItem(MUTED_STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // Ignore storage errors (private mode / quota).
  }
}

export function clampRestoredTime(seconds: number, durationMs: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0
  if (durationMs > 0 && Number.isFinite(durationMs)) {
    const durationSec = durationMs / 1000
    if (durationSec <= 1) return 0
    return Math.min(seconds, Math.max(0, durationSec - 0.5))
  }
  return seconds
}

export function sliceQueueWindow(
  queue: readonly TrackResponse[],
  currentIndex: number,
  maxLength: number,
): { tracks: TrackResponse[]; start: number; mappedIndex: number } {
  if (queue.length === 0 || maxLength <= 0) {
    return { tracks: [], start: 0, mappedIndex: -1 }
  }
  const safeIndex = Math.min(Math.max(currentIndex, 0), queue.length - 1)
  if (queue.length <= maxLength) {
    return { tracks: queue.slice(), start: 0, mappedIndex: safeIndex }
  }
  const before = Math.floor(maxLength / 4)
  const start = Math.min(
    Math.max(0, safeIndex - before),
    queue.length - maxLength,
  )
  return {
    tracks: queue.slice(start, start + maxLength),
    start,
    mappedIndex: safeIndex - start,
  }
}

export function clearPersistedPlayback(
  userId: string,
  storage?: StorageLike | null,
): void {
  if (!userId) return
  const target = resolveStorage(storage)
  if (!target) return
  try {
    target.removeItem(getQueueStorageKey(userId))
  } catch {
    // Ignore storage errors.
  }
  try {
    target.removeItem(getCursorStorageKey(userId))
  } catch {
    // Ignore storage errors.
  }
}

export function savePersistedQueue(
  userId: string,
  queue: readonly TrackResponse[],
  currentIndex: number,
  storage?: StorageLike | null,
): PersistedQueueWindow | null {
  if (!userId) return null
  const target = resolveStorage(storage)
  if (!target) return null
  if (queue.length === 0 || currentIndex < 0) {
    clearPersistedPlayback(userId, target)
    return { start: 0, length: 0 }
  }

  const queueKey = getQueueStorageKey(userId)
  const candidateLimits: number[] = []
  for (const limit of QUEUE_FALLBACK_LIMITS) {
    const capped = Math.min(limit, queue.length)
    if (capped > 0 && !candidateLimits.includes(capped)) {
      candidateLimits.push(capped)
    }
  }
  if (!candidateLimits.includes(1)) {
    candidateLimits.push(1)
  }

  const updatedAt = Date.now()
  for (const limit of candidateLimits) {
    const { tracks, start } = sliceQueueWindow(queue, currentIndex, limit)
    const snapshot: PersistedQueueSnapshot = {
      version: PLAYER_STORAGE_VERSION,
      tracks,
      updatedAt,
    }
    try {
      target.setItem(queueKey, JSON.stringify(snapshot))
      return { start, length: tracks.length }
    } catch {
      // Retry with a smaller window on QuotaExceededError or write failure.
    }
  }

  return null
}

export function savePersistedCursor(
  userId: string,
  cursor: PersistedCursorInput,
  storage?: StorageLike | null,
): boolean {
  if (!userId || cursor.currentIndex < 0 || cursor.currentTrackId.length === 0) {
    return false
  }
  const target = resolveStorage(storage)
  if (!target) return false
  const currentTime =
    Number.isFinite(cursor.currentTime) && cursor.currentTime > 0
      ? cursor.currentTime
      : 0
  const snapshot: PersistedCursorSnapshot = {
    version: PLAYER_STORAGE_VERSION,
    currentIndex: cursor.currentIndex,
    currentTrackId: cursor.currentTrackId,
    currentTime,
    scrobbled: Boolean(cursor.scrobbled),
    updatedAt: Date.now(),
  }
  try {
    target.setItem(getCursorStorageKey(userId), JSON.stringify(snapshot))
    return true
  } catch {
    return false
  }
}

export function loadPersistedPlayback(
  userId: string,
  storage?: StorageLike | null,
): RestoredPlaybackState | null {
  if (!userId) return null
  const target = resolveStorage(storage)
  if (!target) return null

  try {
    const rawQueue = target.getItem(getQueueStorageKey(userId))
    if (!rawQueue) return null
    const parsedQueue: unknown = JSON.parse(rawQueue)
    if (typeof parsedQueue !== 'object' || parsedQueue === null) return null
    const queueRecord = parsedQueue as Record<string, unknown>
    if (
      queueRecord.version !== PLAYER_STORAGE_VERSION ||
      !Array.isArray(queueRecord.tracks)
    ) {
      return null
    }
    const tracks = queueRecord.tracks.filter(isStoredTrack)
    if (tracks.length === 0) return null

    const rawCursor = target.getItem(getCursorStorageKey(userId))
    if (rawCursor) {
      const parsedCursor: unknown = JSON.parse(rawCursor)
      if (typeof parsedCursor === 'object' && parsedCursor !== null) {
        const cursorRecord = parsedCursor as Record<string, unknown>
        if (
          cursorRecord.version === PLAYER_STORAGE_VERSION &&
          typeof cursorRecord.currentTrackId === 'string' &&
          cursorRecord.currentTrackId.length > 0
        ) {
          const rawIndex = cursorRecord.currentIndex
          const rawTime =
            typeof cursorRecord.currentTime === 'number'
              ? cursorRecord.currentTime
              : 0
          const scrobbled = Boolean(cursorRecord.scrobbled)

          let resolvedIndex = -1
          if (
            typeof rawIndex === 'number' &&
            Number.isInteger(rawIndex) &&
            rawIndex >= 0 &&
            rawIndex < tracks.length &&
            tracks[rawIndex].id === cursorRecord.currentTrackId
          ) {
            resolvedIndex = rawIndex
          } else {
            resolvedIndex = tracks.findIndex(
              (item) => item.id === cursorRecord.currentTrackId,
            )
          }

          if (resolvedIndex >= 0) {
            const track = tracks[resolvedIndex]
            return {
              queue: tracks,
              currentIndex: resolvedIndex,
              currentTime: clampRestoredTime(rawTime, track.durationMs),
              scrobbled,
            }
          }
        }
      }
    }

    return {
      queue: tracks,
      currentIndex: 0,
      currentTime: 0,
      scrobbled: false,
    }
  } catch {
    return null
  }
}
