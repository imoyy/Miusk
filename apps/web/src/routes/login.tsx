import { useState } from 'react'
import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import PasskeyIcon from '~icons/material-symbols/passkey-rounded'
import type { FormEvent } from 'react'
import { AuthStage } from '@/components/layout/auth-stage'
import { PasswordInput } from '@/components/layout/password-input'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import {
  getAuthStatusFn,
  getCurrentUserFn,
  loginFn,
} from '@/server/auth.functions'

function sanitizeRedirect(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return undefined
  }
  if (/[\r\n]/.test(raw)) return undefined
  const pathname = raw.split(/[?#]/, 1)[0]
  if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forbidden' ||
    pathname.startsWith('/login/') ||
    pathname.startsWith('/register/') ||
    pathname.startsWith('/forbidden/')
  ) {
    return undefined
  }
  return raw
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: sanitizeRedirect(search.redirect),
  }),
  head: () => ({ meta: [{ title: '登录 · Miusk' }] }),
  beforeLoad: async ({ search }) => {
    // 后端不可用时仍显示登录页，由页面内的提示说明原因。
    const user = await getCurrentUserFn().catch(() => null)
    if (user) {
      throw redirect({ to: search.redirect ?? '/dashboard' })
    }
    const authStatus = await getAuthStatusFn()
    return { authStatus }
  },
  component: LoginPage,
})

function LoginPage() {
  const { authStatus } = Route.useRouteContext()
  const { redirect: redirectTo } = Route.useSearch()
  const router = useRouter()
  const submitLogin = useServerFn(loginFn)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    setIsPending(true)
    try {
      const result = await submitLogin({ data: { username, password } })
      if (!result.ok) {
        setErrorMessage(formatAuthError(result.error))
        return
      }
      await router.invalidate()
      await router.navigate({ to: redirectTo ?? '/dashboard' })
    } catch (error) {
      setErrorMessage(formatClientError(error, '登录失败，请稍后重试'))
    } finally {
      setIsPending(false)
    }
  }

  const handlePasskeyLogin = () => {
    toastManager.add({
      title: '通行密钥暂未开放',
      description: '当前实例尚未接入 Passkey 登录，请先使用密码登录。',
      type: 'info',
    })
  }

  const canRegister = Boolean(
    authStatus.status &&
      (!authStatus.status.initialized ||
        authStatus.status.registrationEnabled),
  )

  return (
    <AuthStage
      maxWidth="sm"
      title="登录 Miusk"
      titleAction={
        canRegister && (
          <Button
            render={<Link to="/register" />}
            size="sm"
            variant="secondary"
          >
            {authStatus.status?.initialized ? '注册' : '创建管理员'}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-5">
        {authStatus.backendUnavailable && (
          <Alert variant="warning">
            <AlertCircleIcon aria-hidden="true" />
            <AlertTitle>服务暂不可达</AlertTitle>
            <AlertDescription>{authStatus.error}</AlertDescription>
          </Alert>
        )}

        {errorMessage && (
          <Alert variant="error">
            <AlertCircleIcon aria-hidden="true" />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        <Form className="flex flex-col gap-4" method="post" onSubmit={handleSubmit}>
          <Field>
            <FieldLabel htmlFor="login-username">用户名或邮箱</FieldLabel>
            <Input
              autoComplete="username"
              id="login-username"
              name="username"
              onChange={(event) => setUsername(event.target.value)}
              required
              type="text"
              value={username}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="login-password">密码</FieldLabel>
            <PasswordInput
              autoComplete="current-password"
              id="login-password"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              value={password}
            />
          </Field>

          <div className="mt-2 flex flex-col gap-2.5">
            <Button className="w-full" loading={isPending} type="submit">
              登录
            </Button>
            <Button
              className="w-full"
              onClick={handlePasskeyLogin}
              type="button"
              variant="secondary"
            >
              <PasskeyIcon aria-hidden="true" />
              使用通行密钥登录
            </Button>
          </div>
        </Form>
      </div>
    </AuthStage>
  )
}
