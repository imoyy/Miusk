import type { MetadataField, TrackMetadata } from '@miusk/shared'
import { prepareTags } from './track-tags'
import type { Draft } from './track-tags'

export function selectionMetadata(items: TrackMetadata[]) {
  const meta = {
    ...items[0],
    values: { ...items[0].values },
    fileValues: { ...items[0].fileValues },
  }
  const mixed = new Set<MetadataField>()
  meta.lockedFields = [...new Set(items.flatMap((item) => item.lockedFields))]
  for (const part of ['values', 'fileValues'] as const) {
    const keys = new Set(items.flatMap((item) => Object.keys(item[part]) as MetadataField[]))
    for (const key of keys) {
      const first = JSON.stringify(meta[part][key])
      if (items.some((item) => JSON.stringify(item[part][key]) !== first)) {
        meta[part][key] = null
        if (part === 'values') mixed.add(key)
      }
    }
  }
  return { meta, mixed }
}

type Patch = ReturnType<typeof prepareTags>['patch'] & { targetAlbumId?: string }

export function prepareSelection(
  items: Record<string, TrackMetadata>,
  draft: Draft,
  targetAlbumId?: string,
) {
  const patches: Record<string, Patch> = {}
  const errors: Partial<Record<MetadataField, string>> = {}
  let dateHint = ''
  for (const [id, item] of Object.entries(items)) {
    const effective = { ...draft }
    for (const key of Object.keys(effective) as MetadataField[]) {
      const op = effective[key]
      if (
        (op === 'unlock' && !item.lockedFields.includes(key)) ||
        (op === 'lock' && item.lockedFields.includes(key))
      )
        delete effective[key]
    }
    const result = prepareTags(item, effective)
    Object.assign(errors, result.errors)
    if (result.dateHint)
      dateHint =
        Object.keys(items).length === 1
          ? result.dateHint
          : '部分曲目的年份和发行日期将联动更新'
    const patch: Patch = result.patch
    if (targetAlbumId && typeof draft.albumTitle === 'object') {
      patch.targetAlbumId = targetAlbumId
      patch.changes.albumTitle = draft.albumTitle.text
      patch.lock = patch.lock.filter((field) => field !== 'albumTitle')
    }
    if (result.dirty || patch.targetAlbumId) patches[id] = patch
  }
  return { patches, errors, dateHint, dirty: Object.keys(patches).length > 0 }
}
