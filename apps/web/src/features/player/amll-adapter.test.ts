import { describe, expect, test } from 'bun:test'
import { toAmllLyricLines } from './amll-adapter'

describe('toAmllLyricLines', () => {
  test('returns empty array for empty input', () => {
    expect(toAmllLyricLines([], 180000)).toEqual([])
  })

  test('maps line-level LRC entries to single-word AMLL lines for isNonDynamic mode', () => {
    const result = toAmllLyricLines(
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
      expect(line.translatedLyric).toBe('')
      expect(line.romanLyric).toBe('')
      expect(line.isBG).toBe(false)
      expect(line.isDuet).toBe(false)
    }

    expect(result[0]).toMatchObject({
      startTime: 1200,
      endTime: 5401,
      words: [{ startTime: 1200, endTime: 5401, word: 'First line' }],
    })
    expect(result[1]).toMatchObject({
      startTime: 5401,
      endTime: 9000,
      words: [{ startTime: 5401, endTime: 9000, word: 'Second line' }],
    })
    expect(result[2]).toMatchObject({
      startTime: 9000,
      endTime: 15000,
      words: [{ startTime: 9000, endTime: 15000, word: 'Third line' }],
    })
  })

  test('falls back to a positive duration when track duration is unknown or shorter', () => {
    const result = toAmllLyricLines([{ timeMs: 10000, text: 'Only line' }], 0)
    expect(result[0].startTime).toBe(10000)
    expect(result[0].endTime).toBe(15000)
    expect(result[0].words[0]).toEqual({
      startTime: 10000,
      endTime: 15000,
      word: 'Only line',
    })

    const clamped = toAmllLyricLines([{ timeMs: -250, text: 'Clamped' }], 5000)
    expect(clamped[0].startTime).toBe(0)
    expect(clamped[0].endTime).toBe(5000)
  })

  test('shares next distinct start time across duplicate-timestamp lines', () => {
    const result = toAmllLyricLines(
      [
        { timeMs: 3000, text: 'Original line' },
        { timeMs: 3000, text: 'Translated line' },
        { timeMs: 7500, text: 'Next line' },
      ],
      12000,
    )

    expect(result[0]).toMatchObject({
      startTime: 3000,
      endTime: 7500,
      words: [{ startTime: 3000, endTime: 7500, word: 'Original line' }],
    })
    expect(result[1]).toMatchObject({
      startTime: 3000,
      endTime: 7500,
      words: [{ startTime: 3000, endTime: 7500, word: 'Translated line' }],
    })
    expect(result[2]).toMatchObject({
      startTime: 7500,
      endTime: 12000,
    })
  })

  test('shares next distinct start time across multiple lines clamped to zero', () => {
    const result = toAmllLyricLines(
      [
        { timeMs: -500, text: 'Clamped A' },
        { timeMs: 0, text: 'Clamped B' },
        { timeMs: 2200, text: 'Later line' },
      ],
      8000,
    )

    expect(result[0]).toMatchObject({ startTime: 0, endTime: 2200 })
    expect(result[1]).toMatchObject({ startTime: 0, endTime: 2200 })
    expect(result[2]).toMatchObject({ startTime: 2200, endTime: 8000 })
  })

  test('falls back to track duration or +5000ms for duplicate trailing lines', () => {
    const withDuration = toAmllLyricLines(
      [
        { timeMs: 9000, text: 'Outro A' },
        { timeMs: 9000, text: 'Outro B' },
      ],
      14000,
    )
    expect(withDuration[0]).toMatchObject({ startTime: 9000, endTime: 14000 })
    expect(withDuration[1]).toMatchObject({ startTime: 9000, endTime: 14000 })

    const withoutDuration = toAmllLyricLines(
      [
        { timeMs: 9000, text: 'Outro A' },
        { timeMs: 9000, text: 'Outro B' },
      ],
      0,
    )
    expect(withoutDuration[0]).toMatchObject({ startTime: 9000, endTime: 14000 })
    expect(withoutDuration[1]).toMatchObject({ startTime: 9000, endTime: 14000 })
  })

  test('maps word-synced eLRC lines to multi-word AMLL lines with translations and romanizations', () => {
    const result = toAmllLyricLines(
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
      startTime: 8353,
      endTime: 10965,
      translatedLyric: '美好的日子 愉悦的氛围',
      romanLyric: 'good day',
      isBG: false,
      isDuet: false,
      words: [
        { startTime: 8353, endTime: 8641, word: 'Good ' },
        { startTime: 8641, endTime: 10178, word: 'day ' },
        { startTime: 10178, endTime: 10399, word: 'good ' },
        { startTime: 10399, endTime: 10965, word: 'vibe' },
      ],
    })
  })

  test('sanitizes non-monotonic and zero-duration trailing word timestamps for AMLL validation', () => {
    // Mirrors real-world SPECIALZ glitch: `<00:00.511>希<00:00.510>`
    const result = toAmllLyricLines(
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
    expect(line.startTime).toBe(508)
    expect(line.endTime).toBe(512)
    expect(line.words[line.words.length - 1]).toEqual({
      startTime: 511,
      endTime: 512,
      word: '希',
    })
    for (let i = 0; i < line.words.length; i++) {
      expect(line.words[i].startTime).toBeLessThanOrEqual(line.words[i].endTime)
      if (i > 0) {
        expect(line.words[i - 1].endTime).toBeLessThanOrEqual(
          line.words[i].startTime,
        )
      }
    }
  })

  test('respects explicit line-level endTimeMs and aligns eLRC startTime with first word', () => {
    const result = toAmllLyricLines(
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

    // Sorted by effective startTime: 1900 -> 4745 -> 6000
    expect(result.map((l) => [l.startTime, l.endTime])).toEqual([
      [1900, 3200],
      [4745, 5105],
      [6000, 10000],
    ])
    expect(result[2].words[1]).toEqual({
      startTime: 6500,
      endTime: 10000,
      word: 'word',
    })
  })
})
