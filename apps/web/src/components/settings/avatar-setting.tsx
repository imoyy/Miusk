import { useRef, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import { UserAvatar } from '@/components/layout/user-avatar'
import { Button } from '@/components/ui/button'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedListActionItem } from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import { updateProfileFn } from '@/server/auth.functions'
import { catImage, randomCat } from './cat-avatar'
import type { CatAvatar } from './cat-avatar'
import { CatAvatarPicker } from './cat-avatar-picker'

async function prepareAvatar(file: File | string) {
  const url = typeof file === 'string' ? file : URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    const side = Math.min(width, height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context || !side) throw new Error()
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 256, 256)
    context.drawImage(
      image,
      (width - side) / 2,
      (height - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    )
    return canvas.toDataURL('image/jpeg', 0.9)
  } finally {
    if (typeof file !== 'string') URL.revokeObjectURL(url)
  }
}

export function AvatarSetting({ user }: { user: UserProfileResponse }) {
  const router = useRouter()
  const update = useServerFn(updateProfileFn)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<'profile' | 'cat'>('profile')
  const [cat, setCat] = useState<CatAvatar>(randomCat)
  const [preview, setPreview] = useState<string>()
  const [processing, setProcessing] = useState(false)
  const [saving, setSaving] = useState(false)
  const isCat = source === 'cat'
  const busy = processing || saving
  const dirty = isCat || preview !== undefined
  const hasUpload = preview === undefined ? user.hasAvatar : Boolean(preview)

  function showError(title: string) {
    toastManager.add({ title, type: 'error' })
  }

  async function selectFile(file: File) {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      showError('请选择不超过 10 MB 的 JPG、PNG 或 WebP 图片。')
      return
    }
    setProcessing(true)
    try {
      setPreview(await prepareAvatar(file))
    } catch {
      showError('无法读取这张图片，请换一张。')
    } finally {
      setProcessing(false)
    }
  }

  async function save() {
    if (!dirty || busy) return
    setSaving(true)
    try {
      const picture = isCat ? await prepareAvatar(catImage(cat)) : preview
      const result = await update({
        data: {
          avatarBase64: picture?.replace('data:image/jpeg;base64,', ''),
        },
      })
      if (!result.ok) {
        showError(formatAuthError(result.error))
        return
      }
      await router.invalidate()
      setOpen(false)
      toastManager.add({ title: '头像已更新', type: 'success' })
    } catch (cause) {
      showError(formatClientError(cause, '保存失败，请稍后重试'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <SegmentedListActionItem
        icon={
          <UserAvatar user={user} className="[--avatar-size:--spacing(8)]" />
        }
        title="头像"
        onClick={() => {
          setSource('profile')
          setCat(randomCat())
          setPreview(undefined)
          setOpen(true)
        }}
        trailing={<ChevronRightIcon aria-hidden="true" className="size-4" />}
      />
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next)
        }}
      >
        <DialogPopup className="max-w-md">
          <DialogHeader>
            <DialogTitle>修改头像</DialogTitle>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-4 [@media(max-height:660px)]:gap-2">
            <ConnectedButtonGroup<'profile' | 'cat'>
              aria-label="头像来源"
              className="w-full"
              value={source}
              disabled={busy}
              onValueChange={setSource}
            >
              <ConnectedButtonGroupItem value="profile">
                我的头像
              </ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="cat">
                猫咪头像
              </ConnectedButtonGroupItem>
            </ConnectedButtonGroup>
            {/* 两个面板共用同一个网格单元，较高的一侧决定弹窗高度。 */}
            <div className="grid">
              <div
                className="col-start-1 row-start-1 flex min-w-0 flex-col gap-3 aria-hidden:invisible [@media(max-height:660px)]:gap-2"
                aria-hidden={isCat}
                inert={isCat}
              >
                <UserAvatar
                  user={user}
                  className="mx-auto [--avatar-size:--spacing(32)] [@media(max-height:660px)]:[--avatar-size:--spacing(20)]"
                  preview={preview}
                />
                <input
                  ref={input}
                  type="file"
                  hidden
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void selectFile(file)
                  }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    loading={processing}
                    onClick={() => input.current?.click()}
                  >
                    {hasUpload ? '更换图片' : '上传图片'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy || (!hasUpload && preview === undefined)}
                    onClick={() =>
                      setPreview(preview === undefined ? '' : undefined)
                    }
                  >
                    {preview === undefined ? '移除头像' : '撤销更改'}
                  </Button>
                </div>
                <p className="text-center text-muted-foreground text-xs">
                  JPG、PNG 或 WebP，最大 10 MB
                </p>
              </div>
              <div
                className="col-start-1 row-start-1 min-w-0 aria-hidden:invisible"
                aria-hidden={!isCat}
                inert={!isCat}
              >
                <CatAvatarPicker cat={cat} onChange={setCat} disabled={busy} />
              </div>
            </div>
          </DialogPanel>
          <DialogFooter className="max-sm:flex-row max-sm:*:flex-1">
            <DialogClose disabled={busy} render={<Button variant="ghost" />}>
              取消
            </DialogClose>
            <Button disabled={!dirty || busy} loading={saving} onClick={save}>
              保存
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </>
  )
}
