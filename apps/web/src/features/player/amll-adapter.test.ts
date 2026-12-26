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
})
