import { getRequestHeader, getRequestIP } from '@tanstack/react-start/server'
import type { ApiErrorResponse } from '@miusk/shared'

const DEFAULT_TIMEOUT_MS = 15_000

export class KtorApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string | null

  constructor(status: number, body: ApiErrorResponse) {
    super(body.message)
    this.name = 'KtorApiError'
    this.status = status
    this.code = body.code
    this.requestId = body.requestId
  }

  toApiError(): ApiErrorResponse {
    return {
      code: this.code,
      message: this.message,
      requestId: this.requestId ?? null,
    }
  }
}

export function getKtorBaseUrl(): string {
  return process.env.MIUSK_API_URL?.replace(/\/$/, '') || 'http://127.0.0.1:8080'
}

export interface KtorFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  token?: string | null
  headers?: Record<string, string>
  timeoutMs?: number
}

function resolveForwardHeaders(): Record<string, string> {
  const forwarded: Record<string, string> = {}
  try {
    const userAgent = getRequestHeader('user-agent')?.trim()
    if (userAgent) {
      forwarded['User-Agent'] = userAgent.slice(0, 255)
    }

    const existingXff = getRequestHeader('x-forwarded-for')?.trim()
    const directIp = getRequestIP({ xForwardedFor: false })?.trim()
    if (existingXff && directIp) {
      const hops = existingXff.split(',').map((item) => item.trim()).filter(Boolean)
      if (!hops.includes(directIp)) {
        hops.push(directIp)
      }
      forwarded['X-Forwarded-For'] = hops.join(', ')
    } else if (existingXff) {
      forwarded['X-Forwarded-For'] = existingXff
    } else if (directIp) {
      forwarded['X-Forwarded-For'] = directIp
    }
  } catch {
    // Ignore when called outside an active HTTP request context.
  }
  return forwarded
}

export async function ktorFetch<T>(
  path: string,
  options: KtorFetchOptions = {},
): Promise<T> {
  const url = `${getKtorBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...resolveForwardHeaders(),
    ...options.headers,
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`
  }

  let body: string | undefined
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    })
  } catch (err) {
    console.error('[miusk-web] Backend request failed:', options.method ?? 'GET', path, err)
    throw new KtorApiError(503, {
      code: 'BACKEND_UNAVAILABLE',
      message: '无法连接到 Miusk 后端服务，请确认后端服务正在运行后重试。',
    })
  }

  const text = await response.text()
  let parsed: unknown = undefined
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = undefined
    }
  }

  if (!response.ok) {
    if (
      parsed &&
      typeof parsed === 'object' &&
      'code' in parsed &&
      'message' in parsed &&
      typeof parsed.code === 'string' &&
      typeof parsed.message === 'string'
    ) {
      throw new KtorApiError(response.status, parsed as ApiErrorResponse)
    }

    throw new KtorApiError(response.status, {
      code: `HTTP_${response.status}`,
      message: response.statusText || '请求后端服务失败',
    })
  }

  return parsed as T
}
