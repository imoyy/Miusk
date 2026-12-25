import type { ApiErrorResponse, AuthResponse } from '@miusk/shared'
import {
  KtorApiError,
  getKtorBaseUrl,
  ktorFetch,
  resolveForwardHeaders,
} from './ktor-client'
import type { KtorFetchOptions } from './ktor-client'
import {
  clearAuthCookies,
  getAuthToken,
  getRefreshToken,
  setAuthCookies,
} from './session'

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: ApiErrorResponse }

type RefreshOutcome =
  | { status: 'ok'; response: AuthResponse }
  | { status: 'invalid' }
  | { status: 'unavailable' }

// 轮换后，同一次 SSR 的后续调用和稍晚到达的并发请求仍携带旧 Cookie，
// 短暂保留成功结果供其复用，避免被后端判为令牌重放。
const REFRESH_REUSE_WINDOW_MS = 30_000
const recentRefreshes = new Map<string, Promise<RefreshOutcome>>()

export function toApiError(error: unknown): ApiErrorResponse {
  if (error instanceof KtorApiError) {
    return error.toApiError()
  }
  console.error('[miusk-web] Unexpected server function error:', error)
  return {
    code: 'INTERNAL_SERVER_ERROR',
    message: '服务端发生内部错误，请稍后重试',
  }
}

export function storeAuthSession(response: AuthResponse): void {
  setAuthCookies(
    response.accessToken,
    response.expiresIn,
    response.refreshToken,
    response.refreshExpiresIn,
  )
}

export async function tryRefreshSession(): Promise<string | null> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return null

  let pending = recentRefreshes.get(refreshToken)
  if (!pending) {
    pending = (async (): Promise<RefreshOutcome> => {
      try {
        const refreshed = await ktorFetch<AuthResponse>('/api/v1/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
        })
        setTimeout(() => recentRefreshes.delete(refreshToken), REFRESH_REUSE_WINDOW_MS)
        return { status: 'ok', response: refreshed }
      } catch (error) {
        recentRefreshes.delete(refreshToken)
        if (error instanceof KtorApiError && (error.status === 401 || error.status === 403)) {
          return { status: 'invalid' }
        }
        return { status: 'unavailable' }
      }
    })()
    recentRefreshes.set(refreshToken, pending)
  }

  const outcome = await pending
  if (outcome.status === 'ok') {
    storeAuthSession(outcome.response)
    return outcome.response.accessToken
  }
  if (outcome.status === 'unavailable') {
    // 会话可能仍然有效，不能当作未登录处理。
    throw new KtorApiError(503, {
      code: 'BACKEND_UNAVAILABLE',
      message: '无法连接到 Miusk 后端服务，请稍后重试。',
    })
  }
  clearAuthCookies()
  return null
}

export async function authenticatedKtorFetch<T>(
  path: string,
  options: Omit<KtorFetchOptions, 'token'> = {},
): Promise<T> {
  let didRefresh = false
  let token = getAuthToken()
  if (!token) {
    token = (await tryRefreshSession()) ?? undefined
    didRefresh = true
  }
  if (!token) {
    throw new KtorApiError(401, {
      code: 'UNAUTHORIZED',
      message: '请先登录',
    })
  }

  try {
    return await ktorFetch<T>(path, { ...options, token })
  } catch (error) {
    // Only retry on genuine access-token expiry (UNAUTHORIZED), never on credential errors like INVALID_CREDENTIALS.
    if (
      !didRefresh &&
      error instanceof KtorApiError &&
      error.status === 401 &&
      error.code === 'UNAUTHORIZED'
    ) {
      const refreshedToken = await tryRefreshSession()
      if (refreshedToken) {
        return await ktorFetch<T>(path, { ...options, token: refreshedToken })
      }
    }
    throw error
  }
}

export async function authenticatedRawFetch(
  path: string,
  init: {
    method?: 'GET' | 'HEAD'
    headers?: Record<string, string>
    signal?: AbortSignal
  } = {},
): Promise<Response> {
  let didRefresh = false
  let token = getAuthToken()
  if (!token) {
    try {
      token = (await tryRefreshSession()) ?? undefined
      didRefresh = true
    } catch (error) {
      if (error instanceof KtorApiError) {
        return new Response(null, { status: error.status })
      }
      return new Response(null, { status: 503 })
    }
  }
  if (!token) {
    return new Response(null, { status: 401 })
  }

  const url = `${getKtorBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`
  const method = init.method ?? 'GET'
  const doFetch = (bearer: string) =>
    fetch(url, {
      method,
      headers: {
        ...resolveForwardHeaders(),
        ...init.headers,
        Authorization: `Bearer ${bearer}`,
      },
      signal: init.signal,
    })

  try {
    const response = await doFetch(token)
    if (response.status === 401 && !didRefresh) {
      await response.body?.cancel()
      let refreshedToken: string | null = null
      try {
        refreshedToken = await tryRefreshSession()
      } catch (error) {
        if (error instanceof KtorApiError) {
          return new Response(null, { status: error.status })
        }
        return new Response(null, { status: 503 })
      }
      if (!refreshedToken) {
        return new Response(null, { status: 401 })
      }
      return await doFetch(refreshedToken)
    }
    return response
  } catch (err) {
    if (init.signal?.aborted) {
      return new Response(null, { status: 499 })
    }
    console.error('[miusk-web] Backend raw request failed:', path, err)
    return new Response(null, { status: 503 })
  }
}

export async function runAuthed<T>(fn: () => Promise<T>): Promise<ApiResult<T>> {
  try {
    const data = await fn()
    return { ok: true, data }
  } catch (error) {
    if (error instanceof KtorApiError) {
      return { ok: false, status: error.status, error: error.toApiError() }
    }
    return { ok: false, status: 500, error: toApiError(error) }
  }
}
