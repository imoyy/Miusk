import { redirect } from '@tanstack/react-router'
import { formatLibraryError } from '@miusk/shared'
import type { ApiResult } from '@/server/auth.functions'

/** 供路由 loader 取出数据：未登录或无权限时跳转，其余失败交给错误页。 */
export function unwrapResult<T>(result: ApiResult<T>, currentPath: string): T {
  if (result.ok) return result.data
  if (result.status === 401) {
    throw redirect({ to: '/login', search: { redirect: currentPath } })
  }
  if (result.status === 403) {
    throw redirect({ to: '/forbidden' })
  }
  throw new Error(formatLibraryError(result.error))
}
