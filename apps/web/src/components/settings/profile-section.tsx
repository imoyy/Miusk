import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import { AlertCircleIcon } from 'lucide-react'
import type { FormEvent } from 'react'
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
import { Input } from '@/components/ui/input'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import { updateProfileFn } from '@/server/auth.functions'

interface ProfileSectionProps {
  user: UserProfileResponse
}

export function ProfileSection({ user }: ProfileSectionProps) {
  const router = useRouter()
  const doUpdateProfile = useServerFn(updateProfileFn)

  const [displayName, setDisplayName] = useState(user.displayName)
  const [email, setEmail] = useState(user.email ?? '')
  const [pending, setPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    setPending(true)
    try {
      const result = await doUpdateProfile({
        data: { displayName: displayName.trim(), email: email.trim() },
      })
      if (!result.ok) {
        setErrorMessage(formatAuthError(result.error))
        return
      }
      toastManager.add({
        title: '个人资料已更新',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setErrorMessage(formatClientError(error, '更新个人资料失败，请稍后重试'))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <Frame>
        <FrameHeader>
          <FrameTitle>个人资料</FrameTitle>
          <FrameDescription>更新显示名称与联系邮箱。</FrameDescription>
        </FrameHeader>
        <Form className="contents" onSubmit={handleSubmit}>
          <FramePanel className="flex flex-col gap-5">
            {errorMessage && (
              <Alert variant="error">
                <AlertCircleIcon aria-hidden="true" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="font-medium text-sm">用户名</span>
              <div className="font-mono text-muted-foreground text-sm">
                {user.username}
              </div>
            </div>

            <Field className="max-w-md">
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

            <Field className="max-w-md">
              <FieldLabel htmlFor="profile-email">联系邮箱</FieldLabel>
              <Input
                id="profile-email"
                maxLength={255}
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                type="email"
                value={email}
              />
              <FieldDescription>留空并保存即可清除邮箱绑定。</FieldDescription>
            </Field>
          </FramePanel>
          <FrameFooter className="flex justify-end py-3">
            <Button loading={pending} size="sm" type="submit">
              保存更改
            </Button>
          </FrameFooter>
        </Form>
      </Frame>
    </div>
  )
}
