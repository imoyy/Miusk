import { describe, expect, test } from 'bun:test'
import type { TrackResponse } from '@miusk/shared'
import {
  clampRestoredTime,
  clearPersistedPlayback,
  getCursorStorageKey,
  getQueueStorageKey,
  loadPersistedPlayback,
  MUTED_STORAGE_KEY,
  readStoredMuted,
  savePersistedCursor,
  savePersistedQueue,
  sliceQueueWindow,
  writeStoredMuted,
} from './player-storage'
import { createPlaybackWriter } from './playback-writer'
import type { StorageLike } from './player-storage'

function createMemoryStorage(maxBytes?: number): StorageLike & {
  data: Map<string, string>
} {
  const data = new Map<string, string>()
  return {
    data,
    getItem(key: string): string | null {
      return data.get(key) ?? null
    },
    setItem(key: string, value: string): void {
      if (maxBytes !== undefined && value.length > maxBytes) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
      data.set(key, value)
    },
    removeItem(key: string): void {
      data.delete(key)
    },
  }
}

function createThrowingStorage(): StorageLike {
  return {
    getItem() {
      throw new Error('storage disabled')
    },
    setItem() {
      throw new Error('storage disabled')
    },
    removeItem() {
      throw new Error('storage disabled')
    },
  }
}

function makeTrack(id: string, durationMs = 180_000): TrackResponse {
  return {
    id,
    libraryId: 'lib-1',
    relativePath: `Artist/${id}.flac`,
    directoryPath: 'Artist',
    mediaType: 'MUSIC',
    storageType: 'LOCAL',
    fileSize: 10_000_000,
    fileMtimeMs: 1_700_000_000_000,
    missingSince: null,
    title: `Track ${id}`,
    sortTitle: `Track ${id}`,
    albumId: 'album-1',
    displayArtist: 'Artist',
    displayAlbumArtist: 'Artist',
    trackNumber: 1,
    trackTotal: 10,
    discNumber: 1,
    discTotal: 1,
    discSubtitle: null,
    year: 2024,
    releaseDate: '2024-01-01',
    originalYear: 2024,
    bpm: 120,
    comment: null,
    grouping: null,
    musicbrainzRecordingId: null,
    musicbrainzTrackId: null,
    durationMs,
    bitrateKbps: 900,
    sampleRate: 44100,
    bitDepth: 16,
    channels: 2,
    containerFormat: 'flac',
    codec: 'flac',
    mimeType: 'audio/flac',
    isLossless: true,
    rgTrackGain: null,
    rgTrackPeak: null,
    rgAlbumGain: null,
    rgAlbumPeak: null,
    artworkId: null,
    artworkUrl: null,
    streamUrl: `/api/v1/tracks/${id}/stream`,
    hasEmbeddedCover: false,
    hasLyrics: false,
    metadataSource: 'FILE_TAG',
    writebackStatus: 'SYNCED',
    lastWrittenAt: null,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
  }
}

describe('muted storage helpers', () => {
  test('round-trips muted flag and defaults to false', () => {
    const storage = createMemoryStorage()
    expect(readStoredMuted(storage)).toBe(false)

    writeStoredMuted(true, storage)
    expect(readStoredMuted(storage)).toBe(true)

    writeStoredMuted(false, storage)
    expect(readStoredMuted(storage)).toBe(false)

    storage.setItem(MUTED_STORAGE_KEY, 'unexpected')
    expect(readStoredMuted(storage)).toBe(false)
  })

  test('handles throwing or unavailable storage safely', () => {
    const broken = createThrowingStorage()
    expect(readStoredMuted(broken)).toBe(false)
    expect(() => writeStoredMuted(true, broken)).not.toThrow()
    expect(readStoredMuted(null)).toBe(false)
    expect(() => writeStoredMuted(true, null)).not.toThrow()
  })
})

describe('clampRestoredTime', () => {
  test('returns 0 for non-finite or non-positive values', () => {
    expect(clampRestoredTime(-5, 180_000)).toBe(0)
    expect(clampRestoredTime(0, 180_000)).toBe(0)
    expect(clampRestoredTime(Number.NaN, 180_000)).toBe(0)
    expect(clampRestoredTime(Number.POSITIVE_INFINITY, 180_000)).toBe(0)
  })

  test('preserves values within duration and clamps near the end', () => {
    expect(clampRestoredTime(42.5, 180_000)).toBe(42.5)
    expect(clampRestoredTime(179.9, 180_000)).toBe(179.5)
    expect(clampRestoredTime(250, 180_000)).toBe(179.5)
  })

  test('returns 0 for sub-second tracks and preserves value when duration is unknown', () => {
    expect(clampRestoredTime(0.4, 800)).toBe(0)
    expect(clampRestoredTime(0.5, 1000)).toBe(0)
    expect(clampRestoredTime(33.2, 0)).toBe(33.2)
  })
})

describe('sliceQueueWindow', () => {
  test('handles empty queue and queues within maxLength', () => {
    expect(sliceQueueWindow([], 0, 10)).toEqual({
      tracks: [],
      start: 0,
      mappedIndex: -1,
    })

    const queue = [makeTrack('a'), makeTrack('b'), makeTrack('c')]
    const result = sliceQueueWindow(queue, 2, 10)
    expect(result.start).toBe(0)
    expect(result.mappedIndex).toBe(2)
    expect(result.tracks.map((t) => t.id)).toEqual(['a', 'b', 'c'])
  })

  test('keeps active track centered toward start across boundaries', () => {
    const queue = Array.from({ length: 100 }, (_, i) => makeTrack(`t-${i}`))

    for (const currentIndex of [0, 5, 50, 95, 99]) {
      const result = sliceQueueWindow(queue, currentIndex, 20)
      expect(result.tracks).toHaveLength(20)
      expect(result.start + result.mappedIndex).toBe(currentIndex)
      expect(result.tracks[result.mappedIndex].id).toBe(queue[currentIndex].id)
    }
  })
})

describe('persisted queue and cursor storage', () => {
  test('round-trips playback state scoped by userId', () => {
    const storage = createMemoryStorage()
    const queueA = [makeTrack('a1'), makeTrack('a2'), makeTrack('a3')]
    const queueB = [makeTrack('b1')]

    expect(savePersistedQueue('user-a', queueA, 1, storage)).toEqual({
      start: 0,
      length: 3,
    })
    expect(
      savePersistedCursor(
        'user-a',
        {
          currentIndex: 1,
          currentTrackId: 'a2',
          currentTime: 64.5,
          scrobbled: true,
        },
        storage,
      ),
    ).toBe(true)

    expect(savePersistedQueue('user-b', queueB, 0, storage)).toEqual({
      start: 0,
      length: 1,
    })
    expect(
      savePersistedCursor(
        'user-b',
        {
          currentIndex: 0,
          currentTrackId: 'b1',
          currentTime: 12,
          scrobbled: false,
        },
        storage,
      ),
    ).toBe(true)

    expect(loadPersistedPlayback('user-a', storage)).toEqual({
      queue: queueA,
      currentIndex: 1,
      currentTime: 64.5,
      scrobbled: true,
    })
    expect(loadPersistedPlayback('user-b', storage)).toEqual({
      queue: queueB,
      currentIndex: 0,
      currentTime: 12,
      scrobbled: false,
    })
  })

  test('restores exact index for duplicate track IDs', () => {
    const storage = createMemoryStorage()
    const queue = [makeTrack('dup'), makeTrack('other'), makeTrack('dup')]

    savePersistedQueue('user-1', queue, 2, storage)
    savePersistedCursor(
      'user-1',
      {
        currentIndex: 2,
        currentTrackId: 'dup',
        currentTime: 25,
        scrobbled: false,
      },
      storage,
    )

    const restored = loadPersistedPlayback('user-1', storage)
    expect(restored?.currentIndex).toBe(2)
    expect(restored?.currentTime).toBe(25)
  })

  test('falls back to matching track id or index 0 when cursor diverges', () => {
    const storage = createMemoryStorage()
    const queue = [makeTrack('t1'), makeTrack('t2'), makeTrack('t3')]
    savePersistedQueue('user-1', queue, 0, storage)

    savePersistedCursor(
      'user-1',
      {
        currentIndex: 0,
        currentTrackId: 't3',
        currentTime: 40,
        scrobbled: true,
      },
      storage,
    )
    expect(loadPersistedPlayback('user-1', storage)).toEqual({
      queue,
      currentIndex: 2,
      currentTime: 40,
      scrobbled: true,
    })

    savePersistedCursor(
      'user-1',
      {
        currentIndex: 1,
        currentTrackId: 'missing-track',
        currentTime: 90,
        scrobbled: true,
      },
      storage,
    )
    expect(loadPersistedPlayback('user-1', storage)).toEqual({
      queue,
      currentIndex: 0,
      currentTime: 0,
      scrobbled: false,
    })
  })

  test('returns null for corrupted JSON, wrong version, or invalid track entries', () => {
    const storage = createMemoryStorage()

    storage.setItem(getQueueStorageKey('user-1'), '{not-json')
    expect(loadPersistedPlayback('user-1', storage)).toBeNull()

    storage.setItem(
      getQueueStorageKey('user-1'),
      JSON.stringify({ version: 2, tracks: [makeTrack('t1')], updatedAt: 0 }),
    )
    expect(loadPersistedPlayback('user-1', storage)).toBeNull()

    storage.setItem(
      getQueueStorageKey('user-1'),
      JSON.stringify({
        version: 1,
        tracks: [{ id: '', title: 'bad' }, { title: 'no-id' }],
        updatedAt: 0,
      }),
    )
    expect(loadPersistedPlayback('user-1', storage)).toBeNull()
  })

  test('shrinks window progressively on QuotaExceededError and returns null if even 1 track fails', () => {
    const queue = Array.from({ length: 600 }, (_, i) => makeTrack(`t-${i}`))
    const singleSize = JSON.stringify({
      version: 1,
      tracks: [queue[300]],
      updatedAt: Date.now(),
    }).length

    // Allow roughly 15 tracks, forcing 500 -> 200 -> 50 -> 10.
    const storage = createMemoryStorage(singleSize * 15)
    const saved = savePersistedQueue('user-1', queue, 300, storage)
    expect(saved).not.toBeNull()
    expect(saved?.length).toBe(10)
    expect(saved && queue[300].id).toBe(
      queue[saved.start + (300 - saved.start)].id,
    )

    const tinyStorage = createMemoryStorage(10)
    expect(savePersistedQueue('user-1', queue, 300, tinyStorage)).toBeNull()
  })

  test('clearPersistedPlayback removes only target user queue and cursor keys', () => {
    const storage = createMemoryStorage()
    writeStoredMuted(true, storage)
    savePersistedQueue('user-a', [makeTrack('a1')], 0, storage)
    savePersistedCursor(
      'user-a',
      { currentIndex: 0, currentTrackId: 'a1', currentTime: 10, scrobbled: false },
      storage,
    )
    savePersistedQueue('user-b', [makeTrack('b1')], 0, storage)
    savePersistedCursor(
      'user-b',
      { currentIndex: 0, currentTrackId: 'b1', currentTime: 20, scrobbled: false },
      storage,
    )

    clearPersistedPlayback('user-a', storage)

    expect(storage.getItem(getQueueStorageKey('user-a'))).toBeNull()
    expect(storage.getItem(getCursorStorageKey('user-a'))).toBeNull()
    expect(storage.getItem(getQueueStorageKey('user-b'))).not.toBeNull()
    expect(storage.getItem(getCursorStorageKey('user-b'))).not.toBeNull()
    expect(readStoredMuted(storage)).toBe(true)
  })
})

describe('playback writer ownership', () => {
  const queue = [makeTrack('a'), makeTrack('b')]
  const cursor = {
    currentIndex: 1,
    currentTrackId: 'b',
    currentTime: 28,
    scrobbled: false,
  }

  test('passive restoration and stale pagehide cannot overwrite the active tab', () => {
    const storage = createMemoryStorage()
    const first = createPlaybackWriter('user', storage)
    const second = createPlaybackWriter('user', storage)
    first.claim()
    first.save(queue, cursor)
    second.save(queue, { ...cursor, currentTime: 0 })
    expect(loadPersistedPlayback('user', storage)?.currentTime).toBe(28)

    const other = [makeTrack('c')]
    second.claim()
    second.save(other, { ...cursor, currentIndex: 0, currentTrackId: 'c' })
    first.save(queue, cursor)
    expect(loadPersistedPlayback('user', storage)?.queue).toEqual(other)

    first.claim()
    first.save(queue, cursor)
    expect(loadPersistedPlayback('user', storage)).toEqual({
      queue, currentIndex: 1, currentTime: 28, scrobbled: false,
    })
  })

  test('explicitly clearing a restored queue prevents stale saves from reviving it', () => {
    const storage = createMemoryStorage()
    const first = createPlaybackWriter('user', storage)
    first.claim()
    first.save(queue, cursor)
    createPlaybackWriter('user', storage).clear()
    first.save(queue, cursor)
    expect(loadPersistedPlayback('user', storage)).toBeNull()
  })

  test('disabled storage does not interrupt player controls', () => {
    const writer = createPlaybackWriter('user', createThrowingStorage())
    writer.claim()
    writer.save(queue, cursor)
    writer.clear()
  })
})
