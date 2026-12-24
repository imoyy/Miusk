import { useState } from 'react'
import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import { AlertCircleIcon, InfoIcon, ShieldAlertIcon } from 'lucide-react'
import type { FormEvent } from 'react'
import { AuthStage } from '@/components/layout/auth-stage'
import { PasswordInput } from '@/components/layout/password-input'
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
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { formatClientError } from '@/lib/format'
import {
  getAuthStatusFn,
  getCurrentUserFn,
  registerFn,
} from '@/server/auth.functions'

export const Route = createFileRoute('/register')({
  beforeLoad: async () => {
    const user = await getCurrentUserFn()
    if (user) {
      throw redirect({ to: '/dashboard' })
    }
    const authStatus = await getAuthStatusFn()
    return { authStatus }
  },
  component: RegisterPage,
})

function RegisterPage() {
  const { authStatus } = Route.useRouteContext()
  const router = useRouter()
  const submitRegister = useServerFn(registerFn)

  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  const isFirstRun = Boolean(
    authStatus.status && !authStatus.status.initialized,
  )
  const isClosed = Boolean(
    authStatus.status &&
      authStatus.status.initialized &&
      !authStatus.status.registrationEnabled,
  )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    if (password !== confirmPassword) {
      setErrorMessage('两次输入的密码不一致')
      return
    }
    setIsPending(true)
    try {
      const result = await submitRegister({
        data: {
          username,
          password,
          displayName: displayName.trim() || undefined,
          email: email.trim() || undefined,
        },
      })
      if (!result.ok) {
        setErrorMessage(formatAuthError(result.error))
        return
      }
      await router.invalidate()
      await router.navigate({ to: '/dashboard' })
    } catch (error) {
      setErrorMessage(formatClientError(error, '注册失败，请稍后重试'))
    } finally {
      setIsPending(false)
    }
  }

  return (
    <AuthStage maxWidth="md">
      <Card>
        <CardHeader>
          <CardTitle className="tracking-tight">
            {isFirstRun ? '初始化管理员账户' : '注册账户'}
          </CardTitle>
          <CardDescription>
            {isFirstRun
              ? '首位创建的账户将拥有系统管理权限。'
              : '创建新账户以访问您的 Miusk 音乐服务。'}
          </CardDescription>
        </CardHeader>

        <CardPanel className="flex flex-col gap-4">
          {authStatus.backendUnavailable && (
            <Alert variant="warning">
              <AlertCircleIcon aria-hidden="true" />
              <AlertTitle>服务暂不可达</AlertTitle>
              <AlertDescription>{authStatus.error}</AlertDescription>
            </Alert>
          )}

          {isFirstRun && (
            <Alert variant="info">
              <InfoIcon aria-hidden="true" />
              <AlertTitle>首次运行引导</AlertTitle>
              <AlertDescription>
                完成后您可随时在后台创建更多成员或关闭注册。
              </AlertDescription>
            </Alert>
          )}

          {isClosed ? (
            <Alert variant="warning">
              <ShieldAlertIcon aria-hidden="true" />
              <AlertTitle>已关闭公开注册</AlertTitle>
              <AlertDescription>
                当前实例暂不开放自助注册，请联系管理员创建账户。
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {errorMessage && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertTitle>注册失败</AlertTitle>
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
                <Field>
                  <FieldLabel htmlFor="register-username">用户名</FieldLabel>
                  <Input
                    autoComplete="username"
                    id="register-username"
                    maxLength={32}
                    minLength={3}
                    name="username"
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="例如：admin"
                    required
                    type="text"
                    value={username}
                  />
                  <FieldDescription>
                    3–32 位，仅支持字母、数字、点、下划线和连字符。
                  </FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="register-display-name">
                    显示名称（选填）
                  </FieldLabel>
                  <Input
                    autoComplete="name"
                    id="register-display-name"
                    maxLength={64}
                    name="displayName"
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="默认与用户名一致"
                    type="text"
                    value={displayName}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="register-email">邮箱（选填）</FieldLabel>
                  <Input
                    autoComplete="email"
                    id="register-email"
                    maxLength={255}
                    name="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com"
                    type="email"
                    value={email}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="register-password">密码</FieldLabel>
                  <PasswordInput
                    autoComplete="new-password"
                    id="register-password"
                    maxLength={72}
                    minLength={8}
                    name="password"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="至少 8 个字符"
                    required
                    value={password}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="register-confirm-password">
                    确认密码
                  </FieldLabel>
                  <PasswordInput
                    autoComplete="new-password"
                    id="register-confirm-password"
                    maxLength={72}
                    minLength={8}
                    name="confirmPassword"
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="请再次输入密码"
                    required
                    value={confirmPassword}
                  />
                </Field>

                <Button className="mt-1 w-full" loading={isPending} type="submit">
                  {isFirstRun ? '创建管理员账户' : '注册并登录'}
                </Button>
              </Form>
            </>
          )}
        </CardPanel>

        <CardFooter className="justify-center border-t text-muted-foreground text-sm">
          <span>已有账户？</span>
          <Link
            className="ms-1 font-medium text-foreground underline-offset-4 hover:underline"
            to="/login"
          >
            返回登录
          </Link>
        </CardFooter>
      </Card>
    </AuthStage>
  )
}
