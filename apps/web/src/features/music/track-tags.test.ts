import { expect, test } from 'bun:test'
import type { TrackMetadata } from '@miusk/shared'
import { prepareTags, tagText, tagLocked, toggleTagLock } from './track-tags'

const meta: TrackMetadata = {
  revision: 7,
  values: {
    title: '风',
    genres: ['Pop', 'Rock'],
    trackTotal: 12,
    year: 2020,
    comment: '旧备注',
  },
  fileValues: { title: '风起' },
  lockedFields: ['title'],
  sources: { title: 'MANUAL' },
}

test('unchanged tags do not create overrides', () => {
  expect(
    prepareTags(meta, {
      title: { text: ' 风 ' },
      genres: { text: 'Pop、Rock' },
      trackTotal: { text: '012' },
    }).dirty,
  ).toBe(false)
})

test('sends one operation per field with the original revision', () => {
  const { patch } = prepareTags(meta, {
    title: 'restore',
    genres: { text: '流行，摇滚' },
    trackNumber: { text: '3' },
    comment: { text: ' ' },
    year: 'lock',
    'custom.版本': { text: '现场\n重制' },
  })
  expect(patch).toEqual({
    revision: 7,
    changes: { genres: ['流行', '摇滚'], trackNumber: 3, 'custom.版本': ['现场', '重制'] },
    lock: ['year'],
    unlock: [],
    restore: ['title'],
    clear: ['comment'],
  })
  expect(tagText(meta, 'title', { title: 'restore' })).toBe('风起')
  expect(prepareTags(meta, { title: 'unlock' }).patch.unlock).toEqual(['title'])
})

test('checks ranges, required titles and calendar dates', () => {
  const { errors } = prepareTags(meta, {
    title: { text: '' },
    trackNumber: { text: '13' },
    year: { text: '10000' },
    bpm: { text: '0' },
    releaseDate: { text: '2023-02-29' },
  })
  expect(Object.keys(errors).sort()).toEqual([
    'bpm',
    'releaseDate',
    'title',
    'trackNumber',
    'year',
  ])
  for (const text of ['2024', '2024-02', '2024-02-29']) {
    expect(prepareTags(meta, { releaseDate: { text } }).errors).toEqual({})
  }
})

test('respects locked years while allowing server-derived year updates and restores', () => {
  const locked: TrackMetadata = { ...meta, lockedFields: ['year'] }
  const result = prepareTags(locked, { releaseDate: { text: '2024' } })
  expect(result.errors.year).toBeDefined()
  expect(
    prepareTags(meta, { releaseDate: { text: '2024' }, year: { text: '2024' } }).errors,
  ).toEqual({})
})

test('previews coupled clears and catches leap-day conflicts', () => {
  const dated = { ...meta, values: { ...meta.values, releaseDate: '2020-02-29' } }
  expect(prepareTags(dated, { releaseDate: { text: '' } }).dateHint).toContain('清空')
  expect(prepareTags(dated, { year: { text: '2021' } }).errors.releaseDate).toBeDefined()
})

test('a second toggle cancels a pending lock or unlock', () => {
  for (const key of ['title', 'genres'] as const) {
    const locked = tagLocked(meta, key, undefined)
    const op = toggleTagLock(meta, key, undefined)
    expect(tagLocked(meta, key, op)).toBe(!locked)
    expect(toggleTagLock(meta, key, op)).toBeUndefined()
  }
})

test('locking an edit keeps its text without sending a conflicting lock operation', () => {
  const edit = { text: '新曲名' }
  const op = toggleTagLock(meta, 'title', edit)
  expect(tagLocked(meta, 'title', op)).toBe(true)
  expect(tagText(meta, 'title', { title: op })).toBe(edit.text)
  const { patch } = prepareTags(meta, { title: op })
  expect(patch.changes).toEqual({ title: edit.text })
  expect(patch.lock).toEqual([])
  expect(patch.unlock).toEqual([])
  const unlocked = toggleTagLock(meta, 'title', op)
  expect(tagLocked(meta, 'title', unlocked)).toBe(false)
  expect(tagText(meta, 'title', { title: unlocked })).toBe(edit.text)
})

test('toggling twice on a restored field preserves the restore operation', () => {
  const locked = toggleTagLock(meta, 'title', 'restore')
  expect(tagText(meta, 'title', { title: locked })).toBe('风起')
  expect(toggleTagLock(meta, 'title', locked)).toBe('restore')
})
