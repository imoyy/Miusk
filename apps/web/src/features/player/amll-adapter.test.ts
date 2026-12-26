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
})
