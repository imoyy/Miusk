import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server'

export const AUTH_COOKIE_NAME = 'miusk_token'

export function getAuthToken(): string | undefined {
  return getCookie(AUTH_COOKIE_NAME)
}

export function setAuthToken(token: string, maxAgeSeconds: number): void {
  setCookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: maxAgeSeconds,
  })
}

export function clearAuthToken(): void {
  deleteCookie(AUTH_COOKIE_NAME, {
    path: '/',
  })
}
