import type { RefObject } from 'react'

export type AudioSource =
  | HTMLMediaElement
  | RefObject<HTMLMediaElement | null>
  | (() => HTMLMediaElement | null)
  | null

export interface ClockSnapshot {
  timeMs: number
  playbackRate: number
  running: boolean
}

export type WordAnimationLike = Pick<
  Animation,
  'currentTime' | 'playbackRate' | 'playState' | 'play' | 'pause'
>

export interface WordAnimationItem {
  animation: WordAnimationLike
  endOffset: number
}

export type AudioClockTarget = Pick<
  HTMLMediaElement,
  | 'currentTime'
  | 'playbackRate'
  | 'paused'
  | 'ended'
  | 'seeking'
  | 'readyState'
  | 'addEventListener'
  | 'removeEventListener'
>

export interface AudioClockDocument {
  hidden: boolean
  addEventListener: Document['addEventListener']
  removeEventListener: Document['removeEventListener']
}

export interface AudioClockHandlers {
  onTick: (snapshot: ClockSnapshot) => void
  onSync: (snapshot: ClockSnapshot, force: boolean) => void
}

export interface SubscribeAudioClockOptions {
  doc?: AudioClockDocument | null
  raf?: (callback: FrameRequestCallback) => number
  caf?: (id: number) => void
}

const DRIFT_THRESHOLD_MS = 80

export function resolveAudioElement(
  source?: AudioSource,
): HTMLMediaElement | null {
  if (!source) return null
  if (typeof source === 'function') return source()
  if ('current' in source) return source.current
  return source
}

export function readAudioTimeMs(
  audio: Pick<HTMLMediaElement, 'currentTime'>,
): number {
  return Number.isFinite(audio.currentTime)
    ? Math.max(0, audio.currentTime * 1000)
    : 0
}

export function readPlaybackRate(
  audio: Pick<HTMLMediaElement, 'playbackRate'>,
): number {
  return Number.isFinite(audio.playbackRate) && audio.playbackRate > 0
    ? audio.playbackRate
    : 0
}

export function isClockRunning(
  audio: Pick<
    HTMLMediaElement,
    'paused' | 'ended' | 'seeking' | 'readyState' | 'playbackRate'
  >,
  buffering: boolean,
  hidden: boolean,
): boolean {
  return (
    !audio.paused &&
    !audio.ended &&
    !audio.seeking &&
    !buffering &&
    audio.readyState >= 2 &&
    readPlaybackRate(audio) > 0 &&
    !hidden
  )
}

export function syncWordAnimations(
  items: readonly WordAnimationItem[],
  lineStartMs: number,
  snapshot: ClockSnapshot,
  force: boolean,
): void {
  const elapsed = snapshot.timeMs - lineStartMs
  const rate = snapshot.playbackRate > 0 ? snapshot.playbackRate : 1

  for (const { animation, endOffset } of items) {
    const currentTime =
      typeof animation.currentTime === 'number' &&
      Number.isFinite(animation.currentTime)
        ? animation.currentTime
        : Number.NaN
    const hasDrift =
      !Number.isFinite(currentTime) ||
      Math.abs(currentTime - elapsed) > DRIFT_THRESHOLD_MS

    if (!snapshot.running) {
      if (force || animation.playState === 'running' || hasDrift) {
        animation.pause()
        animation.playbackRate = rate
        animation.currentTime = elapsed
      }
      continue
    }

    // Avoid calling play() on already-finished words, which triggers WAAPI auto-rewind.
    if (elapsed >= endOffset) {
      if (force || animation.playState === 'running') {
        animation.pause()
        animation.currentTime = endOffset
      }
      continue
    }

    if (force || animation.playState !== 'running' || hasDrift) {
      animation.playbackRate = rate
      if (animation.playState !== 'running') {
        animation.play()
      }
      animation.currentTime = elapsed
    }
  }
}

export function subscribeAudioClock(
  audio: AudioClockTarget,
  handlers: AudioClockHandlers,
  options: SubscribeAudioClockOptions = {},
): {
  getSnapshot: () => ClockSnapshot
  dispose: () => void
} {
  const doc =
    options.doc !== undefined
      ? options.doc
      : typeof document !== 'undefined'
        ? document
        : null
  const raf =
    options.raf ??
    (typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : () => 0)
  const caf =
    options.caf ??
    (typeof cancelAnimationFrame === 'function'
      ? cancelAnimationFrame
      : () => {})

  let buffering = false
  let frame = 0
  let disposed = false
  let lastTimeMs = readAudioTimeMs(audio)

  const readSnapshot = (): ClockSnapshot => {
    const timeMs = readAudioTimeMs(audio)
    const playbackRate = readPlaybackRate(audio)
    const hidden = Boolean(doc?.hidden)
    return {
      timeMs,
      playbackRate,
      running: isClockRunning(audio, buffering, hidden),
    }
  }

  const stopLoop = () => {
    if (frame !== 0) {
      caf(frame)
      frame = 0
    }
  }

  const tick = () => {
    frame = 0
    if (disposed) return
    const snapshot = readSnapshot()
    lastTimeMs = snapshot.timeMs
    handlers.onTick(snapshot)
    if (!disposed && snapshot.running && frame === 0) {
      frame = raf(tick)
    }
  }

  const startLoopIfRunning = (snapshot: ClockSnapshot) => {
    if (!disposed && snapshot.running && frame === 0) {
      frame = raf(tick)
    }
  }

  const sync = (force: boolean) => {
    if (disposed) return
    const snapshot = readSnapshot()
    lastTimeMs = snapshot.timeMs
    if (!snapshot.running) stopLoop()
    handlers.onSync(snapshot, force)
    startLoopIfRunning(snapshot)
  }

  const handleReadyOrPlay = () => {
    buffering = false
    sync(true)
  }

  const handleBuffering = () => {
    buffering = true
    stopLoop()
    sync(true)
  }

  const handleStop = () => {
    buffering = false
    stopLoop()
    sync(true)
  }

  const handleForceSync = () => {
    sync(true)
  }

  const handleTimeUpdate = () => {
    const timeMs = readAudioTimeMs(audio)
    if (buffering && timeMs !== lastTimeMs) {
      buffering = false
    }
    lastTimeMs = timeMs
    sync(false)
  }

  const handleVisibilityChange = () => {
    if (doc?.hidden) {
      stopLoop()
      return
    }
    sync(true)
  }

  const controller = new AbortController()
  const listenerOptions = { signal: controller.signal }

  for (const event of ['play', 'playing', 'canplay', 'canplaythrough']) {
    audio.addEventListener(event, handleReadyOrPlay, listenerOptions)
  }
  for (const event of ['waiting', 'stalled']) {
    audio.addEventListener(event, handleBuffering, listenerOptions)
  }
  for (const event of ['pause', 'ended', 'emptied']) {
    audio.addEventListener(event, handleStop, listenerOptions)
  }
  for (const event of [
    'seeking',
    'seeked',
    'loadedmetadata',
    'durationchange',
    'ratechange',
  ]) {
    audio.addEventListener(event, handleForceSync, listenerOptions)
  }
  audio.addEventListener('timeupdate', handleTimeUpdate, listenerOptions)
  doc?.addEventListener(
    'visibilitychange',
    handleVisibilityChange,
    listenerOptions,
  )

  sync(true)

  return {
    getSnapshot: readSnapshot,
    dispose: () => {
      disposed = true
      stopLoop()
      controller.abort()
    },
  }
}
