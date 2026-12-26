import { describe, expect, test } from 'bun:test'
import { buildLyricsTimeline, linePosition } from './lyrics-timeline'

describe('buildLyricsTimeline', () => {
  test('returns empty array for empty input', () => {
    expect(buildLyricsTimeline([], 180000)).toEqual([])
  })

  test('maps line-level LRC entries to one timed segment per line', () => {
    const result = buildLyricsTimeline(
      [
        { timeMs: 1200.4, text: 'First line' },
        { timeMs: 5400.7, text: 'Second line' },
        { timeMs: 9000, text: 'Third line' },
      ],
      15000,
    )

    expect(result).toHaveLength(3)
    for (const line of result) {
      expect(line.words).toHaveLength(1)
      expect(line.translation).toBe('')
      expect(line.romanization).toBe('')
    }

    expect(result[0]).toMatchObject({
      timeMs: 1200,
      endTimeMs: 5401,
      words: [{ timeMs: 1200, endTimeMs: 5401, word: 'First line' }],
    })
    expect(result[1]).toMatchObject({
      timeMs: 5401,
      endTimeMs: 9000,
      words: [{ timeMs: 5401, endTimeMs: 9000, word: 'Second line' }],
    })
    expect(result[2]).toMatchObject({
      timeMs: 9000,
      endTimeMs: 15000,
      words: [{ timeMs: 9000, endTimeMs: 15000, word: 'Third line' }],
    })
  })

  test('falls back to a positive duration when track duration is unknown or shorter', () => {
    const result = buildLyricsTimeline(
      [{ timeMs: 10000, text: 'Only line' }],
      0,
    )
    expect(result[0].timeMs).toBe(10000)
    expect(result[0].endTimeMs).toBe(15000)
    expect(result[0].words[0]).toEqual({
      timeMs: 10000,
      endTimeMs: 15000,
      word: 'Only line',
    })

    const clamped = buildLyricsTimeline(
      [{ timeMs: -250, text: 'Clamped' }],
      5000,
    )
    expect(clamped[0].timeMs).toBe(0)
    expect(clamped[0].endTimeMs).toBe(5000)
  })

  test('shares next distinct start time across duplicate-timestamp lines', () => {
    const result = buildLyricsTimeline(
      [
        { timeMs: 3000, text: 'Original line' },
        { timeMs: 3000, text: 'Translated line' },
        { timeMs: 7500, text: 'Next line' },
      ],
      12000,
    )

    expect(result[0]).toMatchObject({
      timeMs: 3000,
      endTimeMs: 7500,
      words: [{ timeMs: 3000, endTimeMs: 7500, word: 'Original line' }],
    })
    expect(result[1]).toMatchObject({
      timeMs: 3000,
      endTimeMs: 7500,
      words: [{ timeMs: 3000, endTimeMs: 7500, word: 'Translated line' }],
    })
    expect(result[2]).toMatchObject({
      timeMs: 7500,
      endTimeMs: 12000,
    })
  })

  test('shares next distinct start time across multiple lines clamped to zero', () => {
    const result = buildLyricsTimeline(
      [
        { timeMs: -500, text: 'Clamped A' },
        { timeMs: 0, text: 'Clamped B' },
        { timeMs: 2200, text: 'Later line' },
      ],
      8000,
    )

    expect(result[0]).toMatchObject({ timeMs: 0, endTimeMs: 2200 })
    expect(result[1]).toMatchObject({ timeMs: 0, endTimeMs: 2200 })
    expect(result[2]).toMatchObject({ timeMs: 2200, endTimeMs: 8000 })
  })

  test('falls back to track duration or +5000ms for duplicate trailing lines', () => {
    const withDuration = buildLyricsTimeline(
      [
        { timeMs: 9000, text: 'Outro A' },
        { timeMs: 9000, text: 'Outro B' },
      ],
      14000,
    )
    expect(withDuration[0]).toMatchObject({ timeMs: 9000, endTimeMs: 14000 })
    expect(withDuration[1]).toMatchObject({ timeMs: 9000, endTimeMs: 14000 })

    const withoutDuration = buildLyricsTimeline(
      [
        { timeMs: 9000, text: 'Outro A' },
        { timeMs: 9000, text: 'Outro B' },
      ],
      0,
    )
    expect(withoutDuration[0]).toMatchObject({ timeMs: 9000, endTimeMs: 14000 })
    expect(withoutDuration[1]).toMatchObject({ timeMs: 9000, endTimeMs: 14000 })
  })

  test('maps word-synced eLRC lines to timed words with translations and romanizations', () => {
    const result = buildLyricsTimeline(
      [
        {
          timeMs: 8353,
          endTimeMs: 10965,
          text: 'Good day good vibe',
          translation: '美好的日子 愉悦的氛围',
          romanization: 'good day',
          words: [
            { startTimeMs: 8353, endTimeMs: 8641, text: 'Good ' },
            { startTimeMs: 8641, endTimeMs: 10178, text: 'day ' },
            { startTimeMs: 10178, endTimeMs: 10399, text: 'good ' },
            { startTimeMs: 10399, endTimeMs: 10965, text: 'vibe' },
          ],
        },
      ],
      180000,
    )

    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({
      timeMs: 8353,
      endTimeMs: 10965,
      isWordSynced: true,
      translation: '美好的日子 愉悦的氛围',
      romanization: 'good day',
      words: [
        { timeMs: 8353, endTimeMs: 8641, word: 'Good ' },
        { timeMs: 8641, endTimeMs: 10178, word: 'day ' },
        { timeMs: 10178, endTimeMs: 10399, word: 'good ' },
        { timeMs: 10399, endTimeMs: 10965, word: 'vibe' },
      ],
    })
  })

  test('sanitizes non-monotonic and zero-duration trailing word timestamps', () => {
    // Mirrors real-world SPECIALZ glitch: `<00:00.511>希<00:00.510>`
    const result = buildLyricsTimeline(
      [
        {
          timeMs: 508,
          endTimeMs: 510,
          text: '词：常田大希',
          words: [
            { startTimeMs: 508, endTimeMs: 508, text: '词' },
            { startTimeMs: 508, endTimeMs: 509, text: '：' },
            { startTimeMs: 509, endTimeMs: 509, text: '常' },
            { startTimeMs: 509, endTimeMs: 510, text: '田' },
            { startTimeMs: 510, endTimeMs: 511, text: '大' },
            { startTimeMs: 511, endTimeMs: 510, text: '希' },
          ],
        },
      ],
      200000,
    )

    expect(result).toHaveLength(1)
    const line = result[0]
    expect(line.timeMs).toBe(508)
    expect(line.endTimeMs).toBe(512)
    expect(line.words[line.words.length - 1]).toEqual({
      timeMs: 511,
      endTimeMs: 512,
      word: '希',
    })
    for (let i = 0; i < line.words.length; i++) {
      expect(line.words[i].timeMs).toBeLessThanOrEqual(line.words[i].endTimeMs)
      if (i > 0) {
        expect(line.words[i - 1].endTimeMs).toBeLessThanOrEqual(
          line.words[i].timeMs,
        )
      }
    }
  })

  test('respects explicit line-level endTimeMs and aligns eLRC timeMs with first word', () => {
    const result = buildLyricsTimeline(
      [
        {
          timeMs: 729,
          endTimeMs: 5105,
          text: 'Character - ACAね',
          words: [
            { startTimeMs: 4745, endTimeMs: 4899, text: 'Character - ' },
            { startTimeMs: 4899, endTimeMs: 5105, text: 'ACAね' },
          ],
        },
        {
          timeMs: 1900,
          endTimeMs: 3200,
          text: 'Earlier singing line',
        },
        {
          timeMs: 6000,
          text: 'Unclosed word line',
          words: [
            { startTimeMs: 6000, endTimeMs: 6500, text: 'Unclosed ' },
            { startTimeMs: 6500, text: 'word' },
          ],
        },
      ],
      10000,
    )

    // Sorted by effective timeMs: 1900 -> 4745 -> 6000
    expect(result.map((l) => [l.timeMs, l.endTimeMs])).toEqual([
      [1900, 3200],
      [4745, 5105],
      [6000, 10000],
    ])
    expect(result[2].words[1]).toEqual({
      timeMs: 6500,
      endTimeMs: 10000,
      word: 'word',
    })
  })

  test('marks single-word eLRC lines as word-synced while line-level entries stay false', () => {
    const result = buildLyricsTimeline(
      [
        { timeMs: 0, endTimeMs: 1000, text: 'Line level' },
        {
          timeMs: 1000,
          endTimeMs: 2500,
          text: 'Yeah',
          words: [{ startTimeMs: 1000, endTimeMs: 2500, text: 'Yeah' }],
        },
      ],
      3000,
    )

    expect(result[0].isWordSynced).toBe(false)
    expect(result[1].isWordSynced).toBe(true)
  })
})

test('tracks the active and completed lines through gaps and backward seeks', () => {
  const lines = buildLyricsTimeline(
    [
      { timeMs: 500, endTimeMs: 1200, text: 'First' },
      { timeMs: 2000, text: 'Second' },
    ],
    3000,
  )
  expect(linePosition(lines, 0)).toEqual({ index: -1, pastCount: 0 })
  expect(linePosition(lines, 500)).toEqual({ index: 0, pastCount: 0 })
  expect(linePosition(lines, 1200)).toEqual({ index: -1, pastCount: 1 })
  expect(linePosition(lines, 3000)).toEqual({ index: -1, pastCount: 2 })
  expect(linePosition(lines, 2000)).toEqual({ index: 1, pastCount: 1 })
})
