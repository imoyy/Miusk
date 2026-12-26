import { findActiveLyricIndex, type LrcLine, type LrcWord } from './lrc'

export interface LyricWord {
  timeMs: number
  endTimeMs: number
  word: string
}

export interface LyricLine {
  timeMs: number
  endTimeMs: number
  /** Whether this line carries explicit word-level timestamps (distinct from line-level fallback). */
  isWordSynced: boolean
  words: LyricWord[]
  translation: string
  romanization: string
}

export function linePosition(lines: LyricLine[], ms: number) {
  const last = findActiveLyricIndex(lines, ms)
  const index = last >= 0 && ms < lines[last].endTimeMs ? last : -1
  return { index, pastCount: index < 0 ? last + 1 : index }
}

const FALLBACK_LAST_LINE_DURATION_MS = 5000

function resolveFallbackLineEnd(
  lines: readonly LrcLine[],
  index: number,
  timeMs: number,
  safeTrackDuration: number,
): number {
  for (let j = index + 1; j < lines.length; j++) {
    const candidate = Math.max(0, Math.round(lines[j].timeMs))
    if (candidate > timeMs) {
      return candidate
    }
  }

  if (safeTrackDuration > timeMs) {
    return safeTrackDuration
  }

  return timeMs + FALLBACK_LAST_LINE_DURATION_MS
}

function normalizeWords(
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
    const timeMs = Math.max(prevEnd, rawStart)

    let rawEnd: number
    if (current.endTimeMs !== undefined && Number.isFinite(current.endTimeMs)) {
      rawEnd = Math.max(0, Math.round(current.endTimeMs))
    } else if (
      i + 1 < rawWords.length &&
      Number.isFinite(rawWords[i + 1].startTimeMs)
    ) {
      rawEnd = Math.max(0, Math.round(rawWords[i + 1].startTimeMs))
    } else if (
      explicitLineEndMs !== undefined &&
      Number.isFinite(explicitLineEndMs)
    ) {
      rawEnd = Math.max(0, Math.round(explicitLineEndMs))
    } else {
      rawEnd = fallbackEndMs
    }

    const endTimeMs = Math.max(timeMs, rawEnd)
    words.push({
      timeMs,
      endTimeMs,
      word: current.text,
    })
    prevEnd = endTimeMs
  }

  // Give the last visible word at least one millisecond to finish its reveal.
  let lastVisibleIdx = words.length - 1
  while (
    lastVisibleIdx >= 0 &&
    words[lastVisibleIdx].word.trim().length === 0
  ) {
    lastVisibleIdx--
  }
  if (lastVisibleIdx >= 0) {
    const lastVisible = words[lastVisibleIdx]
    if (lastVisible.endTimeMs <= lastVisible.timeMs) {
      lastVisible.endTimeMs = lastVisible.timeMs + 1
    }
    for (let k = lastVisibleIdx + 1; k < words.length; k++) {
      words[k].timeMs = Math.max(words[k].timeMs, lastVisible.endTimeMs)
      words[k].endTimeMs = Math.max(words[k].endTimeMs, words[k].timeMs)
    }
  }

  return words
}

export function buildLyricsTimeline(
  lines: readonly LrcLine[],
  trackDurationMs = 0,
): LyricLine[] {
  if (lines.length === 0) return []

  const safeTrackDuration =
    Number.isFinite(trackDurationMs) && trackDurationMs > 0
      ? Math.round(trackDurationMs)
      : 0

  const result = lines.map((line, index): LyricLine => {
    const start = Math.max(0, Math.round(line.timeMs))
    const fallback = resolveFallbackLineEnd(
      lines,
      index,
      start,
      safeTrackDuration,
    )
    const end =
      line.endTimeMs !== undefined && Number.isFinite(line.endTimeMs)
        ? Math.max(start + 1, Math.round(line.endTimeMs))
        : fallback
    const isWordSynced = Boolean(line.words?.length)
    const words = isWordSynced
      ? normalizeWords(line.words!, line.endTimeMs, fallback)
      : [{ timeMs: start, endTimeMs: end, word: line.text }]
    const timeMs = words[0].timeMs
    return {
      timeMs,
      endTimeMs: Math.max(timeMs + 1, words[words.length - 1].endTimeMs),
      isWordSynced,
      words,
      translation: line.translation ?? '',
      romanization: line.romanization ?? '',
    }
  })
  return result.sort((a, b) => a.timeMs - b.timeMs)
}
