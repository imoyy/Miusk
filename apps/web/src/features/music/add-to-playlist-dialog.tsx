import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import AddIcon from '~icons/material-symbols/add-rounded'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import type { FormEvent } from 'react'
import { PlaylistIcon } from '@/components/icons'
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
import {
  SegmentedList,
  SegmentedListActionItem,
} from '@/components/ui/segmented-list'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import {
  createPlaylistFn,
  listPlaylistsFn,
  updatePlaylistFn,
} from '@/server/collection.functions'
import { ArtworkImage } from './artwork'

interface AddToPlaylistDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  trackIds: string[]
  user: UserProfileResponse
  title?: string
}

export function AddToPlaylistDialog({
  open,
  onOpenChange,
  trackIds,
  user,
  title,
}: AddToPlaylistDialogProps) {
  const queryClient = useQueryClient()
  const fetchPlaylists = useServerFn(listPlaylistsFn)
  const doUpdatePlaylist = useServerFn(updatePlaylistFn)
  const doCreatePlaylist = useServerFn(createPlaylistFn)

  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPublic, setNewPublic] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['playlists'],
    queryFn: async () => {
      const result = await fetchPlaylists()
      if (!result.ok) {
        throw new Error(formatLibraryError(result.error))
      }
      return result.data
    },
    enabled: open,
  })

  const writablePlaylists = (query.data ?? []).filter(
    (playlist) =>
      playlist.ownerUserId === user.id || user.role === 'ADMIN',
  )

  const resetForm = () => {
    setCreating(false)
    setNewName('')
    setNewPublic(false)
    setError(null)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen)
    if (!nextOpen) {
      resetForm()
    }
  }

  const handleAddToExisting = async (playlistId: string, name: string) => {
    if (trackIds.length === 0 || pendingId) return
    setError(null)
    setPendingId(playlistId)
    try {
      const result = await doUpdatePlaylist({
        data: { id: playlistId, addTrackIds: trackIds },
      })
      if (!result.ok) {
        setError(formatLibraryError(result.error))
        return
      }
      void queryClient.invalidateQueries({ queryKey: ['playlists'] })
      toastManager.add({
        title: `已添加到「${name}」`,
        description:
          trackIds.length > 1 ? `新增 ${trackIds.length} 首曲目` : undefined,
        type: 'success',
      })
      handleOpenChange(false)
    } catch (err) {
      setError(formatClientError(err, '添加到歌单失败，请稍后重试'))
    } finally {
      setPendingId(null)
    }
  }

  const handleCreateAndAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) {
      setError('请输入歌单名称')
      return
    }
    setError(null)
    setPendingId('__new__')
    try {
      const result = await doCreatePlaylist({
        data: {
          name: trimmed,
          isPublic: newPublic,
          trackIds,
        },
      })
      if (!result.ok) {
        setError(formatLibraryError(result.error))
        return
      }
      void queryClient.invalidateQueries({ queryKey: ['playlists'] })
      toastManager.add({
        title: `已创建「${result.data.playlist.name}」`,
        description:
          trackIds.length > 0 ? `已加入 ${trackIds.length} 首曲目` : undefined,
        type: 'success',
      })
      handleOpenChange(false)
    } catch (err) {
      setError(formatClientError(err, '创建歌单失败，请稍后重试'))
    } finally {
      setPendingId(null)
    }
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>添加到歌单</DialogTitle>
          <DialogDescription>
            {title
              ? `选择要加入「${title}」的歌单。`
              : `将所选的 ${trackIds.length} 首曲目添加到歌单。`}
          </DialogDescription>
        </DialogHeader>

        {creating ? (
          <Form className="contents" onSubmit={handleCreateAndAdd}>
            <DialogPanel className="flex flex-col gap-4">
              {error && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Field>
                <FieldLabel htmlFor="quick-playlist-name">歌单名称</FieldLabel>
                <Input
                  autoFocus
                  id="quick-playlist-name"
                  maxLength={255}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="例如：通勤歌单"
                  required
                  value={newName}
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
                  checked={newPublic}
                  onCheckedChange={setNewPublic}
                />
              </div>
            </DialogPanel>
            <DialogFooter>
              <Button
                onClick={() => {
                  setCreating(false)
                  setError(null)
                }}
                type="button"
                variant="ghost"
              >
                返回列表
              </Button>
              <Button loading={pendingId === '__new__'} type="submit">
                创建并添加
              </Button>
            </DialogFooter>
          </Form>
        ) : (
          <>
            <DialogPanel className="flex flex-col gap-3">
              {error && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {query.isLoading ? (
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-14 w-full rounded-[16px]" />
                  <Skeleton className="h-14 w-full rounded-[16px]" />
                </div>
              ) : query.isError ? (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>
                    无法加载歌单列表，请稍后重试。
                  </AlertDescription>
                </Alert>
              ) : (
                <SegmentedList className="[--card:var(--background)]">
                  <SegmentedListActionItem
                    icon={<AddIcon aria-hidden="true" />}
                    onClick={() => {
                      setError(null)
                      setCreating(true)
                    }}
                    title="新建歌单并添加"
                  />
                  {writablePlaylists.map((playlist) => (
                    <SegmentedListActionItem
                      description={`${playlist.songCount} 首曲目`}
                      disabled={pendingId !== null}
                      icon={
                        <ArtworkImage
                          artworkId={playlist.coverArtId}
                          className="size-9 rounded-[10px]"
                          kind="playlist"
                        />
                      }
                      key={playlist.id}
                      onClick={() =>
                        handleAddToExisting(playlist.id, playlist.name)
                      }
                      title={playlist.name}
                      trailing={
                        pendingId === playlist.id ? (
                          <span className="text-muted-foreground text-xs">
                            添加中…
                          </span>
                        ) : (
                          <PlaylistIcon className="size-4 text-muted-foreground" />
                        )
                      }
                    />
                  ))}
                </SegmentedList>
              )}
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                关闭
              </DialogClose>
            </DialogFooter>
          </>
        )}
      </DialogPopup>
    </Dialog>
  )
}
