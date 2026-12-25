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
