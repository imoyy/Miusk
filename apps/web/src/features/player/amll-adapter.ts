import type { LyricLine, LyricWord } from '@applemusic-like-lyrics/core'
import type { LrcLine, LrcWord } from './lrc'

const FALLBACK_LAST_LINE_DURATION_MS = 5000

function resolveFallbackLineEnd(
  lines: readonly LrcLine[],
  index: number,
  startTime: number,
  safeTrackDuration: number,
): number {
  for (let j = index + 1; j < lines.length; j++) {
    const candidate = Math.max(0, Math.round(lines[j].timeMs))
    if (candidate > startTime) {
      return candidate
    }
  }

  if (safeTrackDuration > startTime) {
    return safeTrackDuration
  }

  return startTime + FALLBACK_LAST_LINE_DURATION_MS
}

function buildSanitizedAmllWords(
  rawWords: readonly LrcWord[],
  explicitLineEndMs: number | undefined,
  fallbackEndMs: number,
): LyricWord[] {
  const words: LyricWord[] = []
  let prevEnd = 0

  for (let i = 0; i < rawWords.length; i++) {
    const current = rawWords[i]
    const rawStart = Number.isFinite(current.startTimeMs)
      ? Math.max(0, Math.round(current.startTimeMs))
      : prevEnd
    const startTime = Math.max(prevEnd, rawStart)

    let rawEnd: number
    if (current.endTimeMs !== undefined && Number.isFinite(current.endTimeMs)) {
      rawEnd = Math.max(0, Math.round(current.endTimeMs))
    } else if (i + 1 < rawWords.length && Number.isFinite(rawWords[i + 1].startTimeMs)) {
      rawEnd = Math.max(0, Math.round(rawWords[i + 1].startTimeMs))
    } else if (explicitLineEndMs !== undefined && Number.isFinite(explicitLineEndMs)) {
      rawEnd = Math.max(0, Math.round(explicitLineEndMs))
    } else {
      rawEnd = fallbackEndMs
    }

    const endTime = Math.max(startTime, rawEnd)
    words.push({
      startTime,
      endTime,
      word: current.text,
    })
    prevEnd = endTime
  }

  // Ensure the trailing non-whitespace word (and therefore the line's total fade
  // duration) has at least 1ms so AMLL's WebMaskAnimator never divides by zero
  // and always pushes the final reveal keyframe.
  let lastVisibleIdx = words.length - 1
  while (lastVisibleIdx >= 0 && words[lastVisibleIdx].word.trim().length === 0) {
    lastVisibleIdx--
  }
  if (lastVisibleIdx >= 0) {
    const lastVisible = words[lastVisibleIdx]
    if (lastVisible.endTime <= lastVisible.startTime) {
      lastVisible.endTime = lastVisible.startTime + 1
    }
    for (let k = lastVisibleIdx + 1; k < words.length; k++) {
      words[k].startTime = Math.max(words[k].startTime, lastVisible.endTime)
      words[k].endTime = Math.max(words[k].endTime, words[k].startTime)
    }
  }

  return words
}

/**
 * Converts parsed LRC / eLRC entries into AMLL `LyricLine[]`.
 *
 * - Word-synced lines (eLRC) preserve per-word `LyricWord[]` timings so AMLL
 *   runs dynamic word-by-word highlight animations.
 * - Line-level lines emit a single `LyricWord` covering the full line text so
 *   pure line-level tracks stay in AMLL's `isNonDynamic` mode.
 * - Co-timed translations and romanizations map to AMLL's `translatedLyric`
 *   and `romanLyric` sub-lines.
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

  const result = lines.map((line, index): { item: LyricLine; order: number } => {
    const lineStart = Math.max(0, Math.round(line.timeMs))
    const fallbackEnd = resolveFallbackLineEnd(
      lines,
      index,
      lineStart,
      safeTrackDuration,
    )

    if (line.words && line.words.length > 0) {
      const words = buildSanitizedAmllWords(
        line.words,
        line.endTimeMs,
        fallbackEnd,
      )
      const startTime = words[0].startTime
      const lastWordEnd = words[words.length - 1].endTime
      const endTime = Math.max(startTime + 1, lastWordEnd)

      return {
        order: index,
        item: {
          words,
          translatedLyric: line.translation ?? '',
          romanLyric: line.romanization ?? '',
          startTime,
          endTime,
          isBG: false,
          isDuet: false,
        },
      }
    }

    const explicitEnd =
      line.endTimeMs !== undefined && Number.isFinite(line.endTimeMs)
        ? Math.round(line.endTimeMs)
        : null
    const endTime =
      explicitEnd !== null && explicitEnd > lineStart
        ? explicitEnd
        : fallbackEnd

    return {
      order: index,
      item: {
        words: [
          {
            startTime: lineStart,
            endTime,
            word: line.text,
          },
        ],
        translatedLyric: line.translation ?? '',
        romanLyric: line.romanization ?? '',
        startTime: lineStart,
        endTime,
        isBG: false,
        isDuet: false,
      },
    }
  })

  // Keep output stably sorted by startTime so indices stay aligned with AMLL's internal order.
  result.sort((a, b) => a.item.startTime - b.item.startTime || a.order - b.order)
  return result.map((entry) => entry.item)
}
