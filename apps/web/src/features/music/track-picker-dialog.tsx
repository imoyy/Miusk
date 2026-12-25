import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import AddIcon from '~icons/material-symbols/add-rounded'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import CheckIcon from '~icons/material-symbols/check-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  SegmentedList,
  SegmentedListActionItem,
} from '@/components/ui/segmented-list'
import { Skeleton } from '@/components/ui/skeleton'
import { toastManager } from '@/components/ui/toast'
import { formatClientError, formatTrackDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import { queryTracksFn } from '@/server/catalog.functions'
import { updatePlaylistFn } from '@/server/collection.functions'
import { ArtworkImage } from './artwork'

interface TrackPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  playlistId: string
  playlistName: string
  onAdded: () => void
}

export function TrackPickerDialog({
  open,
  onOpenChange,
  playlistId,
  playlistName,
  onAdded,
}: TrackPickerDialogProps) {
  const fetchTracks = useServerFn(queryTracksFn)
  const doUpdate = useServerFn(updatePlaylistFn)

  const [input, setInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setInput('')
      setDebouncedQuery('')
      setSelectedIds(new Set())
      setError(null)
      return
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(input.trim())
    }, 250)
    return () => window.clearTimeout(timer)
  }, [input, open])

  const query = useQuery({
    queryKey: ['track-picker', debouncedQuery],
    queryFn: async () => {
      const result = await fetchTracks({
        data: {
          q: debouncedQuery || undefined,
          sort: debouncedQuery ? 'title' : 'recent',
          order: debouncedQuery ? 'asc' : 'desc',
          limit: 30,
        },
      })
      if (!result.ok) {
        throw new Error(formatLibraryError(result.error))
      }
      return result.data.items
    },
    enabled: open,
  })

  const toggleTrack = (trackId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(trackId)) next.delete(trackId)
      else next.add(trackId)
      return next
    })
  }

  const handleConfirm = async () => {
    if (selectedIds.size === 0) return
    setError(null)
    setPending(true)
    try {
      const ids = Array.from(selectedIds)
      const result = await doUpdate({
        data: { id: playlistId, addTrackIds: ids },
      })
      if (!result.ok) {
        setError(formatLibraryError(result.error))
        return
      }
      toastManager.add({
        title: `已添加 ${ids.length} 首曲目到「${playlistName}」`,
        type: 'success',
      })
      onOpenChange(false)
      onAdded()
    } catch (err) {
      setError(formatClientError(err, '添加曲目失败，请稍后重试'))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup className="max-w-xl">
        <DialogHeader>
          <DialogTitle>添加曲目</DialogTitle>
          <DialogDescription>
            搜索并选择要加入「{playlistName}」的曲目。
          </DialogDescription>
        </DialogHeader>

        <DialogPanel className="flex flex-col gap-3">
          {error && (
            <Alert variant="error">
              <AlertCircleIcon aria-hidden="true" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <InputGroup variant="pill">
            <InputGroupInput
              aria-label="搜索曲目"
              autoFocus
              onChange={(event) => setInput(event.target.value)}
              placeholder="搜索"
              size="sm"
              type="search"
              value={input}
            />
            <InputGroupAddon align="inline-start">
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
          </InputGroup>

          {query.isLoading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-14 w-full rounded-[16px]" />
              <Skeleton className="h-14 w-full rounded-[16px]" />
              <Skeleton className="h-14 w-full rounded-[16px]" />
            </div>
          ) : query.isError ? (
            <Alert variant="error">
              <AlertCircleIcon aria-hidden="true" />
              <AlertDescription>
                {query.error instanceof Error
                  ? query.error.message
                  : '加载曲目失败'}
              </AlertDescription>
            </Alert>
          ) : (query.data?.length ?? 0) === 0 ? (
            <div className="rounded-[20px] bg-background py-10 text-center text-muted-foreground text-sm">
              未找到匹配的曲目
            </div>
          ) : (
            <SegmentedList className="[--card:var(--background)]">
              {(query.data ?? []).map((track) => {
                const selected = selectedIds.has(track.id)
                return (
                  <SegmentedListActionItem
                    className={cn(
                      selected &&
                        'bg-selected! text-selected-foreground',
                    )}
                    description={track.displayArtist}
                    icon={
                      <ArtworkImage
                        artworkId={track.artworkId}
                        className="size-9 rounded-[10px]"
                        kind="track"
                      />
                    }
                    key={track.id}
                    onClick={() => toggleTrack(track.id)}
                    title={track.title}
                    trailing={
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            'text-xs tabular-nums',
                            selected
                              ? 'text-selected-foreground/80'
                              : 'text-muted-foreground',
                          )}
                        >
                          {formatTrackDuration(track.durationMs)}
                        </span>
                        <span
                          aria-hidden="true"
                          className={cn(
                            'flex size-6 items-center justify-center rounded-full transition-colors',
                            selected
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-secondary text-muted-foreground',
                          )}
                        >
                          {selected ? (
                            <CheckIcon className="size-3.5" />
                          ) : (
                            <AddIcon className="size-3.5" />
                          )}
                        </span>
                      </span>
                    }
                  />
                )
              })}
            </SegmentedList>
          )}
        </DialogPanel>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="ghost" />}>
            取消
          </DialogClose>
          <Button
            disabled={selectedIds.size === 0}
            loading={pending}
            onClick={handleConfirm}
            type="button"
          >
            {selectedIds.size > 0 ? `添加 ${selectedIds.size} 首` : '添加'}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
