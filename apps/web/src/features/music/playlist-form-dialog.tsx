import { useEffect, useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type { PlaylistDetailResponse, PlaylistResponse } from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import type { FormEvent } from 'react'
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
import { Field, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { formatClientError } from '@/lib/format'
import {
  createPlaylistFn,
  updatePlaylistFn,
} from '@/server/collection.functions'

interface PlaylistFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 传入时为编辑模式，否则为新建模式。 */
  playlist?: PlaylistResponse | null
  onSaved: (detail: PlaylistDetailResponse) => void
}

export function PlaylistFormDialog({
  open,
  onOpenChange,
  playlist,
  onSaved,
}: PlaylistFormDialogProps) {
  const doCreate = useServerFn(createPlaylistFn)
  const doUpdate = useServerFn(updatePlaylistFn)
  const isEditing = Boolean(playlist)

  const [name, setName] = useState('')
  const [comment, setComment] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(playlist?.name ?? '')
    setComment(playlist?.comment ?? '')
    setIsPublic(playlist?.isPublic ?? false)
    setError(null)
  }, [open, playlist])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('请输入歌单名称')
      return
    }
    setError(null)
    setPending(true)
    try {
      const result = isEditing && playlist
        ? await doUpdate({
            data: {
              id: playlist.id,
              name: trimmedName,
              comment: comment.trim(),
              isPublic,
            },
          })
        : await doCreate({
            data: {
              name: trimmedName,
              comment: comment.trim() || undefined,
              isPublic,
            },
          })

      if (!result.ok) {
        setError(formatLibraryError(result.error))
        return
      }
      onOpenChange(false)
      onSaved(result.data)
    } catch (err) {
      setError(
        formatClientError(
          err,
          isEditing ? '更新歌单失败，请稍后重试' : '创建歌单失败，请稍后重试',
        ),
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{isEditing ? '编辑歌单' : '新建歌单'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? '修改歌单名称、简介或可见性。'
              : '创建一个新的歌单来整理常听曲目。'}
          </DialogDescription>
        </DialogHeader>
        <Form className="contents" onSubmit={handleSubmit}>
          <DialogPanel className="flex flex-col gap-4">
            {error && (
              <Alert variant="error">
                <AlertCircleIcon aria-hidden="true" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="playlist-form-name">名称</FieldLabel>
              <Input
                autoFocus
                id="playlist-form-name"
                maxLength={255}
                onChange={(event) => setName(event.target.value)}
                placeholder="例如：深夜爵士"
                required
                value={name}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="playlist-form-comment">简介（选填）</FieldLabel>
              <Textarea
                id="playlist-form-comment"
                maxLength={1000}
                onChange={(event) => setComment(event.target.value)}
                placeholder="写一句这个歌单的氛围或主题"
                rows={3}
                value={comment}
              />
            </Field>
            <div className="flex items-center justify-between gap-3 rounded-[16px] bg-background px-4 py-3">
              <div className="flex flex-col gap-0.5">
                <span className="font-medium text-sm">公开歌单</span>
                <span className="text-muted-foreground text-xs">
                  开启后其他成员也能查看并播放。
                </span>
              </div>
              <Switch
                aria-label="公开歌单"
                checked={isPublic}
                onCheckedChange={setIsPublic}
              />
            </div>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>
              取消
            </DialogClose>
            <Button loading={pending} type="submit">
              {isEditing ? '保存' : '创建'}
            </Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}
