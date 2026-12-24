import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import { AlertCircleIcon } from 'lucide-react'
import type { FormEvent } from 'react'
import { PasswordInput } from '@/components/layout/password-input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from '@/components/ui/frame'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import { changePasswordFn } from '@/server/auth.functions'

export function PasswordSection() {
  const router = useRouter()
  const doChangePassword = useServerFn(changePasswordFn)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('两次输入的新密码不一致。')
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
    <div className="max-w-2xl">
      <Frame>
        <FrameHeader>
          <FrameTitle>修改登录密码</FrameTitle>
          <FrameDescription>
            修改后，其他设备将需要重新登录。您的 Subsonic 客户端密码不受影响。
          </FrameDescription>
        </FrameHeader>
        <Form className="contents" onSubmit={handleSubmit}>
          <FramePanel className="flex flex-col gap-5">
            {errorMessage && (
              <Alert variant="error">
                <AlertCircleIcon aria-hidden="true" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            <Field className="max-w-md">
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

            <Field className="max-w-md">
              <FieldLabel htmlFor="new-password">新密码</FieldLabel>
              <PasswordInput
                autoComplete="new-password"
                id="new-password"
                maxLength={72}
                minLength={8}
                name="newPassword"
                onChange={(event) => setNewPassword(event.target.value)}
                required
                value={newPassword}
              />
              <FieldDescription>长度 8–72 位字符。</FieldDescription>
            </Field>

            <Field className="max-w-md">
              <FieldLabel htmlFor="confirm-new-password">确认新密码</FieldLabel>
              <PasswordInput
                autoComplete="new-password"
                id="confirm-new-password"
                maxLength={72}
                minLength={8}
                name="confirmNewPassword"
                onChange={(event) => setConfirmNewPassword(event.target.value)}
                required
                value={confirmNewPassword}
              />
            </Field>
          </FramePanel>
          <FrameFooter className="flex justify-end py-3">
            <Button loading={pending} size="sm" type="submit">
              更新密码
            </Button>
          </FrameFooter>
        </Form>
      </Frame>
    </div>
  )
}
