import type { LyricLine } from '@applemusic-like-lyrics/core'
import type { LrcLine } from './lrc'

const FALLBACK_LAST_LINE_DURATION_MS = 5000

/**
 * Converts parsed line-level LRC entries into AMLL `LyricLine[]`.
 *
 * Each line contains exactly one `LyricWord` covering the full line text so
 * AMLL detects `isNonDynamic === true` and skips word-level span splitting.
 */
export function toAmllLyricLines(
  lines: readonly LrcLine[],
  trackDurationMs = 0,
): LyricLine[] {
  if (lines.length === 0) return []

  const safeTrackDuration =
    Number.isFinite(trackDurationMs) && trackDurationMs > 0
      ? Math.round(trackDurationMs)
      : 0

  return lines.map((line, index) => {
    const startTime = Math.max(0, Math.round(line.timeMs))
    let nextDistinctStart: number | null = null
    for (let j = index + 1; j < lines.length; j++) {
      const candidate = Math.max(0, Math.round(lines[j].timeMs))
      if (candidate > startTime) {
        nextDistinctStart = candidate
        break
      }
    }

    let endTime: number
    if (nextDistinctStart !== null) {
      endTime = nextDistinctStart
    } else if (safeTrackDuration > startTime) {
      endTime = safeTrackDuration
    } else {
      endTime = startTime + FALLBACK_LAST_LINE_DURATION_MS
    }

    return {
      words: [
        {
          startTime,
          endTime,
          word: line.text,
        },
      ],
      translatedLyric: '',
      romanLyric: '',
      startTime,
      endTime,
      isBG: false,
      isDuet: false,
    }
  })
}
