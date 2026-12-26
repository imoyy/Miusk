import { describe, expect, test } from 'bun:test'
import { findActiveLyricIndex, parseLyrics } from './lrc'

describe('parseLyrics', () => {
  test('parses mm:ss.xx and mm:ss.xxx timestamps and sorts chronologically', () => {
    const raw = [
      '[ti:Demo Song]',
      '[ar:Demo Artist]',
      '[al:Demo Album]',
      '[00:12.50]Second line',
      '[00:05.125]First line',
      '[00:20]Third line',
    ].join('\n')

    const result = parseLyrics(raw, true)
    expect(result.isSynced).toBe(true)
    expect(result.lines).toEqual([
      { timeMs: 5125, text: 'First line' },
      { timeMs: 12500, text: 'Second line' },
      { timeMs: 20000, text: 'Third line' },
    ])
    expect(result.plainText).toBe('Second line\nFirst line\nThird line')
  })

  test('expands multiple timestamps on a single line', () => {
    const raw = '[00:10.00][00:40.25]Chorus line'
    const result = parseLyrics(raw, true)
    expect(result.isSynced).toBe(true)
    expect(result.lines).toEqual([
      { timeMs: 10000, text: 'Chorus line' },
      { timeMs: 40250, text: 'Chorus line' },
    ])
    expect(result.plainText).toBe('Chorus line')
  })

  test('applies offset tag and clamps at zero', () => {
    const raw = ['[offset:500]', '[00:00.20]Intro', '[00:03.00]Verse'].join('\n')
    const result = parseLyrics(raw, true)
    expect(result.isSynced).toBe(true)
    expect(result.offsetMs).toBe(500)
    expect(result.lines).toEqual([
      { timeMs: 0, text: 'Intro' },
      { timeMs: 2500, text: 'Verse' },
    ])
  })

  test('filters metadata lines and falls back to plain text when unsynced', () => {
    const raw = [
      '[ti:Plain Title]',
      '[by:Author]',
      '[00:01.00]Line one',
      '[00:05.00]Line two',
    ].join('\n')

    const result = parseLyrics(raw, false)
    expect(result.isSynced).toBe(false)
    expect(result.lines).toEqual([])
    expect(result.plainText).toBe('Line one\nLine two')
  })

  test('falls back to plain text when no valid timestamps exist', () => {
    const raw = ['First verse', '', 'Second verse'].join('\n')
    const result = parseLyrics(raw, true)
    expect(result.isSynced).toBe(false)
    expect(result.lines).toEqual([])
    expect(result.plainText).toBe('First verse\n\nSecond verse')
  })

  test('ignores blank lyric lines with timestamps and invalid seconds >= 60', () => {
    const raw = [
      '[00:05.00]   ',
      '[00:75.00]Invalid timestamp',
      '[00:10.00]Valid line',
    ].join('\n')

    const result = parseLyrics(raw, true)
    expect(result.isSynced).toBe(true)
    expect(result.lines).toEqual([{ timeMs: 10000, text: 'Valid line' }])
  })

  test('filters whitelisted LRC metadata tags case-insensitively while preserving section headers', () => {
    const raw = [
      '[TI:Song Title]',
      '[au:Composer]',
      '[lr:Lyricist]',
      '[length:03:20]',
      '[re:Editor]',
      '[tool:ToolName]',
      '[ve:1.0]',
      '[id:abc123]',
      '[la:zh]',
      '[Intro: Spoken]',
      'Opening line',
      '[Chorus: Artist]',
      'Sing along',
    ].join('\n')

    const result = parseLyrics(raw, false)
    expect(result.isSynced).toBe(false)
    expect(result.plainText).toBe(
      '[Intro: Spoken]\nOpening line\n[Chorus: Artist]\nSing along',
    )
  })
})

describe('findActiveLyricIndex', () => {
  const lines = [
    { timeMs: 2000, text: 'A' },
    { timeMs: 5000, text: 'B' },
    { timeMs: 9000, text: 'C' },
  ]

  test('returns -1 before the first lyric or for empty lines', () => {
    expect(findActiveLyricIndex([], 3000)).toBe(-1)
    expect(findActiveLyricIndex(lines, 1999)).toBe(-1)
    expect(findActiveLyricIndex(lines, Number.NaN)).toBe(-1)
  })

  test('matches exact boundary and intermediate timestamps', () => {
    expect(findActiveLyricIndex(lines, 2000)).toBe(0)
    expect(findActiveLyricIndex(lines, 4999)).toBe(0)
    expect(findActiveLyricIndex(lines, 5000)).toBe(1)
    expect(findActiveLyricIndex(lines, 8500)).toBe(1)
    expect(findActiveLyricIndex(lines, 12000)).toBe(2)
  })
})
