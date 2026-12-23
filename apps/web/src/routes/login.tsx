import { useState } from 'react'
import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import { AlertCircleIcon, MusicIcon } from 'lucide-react'
import type { FormEvent } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardPanel,
  CardTitle,
} from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  getAuthStatusFn,
  getCurrentUserFn,
  loginFn,
} from '@/server/auth.functions'

function sanitizeRedirect(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  if (!raw.startsWith('/') || raw.startsWith('//')) return undefined
  return raw
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: sanitizeRedirect(search.redirect),
  }),
  beforeLoad: async ({ search }) => {
    const user = await getCurrentUserFn()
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
      setErrorMessage(error instanceof Error ? error.message : '登录失败，请稍后重试')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="gap-2">
          <div className="flex items-center gap-2 text-muted-foreground">
            <MusicIcon aria-hidden="true" className="size-4" />
            <span className="font-medium text-xs uppercase tracking-wider">Miusk</span>
          </div>
          <CardTitle>登录管理后台</CardTitle>
          <CardDescription>使用用户名或邮箱登录您的自托管音乐服务账户。</CardDescription>
        </CardHeader>

        <CardPanel className="flex flex-col gap-4">
          {authStatus.backendUnavailable && (
            <Alert variant="warning">
              <AlertCircleIcon aria-hidden="true" />
              <AlertTitle>后端服务暂不可达</AlertTitle>
              <AlertDescription>{authStatus.error}</AlertDescription>
            </Alert>
          )}

          {errorMessage && (
            <Alert variant="error">
              <AlertCircleIcon aria-hidden="true" />
              <AlertTitle>登录失败</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <Field>
              <FieldLabel htmlFor="login-username">用户名或邮箱</FieldLabel>
              <Input
                autoComplete="username"
                id="login-username"
                name="username"
                onChange={(event) => setUsername(event.target.value)}
                placeholder="admin 或 admin@example.com"
                required
                type="text"
                value={username}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="login-password">密码</FieldLabel>
              <Input
                autoComplete="current-password"
                id="login-password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="请输入密码"
                required
                type="password"
                value={password}
              />
            </Field>

            <Button className="w-full" loading={isPending} type="submit">
              登录
            </Button>
          </Form>
        </CardPanel>

        {authStatus.status?.registrationEnabled && (
          <CardFooter className="justify-center border-t text-muted-foreground text-sm">
            <span>还没有账户？</span>
            <Link
              className="ms-1 font-medium text-foreground underline-offset-4 hover:underline"
              to="/register"
            >
              {authStatus.status.initialized ? '注册新账户' : '初始化管理员账户'}
            </Link>
          </CardFooter>
        )}
      </Card>
    </main>
  )
}
