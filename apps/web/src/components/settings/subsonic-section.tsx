import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type {
  ApiKeyInfoResponse,
  SubsonicCredentialStatusResponse,
} from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import KeyRoundIcon from '~icons/material-symbols/key-outline-rounded'
import PlusIcon from '~icons/material-symbols/add-rounded'
import ShieldAlertIcon from '~icons/material-symbols/gpp-maybe-outline-rounded'
import Trash2Icon from '~icons/material-symbols/delete-outline-rounded'
import type { FormEvent } from 'react'
import { CopyButton } from '@/components/layout/copy-button'
import { PageSection } from '@/components/layout/page-section'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  SegmentedList,
  SegmentedListActionItem,
} from '@/components/ui/segmented-list'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowControls,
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

interface SecretRevealDialogContentProps {
  title: string
  description: string
  label: string
  value: string
  copyLabel: string
  copyToastMessage: string
}

function SecretRevealDialogContent({
  title,
  description,
  label,
  value,
  copyLabel,
  copyToastMessage,
}: SecretRevealDialogContentProps) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5 rounded-[20px] bg-background px-4 py-3.5">
          <span className="text-muted-foreground text-xs">{label}</span>
          <code className="block select-all break-all font-mono font-medium text-foreground text-sm leading-relaxed tracking-wide">
            {value}
          </code>
        </div>
        <Alert variant="warning">
          <ShieldAlertIcon aria-hidden="true" />
          <AlertDescription>
            仅显示一次，关闭后无法再次查看。
          </AlertDescription>
        </Alert>
      </DialogPanel>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>
          完成
        </DialogClose>
        <CopyButton
          key={value}
          label={copyLabel}
          size="default"
          toastMessage={copyToastMessage}
          value={value}
          variant="default"
        />
      </DialogFooter>
    </>
  )
}

interface SubsonicSectionProps {
  subsonicStatus: SubsonicCredentialStatusResponse
  apiKeys: ApiKeyInfoResponse[]
  loadedAt: number
}

export function SubsonicSection({
  subsonicStatus,
  apiKeys,
  loadedAt,
}: SubsonicSectionProps) {
  const router = useRouter()
  const doSetSubsonicPassword = useServerFn(setSubsonicPasswordFn)
  const doClearSubsonicPassword = useServerFn(clearSubsonicPasswordFn)
  const doCreateApiKey = useServerFn(createApiKeyFn)
  const doRevokeApiKey = useServerFn(revokeApiKeyFn)

  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false)
  const [customSubsonicPassword, setCustomSubsonicPassword] = useState('')
  const [customPasswordError, setCustomPasswordError] = useState<string | null>(
    null,
  )
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [revealedSubsonicPassword, setRevealedSubsonicPassword] = useState<
    string | null
  >(null)
  const [subsonicPending, setSubsonicPending] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)

  const [createKeyDialogOpen, setCreateKeyDialogOpen] = useState(false)
  const [apiKeyName, setApiKeyName] = useState('')
  const [createKeyError, setCreateKeyError] = useState<string | null>(null)
  const [revealedApiKey, setRevealedApiKey] = useState<string | null>(null)
  const [createKeyPending, setCreateKeyPending] = useState(false)

  const [revokeKeyTarget, setRevokeKeyTarget] =
    useState<ApiKeyInfoResponse | null>(null)
  const [revokeDialogOpen, setRevokeDialogOpen] = useState(false)
  const [revokeKeyPending, setRevokeKeyPending] = useState(false)

  const openPasswordDialog = () => {
    setCustomSubsonicPassword('')
    setCustomPasswordError(null)
    setPasswordError(null)
    setRevealedSubsonicPassword(null)
    setPasswordDialogOpen(true)
  }

  const openRevokeDialog = (item: ApiKeyInfoResponse) => {
    setRevokeKeyTarget(item)
    setRevokeDialogOpen(true)
  }

  const openCreateKeyDialog = () => {
    setApiKeyName('')
    setCreateKeyError(null)
    setRevealedApiKey(null)
    setCreateKeyDialogOpen(true)
  }

  const handleSetSubsonicPassword = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault()
    setPasswordError(null)
    setCustomPasswordError(null)
    const trimmed = customSubsonicPassword.trim()
    if (trimmed.length > 0 && (trimmed.length < 8 || trimmed.length > 64)) {
      setCustomPasswordError('应用密码需为 8–64 位字符')
      return
    }
    setRevealedSubsonicPassword(null)
    setSubsonicPending(true)
    try {
      const result = await doSetSubsonicPassword({
        data: { password: trimmed || undefined },
      })
      if (!result.ok) {
        setPasswordError(formatAuthError(result.error))
        return
      }
      setRevealedSubsonicPassword(result.data.subsonicPassword)
      setCustomSubsonicPassword('')
      toastManager.add({
        title: '应用密码已更新',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setPasswordError(
        formatClientError(error, '设置应用密码失败，请稍后重试'),
      )
    } finally {
      setSubsonicPending(false)
    }
  }

  const handleClearSubsonicPassword = async () => {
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
        title: '已清除应用密码',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '清除失败',
        description: formatClientError(error, '清除应用密码失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setSubsonicPending(false)
    }
  }

  const handleCreateApiKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setCreateKeyError(null)
    setRevealedApiKey(null)
    setCreateKeyPending(true)
    try {
      const result = await doCreateApiKey({ data: { name: apiKeyName } })
      if (!result.ok) {
        setCreateKeyError(formatAuthError(result.error))
        return
      }
      setRevealedApiKey(result.data.rawKey)
      setApiKeyName('')
      toastManager.add({
        title: 'API Key 已创建',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setCreateKeyError(
        formatClientError(error, '创建 API Key 失败，请稍后重试'),
      )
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
      setRevokeDialogOpen(false)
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
    <div className="flex flex-col gap-10">
      {/* Subsonic 应用密码 */}
      <PageSection
        description="用于 Symfonium、Feishin、音流等音乐客户端，与登录密码相互独立。"
        title="Subsonic 应用密码"
      >
        <SegmentedList>
          <SegmentedListActionItem
            description={
              subsonicStatus.hasSubsonicPassword
                ? '已配置，点击重新生成或自定义'
                : '未配置，点击生成或设置'
            }
            icon={<KeyRoundIcon />}
            onClick={openPasswordDialog}
            title="应用密码"
            trailing={
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs">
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
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-4" />
              </span>
            }
          />

          {subsonicStatus.hasSubsonicPassword && (
            <SegmentedListActionItem
              description="清除后使用该密码的音乐客户端将无法登录"
              icon={<Trash2Icon className="text-destructive-foreground" />}
              onClick={() => setConfirmClearOpen(true)}
              title={
                <span className="text-destructive-foreground">
                  清除应用密码
                </span>
              }
            />
          )}
        </SegmentedList>
      </PageSection>

      {/* API Key */}
      <PageSection
        description="用于支持 API Key 登录的音乐客户端，仅限访问曲库与播放。"
        title="API Key"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground text-xs tabular-nums">
              {apiKeys.length > 0 ? `共 ${apiKeys.length} 个密钥` : ''}
            </span>
            <Button onClick={openCreateKeyDialog} size="sm" type="button">
              <PlusIcon aria-hidden="true" />
              创建 API Key
            </Button>
          </div>

          {apiKeys.length === 0 ? (
            <div className="rounded-[20px] bg-card">
              <Empty className="py-10 md:py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <KeyRoundIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">
                    尚未创建 API Key
                  </EmptyTitle>
                  <EmptyDescription>
                    创建一个密钥即可连接支持 API Key 的音乐客户端。
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <Table variant="segmented">
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead className="hidden lg:table-cell">前缀</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="hidden xl:table-cell">
                    最近使用
                  </TableHead>
                  <TableHead className="text-end">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apiKeys.map((item) => {
                  const isExpired =
                    !item.revokedAt &&
                    item.expiresAt != null &&
                    item.expiresAt <= loadedAt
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
                      <TableCell className="font-medium">
                        <span
                          className="block max-w-32 truncate leading-normal lg:max-w-40 xl:max-w-60"
                          title={item.name}
                        >
                          {item.name}
                        </span>
                      </TableCell>
                      <TableCell className="hidden font-mono text-muted-foreground text-xs lg:table-cell">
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
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground text-xs tabular-nums xl:table-cell">
                        {formatDateTime(item.lastUsedAt, '从未使用')}
                      </TableCell>
                      <TableCell className="text-end">
                        <TableRowControls>
                          {!isInactive && (
                            <Button
                              onClick={() => openRevokeDialog(item)}
                              size="xs"
                              type="button"
                              variant="destructive-outline"
                            >
                              <Trash2Icon aria-hidden="true" />
                              吊销
                            </Button>
                          )}
                        </TableRowControls>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </PageSection>

      {/* 设置 Subsonic 应用密码弹窗 */}
      <Dialog
        disablePointerDismissal={Boolean(revealedSubsonicPassword)}
        onOpenChange={setPasswordDialogOpen}
        onOpenChangeComplete={(open) => {
          if (!open) setRevealedSubsonicPassword(null)
        }}
        open={passwordDialogOpen}
      >
        <DialogPopup>
          {revealedSubsonicPassword ? (
            <SecretRevealDialogContent
              copyLabel="复制密码"
              copyToastMessage="应用密码已复制到剪贴板"
              description="请立即复制并保存到音乐客户端。"
              label="应用密码"
              title="应用密码已更新"
              value={revealedSubsonicPassword}
            />
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>设置 Subsonic 应用密码</DialogTitle>
                <DialogDescription>
                  设置后原应用密码将失效，新密码仅显示一次。
                </DialogDescription>
              </DialogHeader>
              <Form className="contents" onSubmit={handleSetSubsonicPassword}>
                <DialogPanel className="flex flex-col gap-4">
                  {passwordError && (
                    <Alert variant="error">
                      <AlertCircleIcon aria-hidden="true" />
                      <AlertDescription>{passwordError}</AlertDescription>
                    </Alert>
                  )}
                  <Field invalid={Boolean(customPasswordError)}>
                    <FieldLabel htmlFor="subsonic-password">
                      自定义应用密码（选填）
                    </FieldLabel>
                    <Input
                      aria-invalid={customPasswordError ? 'true' : undefined}
                      autoComplete="off"
                      id="subsonic-password"
                      maxLength={64}
                      name="subsonicPassword"
                      onChange={(event) => {
                        setCustomSubsonicPassword(event.target.value)
                        if (customPasswordError) setCustomPasswordError(null)
                      }}
                      placeholder="留空则自动生成随机强密码"
                      type="text"
                      value={customSubsonicPassword}
                    />
                    {customPasswordError ? (
                      <FieldError match={true}>{customPasswordError}</FieldError>
                    ) : (
                      <FieldDescription>8–64 位字符。</FieldDescription>
                    )}
                  </Field>
                </DialogPanel>
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="ghost" />}>
                    取消
                  </DialogClose>
                  <Button loading={subsonicPending} type="submit">
                    {customSubsonicPassword.trim() ? '保存密码' : '生成随机密码'}
                  </Button>
                </DialogFooter>
              </Form>
            </>
          )}
        </DialogPopup>
      </Dialog>

      {/* 创建 API Key 弹窗 */}
      <Dialog
        disablePointerDismissal={Boolean(revealedApiKey)}
        onOpenChange={setCreateKeyDialogOpen}
        onOpenChangeComplete={(open) => {
          if (!open) setRevealedApiKey(null)
        }}
        open={createKeyDialogOpen}
      >
        <DialogPopup>
          {revealedApiKey ? (
            <SecretRevealDialogContent
              copyLabel="复制密钥"
              copyToastMessage="API Key 已复制到剪贴板"
              description="请立即复制并妥善保存。"
              label="API Key"
              title="API Key 已创建"
              value={revealedApiKey}
            />
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>创建 API Key</DialogTitle>
                <DialogDescription>
                  密钥明文创建后仅显示一次。
                </DialogDescription>
              </DialogHeader>
              <Form className="contents" onSubmit={handleCreateApiKey}>
                <DialogPanel className="flex flex-col gap-4">
                  {createKeyError && (
                    <Alert variant="error">
                      <AlertCircleIcon aria-hidden="true" />
                      <AlertDescription>{createKeyError}</AlertDescription>
                    </Alert>
                  )}
                  <Field>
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
                </DialogPanel>
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="ghost" />}>
                    取消
                  </DialogClose>
                  <Button loading={createKeyPending} type="submit">
                    创建
                  </Button>
                </DialogFooter>
              </Form>
            </>
          )}
        </DialogPopup>
      </Dialog>

      {/* 清除应用密码确认 */}
      <AlertDialog onOpenChange={setConfirmClearOpen} open={confirmClearOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>清除 Subsonic 应用密码？</AlertDialogTitle>
            <AlertDialogDescription>
              清除后使用该应用密码连接的音乐客户端将无法继续登录，直到重新生成或设置新密码。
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
        onOpenChange={setRevokeDialogOpen}
        open={revokeDialogOpen}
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
