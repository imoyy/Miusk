import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import LockIcon from '~icons/material-symbols/lock-outline-rounded'
import type { FormEvent } from 'react'
import { PageSection } from '@/components/layout/page-section'
import { PasswordInput } from '@/components/layout/password-input'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import {
  SegmentedList,
  SegmentedListActionItem,
} from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import { changePasswordFn } from '@/server/auth.functions'

export function PasswordSection() {
  const router = useRouter()
  const doChangePassword = useServerFn(changePasswordFn)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const openDialog = () => {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
    setConfirmError(null)
    setErrorMessage(null)
    setDialogOpen(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    setConfirmError(null)
    if (newPassword !== confirmNewPassword) {
      setConfirmError('两次输入的新密码不一致')
      return
    }
    setPending(true)
    try {
      const result = await doChangePassword({
        data: { currentPassword, newPassword },
      })
      if (!result.ok) {
        setErrorMessage(formatAuthError(result.error))
        return
      }
      setDialogOpen(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      toastManager.add({
        title: '密码已更新',
        description: '其他设备已退出登录，当前设备保持在线。',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setErrorMessage(formatClientError(error, '修改密码失败，请稍后重试'))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <PageSection title="安全">
        <SegmentedList>
          <SegmentedListActionItem
            description="修改后其他设备需重新登录，Subsonic 客户端密码不受影响"
            icon={<LockIcon />}
            onClick={openDialog}
            title="登录密码"
            trailing={<ChevronRightIcon aria-hidden="true" className="size-4" />}
          />
        </SegmentedList>
      </PageSection>

      <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>修改登录密码</DialogTitle>
            <DialogDescription>
              修改后其他设备将需要重新登录，Subsonic 客户端密码不受影响。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleSubmit}>
            <DialogPanel className="flex flex-col gap-4">
              {errorMessage && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="current-password">当前密码</FieldLabel>
                <PasswordInput
                  autoComplete="current-password"
                  id="current-password"
                  name="currentPassword"
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                  value={currentPassword}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="new-password">新密码</FieldLabel>
                <PasswordInput
                  autoComplete="new-password"
                  id="new-password"
                  maxLength={72}
                  minLength={8}
                  name="newPassword"
                  onChange={(event) => {
                    setNewPassword(event.target.value)
                    if (confirmError) setConfirmError(null)
                  }}
                  required
                  value={newPassword}
                />
                <FieldDescription>8–72 位字符。</FieldDescription>
              </Field>

              <Field invalid={Boolean(confirmError)}>
                <FieldLabel htmlFor="confirm-new-password">
                  确认新密码
                </FieldLabel>
                <PasswordInput
                  aria-invalid={confirmError ? 'true' : undefined}
                  autoComplete="new-password"
                  id="confirm-new-password"
                  maxLength={72}
                  minLength={8}
                  name="confirmNewPassword"
                  onChange={(event) => {
                    setConfirmNewPassword(event.target.value)
                    if (confirmError) setConfirmError(null)
                  }}
                  required
                  value={confirmNewPassword}
                />
                {confirmError && (
                  <FieldError match={true}>{confirmError}</FieldError>
                )}
              </Field>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button loading={pending} type="submit">
                更新密码
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>
    </>
  )
}
