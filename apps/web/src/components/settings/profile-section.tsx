import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import AtSignIcon from '~icons/material-symbols/alternate-email-rounded'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import MailIcon from '~icons/material-symbols/mail-outline-rounded'
import UserIcon from '~icons/material-symbols/person-outline-rounded'
import type { FormEvent } from 'react'
import { AvatarSetting } from './avatar-setting'
import { PageSection } from '@/components/layout/page-section'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  SegmentedList,
  SegmentedListActionItem,
  SegmentedListItem,
} from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import { updateProfileFn } from '@/server/auth.functions'

interface ProfileSectionProps {
  user: UserProfileResponse
}

export function ProfileSection({ user }: ProfileSectionProps) {
  const router = useRouter()
  const doUpdateProfile = useServerFn(updateProfileFn)

  const [nameDialogOpen, setNameDialogOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState(user.displayName)
  const [namePending, setNamePending] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)

  const [emailDialogOpen, setEmailDialogOpen] = useState(false)
  const [emailDraft, setEmailDraft] = useState(user.email ?? '')
  const [emailPending, setEmailPending] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)

  const openNameDialog = () => {
    setNameDraft(user.displayName)
    setNameError(null)
    setNameDialogOpen(true)
  }

  const openEmailDialog = () => {
    setEmailDraft(user.email ?? '')
    setEmailError(null)
    setEmailDialogOpen(true)
  }

  const isNameDirty =
    nameDraft.trim().length > 0 && nameDraft.trim() !== user.displayName
  const isEmailDirty = emailDraft.trim() !== (user.email ?? '')

  const handleSaveName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isNameDirty) return
    setNameError(null)
    setNamePending(true)
    try {
      const result = await doUpdateProfile({
        data: { displayName: nameDraft.trim() },
      })
      if (!result.ok) {
        setNameError(formatAuthError(result.error))
        return
      }
      setNameDialogOpen(false)
      toastManager.add({ title: '显示名称已更新', type: 'success' })
      await router.invalidate()
    } catch (error) {
      setNameError(formatClientError(error, '更新显示名称失败，请稍后重试'))
    } finally {
      setNamePending(false)
    }
  }

  const handleSaveEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isEmailDirty) return
    setEmailError(null)
    setEmailPending(true)
    try {
      const result = await doUpdateProfile({
        data: { email: emailDraft.trim() },
      })
      if (!result.ok) {
        setEmailError(formatAuthError(result.error))
        return
      }
      setEmailDialogOpen(false)
      toastManager.add({ title: '邮箱已更新', type: 'success' })
      await router.invalidate()
    } catch (error) {
      setEmailError(formatClientError(error, '更新邮箱失败，请稍后重试'))
    } finally {
      setEmailPending(false)
    }
  }

  return (
    <>
      <PageSection title="个人资料">
        <SegmentedList>
          <AvatarSetting user={user} />
          <SegmentedListItem
            description={<span className="font-mono">{user.username}</span>}
            icon={<AtSignIcon />}
            title="用户名"
          />
          <SegmentedListActionItem
            description={user.displayName}
            icon={<UserIcon />}
            onClick={openNameDialog}
            title="显示名称"
            trailing={<ChevronRightIcon aria-hidden="true" className="size-4" />}
          />
          <SegmentedListActionItem
            description={user.email ?? '未绑定'}
            icon={<MailIcon />}
            onClick={openEmailDialog}
            title="邮箱"
            trailing={<ChevronRightIcon aria-hidden="true" className="size-4" />}
          />
        </SegmentedList>
      </PageSection>

      <Dialog onOpenChange={setNameDialogOpen} open={nameDialogOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>修改显示名称</DialogTitle>
          </DialogHeader>
          <Form className="contents" onSubmit={handleSaveName}>
            <DialogPanel className="flex flex-col gap-4">
              {nameError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{nameError}</AlertDescription>
                </Alert>
              )}
              <Field>
                <FieldLabel htmlFor="profile-display-name">显示名称</FieldLabel>
                <Input
                  id="profile-display-name"
                  maxLength={64}
                  name="displayName"
                  onChange={(event) => setNameDraft(event.target.value)}
                  required
                  type="text"
                  value={nameDraft}
                />
              </Field>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button disabled={!isNameDirty} loading={namePending} type="submit">
                保存
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>

      <Dialog onOpenChange={setEmailDialogOpen} open={emailDialogOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>修改邮箱</DialogTitle>
          </DialogHeader>
          <Form className="contents" onSubmit={handleSaveEmail}>
            <DialogPanel className="flex flex-col gap-4">
              {emailError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{emailError}</AlertDescription>
                </Alert>
              )}
              <Field>
                <FieldLabel htmlFor="profile-email">邮箱</FieldLabel>
                <Input
                  id="profile-email"
                  maxLength={255}
                  name="email"
                  onChange={(event) => setEmailDraft(event.target.value)}
                  placeholder="name@example.com"
                  type="email"
                  value={emailDraft}
                />
                <FieldDescription>留空并保存可清除邮箱绑定。</FieldDescription>
              </Field>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button
                disabled={!isEmailDirty}
                loading={emailPending}
                type="submit"
              >
                保存
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>
    </>
  )
}
