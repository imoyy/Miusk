import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type {
  AdminCreateUserRequest,
  AdminUpdateUserRequest,
  ApiErrorResponse,
  ApiKeyInfoResponse,
  ApiKeyListResponse,
  AuditLogListResponse,
  AuditLogResponse,
  AuthResponse,
  AuthStatusResponse,
  CreatedApiKeyResponse,
  MessageResponse,
  RevokeSessionsResponse,
  SessionInfoResponse,
  SessionListResponse,
  SubsonicCredentialStatusResponse,
  SubsonicPasswordResponse,
  UserListResponse,
  UserProfileResponse,
} from '@miusk/shared'
import { KtorApiError, ktorFetch } from './ktor-client'
import type { KtorFetchOptions } from './ktor-client'
import {
  clearAuthCookies,
  getAuthToken,
  getRefreshToken,
  setAuthCookies,
} from './session'

const usernameRegex = /^[a-zA-Z0-9._-]+$/

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入用户名或邮箱'),
  password: z.string().min(1, '请输入密码'),
})

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, '用户名至少 3 个字符')
    .max(32, '用户名最多 32 个字符')
    .regex(usernameRegex, '用户名仅支持字母、数字、点、下划线和连字符'),
  password: z.string().min(8, '密码至少 8 个字符').max(72, '密码最多 72 个字符'),
  displayName: z.string().trim().max(64, '显示名称最多 64 个字符').optional(),
  email: z.string().trim().email('邮箱格式不正确').max(255).optional().or(z.literal('')),
})

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1, '显示名称不能为空').max(64, '显示名称最多 64 个字符').optional(),
  email: z.string().trim().email('邮箱格式不正确').max(255).optional().or(z.literal('')),
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  newPassword: z.string().min(8, '新密码至少 8 个字符').max(72, '新密码最多 72 个字符'),
})

const adminCreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, '用户名至少 3 个字符')
    .max(32, '用户名最多 32 个字符')
    .regex(usernameRegex, '用户名仅支持字母、数字、点、下划线和连字符'),
  password: z.string().min(8, '密码至少 8 个字符').max(72, '密码最多 72 个字符'),
  displayName: z.string().trim().max(64, '显示名称最多 64 个字符').optional(),
  email: z.string().trim().email('邮箱格式不正确').max(255).optional().or(z.literal('')),
  role: z.enum(['ADMIN', 'USER']),
  isActive: z.boolean(),
})

const adminUpdateUserSchema = z.object({
  userId: z.string().min(1),
  displayName: z.string().trim().min(1, '显示名称不能为空').max(64, '显示名称最多 64 个字符').optional(),
  email: z.string().trim().email('邮箱格式不正确').max(255).optional().or(z.literal('')),
  role: z.enum(['ADMIN', 'USER']).optional(),
  isActive: z.boolean().optional(),
})

const adminResetPasswordSchema = z.object({
  userId: z.string().min(1),
  newPassword: z.string().min(8, '新密码至少 8 个字符').max(72, '新密码最多 72 个字符'),
})

const idSchema = z.object({
  id: z.string().min(1),
})

const setSubsonicPasswordSchema = z.object({
  password: z.string().min(8, 'Subsonic 密码至少 8 个字符').max(64, 'Subsonic 密码最多 64 个字符').optional().or(z.literal('')),
})

const createApiKeySchema = z.object({
  name: z.string().trim().min(1, '请输入密钥名称').max(64, '密钥名称最多 64 个字符'),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
})

export type AuthStatusResult =
  | {
      status: AuthStatusResponse
      backendUnavailable: false
      error?: undefined
    }
  | {
      status: null
      backendUnavailable: true
      error: string
    }

export type AuthMutationResult =
  | { ok: true; user: UserProfileResponse }
  | { ok: false; error: ApiErrorResponse }

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: ApiErrorResponse }

const REFRESH_GRACE_MS = 5_000
const MAX_RECENT_REFRESH_ENTRIES = 1_000

type RefreshOutcome =
  | { status: 'ok'; response: AuthResponse }
  | { status: 'invalid' }
  | { status: 'unavailable' }

const inFlightRefreshes = new Map<string, Promise<RefreshOutcome>>()
const recentRefreshes = new Map<string, { response: AuthResponse; expiresAt: number }>()

async function hashRefreshTokenKey(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function pruneRecentRefreshes(now: number): void {
  if (recentRefreshes.size === 0) return
  for (const [key, entry] of recentRefreshes) {
    if (entry.expiresAt <= now) {
      recentRefreshes.delete(key)
    }
  }
  while (recentRefreshes.size > MAX_RECENT_REFRESH_ENTRIES) {
    const oldestKey = recentRefreshes.keys().next().value
    if (oldestKey === undefined) break
    recentRefreshes.delete(oldestKey)
  }
}

function toApiError(error: unknown): ApiErrorResponse {
  if (error instanceof KtorApiError) {
    return error.toApiError()
  }
  console.error('[miusk-web] Unexpected server function error:', error)
  return {
    code: 'INTERNAL_SERVER_ERROR',
    message: '服务端发生内部错误，请稍后重试',
  }
}

function storeAuthSession(response: AuthResponse): void {
  setAuthCookies(
    response.accessToken,
    response.expiresIn,
    response.refreshToken,
    response.refreshExpiresIn,
  )
}

async function tryRefreshSession(): Promise<string | null> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return null

  const now = Date.now()
  pruneRecentRefreshes(now)
  const key = await hashRefreshTokenKey(refreshToken)

  // Reuse a just-completed rotation for concurrent requests carrying the same prior cookie.
  const cached = recentRefreshes.get(key)
  if (cached && cached.expiresAt > now) {
    storeAuthSession(cached.response)
    return cached.response.accessToken
  }

  let pending = inFlightRefreshes.get(key)
  if (!pending) {
    pending = (async (): Promise<RefreshOutcome> => {
      try {
        const refreshed = await ktorFetch<AuthResponse>('/api/v1/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
        })
        recentRefreshes.set(key, {
          response: refreshed,
          expiresAt: Date.now() + REFRESH_GRACE_MS,
        })
        return { status: 'ok', response: refreshed }
      } catch (error) {
        if (error instanceof KtorApiError && (error.status === 401 || error.status === 403)) {
          return { status: 'invalid' }
        }
        return { status: 'unavailable' }
      } finally {
        inFlightRefreshes.delete(key)
      }
    })()
    inFlightRefreshes.set(key, pending)
  }

  const outcome = await pending
  if (outcome.status === 'ok') {
    storeAuthSession(outcome.response)
    return outcome.response.accessToken
  }
  if (outcome.status === 'invalid') {
    clearAuthCookies()
  }
  return null
}

async function authenticatedKtorFetch<T>(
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

async function runAuthed<T>(fn: () => Promise<T>): Promise<ApiResult<T>> {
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

export const getAuthStatusFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AuthStatusResult> => {
    try {
      const status = await ktorFetch<AuthStatusResponse>('/api/v1/auth/status')
      return { status, backendUnavailable: false }
    } catch (error) {
      return {
        status: null,
        backendUnavailable: true,
        error: toApiError(error).message,
      }
    }
  },
)

export const getCurrentUserFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<UserProfileResponse | null> => {
    try {
      return await authenticatedKtorFetch<UserProfileResponse>('/api/v1/auth/me')
    } catch {
      return null
    }
  },
)

export const loginFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => loginSchema.parse(input))
  .handler(async ({ data }): Promise<AuthMutationResult> => {
    try {
      const response = await ktorFetch<AuthResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: data,
      })
      storeAuthSession(response)
      return { ok: true, user: response.user }
    } catch (error) {
      return { ok: false, error: toApiError(error) }
    }
  })

export const registerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => registerSchema.parse(input))
  .handler(async ({ data }): Promise<AuthMutationResult> => {
    try {
      const response = await ktorFetch<AuthResponse>('/api/v1/auth/register', {
        method: 'POST',
        body: {
          username: data.username,
          password: data.password,
          displayName: data.displayName || null,
          email: data.email || null,
        },
      })
      storeAuthSession(response)
      return { ok: true, user: response.user }
    } catch (error) {
      return { ok: false, error: toApiError(error) }
    }
  })

export const logoutFn = createServerFn({ method: 'POST' }).handler(async () => {
  try {
    await authenticatedKtorFetch<MessageResponse>('/api/v1/auth/logout', {
      method: 'POST',
    })
  } catch {
    // Always clear cookies even if backend token is already expired or unavailable
  } finally {
    clearAuthCookies()
  }
  return { ok: true }
})

export const updateProfileFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => updateProfileSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<UserProfileResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<UserProfileResponse>('/api/v1/auth/me', {
        method: 'PATCH',
        body: {
          displayName: data.displayName,
          email: data.email,
        },
      }),
    ),
  )

export const changePasswordFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => changePasswordSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<UserProfileResponse>> =>
    runAuthed(async () => {
      const response = await authenticatedKtorFetch<AuthResponse>(
        '/api/v1/auth/change-password',
        {
          method: 'POST',
          body: data,
        },
      )
      storeAuthSession(response)
      return response.user
    }),
  )

export const listSessionsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<SessionInfoResponse[]>> =>
    runAuthed(async () => {
      const response = await authenticatedKtorFetch<SessionListResponse>(
        '/api/v1/auth/sessions',
      )
      return response.sessions
    }),
)

export const revokeSessionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/auth/sessions/${encodeURIComponent(data.id)}`,
        { method: 'DELETE' },
      ),
    ),
  )

export const revokeOtherSessionsFn = createServerFn({ method: 'POST' }).handler(
  async (): Promise<ApiResult<RevokeSessionsResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<RevokeSessionsResponse>(
        '/api/v1/auth/sessions/revoke-others',
        { method: 'POST' },
      ),
    ),
)

export const getSubsonicStatusFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<SubsonicCredentialStatusResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<SubsonicCredentialStatusResponse>(
        '/api/v1/auth/subsonic/status',
      ),
    ),
)

export const setSubsonicPasswordFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => setSubsonicPasswordSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<SubsonicPasswordResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<SubsonicPasswordResponse>(
        '/api/v1/auth/subsonic/password',
        {
          method: 'POST',
          body: { password: data.password || null },
        },
      ),
    ),
  )

export const clearSubsonicPasswordFn = createServerFn({ method: 'POST' }).handler(
  async (): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>('/api/v1/auth/subsonic/password', {
        method: 'DELETE',
      }),
    ),
)

export const listApiKeysFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<ApiKeyInfoResponse[]>> =>
    runAuthed(async () => {
      const response = await authenticatedKtorFetch<ApiKeyListResponse>(
        '/api/v1/auth/api-keys',
      )
      return response.apiKeys
    }),
)

export const createApiKeyFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => createApiKeySchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<CreatedApiKeyResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<CreatedApiKeyResponse>('/api/v1/auth/api-keys', {
        method: 'POST',
        body: {
          name: data.name,
          expiresInDays: data.expiresInDays ?? null,
        },
      }),
    ),
  )

export const revokeApiKeyFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/auth/api-keys/${encodeURIComponent(data.id)}`,
        { method: 'DELETE' },
      ),
    ),
  )

export const listAdminUsersFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<
    | { ok: true; users: UserProfileResponse[] }
    | { ok: false; status: number; error: ApiErrorResponse }
  > => {
    const result = await runAuthed(() =>
      authenticatedKtorFetch<UserListResponse>('/api/v1/admin/users'),
    )
    if (!result.ok) return result
    return { ok: true, users: result.data.users }
  },
)

export const adminCreateUserFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => adminCreateUserSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<UserProfileResponse>> =>
    runAuthed(() => {
      const payload: AdminCreateUserRequest = {
        username: data.username,
        password: data.password,
        displayName: data.displayName || null,
        email: data.email || null,
        role: data.role,
        isActive: data.isActive,
      }
      return authenticatedKtorFetch<UserProfileResponse>('/api/v1/admin/users', {
        method: 'POST',
        body: payload,
      })
    }),
  )

export const adminUpdateUserFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => adminUpdateUserSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<UserProfileResponse>> =>
    runAuthed(() => {
      const payload: AdminUpdateUserRequest = {
        displayName: data.displayName,
        email: data.email,
        role: data.role,
        isActive: data.isActive,
      }
      return authenticatedKtorFetch<UserProfileResponse>(
        `/api/v1/admin/users/${encodeURIComponent(data.userId)}`,
        {
          method: 'PATCH',
          body: payload,
        },
      )
    }),
  )

export const adminResetPasswordFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => adminResetPasswordSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/admin/users/${encodeURIComponent(data.userId)}/reset-password`,
        {
          method: 'POST',
          body: { newPassword: data.newPassword },
        },
      ),
    ),
  )

export const adminDeleteUserFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/admin/users/${encodeURIComponent(data.id)}`,
        { method: 'DELETE' },
      ),
    ),
  )

export const listAuditLogsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<AuditLogResponse[]>> =>
    runAuthed(async () => {
      const response = await authenticatedKtorFetch<AuditLogListResponse>(
        '/api/v1/admin/audit-logs?limit=100',
      )
      return response.logs
    }),
)
