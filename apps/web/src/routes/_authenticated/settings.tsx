import { useState } from 'react'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type { ApiKeyInfoResponse } from '@miusk/shared'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  CopyIcon,
  KeyRoundIcon,
  LaptopIcon,
  PlusIcon,
  ShieldAlertIcon,
  Trash2Icon,
} from 'lucide-react'
import type { FormEvent } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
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
import { Separator } from '@/components/ui/separator'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs'
import {
  changePasswordFn,
  clearSubsonicPasswordFn,
  createApiKeyFn,
  getSubsonicStatusFn,
  listApiKeysFn,
  listSessionsFn,
  revokeApiKeyFn,
  revokeOtherSessionsFn,
  revokeSessionFn,
  setSubsonicPasswordFn,
  updateProfileFn,
} from '@/server/auth.functions'

export const Route = createFileRoute('/_authenticated/settings')({
  loader: async () => {
    const [sessionsRes, subsonicRes, apiKeysRes] = await Promise.all([
      listSessionsFn(),
      getSubsonicStatusFn(),
      listApiKeysFn(),
    ])
    return {
      sessions: sessionsRes.ok ? sessionsRes.data : [],
      subsonicStatus: subsonicRes.ok
        ? subsonicRes.data
        : { hasSubsonicPassword: false, activeApiKeyCount: 0 },
      apiKeys: apiKeysRes.ok ? apiKeysRes.data : [],
    }
  },
  component: SettingsPage,
})

function SettingsPage() {
  const { user } = Route.useRouteContext()
  const { sessions, subsonicStatus, apiKeys } = Route.useLoaderData()
  const router = useRouter()

  const doUpdateProfile = useServerFn(updateProfileFn)
  const doChangePassword = useServerFn(changePasswordFn)
  const doRevokeSession = useServerFn(revokeSessionFn)
  const doRevokeOtherSessions = useServerFn(revokeOtherSessionsFn)
  const doSetSubsonicPassword = useServerFn(setSubsonicPasswordFn)
  const doClearSubsonicPassword = useServerFn(clearSubsonicPasswordFn)
  const doCreateApiKey = useServerFn(createApiKeyFn)
  const doRevokeApiKey = useServerFn(revokeApiKeyFn)

  const [displayName, setDisplayName] = useState(user.displayName)
  const [email, setEmail] = useState(user.email ?? '')
  const [profilePending, setProfilePending] = useState(false)
  const [profileFeedback, setProfileFeedback] = useState<{
    variant: 'success' | 'error'
    text: string
  } | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [passwordPending, setPasswordPending] = useState(false)
  const [passwordFeedback, setPasswordFeedback] = useState<{
    variant: 'success' | 'error'
    text: string
  } | null>(null)

  const [sessionPendingId, setSessionPendingId] = useState<string | null>(null)
  const [revokeOthersPending, setRevokeOthersPending] = useState(false)
  const [sessionFeedback, setSessionFeedback] = useState<{
    variant: 'success' | 'error'
    text: string
  } | null>(null)

  const [customSubsonicPassword, setCustomSubsonicPassword] = useState('')
  const [revealedSubsonicPassword, setRevealedSubsonicPassword] = useState<string | null>(null)
  const [subsonicPending, setSubsonicPending] = useState(false)
  const [subsonicFeedback, setSubsonicFeedback] = useState<{
    variant: 'success' | 'error'
    text: string
  } | null>(null)

  const [apiKeyName, setApiKeyName] = useState('')
  const [revealedApiKey, setRevealedApiKey] = useState<string | null>(null)
  const [createKeyPending, setCreateKeyPending] = useState(false)
  const [revokeKeyTarget, setRevokeKeyTarget] = useState<ApiKeyInfoResponse | null>(null)
  const [revokeKeyPending, setRevokeKeyPending] = useState(false)
  const [apiKeyFeedback, setApiKeyFeedback] = useState<{
    variant: 'success' | 'error'
    text: string
  } | null>(null)

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setSubsonicFeedback({ variant: 'success', text: `${label}已复制到剪贴板。` })
    } catch {
      setSubsonicFeedback({ variant: 'error', text: `自动复制失败，请手动复制${label}。` })
    }
  }

  const handleUpdateProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProfileFeedback(null)
    setProfilePending(true)
    try {
      const result = await doUpdateProfile({
        data: { displayName: displayName.trim(), email: email.trim() },
      })
      if (!result.ok) {
        setProfileFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setProfileFeedback({ variant: 'success', text: '个人资料已更新。' })
      await router.invalidate()
    } finally {
      setProfilePending(false)
    }
  }

  const handleChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPasswordFeedback(null)
    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({ variant: 'error', text: '两次输入的新密码不一致。' })
      return
    }
    setPasswordPending(true)
    try {
      const result = await doChangePassword({
        data: { currentPassword, newPassword },
      })
      if (!result.ok) {
        setPasswordFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      setPasswordFeedback({
        variant: 'success',
        text: '密码修改成功，旧设备会话已全部失效，当前设备已自动切换为新会话。',
      })
      await router.invalidate()
    } finally {
      setPasswordPending(false)
    }
  }

  const handleRevokeSession = async (sessionId: string) => {
    setSessionFeedback(null)
    setSessionPendingId(sessionId)
    try {
      const result = await doRevokeSession({ data: { id: sessionId } })
      if (!result.ok) {
        setSessionFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setSessionFeedback({ variant: 'success', text: '会话已吊销。' })
      await router.invalidate()
    } finally {
      setSessionPendingId(null)
    }
  }

  const handleRevokeOthers = async () => {
    setSessionFeedback(null)
    setRevokeOthersPending(true)
    try {
      const result = await doRevokeOtherSessions()
      if (!result.ok) {
        setSessionFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setSessionFeedback({
        variant: 'success',
        text: `已踢出其他 ${result.data.revokedCount} 台登录设备。`,
      })
      await router.invalidate()
    } finally {
      setRevokeOthersPending(false)
    }
  }

  const handleSetSubsonicPassword = async (password?: string) => {
    setSubsonicFeedback(null)
    setRevealedSubsonicPassword(null)
    setSubsonicPending(true)
    try {
      const result = await doSetSubsonicPassword({
        data: { password: password?.trim() || undefined },
      })
      if (!result.ok) {
        setSubsonicFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setRevealedSubsonicPassword(result.data.subsonicPassword)
      setCustomSubsonicPassword('')
      setSubsonicFeedback({
        variant: 'success',
        text: 'OpenSubsonic 应用密码已更新（AES-256-GCM 加密存储）。',
      })
      await router.invalidate()
    } finally {
      setSubsonicPending(false)
    }
  }

  const handleClearSubsonicPassword = async () => {
    setSubsonicFeedback(null)
    setRevealedSubsonicPassword(null)
    setSubsonicPending(true)
    try {
      const result = await doClearSubsonicPassword()
      if (!result.ok) {
        setSubsonicFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setSubsonicFeedback({ variant: 'success', text: '已清除 OpenSubsonic 应用密码。' })
      await router.invalidate()
    } finally {
      setSubsonicPending(false)
    }
  }

  const handleCreateApiKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setApiKeyFeedback(null)
    setRevealedApiKey(null)
    setCreateKeyPending(true)
    try {
      const result = await doCreateApiKey({ data: { name: apiKeyName } })
      if (!result.ok) {
        setApiKeyFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setRevealedApiKey(result.data.rawKey)
      setApiKeyName('')
      setApiKeyFeedback({
        variant: 'success',
        text: 'API Key 已创建，请立即复制保存（离开后不再展示明文）。',
      })
      await router.invalidate()
    } finally {
      setCreateKeyPending(false)
    }
  }

  const handleConfirmRevokeKey = async () => {
    if (!revokeKeyTarget) return
    setApiKeyFeedback(null)
    setRevokeKeyPending(true)
    try {
      const result = await doRevokeApiKey({ data: { id: revokeKeyTarget.id } })
      if (!result.ok) {
        setApiKeyFeedback({ variant: 'error', text: formatAuthError(result.error) })
        return
      }
      setRevokeKeyTarget(null)
      setApiKeyFeedback({ variant: 'success', text: 'API Key 已吊销。' })
      await router.invalidate()
    } finally {
      setRevokeKeyPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-2xl">安全与凭据</h1>
        <p className="text-muted-foreground text-sm">
          管理个人资料、登录密码、活跃设备会话以及 OpenSubsonic 第三方客户端凭据。
        </p>
      </div>

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTab value="profile">个人资料</TabsTab>
          <TabsTab value="password">修改密码</TabsTab>
          <TabsTab value="sessions">登录设备 ({sessions.length})</TabsTab>
          <TabsTab value="subsonic">OpenSubsonic 凭据</TabsTab>
        </TabsList>

        <TabsPanel value="profile">
          <Card>
            <CardHeader>
              <CardTitle>个人资料</CardTitle>
              <CardDescription>更新您的显示名称与联系邮箱。</CardDescription>
            </CardHeader>
            <Form className="contents" onSubmit={handleUpdateProfile}>
              <CardPanel className="flex flex-col gap-4">
                {profileFeedback && (
                  <Alert variant={profileFeedback.variant}>
                    {profileFeedback.variant === 'success' ? (
                      <CheckCircle2Icon aria-hidden="true" />
                    ) : (
                      <AlertCircleIcon aria-hidden="true" />
                    )}
                    <AlertDescription>{profileFeedback.text}</AlertDescription>
                  </Alert>
                )}

                <Field>
                  <FieldLabel htmlFor="profile-display-name">显示名称</FieldLabel>
                  <Input
                    id="profile-display-name"
                    maxLength={64}
                    name="displayName"
                    onChange={(event) => setDisplayName(event.target.value)}
                    required
                    type="text"
                    value={displayName}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="profile-email">邮箱</FieldLabel>
                  <Input
                    id="profile-email"
                    maxLength={255}
                    name="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="留空则清除邮箱"
                    type="email"
                    value={email}
                  />
                </Field>
              </CardPanel>
              <CardFooter className="justify-end border-t">
                <Button loading={profilePending} type="submit">
                  保存资料
                </Button>
              </CardFooter>
            </Form>
          </Card>
        </TabsPanel>

        <TabsPanel value="password">
          <Card>
            <CardHeader>
              <CardTitle>修改主登录密码</CardTitle>
              <CardDescription>
                修改后将自动递增令牌版本并吊销所有其他设备会话；OpenSubsonic 应用密码保持独立不受影响。
              </CardDescription>
            </CardHeader>
            <Form className="contents" onSubmit={handleChangePassword}>
              <CardPanel className="flex flex-col gap-4">
                {passwordFeedback && (
                  <Alert variant={passwordFeedback.variant}>
                    {passwordFeedback.variant === 'success' ? (
                      <CheckCircle2Icon aria-hidden="true" />
                    ) : (
                      <AlertCircleIcon aria-hidden="true" />
                    )}
                    <AlertDescription>{passwordFeedback.text}</AlertDescription>
                  </Alert>
                )}

                <Field>
                  <FieldLabel htmlFor="current-password">当前密码</FieldLabel>
                  <Input
                    autoComplete="current-password"
                    id="current-password"
                    name="currentPassword"
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                    type="password"
                    value={currentPassword}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="new-password">新密码</FieldLabel>
                  <Input
                    autoComplete="new-password"
                    id="new-password"
                    maxLength={72}
                    minLength={8}
                    name="newPassword"
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                    type="password"
                    value={newPassword}
                  />
                  <FieldDescription>长度 8–72 位（最多 72 UTF-8 字节）。</FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="confirm-new-password">确认新密码</FieldLabel>
                  <Input
                    autoComplete="new-password"
                    id="confirm-new-password"
                    maxLength={72}
                    minLength={8}
                    name="confirmNewPassword"
                    onChange={(event) => setConfirmNewPassword(event.target.value)}
                    required
                    type="password"
                    value={confirmNewPassword}
                  />
                </Field>
              </CardPanel>
              <CardFooter className="justify-end border-t">
                <Button loading={passwordPending} type="submit">
                  更新密码
                </Button>
              </CardFooter>
            </Form>
          </Card>
        </TabsPanel>

        <TabsPanel value="sessions">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <CardTitle>活跃登录设备</CardTitle>
                <CardDescription>
                  可查看并随时吊销任意设备的 Refresh Token 会话。
                </CardDescription>
              </div>
              <Button
                disabled={sessions.filter((s) => !s.isCurrent).length === 0}
                loading={revokeOthersPending}
                onClick={handleRevokeOthers}
                size="sm"
                type="button"
                variant="outline"
              >
                退出其他全部设备
              </Button>
            </CardHeader>
            <CardPanel className="flex flex-col gap-4">
              {sessionFeedback && (
                <Alert variant={sessionFeedback.variant}>
                  {sessionFeedback.variant === 'success' ? (
                    <CheckCircle2Icon aria-hidden="true" />
                  ) : (
                    <AlertCircleIcon aria-hidden="true" />
                  )}
                  <AlertDescription>{sessionFeedback.text}</AlertDescription>
                </Alert>
              )}

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>设备 / User-Agent</TableHead>
                    <TableHead>IP 地址</TableHead>
                    <TableHead>最近活跃</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <LaptopIcon
                            aria-hidden="true"
                            className="size-4 text-muted-foreground"
                          />
                          <span className="max-w-xs truncate text-sm">
                            {item.userAgent ?? '未知设备'}
                          </span>
                          {item.isCurrent && <Badge variant="success">当前设备</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-muted-foreground text-xs">
                        {item.ipAddress ?? '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {new Date(item.lastUsedAt).toLocaleString('zh-CN')}
                      </TableCell>
                      <TableCell>
                        {item.isCurrent ? (
                          <span className="text-muted-foreground text-xs">使用中</span>
                        ) : (
                          <Button
                            loading={sessionPendingId === item.id}
                            onClick={() => handleRevokeSession(item.id)}
                            size="xs"
                            type="button"
                            variant="destructive-outline"
                          >
                            踢下线
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardPanel>
          </Card>
        </TabsPanel>

        <TabsPanel className="flex flex-col gap-6" value="subsonic">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <CardTitle className="flex items-center gap-2">
                    <KeyRoundIcon aria-hidden="true" className="size-4" />
                    Subsonic 应用密码（兼容 u + t + s / u + p）
                  </CardTitle>
                  <CardDescription>
                    独立于主登录密码并使用 AES-256-GCM 加密存储，仅供 Symfonium、Feishin、音流等客户端连接 `/rest/*` 使用。
                  </CardDescription>
                </div>
                <Badge variant={subsonicStatus.hasSubsonicPassword ? 'success' : 'secondary'}>
                  {subsonicStatus.hasSubsonicPassword ? '已配置' : '未配置'}
                </Badge>
              </div>
            </CardHeader>
            <CardPanel className="flex flex-col gap-4">
              {subsonicFeedback && (
                <Alert variant={subsonicFeedback.variant}>
                  {subsonicFeedback.variant === 'success' ? (
                    <CheckCircle2Icon aria-hidden="true" />
                  ) : (
                    <AlertCircleIcon aria-hidden="true" />
                  )}
                  <AlertDescription>{subsonicFeedback.text}</AlertDescription>
                </Alert>
              )}

              {revealedSubsonicPassword && (
                <Alert variant="info">
                  <ShieldAlertIcon aria-hidden="true" />
                  <AlertTitle>请立即保存您的 Subsonic 应用密码</AlertTitle>
                  <AlertDescription className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-2 py-1 font-mono text-foreground text-xs">
                      {revealedSubsonicPassword}
                    </code>
                    <Button
                      onClick={() => handleCopy(revealedSubsonicPassword, 'Subsonic 应用密码')}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      <CopyIcon aria-hidden="true" />
                      复制
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              <Form
                className="flex flex-col gap-4 sm:flex-row sm:items-end"
                onSubmit={(event) => {
                  event.preventDefault()
                  void handleSetSubsonicPassword(customSubsonicPassword)
                }}
              >
                <Field className="flex-1">
                  <FieldLabel htmlFor="subsonic-password">自定义应用密码（选填）</FieldLabel>
                  <Input
                    id="subsonic-password"
                    maxLength={64}
                    minLength={8}
                    name="subsonicPassword"
                    onChange={(event) => setCustomSubsonicPassword(event.target.value)}
                    placeholder="留空点击生成随机强密码"
                    type="text"
                    value={customSubsonicPassword}
                  />
                </Field>
                <div className="flex gap-2">
                  <Button loading={subsonicPending} type="submit">
                    {customSubsonicPassword.trim() ? '保存密码' : '生成随机密码'}
                  </Button>
                  {subsonicStatus.hasSubsonicPassword && (
                    <Button
                      disabled={subsonicPending}
                      onClick={handleClearSubsonicPassword}
                      type="button"
                      variant="destructive-outline"
                    >
                      清除
                    </Button>
                  )}
                </div>
              </Form>
            </CardPanel>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>OpenSubsonic API Key</CardTitle>
              <CardDescription>
                支持现代客户端 `apiKeyAuthentication` 扩展；仅可访问 `/rest/*` 协议端点，无法访问 Web 管理接口。
              </CardDescription>
            </CardHeader>
            <CardPanel className="flex flex-col gap-4">
              {apiKeyFeedback && (
                <Alert variant={apiKeyFeedback.variant}>
                  {apiKeyFeedback.variant === 'success' ? (
                    <CheckCircle2Icon aria-hidden="true" />
                  ) : (
                    <AlertCircleIcon aria-hidden="true" />
                  )}
                  <AlertDescription>{apiKeyFeedback.text}</AlertDescription>
                </Alert>
              )}

              {revealedApiKey && (
                <Alert variant="info">
                  <ShieldAlertIcon aria-hidden="true" />
                  <AlertTitle>新 API Key（仅展示一次）</AlertTitle>
                  <AlertDescription className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-2 py-1 font-mono text-foreground text-xs">
                      {revealedApiKey}
                    </code>
                    <Button
                      onClick={() => handleCopy(revealedApiKey, 'API Key')}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      <CopyIcon aria-hidden="true" />
                      复制
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              <Form
                className="flex flex-col gap-4 sm:flex-row sm:items-end"
                onSubmit={handleCreateApiKey}
              >
                <Field className="flex-1">
                  <FieldLabel htmlFor="api-key-name">密钥名称</FieldLabel>
                  <Input
                    id="api-key-name"
                    maxLength={64}
                    name="name"
                    onChange={(event) => setApiKeyName(event.target.value)}
                    placeholder="例如：手机 Symfonium"
                    required
                    type="text"
                    value={apiKeyName}
                  />
                </Field>
                <Button loading={createKeyPending} type="submit">
                  <PlusIcon aria-hidden="true" />
                  创建 API Key
                </Button>
              </Form>

              <Separator />

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>名称</TableHead>
                    <TableHead>前缀</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>最近使用</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {apiKeys.length === 0 ? (
                    <TableRow>
                      <TableCell
                        className="py-6 text-center text-muted-foreground"
                        colSpan={5}
                      >
                        暂未创建 API Key
                      </TableCell>
                    </TableRow>
                  ) : (
                    apiKeys.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell className="font-mono text-muted-foreground text-xs">
                          {item.keyPrefix}…
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.revokedAt ? 'error' : 'success'}>
                            {item.revokedAt ? '已吊销' : '有效'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {item.lastUsedAt
                            ? new Date(item.lastUsedAt).toLocaleString('zh-CN')
                            : '从未使用'}
                        </TableCell>
                        <TableCell>
                          {!item.revokedAt && (
                            <Button
                              onClick={() => setRevokeKeyTarget(item)}
                              size="xs"
                              type="button"
                              variant="destructive-outline"
                            >
                              <Trash2Icon aria-hidden="true" />
                              吊销
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardPanel>
          </Card>
        </TabsPanel>
      </Tabs>

      <AlertDialog
        onOpenChange={(open) => {
          if (!open) setRevokeKeyTarget(null)
        }}
        open={revokeKeyTarget !== null}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>吊销 API Key「{revokeKeyTarget?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              吊销后使用该密钥的 OpenSubsonic 客户端将立即无法连接。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" />}>
              取消
            </AlertDialogClose>
            <Button
              loading={revokeKeyPending}
              onClick={handleConfirmRevokeKey}
              type="button"
              variant="destructive"
            >
              确认吊销
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  )
}
