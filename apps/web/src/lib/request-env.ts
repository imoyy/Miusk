import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie, getRequestHeader } from '@tanstack/react-start/server'

// 服务端与浏览器读取同一份 Cookie 与 User-Agent，首屏渲染结果一致，不会闪动。

const readSidebarCookie = createIsomorphicFn()
  .server(() => getCookie('sidebar_state'))
  .client(() => /(?:^|;\s*)sidebar_state=([^;]*)/.exec(document.cookie)?.[1])

const readUserAgent = createIsomorphicFn()
  .server(() => getRequestHeader('user-agent') ?? '')
  .client(() => navigator.userAgent)

export function isSidebarInitiallyOpen(): boolean {
  return readSidebarCookie() !== 'false'
}

export function getCommandPaletteShortcut(): string {
  return /Mac|iPhone|iPad/.test(readUserAgent()) ? '⌘K' : 'Ctrl K'
}
