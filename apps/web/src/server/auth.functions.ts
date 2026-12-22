import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type {
  ApiErrorResponse,
  AuthResponse,
  AuthStatusResponse,
  UserListResponse,
  UserProfileResponse,
} from '@miusk/shared'
import { KtorApiError, ktorFetch } from './ktor-client'
import { clearAuthToken, getAuthToken, setAuthToken } from './session'

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入用户名或邮箱'),
  password: z.string().min(1, '请输入密码'),
})

const registerSchema = z.object({
  username: z.string().trim().min(3, '用户名至少 3 个字符').max(32, '用户名最多 32 个字符'),
  password: z.string().min(8, '密码至少 8 个字符').max(72, '密码最多 72 个字符'),
  displayName: z.string().trim().max(64, '显示名称最多 64 个字符').optional(),
  email: z.string().trim().email('邮箱格式不正确').max(255).optional().or(z.literal('')),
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

export type AdminUsersResult =
  | { ok: true; users: UserProfileResponse[] }
  | { ok: false; status: number; error: ApiErrorResponse }

function toApiError(error: unknown): ApiErrorResponse {
  if (error instanceof KtorApiError) {
    return error.toApiError()
  }
  return {
    code: 'INTERNAL_ERROR',
    message: error instanceof Error ? error.message : '未知错误',
  }
}

export const getAuthStatusFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AuthStatusResult> => {
    try {
      const status = await ktorFetch<AuthStatusResponse>('/api/v1/auth/status')
      return {
        status,
        backendUnavailable: false,
      }
    } catch (error) {
      const apiError = toApiError(error)
      return {
        status: null,
        backendUnavailable: true,
        error: apiError.message,
      }
    }
  },
)

export const getCurrentUserFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<UserProfileResponse | null> => {
    const token = getAuthToken()
    if (!token) return null

    try {
      return await ktorFetch<UserProfileResponse>('/api/v1/auth/me', { token })
    } catch (error) {
      if (error instanceof KtorApiError && (error.status === 401 || error.status === 403)) {
        clearAuthToken()
      }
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
      setAuthToken(response.accessToken, response.expiresIn)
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
      setAuthToken(response.accessToken, response.expiresIn)
      return { ok: true, user: response.user }
    } catch (error) {
      return { ok: false, error: toApiError(error) }
    }
  })

export const logoutFn = createServerFn({ method: 'POST' }).handler(async () => {
  clearAuthToken()
  return { ok: true }
})

export const listAdminUsersFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AdminUsersResult> => {
    const token = getAuthToken()
    if (!token) {
      return {
        ok: false,
        status: 401,
        error: { code: 'UNAUTHORIZED', message: '请先登录' },
      }
    }

    try {
      const response = await ktorFetch<UserListResponse>('/api/v1/admin/users', {
        token,
      })
      return { ok: true, users: response.users }
    } catch (error) {
      if (error instanceof KtorApiError) {
        if (error.status === 401) {
          clearAuthToken()
        }
        return { ok: false, status: error.status, error: error.toApiError() }
      }
      return { ok: false, status: 500, error: toApiError(error) }
    }
  },
)
