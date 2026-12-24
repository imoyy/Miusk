import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type {
  ApiKeyInfoResponse,
  SubsonicCredentialStatusResponse,
} from '@miusk/shared'
import { KeyRoundIcon, PlusIcon, ShieldAlertIcon, Trash2Icon } from 'lucide-react'
import type { FormEvent } from 'react'
import { CopyButton } from '@/components/layout/copy-button'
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
import { Button } from '@/components/ui/button'
import {
  CardFrame,
  CardFrameDescription,
  CardFrameHeader,
  CardFrameTitle,
} from '@/components/ui/card'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from '@/components/ui/frame'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toastManager } from '@/components/ui/toast'
import { formatClientError, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  clearSubsonicPasswordFn,
  createApiKeyFn,
  revokeApiKeyFn,
  setSubsonicPasswordFn,
} from '@/server/auth.functions'

interface SubsonicSectionProps {
  subsonicStatus: SubsonicCredentialStatusResponse
  apiKeys: ApiKeyInfoResponse[]
}

export function SubsonicSection({
  subsonicStatus,
  apiKeys,
}: SubsonicSectionProps) {
  const router = useRouter()
  const doSetSubsonicPassword = useServerFn(setSubsonicPasswordFn)
  const doClearSubsonicPassword = useServerFn(clearSubsonicPasswordFn)
  const doCreateApiKey = useServerFn(createApiKeyFn)
  const doRevokeApiKey = useServerFn(revokeApiKeyFn)

  const [customSubsonicPassword, setCustomSubsonicPassword] = useState('')
  const [revealedSubsonicPassword, setRevealedSubsonicPassword] = useState<string | null>(null)
  const [subsonicPending, setSubsonicPending] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)

  const [apiKeyName, setApiKeyName] = useState('')
  const [revealedApiKey, setRevealedApiKey] = useState<string | null>(null)
  const [createKeyPending, setCreateKeyPending] = useState(false)
  const [revokeKeyTarget, setRevokeKeyTarget] = useState<ApiKeyInfoResponse | null>(null)
  const [revokeKeyPending, setRevokeKeyPending] = useState(false)

  const handleSetSubsonicPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRevealedSubsonicPassword(null)
    setSubsonicPending(true)
    try {
      const result = await doSetSubsonicPassword({
        data: { password: customSubsonicPassword.trim() || undefined },
      })
      if (!result.ok) {
        toastManager.add({
          title: '设置失败',
          description: formatAuthError(result.error),
          type: 'error',
        })
        return
      }
      setRevealedSubsonicPassword(result.data.subsonicPassword)
      setCustomSubsonicPassword('')
      toastManager.add({
        title: 'Subsonic 应用密码已更新',
        description: '请立即复制并保存到音乐客户端。',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '设置失败',
        description: formatClientError(error, '设置 Subsonic 应用密码失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setSubsonicPending(false)
    }
  }

  const handleClearSubsonicPassword = async () => {
    setRevealedSubsonicPassword(null)
    setSubsonicPending(true)
    try {
      const result = await doClearSubsonicPassword()
      if (!result.ok) {
        toastManager.add({
          title: '清除失败',
          description: formatAuthError(result.error),
          type: 'error',
        })
        return
      }
      setConfirmClearOpen(false)
      toastManager.add({
        title: '已清除 Subsonic 应用密码',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '清除失败',
        description: formatClientError(error, '清除 Subsonic 应用密码失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setSubsonicPending(false)
    }
  }

  const handleCreateApiKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRevealedApiKey(null)
    setCreateKeyPending(true)
    try {
      const result = await doCreateApiKey({ data: { name: apiKeyName } })
      if (!result.ok) {
        toastManager.add({
          title: '创建失败',
          description: formatAuthError(result.error),
          type: 'error',
        })
        return
      }
      setRevealedApiKey(result.data.rawKey)
      setApiKeyName('')
      toastManager.add({
        title: 'API Key 已创建',
        description: '密钥明文仅展示一次，请妥善保存。',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '创建失败',
        description: formatClientError(error, '创建 API Key 失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setCreateKeyPending(false)
    }
  }

  const handleConfirmRevokeKey = async () => {
    if (!revokeKeyTarget) return
    setRevokeKeyPending(true)
    try {
      const result = await doRevokeApiKey({ data: { id: revokeKeyTarget.id } })
      if (!result.ok) {
        toastManager.add({
          title: '吊销失败',
          description: formatAuthError(result.error),
          type: 'error',
        })
        return
      }
      setRevokeKeyTarget(null)
      toastManager.add({
        title: 'API Key 已吊销',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '吊销失败',
        description: formatClientError(error, '吊销 API Key 失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setRevokeKeyPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Subsonic 应用密码 */}
      <div className="max-w-2xl">
        <Frame>
          <FrameHeader className="flex-row items-start justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <FrameTitle>Subsonic 应用密码</FrameTitle>
              <FrameDescription>
                用于 Symfonium、Feishin、音流等音乐客户端连接。与主登录密码相互独立，可随时重置。
              </FrameDescription>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs">
              <span
                aria-hidden="true"
                className={cn(
                  'size-1.5 rounded-full',
                  subsonicStatus.hasSubsonicPassword
                    ? 'bg-success'
                    : 'bg-muted-foreground/40',
                )}
              />
              <span
                className={
                  subsonicStatus.hasSubsonicPassword
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground'
                }
              >
                {subsonicStatus.hasSubsonicPassword ? '已配置' : '未配置'}
              </span>
            </div>
          </FrameHeader>
          <FramePanel className="flex flex-col gap-4">
            {revealedSubsonicPassword && (
              <Alert variant="info">
                <ShieldAlertIcon aria-hidden="true" />
                <AlertTitle>请立即保存您的应用密码</AlertTitle>
                <AlertDescription className="mt-1 flex flex-wrap items-center gap-2">
                  <code className="rounded-md border bg-background px-2.5 py-1 font-mono text-foreground text-xs">
                    {revealedSubsonicPassword}
                  </code>
                  <CopyButton
                    toastMessage="应用密码已复制到剪贴板"
                    value={revealedSubsonicPassword}
                  />
                </AlertDescription>
              </Alert>
            )}

            <Form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={handleSetSubsonicPassword}
            >
              <Field className="max-w-sm flex-1">
                <FieldLabel htmlFor="subsonic-password">
                  自定义应用密码（选填）
                </FieldLabel>
                <Input
                  autoComplete="off"
                  id="subsonic-password"
                  maxLength={64}
                  minLength={8}
                  name="subsonicPassword"
                  onChange={(event) =>
                    setCustomSubsonicPassword(event.target.value)
                  }
                  placeholder="留空即自动生成随机强密码"
                  type="text"
                  value={customSubsonicPassword}
                />
              </Field>
              <div className="flex items-center gap-2">
                <Button loading={subsonicPending} size="sm" type="submit">
                  {customSubsonicPassword.trim() ? '保存密码' : '生成随机密码'}
                </Button>
                {subsonicStatus.hasSubsonicPassword && (
                  <Button
                    disabled={subsonicPending}
                    onClick={() => setConfirmClearOpen(true)}
                    size="sm"
                    type="button"
                    variant="destructive-outline"
                  >
                    清除
                  </Button>
                )}
              </div>
            </Form>
          </FramePanel>
        </Frame>
      </div>

      {/* API Key */}
      <CardFrame>
        <CardFrameHeader>
          <CardFrameTitle>OpenSubsonic API Key</CardFrameTitle>
          <CardFrameDescription>
            用于支持 API Key 登录的音乐客户端。仅限访问曲库与播放接口。
          </CardFrameDescription>
        </CardFrameHeader>

        <div className="flex flex-col gap-4 border-t bg-card px-6 py-4">
          {revealedApiKey && (
            <Alert variant="info">
              <ShieldAlertIcon aria-hidden="true" />
              <AlertTitle>新 API Key（仅展示一次，关闭后无法再次查看）</AlertTitle>
              <AlertDescription className="mt-1 flex flex-wrap items-center gap-2">
                <code className="rounded-md border bg-background px-2.5 py-1 font-mono text-foreground text-xs break-all">
                  {revealedApiKey}
                </code>
                <CopyButton
                  toastMessage="API Key 已复制到剪贴板"
                  value={revealedApiKey}
                />
              </AlertDescription>
            </Alert>
          )}

          <Form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={handleCreateApiKey}
          >
            <Field className="max-w-sm flex-1">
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
            <Button loading={createKeyPending} size="sm" type="submit">
              <PlusIcon aria-hidden="true" />
              创建 API Key
            </Button>
          </Form>
        </div>

        {apiKeys.length === 0 ? (
          <div className="border-t bg-card">
            <Empty className="py-12 md:py-14">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <KeyRoundIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">尚未创建 API Key</EmptyTitle>
                <EmptyDescription>
                  创建一个密钥即可连接支持 API Key 的音乐客户端。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        ) : (
          <Table variant="card">
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>前缀</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>最近使用</TableHead>
                <TableHead className="text-end">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apiKeys.map((item) => {
                const isExpired =
                  !item.revokedAt &&
                  item.expiresAt != null &&
                  item.expiresAt <= Date.now()
                const statusLabel = item.revokedAt
                  ? '已吊销'
                  : isExpired
                    ? '已过期'
                    : '有效'
                const dotClass = item.revokedAt
                  ? 'bg-destructive'
                  : isExpired
                    ? 'bg-muted-foreground/50'
                    : 'bg-success'
                const isInactive = Boolean(item.revokedAt) || isExpired
                return (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell className="font-mono text-muted-foreground text-xs">
                    {item.keyPrefix}…
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span
                        aria-hidden="true"
                        className={cn('size-1.5 rounded-full', dotClass)}
                      />
                      <span
                        className={
                          isInactive
                            ? 'text-muted-foreground'
                            : 'text-foreground'
                        }
                      >
                        {statusLabel}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                    {formatDateTime(item.lastUsedAt, '从未使用')}
                  </TableCell>
                  <TableCell className="text-end">
                    {!isInactive && (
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
                )
              })}
            </TableBody>
          </Table>
        )}
      </CardFrame>

      {/* 清除应用密码确认 */}
      <AlertDialog onOpenChange={setConfirmClearOpen} open={confirmClearOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>清除 Subsonic 应用密码？</AlertDialogTitle>
            <AlertDialogDescription>
              清除后，使用该应用密码连接的音乐客户端将无法继续登录，直到您重新生成或设置新密码。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" />}>
              取消
            </AlertDialogClose>
            <Button
              loading={subsonicPending}
              onClick={handleClearSubsonicPassword}
              type="button"
              variant="destructive"
            >
              确认清除
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>

      {/* 吊销 API Key 确认 */}
      <AlertDialog
        onOpenChange={(open) => {
          if (!open) setRevokeKeyTarget(null)
        }}
        open={revokeKeyTarget !== null}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>
              吊销 API Key「{revokeKeyTarget?.name}」？
            </AlertDialogTitle>
            <AlertDialogDescription>
              吊销后使用该密钥的音乐客户端将立即失去连接，此操作无法撤销。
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
