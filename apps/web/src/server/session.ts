import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  getRequestProtocol,
  setCookie,
} from '@tanstack/react-start/server'

export const AUTH_COOKIE_NAME = 'miusk_token'
export const REFRESH_COOKIE_NAME = 'miusk_refresh_token'

export function shouldUseSecureCookie(): boolean {
  const override = process.env.MIUSK_COOKIE_SECURE?.trim().toLowerCase()
  if (override === 'true' || override === '1') return true
  if (override === 'false' || override === '0') return false

  try {
    const forwardedProto = getRequestHeader('x-forwarded-proto')
      ?.split(',')[0]
      ?.trim()
      .toLowerCase()
    if (forwardedProto) {
      return forwardedProto === 'https'
    }
    return getRequestProtocol() === 'https'
  } catch {
    return false
  }
}

export function getAuthToken(): string | undefined {
  return getCookie(AUTH_COOKIE_NAME)
}

export function getRefreshToken(): string | undefined {
  return getCookie(REFRESH_COOKIE_NAME)
}

export function setAuthCookies(
  accessToken: string,
  accessMaxAgeSeconds: number,
  refreshToken: string,
  refreshMaxAgeSeconds: number,
): void {
  const secure = shouldUseSecureCookie()
  setCookie(AUTH_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: accessMaxAgeSeconds,
  })
  setCookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: refreshMaxAgeSeconds,
  })
}

export function clearAuthCookies(): void {
  const secure = shouldUseSecureCookie()
  const options = {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure,
  }
  deleteCookie(AUTH_COOKIE_NAME, options)
  deleteCookie(REFRESH_COOKIE_NAME, options)
}
