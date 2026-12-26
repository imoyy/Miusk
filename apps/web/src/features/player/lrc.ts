export interface LrcLine {
  timeMs: number
  text: string
}

export interface ParsedLyrics {
  isSynced: boolean
  lines: LrcLine[]
  plainText: string
  offsetMs: number
}

// Matches [mm:ss], [mm:ss.x], [mm:ss.xx], [mm:ss.xxx], or [m:ss.xx].
const TIMESTAMP_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g
// Matches standard LRC metadata tags such as [ti:...], [ar:...], [al:...], [by:...], [offset:...].
const METADATA_TAG_RE =
  /^\s*\[(ti|ar|al|au|lr|by|length|offset|re|tool|ve|id|la):([^\]]*)\]\s*$/i
const OFFSET_TAG_RE = /^\s*\[offset:\s*([+-]?\d+)\s*\]\s*$/i

function parseFractionToMs(fraction: string | undefined): number {
  if (!fraction) return 0
  if (fraction.length === 1) return Number.parseInt(fraction, 10) * 100
  if (fraction.length === 2) return Number.parseInt(fraction, 10) * 10
  return Number.parseInt(fraction.slice(0, 3), 10)
}

/**
 * Parses raw LRC or plain-text lyrics into structured data.
 * - Supports multiple timestamps on a single line.
 * - Supports `[mm:ss.xx]`, `[mm:ss.xxx]`, `[mm:ss.x]`, and `[mm:ss]`.
 * - Filters out metadata tags like `[ti:]`, `[ar:]`, `[al:]`, `[offset:]`, etc.
 * - Falls back gracefully to plain text when `isSyncedHint` is false or no valid timestamps exist.
 */
export function parseLyrics(content: string, isSyncedHint = true): ParsedLyrics {
  const normalized = content.replace(/\r\n?/g, '\n')
  const rawLines = normalized.split('\n')

  let offsetMs = 0
  const syncedLines: LrcLine[] = []
  const textOnlyLines: string[] = []

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      if (textOnlyLines.length > 0 && textOnlyLines[textOnlyLines.length - 1] !== '') {
        textOnlyLines.push('')
      }
      continue
    }

    const offsetMatch = OFFSET_TAG_RE.exec(trimmed)
    if (offsetMatch) {
      const parsed = Number.parseInt(offsetMatch[1], 10)
      if (Number.isFinite(parsed)) {
        offsetMs = parsed
      }
      continue
    }

    // Collect leading/inline timestamps on this line.
    TIMESTAMP_TAG_RE.lastIndex = 0
    const timestamps: number[] = []
    let match: RegExpExecArray | null = TIMESTAMP_TAG_RE.exec(trimmed)
    while (match !== null) {
      const minutes = Number.parseInt(match[1], 10)
      const seconds = Number.parseInt(match[2], 10)
      if (Number.isFinite(minutes) && Number.isFinite(seconds) && seconds < 60) {
        const ms = minutes * 60_000 + seconds * 1000 + parseFractionToMs(match[3])
        timestamps.push(ms)
      }
      match = TIMESTAMP_TAG_RE.exec(trimmed)
    }

    if (timestamps.length > 0) {
      const text = trimmed.replace(TIMESTAMP_TAG_RE, '').trim()
      if (!text) continue
      textOnlyLines.push(text)
      if (isSyncedHint) {
        for (const ts of timestamps) {
          syncedLines.push({ timeMs: ts, text })
        }
      }
      continue
    }

    // Skip pure metadata lines like [ti:Title], [ar:Artist], [al:Album], etc.
    if (METADATA_TAG_RE.test(trimmed)) {
      continue
    }

    textOnlyLines.push(trimmed)
  }

  // Trim trailing blank lines from plain text.
  while (textOnlyLines.length > 0 && textOnlyLines[textOnlyLines.length - 1] === '') {
    textOnlyLines.pop()
  }

  const plainText = textOnlyLines.join('\n')

  if (!isSyncedHint || syncedLines.length === 0) {
    return {
      isSynced: false,
      lines: [],
      plainText,
      offsetMs: 0,
    }
  }

  // Apply LRC offset tag: positive offset makes lyrics appear earlier.
  const adjustedLines =
    offsetMs !== 0
      ? syncedLines.map((line) => ({
          timeMs: Math.max(0, line.timeMs - offsetMs),
          text: line.text,
        }))
      : syncedLines

  // Stable sort by timeMs.
  adjustedLines.sort((a, b) => a.timeMs - b.timeMs)

  return {
    isSynced: true,
    lines: adjustedLines,
    plainText,
    offsetMs,
  }
}

/**
 * Finds the active lyric line index for the given playback position in milliseconds.
 * Returns -1 when before the first line or when there are no lines.
 */
export function findActiveLyricIndex(
  lines: readonly LrcLine[],
  currentTimeMs: number,
): number {
  if (lines.length === 0 || !Number.isFinite(currentTimeMs)) return -1
  if (currentTimeMs < lines[0].timeMs) return -1

  let low = 0
  let high = lines.length - 1
  let result = -1

  while (low <= high) {
    const mid = (low + high) >> 1
    if (lines[mid].timeMs <= currentTimeMs) {
      result = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }

  return result
}
