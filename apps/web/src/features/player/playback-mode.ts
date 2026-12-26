export type PlayMode = 'repeat-all' | 'repeat-one' | 'shuffle'

export const PLAY_MODE_STORAGE_KEY = 'miusk.player.mode'
export const DEFAULT_PLAY_MODE: PlayMode = 'repeat-all'

const PLAY_MODE_ORDER: readonly PlayMode[] = [
  'repeat-all',
  'repeat-one',
  'shuffle',
]

export function isPlayMode(value: unknown): value is PlayMode {
  return (
    value === 'repeat-all' || value === 'repeat-one' || value === 'shuffle'
  )
}

export function parseStoredPlayMode(raw: string | null | undefined): PlayMode {
  return isPlayMode(raw) ? raw : DEFAULT_PLAY_MODE
}

export function getNextPlayMode(current: PlayMode): PlayMode {
  const index = PLAY_MODE_ORDER.indexOf(current)
  if (index < 0) return DEFAULT_PLAY_MODE
  return PLAY_MODE_ORDER[(index + 1) % PLAY_MODE_ORDER.length]
}

export function getPlayModeLabel(mode: PlayMode): string {
  switch (mode) {
    case 'repeat-all':
      return '列表循环'
    case 'repeat-one':
      return '单曲循环'
    case 'shuffle':
      return '随机播放'
  }
}

export type TransitionReason = 'ended' | 'manual'

export interface TrackTransitionResult {
  index: number
  replayCurrent: boolean
}

function pickRandomIndex(
  queueLength: number,
  currentIndex: number,
  random: () => number,
): number {
  if (queueLength <= 1) return 0
  const maxOffset = queueLength - 1
  const raw = random()
  const safeRandom = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.9999999) : 0
  const offset = 1 + Math.floor(safeRandom * maxOffset)
  if (currentIndex < 0 || currentIndex >= queueLength) {
    return Math.min(Math.floor(safeRandom * queueLength), queueLength - 1)
  }
  return (currentIndex + offset) % queueLength
}

/**
 * Resolves the next queue index for both natural end-of-track and manual next.
 * - On natural end in `repeat-one`, replay the current track.
 * - On manual next in `repeat-one`, advance with wrap-around so the user is never stuck.
 * - In `shuffle`, pick another index when queue length > 1 to avoid meaningless repeats.
 */
export function resolveNextIndex(params: {
  queueLength: number
  currentIndex: number
  mode: PlayMode
  reason: TransitionReason
  random?: () => number
}): TrackTransitionResult | null {
  const { queueLength, currentIndex, mode, reason, random = Math.random } = params
  if (queueLength <= 0) return null

  const safeCurrent = Math.min(Math.max(currentIndex, 0), queueLength - 1)

  if (mode === 'repeat-one' && reason === 'ended') {
    return { index: safeCurrent, replayCurrent: true }
  }

  if (mode === 'shuffle') {
    const nextIndex = pickRandomIndex(queueLength, safeCurrent, random)
    return { index: nextIndex, replayCurrent: nextIndex === safeCurrent }
  }

  const nextIndex = (safeCurrent + 1) % queueLength
  return { index: nextIndex, replayCurrent: nextIndex === safeCurrent }
}

/**
 * Resolves the previous queue index when current playback time <= restart threshold.
 * - In `repeat-all` / `repeat-one`, wrap around to the last track from index 0.
 * - In `shuffle`, pick another index when queue length > 1.
 */
export function resolvePrevIndex(params: {
  queueLength: number
  currentIndex: number
  mode: PlayMode
  random?: () => number
}): TrackTransitionResult | null {
  const { queueLength, currentIndex, mode, random = Math.random } = params
  if (queueLength <= 0) return null

  const safeCurrent = Math.min(Math.max(currentIndex, 0), queueLength - 1)

  if (mode === 'shuffle') {
    const prevIndex = pickRandomIndex(queueLength, safeCurrent, random)
    return { index: prevIndex, replayCurrent: prevIndex === safeCurrent }
  }

  const prevIndex = (safeCurrent - 1 + queueLength) % queueLength
  return { index: prevIndex, replayCurrent: prevIndex === safeCurrent }
}
