import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_PLAY_MODE,
  getNextPlayMode,
  getPlayModeLabel,
  parseStoredPlayMode,
  resolveNextIndex,
  resolvePrevIndex,
} from './playback-mode'

describe('playback mode helpers', () => {
  test('parses valid modes and falls back for invalid stored values', () => {
    expect(parseStoredPlayMode('repeat-all')).toBe('repeat-all')
    expect(parseStoredPlayMode('repeat-one')).toBe('repeat-one')
    expect(parseStoredPlayMode('shuffle')).toBe('shuffle')
    expect(parseStoredPlayMode('invalid')).toBe(DEFAULT_PLAY_MODE)
    expect(parseStoredPlayMode(null)).toBe(DEFAULT_PLAY_MODE)
    expect(parseStoredPlayMode(undefined)).toBe(DEFAULT_PLAY_MODE)
  })

  test('cycles through play modes in order', () => {
    expect(getNextPlayMode('repeat-all')).toBe('repeat-one')
    expect(getNextPlayMode('repeat-one')).toBe('shuffle')
    expect(getNextPlayMode('shuffle')).toBe('repeat-all')
  })

  test('provides user-facing labels', () => {
    expect(getPlayModeLabel('repeat-all')).toBe('列表循环')
    expect(getPlayModeLabel('repeat-one')).toBe('单曲循环')
    expect(getPlayModeLabel('shuffle')).toBe('随机播放')
  })
})

describe('resolveNextIndex', () => {
  test('returns null for empty queue', () => {
    expect(
      resolveNextIndex({
        queueLength: 0,
        currentIndex: -1,
        mode: 'repeat-all',
        reason: 'ended',
      }),
    ).toBeNull()
  })

  test('wraps around in repeat-all mode', () => {
    expect(
      resolveNextIndex({
        queueLength: 3,
        currentIndex: 2,
        mode: 'repeat-all',
        reason: 'ended',
      }),
    ).toEqual({ index: 0, replayCurrent: false })
  })

  test('replays current track on natural end in repeat-one, advances on manual next', () => {
    expect(
      resolveNextIndex({
        queueLength: 3,
        currentIndex: 1,
        mode: 'repeat-one',
        reason: 'ended',
      }),
    ).toEqual({ index: 1, replayCurrent: true })

    expect(
      resolveNextIndex({
        queueLength: 3,
        currentIndex: 1,
        mode: 'repeat-one',
        reason: 'manual',
      }),
    ).toEqual({ index: 2, replayCurrent: false })

    expect(
      resolveNextIndex({
        queueLength: 3,
        currentIndex: 2,
        mode: 'repeat-one',
        reason: 'manual',
      }),
    ).toEqual({ index: 0, replayCurrent: false })
  })

  test('avoids repeating current track in shuffle mode when queue has multiple items', () => {
    for (const r of [0, 0.25, 0.5, 0.99]) {
      const result = resolveNextIndex({
        queueLength: 4,
        currentIndex: 1,
        mode: 'shuffle',
        reason: 'ended',
        random: () => r,
      })
      expect(result).not.toBeNull()
      expect(result?.index).not.toBe(1)
      expect(result?.replayCurrent).toBe(false)
    }

    expect(
      resolveNextIndex({
        queueLength: 1,
        currentIndex: 0,
        mode: 'shuffle',
        reason: 'ended',
        random: () => 0.5,
      }),
    ).toEqual({ index: 0, replayCurrent: true })
  })
})

describe('resolvePrevIndex', () => {
  test('wraps to last track from index 0 in repeat modes', () => {
    expect(
      resolvePrevIndex({
        queueLength: 3,
        currentIndex: 0,
        mode: 'repeat-all',
      }),
    ).toEqual({ index: 2, replayCurrent: false })

    expect(
      resolvePrevIndex({
        queueLength: 3,
        currentIndex: 0,
        mode: 'repeat-one',
      }),
    ).toEqual({ index: 2, replayCurrent: false })
  })

  test('avoids repeating current track in shuffle mode when queue length > 1', () => {
    const result = resolvePrevIndex({
      queueLength: 3,
      currentIndex: 2,
      mode: 'shuffle',
      random: () => 0,
    })
    expect(result).toEqual({ index: 0, replayCurrent: false })
  })
})
