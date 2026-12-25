import type { Permission, UserRole } from '@miusk/shared'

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
