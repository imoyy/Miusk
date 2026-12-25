import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type {
  PlaylistDetailResponse,
  TrackResponse,
  UserProfileResponse,
} from '@miusk/shared'
import AddIcon from '~icons/material-symbols/add-rounded'
import DeleteOutlineIcon from '~icons/material-symbols/delete-outline-rounded'
import EditOutlineIcon from '~icons/material-symbols/edit-outline-rounded'
import LockOutlineIcon from '~icons/material-symbols/lock-outline'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import PublicIcon from '~icons/material-symbols/public'
import ShuffleIcon from '~icons/material-symbols/shuffle-rounded'
import { TrackIcon } from '@/components/icons'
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
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { toastManager } from '@/components/ui/toast'
import { usePlayer } from '@/features/player/player-context'
import { useUndoableAction } from '@/hooks/use-undoable-action'
import { formatClientError, formatTotalDuration } from '@/lib/format'
import {
  deletePlaylistFn,
  updatePlaylistFn,
} from '@/server/collection.functions'
import { AddToPlaylistDialog } from './add-to-playlist-dialog'
import { ArtworkImage } from './artwork'
import { PlaylistFormDialog } from './playlist-form-dialog'
import { TrackDetailDrawer } from './track-detail-drawer'
import { TrackPickerDialog } from './track-picker-dialog'
import { shuffleTracks } from './track-row-utils'
import { TrackTable } from './track-table'

interface PlaylistDetailPageProps {
  detail: PlaylistDetailResponse
  user: UserProfileResponse
}

export function PlaylistDetailPage({ detail, user }: PlaylistDetailPageProps) {
  const { playlist, tracks } = detail
  const navigate = useNavigate()
  const router = useRouter()
  const { playQueue } = usePlayer()
  const doUpdate = useServerFn(updatePlaylistFn)
  const doDelete = useServerFn(deletePlaylistFn)
  const { hiddenIds, schedule, cancelAll } = useUndoableAction()

  const canManage = playlist.ownerUserId === user.id || user.role === 'ADMIN'

  const [editOpen, setEditOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [detailTrackId, setDetailTrackId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [addTargetTrack, setAddTargetTrack] = useState<TrackResponse | null>(
    null,
  )
  const [addToPlaylistOpen, setAddToPlaylistOpen] = useState(false)

  // Track committed removals and serialize requests so rapid undoable removals never drift indices.
  const committedPositionsRef = useRef<number[]>([])
  const commitChainRef = useRef<Promise<void>>(Promise.resolve())
  const previousPlaylistIdRef = useRef(playlist.id)

  useEffect(() => {
    if (previousPlaylistIdRef.current !== playlist.id) {
      previousPlaylistIdRef.current = playlist.id
      committedPositionsRef.current = []
      cancelAll()
    }
  }, [playlist.id, cancelAll])

  // Snapshot entries with their original visible server index.
  const entries = useMemo(
    () => tracks.map((track, position) => ({ track, position, key: `${playlist.id}:${position}` })),
    [playlist.id, tracks],
  )

  useEffect(() => {
    committedPositionsRef.current = []
  }, [tracks])

  const visibleTracks = useMemo(
    () =>
      entries
        .filter((entry) => !hiddenIds.has(entry.key))
        .map((entry) => entry.track),
    [entries, hiddenIds],
  )

  const visibleEntries = useMemo(
    () => entries.filter((entry) => !hiddenIds.has(entry.key)),
    [entries, hiddenIds],
  )

  const handleRemoveTrack = (track: TrackResponse, visibleIndex: number) => {
    const entry = visibleEntries[visibleIndex]
    if (!entry) return
    const { position, key } = entry

    schedule({
      id: key,
      title: `已将「${track.title}」移出歌单`,
      onCommit: () =>
        new Promise<boolean>((resolve, reject) => {
          commitChainRef.current = commitChainRef.current
            .then(async () => {
              try {
                const shift = committedPositionsRef.current.filter(
                  (removedPos) => removedPos < position,
                ).length
                const targetPosition = position - shift
                const result = await doUpdate({
                  data: {
                    id: playlist.id,
                    removePositions: [targetPosition],
                  },
                })
                if (!result.ok) {
                  toastManager.add({
                    title: '移出失败',
                    description: formatLibraryError(result.error),
                    type: 'error',
                  })
                  resolve(false)
                  return
                }
                committedPositionsRef.current.push(position)
                resolve(true)
              } catch (err) {
                reject(err)
              }
            })
            .catch(() => {
              // Keep chain alive after any failure.
            })
        }),
      onError: (err) => {
        if (err) {
          toastManager.add({
            title: '移出失败',
            description: formatClientError(err, '网络异常，已恢复曲目'),
            type: 'error',
          })
        }
      },
    })
  }

  const handleConfirmDelete = async () => {
    setDeleting(true)
    try {
      const result = await doDelete({ data: { id: playlist.id } })
      if (!result.ok) {
        toastManager.add({
          title: '删除歌单失败',
          description: formatLibraryError(result.error),
          type: 'error',
        })
        return
      }
      setDeleteOpen(false)
      toastManager.add({
        title: `已删除歌单「${playlist.name}」`,
        type: 'success',
      })
      void navigate({ to: '/playlists', replace: true })
    } catch (error) {
      toastManager.add({
        title: '删除歌单失败',
        description: formatClientError(error, '网络异常，请稍后重试'),
        type: 'error',
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 歌单头图 */}
      <section className="flex flex-col gap-5 rounded-[24px] bg-card p-5 sm:flex-row sm:items-end sm:gap-6 sm:p-6">
        <ArtworkImage
          artworkId={playlist.coverArtId}
          className="size-36 rounded-[18px] shadow-md/10 sm:size-44"
          kind="playlist"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading font-semibold text-2xl leading-tight tracking-tight sm:text-3xl">
                {playlist.name}
              </h2>
              <Badge size="sm" variant="secondary">
                {playlist.isPublic ? (
                  <PublicIcon aria-hidden="true" className="size-3" />
                ) : (
                  <LockOutlineIcon aria-hidden="true" className="size-3" />
                )}
                {playlist.isPublic ? '公开' : '私密'}
              </Badge>
            </div>
            {playlist.comment && (
              <p className="max-w-3xl text-muted-foreground text-sm leading-relaxed">
                {playlist.comment}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-sm tabular-nums">
              <span>{playlist.ownerUsername}</span>
              <span aria-hidden="true">·</span>
              <span>{visibleTracks.length} 首曲目</span>
              {playlist.totalDurationMs > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatTotalDuration(playlist.totalDurationMs)}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              disabled={visibleTracks.length === 0}
              onClick={() => playQueue(visibleTracks, 0)}
              type="button"
            >
              <PlayIcon aria-hidden="true" />
              播放全部
            </Button>
            <Button
              disabled={visibleTracks.length === 0}
              onClick={() => playQueue(shuffleTracks(visibleTracks), 0)}
              type="button"
              variant="secondary"
            >
              <ShuffleIcon aria-hidden="true" />
              随机播放
            </Button>
            {canManage && (
              <>
                <Button
                  onClick={() => setPickerOpen(true)}
                  type="button"
                  variant="secondary"
                >
                  <AddIcon aria-hidden="true" />
                  添加曲目
                </Button>
                <Button
                  onClick={() => setEditOpen(true)}
                  type="button"
                  variant="secondary"
                >
                  <EditOutlineIcon aria-hidden="true" />
                  编辑
                </Button>
                <Button
                  onClick={() => setDeleteOpen(true)}
                  type="button"
                  variant="destructive-outline"
                >
                  <DeleteOutlineIcon aria-hidden="true" />
                  删除
                </Button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* 曲目列表 */}
      {visibleTracks.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <Empty className="py-14 md:py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TrackIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">歌单里还没有曲目</EmptyTitle>
              <EmptyDescription>
                {canManage
                  ? '点击「添加曲目」或从专辑、曲目列表中加入。'
                  : '创建者还没有添加曲目。'}
              </EmptyDescription>
            </EmptyHeader>
            {canManage && (
              <EmptyContent>
                <Button
                  onClick={() => setPickerOpen(true)}
                  size="sm"
                  type="button"
                >
                  <AddIcon aria-hidden="true" />
                  添加曲目
                </Button>
              </EmptyContent>
            )}
          </Empty>
        </div>
      ) : (
        <TrackTable
          onAddToPlaylist={(track) => {
            setAddTargetTrack(track)
            setAddToPlaylistOpen(true)
          }}
          onInspectTrack={(trackId) => {
            setDetailTrackId(trackId)
            setDetailOpen(true)
          }}
          onRemoveTrack={canManage ? handleRemoveTrack : undefined}
          removeLabel="移出歌单"
          tracks={visibleTracks}
        />
      )}

      <PlaylistFormDialog
        onOpenChange={setEditOpen}
        onSaved={(updated) => {
          toastManager.add({
            title: `已更新「${updated.playlist.name}」`,
            type: 'success',
          })
          void router.invalidate()
        }}
        open={editOpen}
        playlist={playlist}
      />

      <TrackPickerDialog
        onAdded={() => {
          void router.invalidate()
        }}
        onOpenChange={setPickerOpen}
        open={pickerOpen}
        playlistId={playlist.id}
        playlistName={playlist.name}
      />

      <AlertDialog onOpenChange={setDeleteOpen} open={deleteOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>删除歌单「{playlist.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后该歌单将被永久移除，无法撤销。曲库中的音频文件不受影响。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" />}>
              取消
            </AlertDialogClose>
            <Button
              loading={deleting}
              onClick={handleConfirmDelete}
              type="button"
              variant="destructive"
            >
              确认删除
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>

      <TrackDetailDrawer
        onOpenChange={setDetailOpen}
        open={detailOpen}
        trackId={detailTrackId}
        user={user}
      />

      {addTargetTrack && (
        <AddToPlaylistDialog
          onOpenChange={setAddToPlaylistOpen}
          open={addToPlaylistOpen}
          title={addTargetTrack.title}
          trackIds={[addTargetTrack.id]}
          user={user}
        />
      )}
    </div>
  )
}
