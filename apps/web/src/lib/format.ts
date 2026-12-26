import type {
  LyricsResponse,
  LyricsSourceType,
  MetadataSource,
  Permission,
  TrackResponse,
  UserRole,
  WritebackStatus,
} from '@miusk/shared'

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: '管理员',
  USER: '成员',
}

const PERMISSION_LABELS: Record<Permission, string> = {
  LIBRARY_READ: '曲库访问',
  LIBRARY_SCAN: '曲库扫描',
  METADATA_EDIT: '元数据编辑',
  PLUGINS_MANAGE: '插件管理',
  USERS_MANAGE: '用户管理',
  SYSTEM_ADMIN: '系统管理',
}

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const shortDateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function formatRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role] ?? role
}

export function formatPermissionLabel(permission: Permission): string {
  return PERMISSION_LABELS[permission] ?? permission
}

export function formatDateTime(
  timestamp: number | null | undefined,
  fallback = '—',
): string {
  if (timestamp == null || Number.isNaN(timestamp)) return fallback
  return dateTimeFormatter.format(new Date(timestamp))
}

/** 省略年份，用于窄屏表格。 */
export function formatShortDateTime(timestamp: number): string {
  return shortDateTimeFormatter.format(new Date(timestamp))
}

export function getUserInitials(displayName: string, username: string): string {
  const source = (displayName || username || 'M').trim()
  const firstChar = Array.from(source)[0] ?? 'M'
  if (/[\u4e00-\u9fff]/.test(firstChar)) {
    return firstChar
  }
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${Array.from(parts[0])[0] ?? ''}${Array.from(parts[1])[0] ?? ''}`.toUpperCase()
  }
  return Array.from(source).slice(0, 2).join('').toUpperCase()
}

export function parseDeviceLabel(userAgent: string | null | undefined): {
  title: string
  subtitle: string | null
} {
  if (!userAgent || !userAgent.trim()) {
    return { title: '未知设备', subtitle: null }
  }
  const ua = userAgent.trim()

  const knownClients = ['Symfonium', 'Feishin', 'Supersonic', 'Amperfy', 'Substreamer', 'DSub', 'Play:Sub', 'Tempo', 'Musiver']
  for (const client of knownClients) {
    if (ua.toLowerCase().includes(client.toLowerCase())) {
      return { title: `${client} 客户端`, subtitle: ua }
    }
  }

  let browser = '浏览器'
  if (/Edg\//.test(ua)) browser = 'Edge'
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera'
  else if (/Firefox\//.test(ua)) browser = 'Firefox'
  else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) browser = 'Chrome'
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari'
  else if (/curl/i.test(ua)) browser = 'curl'
  else if (/Postman/i.test(ua)) browser = 'Postman'

  let os = ''
  if (/Windows NT/.test(ua)) os = 'Windows'
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS'
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS'
  else if (/Android/.test(ua)) os = 'Android'
  else if (/Linux/.test(ua)) os = 'Linux'

  const title = os ? `${os} · ${browser}` : browser
  return { title, subtitle: ua }
}

export function formatClientError(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message.trim()) {
    return fallback
  }
  const message = error.message.trim()
  if (/failed to fetch|load failed|networkerror/i.test(message)) {
    return '网络连接异常，请稍后重试'
  }
  // Zod 4 serializes validation errors as a JSON array string.
  if (message.startsWith('[')) {
    try {
      const issues = JSON.parse(message) as unknown
      if (Array.isArray(issues)) {
        const first = issues[0]
        if (first && typeof first === 'object' && 'message' in first && typeof first.message === 'string') {
          return first.message
        }
      }
    } catch {
      return fallback
    }
  }
  return message.includes('\n') ? fallback : message
}

export function formatTrackDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—'
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatTotalDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 分钟'
  const totalMinutes = Math.floor(ms / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours > 0) {
    return minutes > 0 ? `${hours} 小时 ${minutes} 分钟` : `${hours} 小时`
  }
  return `${totalMinutes} 分钟`
}

export function formatElapsedDuration(
  startedAt: number | null | undefined,
  finishedAt: number | null | undefined,
): string {
  if (startedAt == null || !Number.isFinite(startedAt)) return '—'
  if (finishedAt == null || !Number.isFinite(finishedAt)) return '进行中'
  const elapsedMs = finishedAt - startedAt
  if (elapsedMs < 0) return '—'
  if (elapsedMs < 1000) return '< 1 秒'
  const totalSeconds = Math.floor(elapsedMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes > 0) {
    return seconds > 0 ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分`
  }
  return `${seconds} 秒`
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return unitIndex === 0
    ? `${Math.round(value)} B`
    : `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unitIndex]}`
}

const CONTAINER_FORMAT_LABELS: Record<string, string> = {
  MP3: 'MP3',
  FLAC: 'FLAC',
  MP4: 'MP4',
  ADTS: 'ADTS',
  OGG_VORBIS: 'Ogg',
  OGG_OPUS: 'Ogg',
  OGG_FLAC: 'Ogg',
  WAV: 'WAV',
  DSF: 'DSF',
  UNKNOWN: '未知',
}

const AUDIO_CODEC_LABELS: Record<string, string> = {
  MP3: 'MP3',
  FLAC: 'FLAC',
  AAC: 'AAC',
  ALAC: 'ALAC',
  VORBIS: 'Vorbis',
  OPUS: 'Opus',
  PCM: 'PCM',
  DSD: 'DSD',
  UNKNOWN: '未知',
}

const DSD_RATE_LABELS: Record<number, string> = {
  2_822_400: 'DSD64',
  3_072_000: 'DSD64',
  5_644_800: 'DSD128',
  6_144_000: 'DSD128',
  11_289_600: 'DSD256',
  12_288_000: 'DSD256',
  22_579_200: 'DSD512',
  24_576_000: 'DSD512',
  45_158_400: 'DSD1024',
  49_152_000: 'DSD1024',
}

export function formatContainerFormat(
  container: string | null | undefined,
): string {
  const trimmed = container?.trim()
  if (!trimmed) return '—'
  const key = trimmed.toUpperCase()
  return CONTAINER_FORMAT_LABELS[key] ?? trimmed.replaceAll('_', ' ')
}

export function formatAudioCodec(codec: string | null | undefined): string {
  const trimmed = codec?.trim()
  if (!trimmed) return '—'
  const key = trimmed.toUpperCase()
  return AUDIO_CODEC_LABELS[key] ?? trimmed
}

export function formatAudioBadgeLabel(
  track: Pick<TrackResponse, 'containerFormat' | 'codec'>,
): string {
  const containerKey = track.containerFormat?.trim().toUpperCase() ?? ''
  const codecKey = track.codec?.trim().toUpperCase() ?? ''
  if (containerKey === 'WAV' && codecKey === 'PCM') return 'WAV'
  if (containerKey === 'DSF' && codecKey === 'DSD') return 'DSF'
  if (containerKey === 'OGG_FLAC') return 'Ogg FLAC'
  if (codecKey && codecKey !== 'UNKNOWN') {
    return formatAudioCodec(track.codec)
  }
  return formatContainerFormat(track.containerFormat)
}

export function formatAudioContainerAndCodec(
  container: string | null | undefined,
  codec: string | null | undefined,
): string {
  const containerKey = container?.trim().toUpperCase() ?? ''
  const codecKey = codec?.trim().toUpperCase() ?? ''
  const hasContainer = Boolean(containerKey && containerKey !== 'UNKNOWN')
  const hasCodec = Boolean(codecKey && codecKey !== 'UNKNOWN')
  if (!hasContainer && !hasCodec) return '未知'
  if (!hasContainer) return formatAudioCodec(codec)
  if (!hasCodec) return formatContainerFormat(container)
  const formattedContainer = formatContainerFormat(container)
  const formattedCodec = formatAudioCodec(codec)
  if (formattedContainer.toUpperCase() === formattedCodec.toUpperCase()) {
    return formattedCodec
  }
  return `${formattedContainer} / ${formattedCodec}`
}

export function getDsdRateLabel(
  hz: number | null | undefined,
): string | null {
  if (hz == null || !Number.isFinite(hz) || hz <= 0) return null
  return DSD_RATE_LABELS[Math.round(hz)] ?? null
}

export function formatSampleRate(hz: number | null | undefined): string {
  if (hz == null || !Number.isFinite(hz) || hz <= 0) return '—'
  if (hz >= 1_000_000) {
    const mhz = hz / 1_000_000
    return `${Number.isInteger(mhz) ? mhz : Number(mhz.toFixed(2))} MHz`
  }
  const khz = hz / 1000
  return `${Number.isInteger(khz) ? khz : khz.toFixed(1).replace(/\.0$/, '')} kHz`
}

export function formatBitDepth(bits: number | null | undefined): string {
  if (bits == null || !Number.isFinite(bits) || bits <= 0) return '—'
  return `${bits}-bit`
}

export function formatChannels(channels: number | null | undefined): string {
  if (channels == null || !Number.isFinite(channels) || channels <= 0) return '—'
  if (channels === 1) return '单声道 (1ch)'
  if (channels === 2) return '立体声 (2ch)'
  if (channels === 6) return '5.1 (6ch)'
  if (channels === 8) return '7.1 (8ch)'
  return `${channels}ch`
}

export function formatAudioSpecSummary(
  track: Pick<
    TrackResponse,
    'bitrateKbps' | 'sampleRate' | 'bitDepth' | 'isLossless'
  > & { codec?: string },
): string {
  const isDsd =
    track.codec?.toUpperCase() === 'DSD' ||
    (track.bitDepth === 1 && (track.sampleRate ?? 0) >= 1_000_000)
  if (isDsd && track.sampleRate != null && track.sampleRate > 0) {
    const dsdLabel = getDsdRateLabel(track.sampleRate)
    return dsdLabel
      ? `${dsdLabel} · ${formatSampleRate(track.sampleRate)}`
      : `1-bit · ${formatSampleRate(track.sampleRate)}`
  }
  if (track.isLossless) {
    const parts: string[] = []
    if (track.bitDepth != null && track.bitDepth > 0) {
      parts.push(formatBitDepth(track.bitDepth))
    }
    if (track.sampleRate != null && track.sampleRate > 0) {
      parts.push(formatSampleRate(track.sampleRate))
    }
    if (parts.length > 0) return parts.join(' · ')
  }
  if (track.bitrateKbps > 0) return `${track.bitrateKbps} kbps`
  if (track.sampleRate != null && track.sampleRate > 0) {
    return formatSampleRate(track.sampleRate)
  }
  return '—'
}

export function formatReplayGain(
  gain: number | null | undefined,
  peak: number | null | undefined,
): string | null {
  if (gain == null && peak == null) return null
  const parts: string[] = []
  if (gain != null && Number.isFinite(gain)) {
    const prefix = gain > 0 ? '+' : ''
    parts.push(`${prefix}${gain.toFixed(2)} dB`)
  }
  if (peak != null && Number.isFinite(peak)) {
    parts.push(`Peak ${peak.toFixed(3)}`)
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

const METADATA_SOURCE_LABELS: Record<MetadataSource, string> = {
  FILE_TAG: '文件标签',
  PLUGIN_SCRAPE: '插件刮削',
  MANUAL: '手动编辑',
}

export function formatMetadataSource(source: MetadataSource): string {
  return METADATA_SOURCE_LABELS[source] ?? source
}

const WRITEBACK_STATUS_LABELS: Record<WritebackStatus, string> = {
  LIBRARY_ONLY: '仅保存到曲库',
  SYNCED: '已同步',
  PENDING_WRITE: '待写回',
  WRITE_FAILED: '写回失败',
  READ_ONLY: '只读',
}

export function formatWritebackStatus(status: WritebackStatus): string {
  return WRITEBACK_STATUS_LABELS[status] ?? status
}

const LYRICS_SOURCE_LABELS: Record<LyricsSourceType, string> = {
  EMBEDDED: '内嵌',
  SIDECAR_LRC: '外挂文件',
  PLUGIN: '插件',
  MANUAL: '手动',
}

export function formatLyricsSource(source: LyricsSourceType): string {
  return LYRICS_SOURCE_LABELS[source] ?? source
}

export function formatLyricsLang(lang: string | null | undefined): string | null {
  const trimmed = lang?.trim()
  if (!trimmed || trimmed.toLowerCase() === 'und') return null
  return trimmed
}

export function formatLyricsFormat(params: {
  format: string
  isSynced: boolean
  isWordSynced?: boolean
}): string {
  const raw = params.format.trim().toUpperCase()
  if (raw === 'SYLT') {
    return params.isWordSynced ? 'SYLT (逐字)' : 'SYLT'
  }
  if (params.isWordSynced) return 'eLRC'
  if (raw === 'LRC' || params.isSynced) return 'LRC'
  if (raw === 'PLAIN' || !params.isSynced) return 'Plain'
  return raw
}

export function formatLyricsMeta(
  lyrics: Pick<LyricsResponse, 'format' | 'isSynced' | 'sourceType' | 'lang'>,
  options?: { isWordSynced?: boolean; offsetMs?: number },
): string {
  const parts: string[] = [
    formatLyricsFormat({
      format: lyrics.format,
      isSynced: lyrics.isSynced,
      isWordSynced: options?.isWordSynced,
    }),
    formatLyricsSource(lyrics.sourceType),
  ]
  const lang = formatLyricsLang(lyrics.lang)
  if (lang) parts.push(lang)
  if (
    options?.offsetMs !== undefined &&
    Number.isFinite(options.offsetMs) &&
    options.offsetMs !== 0
  ) {
    const prefix = options.offsetMs > 0 ? '+' : ''
    parts.push(`offset ${prefix}${options.offsetMs}ms`)
  }
  return parts.join(' · ')
}

export function buildLyricsVariantLabels(
  entries: ReadonlyArray<{
    lyrics: Pick<LyricsResponse, 'format' | 'isSynced' | 'sourceType' | 'lang'>
    isWordSynced?: boolean
  }>,
): string[] {
  const baseLabels = entries.map((entry) =>
    formatLyricsMeta(entry.lyrics, { isWordSynced: entry.isWordSynced }),
  )
  const counts = new Map<string, number>()
  for (const label of baseLabels) {
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  const seen = new Map<string, number>()
  return baseLabels.map((label) => {
    if ((counts.get(label) ?? 0) <= 1) return label
    const index = (seen.get(label) ?? 0) + 1
    seen.set(label, index)
    return `${label} #${index}`
  })
}

const CREDIT_ROLE_LABELS: Record<string, string> = {
  ARTIST: '艺术家',
  ALBUM_ARTIST: '专辑艺术家',
  COMPOSER: '作曲',
  LYRICIST: '作词',
  PRODUCER: '制作人',
  ARRANGER: '编曲',
  CONDUCTOR: '指挥',
  PERFORMER: '演绎',
  MIXER: '混音',
  REMIXER: 'Remix',
}

export function formatCreditRole(role: string): string {
  return CREDIT_ROLE_LABELS[role.toUpperCase()] ?? role
}
