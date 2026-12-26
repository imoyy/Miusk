import type { MetadataField, MetadataPatch, TrackMetadata } from '@miusk/shared'

export const labels = {
  artists: '艺术家',
  albumTitle: '专辑',
  albumArtists: '专辑艺术家',
  artworkId: '封面',
  title: '曲名',
  sortTitle: '排序曲名',
  genres: '流派',
  releaseDate: '发行日期',
  year: '年份',
  originalYear: '原始年份',
  trackNumber: '曲序',
  trackTotal: '总曲数',
  discNumber: '碟号',
  discTotal: '总碟数',
  discSubtitle: '分碟标题',
  bpm: '节拍 (BPM)',
  grouping: '分组',
  comment: '备注',
} satisfies Partial<Record<MetadataField, string>>

export function tagLabel(key: MetadataField) {
  return key in labels ? labels[key as keyof typeof labels] : key.slice(7)
}

export type Draft = Partial<
  Record<
    MetadataField,
    { text: string; locked?: boolean; fromFile?: boolean } | 'lock' | 'unlock' | 'restore'
  >
>

export function tagLocked(meta: TrackMetadata, key: MetadataField, op: Draft[MetadataField]) {
  if (typeof op === 'object') return !!op.locked
  return op === 'lock' || (!op && meta.lockedFields.includes(key))
}

export function toggleTagLock(
  meta: TrackMetadata,
  key: MetadataField,
  op: Draft[MetadataField],
): Draft[MetadataField] {
  if (op === 'restore')
    return {
      text: tagText(meta, key, { [key]: 'restore' as const }),
      locked: true,
      fromFile: true,
    }
  if (typeof op === 'object') return op.fromFile ? 'restore' : { ...op, locked: !op.locked }
  if (op) return undefined
  return meta.lockedFields.includes(key) ? 'unlock' : 'lock'
}

export function tagText(meta: TrackMetadata, key: MetadataField, draft: Draft) {
  const op = draft[key]
  if (typeof op === 'object') return op.text
  const value = (op === 'restore' ? meta.fileValues : meta.values)[key]
  return Array.isArray(value)
    ? value.join(key === 'genres' ? '、' : key.startsWith('custom.') ? '\n' : ' / ')
    : String(value ?? '')
}

export function numericLimit(key: MetadataField) {
  if (key === 'year' || key === 'originalYear') return 9999
  if (['trackNumber', 'trackTotal', 'discNumber', 'discTotal', 'bpm'].includes(key))
    return 65535
}

function validDate(text: string) {
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(text) || text.startsWith('0000')) return false
  const iso = text + '2000-01-01'.slice(text.length)
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso)
}

export function prepareTags(meta: TrackMetadata, draft: Draft) {
  const changes: Record<string, string | number | string[]> = {}
  const patch = {
    revision: meta.revision,
    changes,
    clear: [] as MetadataField[],
    lock: [] as MetadataField[],
    unlock: [] as MetadataField[],
    restore: [] as MetadataField[],
  } satisfies MetadataPatch
  const errors: Partial<Record<MetadataField, string>> = {}
  for (const key of Object.keys(draft) as MetadataField[]) {
    const op = draft[key]
    if (!op) continue
    if (typeof op === 'string') {
      patch[op].push(key)
      continue
    }
    const text = op.text.trim()
    if (text === tagText(meta, key, {})) {
      if (op.locked && !meta.lockedFields.includes(key)) patch.lock.push(key)
      continue
    }
    const max = numericLimit(key)
    if (!text) {
      if (key === 'title' || key === 'sortTitle' || key === 'artists') errors[key] = '不能为空'
      else patch.clear.push(key)
    } else if (key === 'artists' || key === 'albumArtists') {
      const names = text
        .split(/\s+\/\s+|[;；]/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (
        !names.length ||
        names.length > 64 ||
        names.some((n) => n.length > 255) ||
        names.join(' / ').length > 512
      )
        errors[key] = '请填写有效的艺术家名称，合计不超过 512 字'
      else changes[key] = names
    } else if (max) {
      const n = Number(text)
      if (!/^\d+$/.test(text) || n < 1 || n > max) errors[key] = `请输入 1 至 ${max} 的整数`
      else if (n !== meta.values[key]) changes[key] = n
    } else if (key === 'genres' || key.startsWith('custom.')) {
      const values = text
        .split(key === 'genres' ? /[,，、;；\n]/ : /\n/)
        .map((s) => s.trim())
        .filter(Boolean)
      const limit = key === 'genres' ? 128 : 4096
      if (!values.length || values.length > 128 || values.some((s) => s.length > limit)) {
        errors[key] = `请填写 1 至 128 项，每项最多 ${limit} 字`
      } else if (JSON.stringify(values) !== JSON.stringify(meta.values[key]))
        changes[key] = values
    } else if (key === 'releaseDate' && !validDate(text)) {
      errors[key] = '请填写有效日期，例如 2024、2024-05 或 2024-05-01'
    } else changes[key] = text
    if (
      op.locked &&
      !meta.lockedFields.includes(key) &&
      !(key in changes) &&
      !patch.clear.includes(key) &&
      !errors[key]
    )
      patch.lock.push(key)
  }
  for (const [number, total] of [
    ['trackNumber', 'trackTotal'],
    ['discNumber', 'discTotal'],
  ] as const) {
    const count = Number(tagText(meta, total, draft))
    if (
      (draft[number] || draft[total]) &&
      count &&
      Number(tagText(meta, number, draft)) > count
    ) {
      errors[number] = `不能超过${labels[total]}`
    }
  }
  const year = tagText(meta, 'year', draft).trim()
  const date = tagText(meta, 'releaseDate', draft).trim()
  // The server derives the companion date/year unless it is locked or explicitly patched.
  const editsYear = changes.year !== undefined || patch.clear.includes('year')
  const editsDate = changes.releaseDate !== undefined || patch.clear.includes('releaseDate')
  let dateHint = ''
  if (!errors.year && !errors.releaseDate && (editsYear || editsDate)) {
    if (editsDate && !draft.year && !meta.lockedFields.includes('year')) {
      if (Number(year) !== Number(date.slice(0, 4))) {
        dateHint = date ? `年份将同步为 ${date.slice(0, 4)}` : '年份也将清空'
      }
    } else if (date && Number(year) !== Number(date.slice(0, 4))) {
      if (editsYear && !draft.releaseDate && !meta.lockedFields.includes('releaseDate')) {
        const updated = year.padStart(4, '0') + date.slice(4)
        if (year && !validDate(updated)) errors.releaseDate = '请调整发行日期，该年没有这一天'
        else dateHint = year ? `发行日期将同步为 ${updated}` : '发行日期也将清空'
      } else errors.year = '年份需与发行日期一致'
    }
  }
  const dirty =
    Object.keys(changes).length +
      patch.clear.length +
      patch.lock.length +
      patch.unlock.length +
      patch.restore.length >
    0
  return { patch, errors, dirty, dateHint }
}
