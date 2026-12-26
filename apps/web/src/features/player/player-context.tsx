import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useServerFn } from '@tanstack/react-start'
import type { ReactNode } from 'react'
import type { TrackResponse } from '@miusk/shared'
import { toastManager } from '@/components/ui/toast'
import { scrobbleTrackFn } from '@/server/collection.functions'
import {
  DEFAULT_PLAY_MODE,
  getNextPlayMode,
  parseStoredPlayMode,
  PLAY_MODE_STORAGE_KEY,
  resolveNextIndex,
  resolvePrevIndex,
} from './playback-mode'
import type { PlayMode } from './playback-mode'
import {
  clampRestoredTime,
  clearPersistedPlayback,
  loadPersistedPlayback,
  PROGRESS_PERSIST_INTERVAL_MS,
  readStoredMuted,
  savePersistedCursor,
  savePersistedQueue,
  writeStoredMuted,
} from './player-storage'
import type { PersistedQueueWindow } from './player-storage'

const VOLUME_STORAGE_KEY = 'miusk.player.volume'

function getTrackStreamUrl(trackId: string): string {
  return `/api/tracks/${encodeURIComponent(trackId)}/stream`
}

interface PlayerContextValue {
  queue: TrackResponse[]
  currentIndex: number
  currentTrack: TrackResponse | null
  isPlaying: boolean
  isLoading: boolean
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  playMode: PlayMode
  playTrack: (
    track: TrackResponse,
    nextQueue?: TrackResponse[],
    startIndex?: number,
  ) => void
  playQueue: (tracks: TrackResponse[], startIndex?: number) => void
  enqueueNext: (track: TrackResponse) => void
  appendToQueue: (track: TrackResponse) => void
  togglePlay: () => void
  next: () => void
  prev: () => void
  seek: (seconds: number) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  setPlayMode: (mode: PlayMode) => void
  cyclePlayMode: () => void
  getAudioElement: () => HTMLAudioElement | null
  jumpToIndex: (index: number) => void
  removeFromQueue: (index: number) => void
  clearQueue: () => void
  closePlayer: () => void
}

const PlayerContext = createContext<PlayerContextValue | null>(null)

function readStoredVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY)
    if (raw === null) return 0.85
    const parsed = Number.parseFloat(raw)
    if (!Number.isFinite(parsed)) return 0.85
    return Math.min(1, Math.max(0, parsed))
  } catch {
    return 0.85
  }
}

function readStoredPlayMode(): PlayMode {
  try {
    return parseStoredPlayMode(window.localStorage.getItem(PLAY_MODE_STORAGE_KEY))
  } catch {
    return DEFAULT_PLAY_MODE
  }
}

export function PlayerProvider({
  userId,
  children,
}: {
  userId: string
  children: ReactNode
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const doScrobble = useServerFn(scrobbleTrackFn)
  const scrobbledTrackIdRef = useRef<string | null>(null)
  const shouldAutoplayRef = useRef(false)
  const currentTrackIdRef = useRef<string | null>(null)
  const hydratedRef = useRef(false)
  const queueRef = useRef<TrackResponse[]>([])
  const currentIndexRef = useRef(-1)
  const persistedWindowRef = useRef<PersistedQueueWindow>({
    start: 0,
    length: 0,
  })
  const skipNextQueuePersistRef = useRef(false)
  const skipNextCursorPersistRef = useRef(false)
  const pendingRestoreRef = useRef<{
    trackId: string
    time: number
    scrobbled: boolean
  } | null>(null)
  const pendingSeekRef = useRef<{ trackId: string; time: number } | null>(null)
  const isPassiveRestoreLoadRef = useRef(false)
  const lastCursorPersistAtRef = useRef(0)

  const [queue, setQueue] = useState<TrackResponse[]>([])
  const [currentIndex, setCurrentIndex] = useState<number>(-1)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(0.85)
  const [muted, setMuted] = useState(false)
  const [playMode, setPlayModeState] = useState<PlayMode>(DEFAULT_PLAY_MODE)
  const [hydrated, setHydrated] = useState(false)

  const currentTrack =
    currentIndex >= 0 && currentIndex < queue.length
      ? queue[currentIndex]
      : null

  hydratedRef.current = hydrated
  queueRef.current = queue
  currentIndexRef.current = currentIndex
  currentTrackIdRef.current = currentTrack?.id ?? null

  const persistCursorNow = useCallback(
    (overrideTime?: number) => {
      if (!hydratedRef.current) return
      const activeQueue = queueRef.current
      const activeIndex = currentIndexRef.current
      const activeTrackId = currentTrackIdRef.current
      if (activeQueue.length === 0 || activeIndex < 0 || !activeTrackId) return

      let win = persistedWindowRef.current
      if (activeIndex < win.start || activeIndex >= win.start + win.length) {
        const nextWin = savePersistedQueue(userId, activeQueue, activeIndex)
        if (!nextWin) return
        win = nextWin
        persistedWindowRef.current = nextWin
      }

      const mappedIndex = activeIndex - win.start
      if (mappedIndex < 0 || mappedIndex >= win.length) return

      let time = 0
      if (overrideTime !== undefined && Number.isFinite(overrideTime)) {
        time = Math.max(0, overrideTime)
      } else if (pendingSeekRef.current?.trackId === activeTrackId) {
        time = pendingSeekRef.current.time
      } else if (
        audioRef.current &&
        audioRef.current.getAttribute('src') === getTrackStreamUrl(activeTrackId)
      ) {
        time = audioRef.current.currentTime
      }

      savePersistedCursor(userId, {
        currentIndex: mappedIndex,
        currentTrackId: activeTrackId,
        currentTime: time,
        scrobbled: scrobbledTrackIdRef.current === activeTrackId,
      })
      lastCursorPersistAtRef.current = Date.now()
    },
    [userId],
  )

  const applyPendingSeek = useCallback(
    (audio: HTMLAudioElement, forceClear = false) => {
      const pending = pendingSeekRef.current
      if (!pending || pending.trackId !== currentTrackIdRef.current) return
      if (audio.readyState < 1) return

      const target =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? clampRestoredTime(pending.time, audio.duration * 1000)
          : pending.time
      audio.currentTime = target
      setCurrentTime(target)
      if (
        forceClear ||
        target <= 0.1 ||
        Math.abs(audio.currentTime - target) < 1
      ) {
        pendingSeekRef.current = null
      }
    },
    [],
  )

  // Hydrate persisted player preferences and playback state safely on client.
  useEffect(() => {
    setVolumeState(readStoredVolume())
    setMuted(readStoredMuted())
    setPlayModeState(readStoredPlayMode())

    const restored = loadPersistedPlayback(userId)
    if (restored) {
      const track = restored.queue[restored.currentIndex]
      shouldAutoplayRef.current = false
      pendingRestoreRef.current = {
        trackId: track.id,
        time: restored.currentTime,
        scrobbled: restored.scrobbled,
      }
      persistedWindowRef.current = { start: 0, length: restored.queue.length }
      scrobbledTrackIdRef.current = restored.scrobbled ? track.id : null
      skipNextQueuePersistRef.current = true
      skipNextCursorPersistRef.current = true
      setQueue(restored.queue)
      setCurrentIndex(restored.currentIndex)
      setCurrentTime(restored.currentTime)
      setDuration(track.durationMs > 0 ? track.durationMs / 1000 : 0)
    }

    setHydrated(true)
  }, [userId])

  // Persist play mode changes on client.
  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(PLAY_MODE_STORAGE_KEY, playMode)
    } catch {
      // Ignore storage errors (private mode / quota).
    }
  }, [playMode, hydrated])

  // Sync volume & muted state to audio element.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = volume
    audio.muted = muted
    if (hydrated) {
      try {
        window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume))
      } catch {
        // Ignore storage errors (private mode / quota).
      }
      writeStoredMuted(muted)
    }
  }, [volume, muted, hydrated])

  // Load & optionally play when active track changes.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    if (!currentTrack) {
      // Initial mount runs this effect in the same commit right after hydration
      // sets pendingRestoreRef; skip cleanup so the queued restore isn't wiped.
      if (pendingRestoreRef.current) return
      pendingSeekRef.current = null
      isPassiveRestoreLoadRef.current = false
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      setIsPlaying(false)
      setIsLoading(false)
      setCurrentTime(0)
      setDuration(0)
      scrobbledTrackIdRef.current = null
      return
    }

    const nextSrc = getTrackStreamUrl(currentTrack.id)
    const isSameSrc = audio.getAttribute('src') === nextSrc
    if (!isSameSrc) {
      const pendingRestore = pendingRestoreRef.current
      if (pendingRestore && pendingRestore.trackId === currentTrack.id) {
        pendingRestoreRef.current = null
        scrobbledTrackIdRef.current = pendingRestore.scrobbled
          ? currentTrack.id
          : null
        pendingSeekRef.current =
          pendingRestore.time > 0
            ? { trackId: currentTrack.id, time: pendingRestore.time }
            : null
        isPassiveRestoreLoadRef.current = true
        setCurrentTime(pendingRestore.time)
        setDuration(
          currentTrack.durationMs > 0 ? currentTrack.durationMs / 1000 : 0,
        )
        // Do not lock the Play button while passive metadata loads on deferred mobile browsers.
        setIsLoading(false)
        audio.src = nextSrc
        audio.load()
      } else {
        pendingRestoreRef.current = null
        pendingSeekRef.current = null
        isPassiveRestoreLoadRef.current = false
        scrobbledTrackIdRef.current = null
        setCurrentTime(0)
        setDuration(
          currentTrack.durationMs > 0 ? currentTrack.durationMs / 1000 : 0,
        )
        setIsLoading(true)
        audio.src = nextSrc
        audio.load()
      }
    }

    if (shouldAutoplayRef.current) {
      shouldAutoplayRef.current = false
      void audio.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setIsPlaying(false)
        setIsLoading(false)
      })
    }
  }, [currentTrack?.id])

  // Persist queue snapshot on mutations (declared after audio track-change effect).
  useEffect(() => {
    if (!hydrated) return
    if (skipNextQueuePersistRef.current) {
      skipNextQueuePersistRef.current = false
      return
    }
    if (queue.length === 0) {
      clearPersistedPlayback(userId)
      persistedWindowRef.current = { start: 0, length: 0 }
      return
    }
    const saved = savePersistedQueue(userId, queue, currentIndexRef.current)
    if (saved) {
      persistedWindowRef.current = saved
      persistCursorNow()
    }
  }, [queue, hydrated, userId, persistCursorNow])

  // Persist playback cursor when active index or track changes.
  useEffect(() => {
    if (!hydrated) return
    if (skipNextCursorPersistRef.current) {
      skipNextCursorPersistRef.current = false
      return
    }
    if (currentIndex >= 0 && currentTrack?.id) {
      persistCursorNow()
    }
  }, [currentIndex, currentTrack?.id, hydrated, persistCursorNow])

  // Flush playback cursor reliably before reload, hide, or unmount.
  useEffect(() => {
    if (!hydrated) return
    const onPageHide = () => {
      persistCursorNow()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        persistCursorNow()
      }
    }
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (hydratedRef.current) {
        persistCursorNow()
      }
    }
  }, [hydrated, persistCursorNow])

  const playQueue = useCallback(
    (tracks: TrackResponse[], startIndex = 0) => {
      if (tracks.length === 0) return
      const safeIndex = Math.min(Math.max(startIndex, 0), tracks.length - 1)
      const target = tracks[safeIndex]
      const audio = audioRef.current

      pendingRestoreRef.current = null
      isPassiveRestoreLoadRef.current = false

      if (target.id === currentTrackIdRef.current && audio) {
        setQueue(tracks)
        setCurrentIndex(safeIndex)
        if (audio.error) {
          audio.load()
        }
        if (audio.paused) {
          if (audio.readyState < 3) {
            setIsLoading(true)
          }
          void audio.play().catch((err: unknown) => {
            if (err instanceof DOMException && err.name === 'AbortError') return
            setIsLoading(false)
            setIsPlaying(false)
          })
        } else {
          pendingSeekRef.current = null
          audio.currentTime = 0
          setCurrentTime(0)
          persistCursorNow(0)
          void audio.play().catch(() => {})
        }
        return
      }

      pendingSeekRef.current = null
      shouldAutoplayRef.current = true
      setQueue(tracks)
      setCurrentIndex(safeIndex)
    },
    [persistCursorNow],
  )

  const playTrack = useCallback(
    (track: TrackResponse, nextQueue?: TrackResponse[], startIndex?: number) => {
      if (nextQueue && nextQueue.length > 0) {
        const idx =
          startIndex !== undefined
            ? startIndex
            : nextQueue.findIndex((item) => item.id === track.id)
        playQueue(nextQueue, idx >= 0 ? idx : 0)
        return
      }
      playQueue([track], 0)
    },
    [playQueue],
  )

  const enqueueNext = useCallback((track: TrackResponse) => {
    setQueue((prev) => {
      if (prev.length === 0) {
        shouldAutoplayRef.current = true
        setCurrentIndex(0)
        return [track]
      }
      const next = prev.slice()
      const insertAt = Math.min(
        Math.max(currentIndex + 1, 0),
        next.length,
      )
      next.splice(insertAt, 0, track)
      return next
    })
    toastManager.add({
      title: '已加入下一首播放',
      description: track.title,
      type: 'success',
    })
  }, [currentIndex])

  const appendToQueue = useCallback((track: TrackResponse) => {
    setQueue((prev) => {
      if (prev.length === 0) {
        shouldAutoplayRef.current = true
        setCurrentIndex(0)
        return [track]
      }
      return [...prev, track]
    })
    toastManager.add({
      title: '已加入播放队列',
      description: track.title,
      type: 'success',
    })
  }, [])

  const togglePlay = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !currentTrack) return
    if (audio.paused) {
      isPassiveRestoreLoadRef.current = false
      if (audio.error) {
        audio.load()
      }
      if (audio.readyState < 3) {
        setIsLoading(true)
      }
      void audio.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setIsLoading(false)
        if (!audio.error) {
          toastManager.add({
            title: '无法播放音频',
            description: '请确认浏览器的自动播放权限或文件状态。',
            type: 'error',
          })
        }
      })
    } else {
      audio.pause()
    }
  }, [currentTrack])

  const replayCurrentTrack = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    pendingSeekRef.current = null
    isPassiveRestoreLoadRef.current = false
    scrobbledTrackIdRef.current = null
    audio.currentTime = 0
    setCurrentTime(0)
    persistCursorNow(0)
    void audio.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setIsPlaying(false)
      setIsLoading(false)
    })
  }, [persistCursorNow])

  const advanceTrack = useCallback(
    (reason: 'ended' | 'manual') => {
      const transition = resolveNextIndex({
        queueLength: queue.length,
        currentIndex,
        mode: playMode,
        reason,
      })
      if (!transition) return
      if (transition.replayCurrent) {
        replayCurrentTrack()
        return
      }
      shouldAutoplayRef.current = true
      setCurrentIndex(transition.index)
    },
    [queue.length, currentIndex, playMode, replayCurrentTrack],
  )

  const next = useCallback(() => {
    advanceTrack('manual')
  }, [advanceTrack])

  const handleTrackEnded = useCallback(() => {
    advanceTrack('ended')
  }, [advanceTrack])

  const prev = useCallback(() => {
    const audio = audioRef.current
    const effectiveTime =
      pendingSeekRef.current?.trackId === currentTrackIdRef.current
        ? pendingSeekRef.current.time
        : (audio?.currentTime ?? 0)
    if (effectiveTime > 3) {
      pendingSeekRef.current = null
      if (audio && audio.readyState >= 1) {
        audio.currentTime = 0
      }
      setCurrentTime(0)
      persistCursorNow(0)
      return
    }
    const transition = resolvePrevIndex({
      queueLength: queue.length,
      currentIndex,
      mode: playMode,
    })
    if (!transition) return
    if (transition.replayCurrent) {
      pendingSeekRef.current = null
      if (audio && audio.readyState >= 1) {
        audio.currentTime = 0
      }
      setCurrentTime(0)
      persistCursorNow(0)
      return
    }
    shouldAutoplayRef.current = true
    setCurrentIndex(transition.index)
  }, [queue.length, currentIndex, playMode, persistCursorNow])

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current
      if (!audio || !Number.isFinite(seconds)) return
      const max =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : duration
      const clamped = max > 0 ? Math.min(Math.max(seconds, 0), max) : 0
      isPassiveRestoreLoadRef.current = false
      if (audio.readyState >= 1) {
        pendingSeekRef.current = null
        audio.currentTime = clamped
      } else if (currentTrackIdRef.current) {
        pendingSeekRef.current = {
          trackId: currentTrackIdRef.current,
          time: clamped,
        }
      }
      setCurrentTime(clamped)
      persistCursorNow(clamped)
    },
    [duration, persistCursorNow],
  )

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = Math.min(1, Math.max(0, nextVolume))
    setVolumeState(clamped)
    if (clamped > 0) {
      setMuted(false)
    }
  }, [])

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev)
  }, [])

  const setPlayMode = useCallback((mode: PlayMode) => {
    setPlayModeState(mode)
  }, [])

  const cyclePlayMode = useCallback(() => {
    setPlayModeState((prev) => getNextPlayMode(prev))
  }, [])

  const getAudioElement = useCallback(() => audioRef.current, [])

  const jumpToIndex = useCallback(
    (index: number) => {
      if (index < 0 || index >= queue.length) return
      if (index === currentIndex) {
        togglePlay()
        return
      }
      shouldAutoplayRef.current = true
      setCurrentIndex(index)
    },
    [queue.length, currentIndex, togglePlay],
  )

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => {
      if (index < 0 || index >= prev.length) return prev
      const updated = prev.filter((_, i) => i !== index)
      setCurrentIndex((prevIdx) => {
        if (updated.length === 0) return -1
        if (index < prevIdx) return prevIdx - 1
        if (index === prevIdx) {
          pendingSeekRef.current = null
          shouldAutoplayRef.current = isPlaying
          return Math.min(prevIdx, updated.length - 1)
        }
        return prevIdx
      })
      return updated
    })
  }, [isPlaying])

  const clearQueue = useCallback(() => {
    pendingRestoreRef.current = null
    pendingSeekRef.current = null
    isPassiveRestoreLoadRef.current = false
    setQueue([])
    setCurrentIndex(-1)
  }, [])

  const closePlayer = clearQueue

  const syncPositionState = useCallback(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return
    }
    const audio = audioRef.current
    if (!audio) return
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : 0
    if (total <= 0 || !navigator.mediaSession.setPositionState) return
    try {
      navigator.mediaSession.setPositionState({
        duration: total,
        playbackRate: audio.playbackRate > 0 ? audio.playbackRate : 1,
        position: Math.min(Math.max(audio.currentTime || 0, 0), total),
      })
    } catch {
      // Ignore invalid position state errors.
    }
  }, [])

  // 切歌、清空队列或登出后，系统播放器不能继续展示上一首的进度和封面。
  useEffect(() => {
    if (!navigator.mediaSession) return
    const session = navigator.mediaSession
    return () => {
      session.metadata = null
      session.playbackState = 'none'
      session.setPositionState?.()
    }
  }, [currentTrack?.id])

  // Media Session API integration.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return
    }
    const ms = navigator.mediaSession
    if (!currentTrack) return
    const artwork = currentTrack.artworkId
      ? [
          {
            src: `${window.location.origin}/api/artworks/${encodeURIComponent(currentTrack.artworkId)}`,
          },
        ]
      : []
    try {
      ms.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.displayArtist,
        artwork,
      })
    } catch {
      // Ignore MediaMetadata errors.
    }
    const SEEK_STEP_SECONDS = 10
    const safeSetAction = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ) => {
      try {
        ms.setActionHandler(action, handler)
      } catch {
        // Ignore unsupported action handlers.
      }
    }
    safeSetAction('play', () => {
      if (audioRef.current?.paused) togglePlay()
    })
    safeSetAction('pause', () => audioRef.current?.pause())
    safeSetAction('previoustrack', () => prev())
    safeSetAction('nexttrack', () => next())
    safeSetAction('seekbackward', (details) => {
      const audio = audioRef.current
      if (!audio) return
      seek(audio.currentTime - (details.seekOffset ?? SEEK_STEP_SECONDS))
      syncPositionState()
    })
    safeSetAction('seekforward', (details) => {
      const audio = audioRef.current
      if (!audio) return
      seek(audio.currentTime + (details.seekOffset ?? SEEK_STEP_SECONDS))
      syncPositionState()
    })
    safeSetAction('seekto', (details) => {
      if (typeof details.seekTime !== 'number' || !Number.isFinite(details.seekTime)) {
        return
      }
      seek(details.seekTime)
      syncPositionState()
    })
    return () => {
      safeSetAction('play', null)
      safeSetAction('pause', null)
      safeSetAction('previoustrack', null)
      safeSetAction('nexttrack', null)
      safeSetAction('seekbackward', null)
      safeSetAction('seekforward', null)
      safeSetAction('seekto', null)
    }
  }, [currentTrack, togglePlay, prev, next, seek, syncPositionState])

  // Sync playback state & periodic position calibration (1s while playing).
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return
    }
    const ms = navigator.mediaSession
    if (!currentTrack) {
      ms.playbackState = 'none'
      return
    }
    ms.playbackState = isPlaying ? 'playing' : 'paused'
    syncPositionState()
    if (!isPlaying) return
    const timer = window.setInterval(syncPositionState, 1000)
    return () => window.clearInterval(timer)
  }, [currentTrack, isPlaying, syncPositionState])

  const handleTimeUpdate = () => {
    const audio = audioRef.current
    if (!audio) return
    if (pendingSeekRef.current?.trackId === currentTrackIdRef.current) {
      if (audio.readyState >= 1) {
        applyPendingSeek(audio)
      }
      return
    }
    const now = audio.currentTime
    setCurrentTime(now)

    const track = currentTrack
    if (track && scrobbledTrackIdRef.current !== track.id) {
      const total = Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : track.durationMs / 1000
      const threshold = total > 0 ? Math.min(30, total * 0.5) : 30
      if (now >= threshold) {
        scrobbledTrackIdRef.current = track.id
        persistCursorNow(now)
        void doScrobble({
          data: {
            trackId: track.id,
            playedAtMs: Date.now(),
            submission: true,
          },
        }).catch(() => {
          // Scrobble is best-effort.
        })
      }
    }

    if (Date.now() - lastCursorPersistAtRef.current >= PROGRESS_PERSIST_INTERVAL_MS) {
      persistCursorNow(now)
    }
  }

  const handleAudioError = () => {
    if (!currentTrack) return
    if (isPassiveRestoreLoadRef.current) {
      isPassiveRestoreLoadRef.current = false
      setIsLoading(false)
      setIsPlaying(false)
      return
    }
    setIsLoading(false)
    setIsPlaying(false)
    toastManager.add({
      title: '音频播放失败',
      description: `无法解码或读取「${currentTrack.title}」。`,
      type: 'error',
    })
  }

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue,
      currentIndex,
      currentTrack,
      isPlaying,
      isLoading,
      currentTime,
      duration,
      volume,
      muted,
      playMode,
      playTrack,
      playQueue,
      enqueueNext,
      appendToQueue,
      togglePlay,
      next,
      prev,
      seek,
      setVolume,
      toggleMute,
      setPlayMode,
      cyclePlayMode,
      getAudioElement,
      jumpToIndex,
      removeFromQueue,
      clearQueue,
      closePlayer,
    }),
    [
      queue,
      currentIndex,
      currentTrack,
      isPlaying,
      isLoading,
      currentTime,
      duration,
      volume,
      muted,
      playMode,
      playTrack,
      playQueue,
      enqueueNext,
      appendToQueue,
      togglePlay,
      next,
      prev,
      seek,
      setVolume,
      toggleMute,
      setPlayMode,
      cyclePlayMode,
      getAudioElement,
      jumpToIndex,
      removeFromQueue,
      clearQueue,
      closePlayer,
    ],
  )

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        aria-hidden="true"
        className="hidden"
        onCanPlay={(event) => {
          applyPendingSeek(event.currentTarget, true)
          setIsLoading(false)
        }}
        onDurationChange={(event) => {
          const nextDuration = event.currentTarget.duration
          if (Number.isFinite(nextDuration) && nextDuration > 0) {
            setDuration(nextDuration)
            syncPositionState()
          }
        }}
        onEnded={handleTrackEnded}
        onError={handleAudioError}
        onLoadedMetadata={(event) => {
          const nextDuration = event.currentTarget.duration
          if (Number.isFinite(nextDuration) && nextDuration > 0) {
            setDuration(nextDuration)
          }
          isPassiveRestoreLoadRef.current = false
          applyPendingSeek(event.currentTarget)
          setIsLoading(false)
          syncPositionState()
        }}
        onPause={() => {
          setIsPlaying(false)
          syncPositionState()
          persistCursorNow()
        }}
        onPlay={() => {
          setIsPlaying(true)
          syncPositionState()
        }}
        onPlaying={() => {
          setIsPlaying(true)
          setIsLoading(false)
          syncPositionState()
        }}
        onRateChange={syncPositionState}
        onSeeked={() => {
          syncPositionState()
          persistCursorNow()
        }}
        onTimeUpdate={handleTimeUpdate}
        onWaiting={() => setIsLoading(true)}
        preload="metadata"
        ref={audioRef}
      />
    </PlayerContext.Provider>
  )
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext)
  if (!ctx) {
    throw new Error('usePlayer must be used within PlayerProvider')
  }
  return ctx
}
