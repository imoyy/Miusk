import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import FullscreenIcon from '~icons/material-symbols/fullscreen-rounded'
import ExitFullscreenIcon from '~icons/material-symbols/fullscreen-exit-rounded'
import TranslateIcon from '~icons/material-symbols/translate-rounded'
import { SyncedLyrics } from './synced-lyrics'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import LyricsIcon from '~icons/material-symbols/lyrics-outline-rounded'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
} from '@/components/ui/drawer'
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { buildLyricsVariantLabels, formatLyricsMeta } from '@/lib/format'
import { cn } from '@/lib/utils'
import { getTrackLyricsFn } from '@/server/catalog.functions'
import { toAmllLyricLines } from './amll-adapter'
import { parseLyrics } from './lrc'
import { usePlayer } from './player-context'

interface LyricsDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function LyricsDrawer({ open, onOpenChange }: LyricsDrawerProps) {
  const { currentTrack, duration, seek, getAudioElement } =
    usePlayer()
  const fetchLyrics = useServerFn(getTrackLyricsFn)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [expanded, setExpanded] = useState(false)
  const [translations, setTranslations] = useState(true)

  const query = useQuery({
    queryKey: ['track-lyrics', currentTrack?.id],
    queryFn: async () => {
      if (!currentTrack?.id) return []
      const result = await fetchLyrics({ data: { id: currentTrack.id } })
      if (!result.ok) {
        throw new Error(formatLibraryError(result.error))
      }
      return result.data.lyrics
    },
    enabled: open && Boolean(currentTrack?.id),
  })

  const variants = query.data ?? []

  // Reset selected variant when track changes.
  useEffect(() => {
    setSelectedId(null)
  }, [currentTrack?.id])

  const parsedVariants = useMemo(
    () =>
      variants.map((item) => ({
        item,
        parsed: parseLyrics(item.content, item.isSynced),
      })),
    [variants],
  )

  const variantLabels = useMemo(
    () =>
      buildLyricsVariantLabels(
        parsedVariants.map((entry) => ({
          lyrics: entry.item,
          isWordSynced: entry.parsed.isWordSynced,
        })),
      ),
    [parsedVariants],
  )

  const activeEntry = useMemo(() => {
    if (parsedVariants.length === 0) return null
    if (selectedId) {
      const found = parsedVariants.find((entry) => entry.item.id === selectedId)
      if (found) return found
    }
    return (
      parsedVariants.find((entry) => entry.item.isPrimary) ?? parsedVariants[0]
    )
  }, [parsedVariants, selectedId])

  const activeVariant = activeEntry?.item ?? null
  const parsed = activeEntry?.parsed ?? null

  const stableTrackDurationMs =
    currentTrack && currentTrack.durationMs > 0
      ? currentTrack.durationMs
      : duration > 0
        ? Math.round(duration * 1000)
        : 0

  const amllLines = useMemo(() => {
    if (!parsed || !parsed.isSynced) return []
    return toAmllLyricLines(parsed.lines, stableTrackDurationMs)
  }, [parsed, stableTrackDurationMs])

  const hasTranslation = useMemo(
    () => amllLines.some((line) => line.translatedLyric),
    [amllLines],
  )

  const variantMeta =
    activeVariant && parsed
      ? formatLyricsMeta(activeVariant, {
          isWordSynced: parsed.isWordSynced,
          offsetMs: parsed.offsetMs,
        })
      : null

  const isSyncedView = Boolean(
    currentTrack &&
    !query.isLoading &&
    !query.isError &&
    activeVariant &&
    parsed?.isSynced &&
    amllLines.length > 0,
  )

  return (
    <Drawer
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(visible) => {
        if (!visible) setExpanded(false)
      }}
      open={open}
      position="right"
    >
      <DrawerPopup
        showCloseButton={!expanded}
        variant={expanded ? 'straight' : 'inset'}
        className={cn(expanded && 'lyrics-expanded w-full max-w-none border-0')}
        data-hide-translation={!translations || undefined}
      >
        <DrawerHeader>
          <div className={cn('flex items-center gap-2', !expanded && 'pe-9')}>
            <div className="min-w-0 flex-1">
              <DrawerTitle className="truncate">
                {expanded ? (currentTrack?.title ?? '歌词') : '歌词'}
              </DrawerTitle>
              <DrawerDescription className="mt-1 truncate">
                {currentTrack
                  ? expanded
                    ? currentTrack.displayArtist
                    : `${currentTrack.title} · ${currentTrack.displayArtist}`
                  : '未选择曲目'}
              </DrawerDescription>
            </div>
            <Button
              aria-label={expanded ? '退出全屏' : '全屏歌词'}
              className={cn(!expanded && '-mt-2 self-start')}
              size="icon"
              variant="ghost"
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? (
                <ExitFullscreenIcon className="size-6" />
              ) : (
                <FullscreenIcon className="size-6" />
              )}
            </Button>
          </div>
          {parsedVariants.length > 1 && activeVariant && (
            <ConnectedButtonGroup
              aria-label="歌词版本"
              className="mt-2 max-w-full self-start overflow-x-auto"
              onValueChange={(nextValue) => {
                if (typeof nextValue === 'string') setSelectedId(nextValue)
              }}
              size="sm"
              value={activeVariant.id}
            >
              {parsedVariants.map((entry, index) => (
                <ConnectedButtonGroupItem
                  key={entry.item.id}
                  value={entry.item.id}
                >
                  {variantLabels[index]}
                </ConnectedButtonGroupItem>
              ))}
            </ConnectedButtonGroup>
          )}
        </DrawerHeader>

        <DrawerPanel
          className="flex min-h-0 flex-1 touch-pan-y flex-col gap-3 overflow-hidden"
          scrollable={false}
        >
          {!currentTrack ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LyricsIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>当前没有播放曲目</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : query.isLoading ? (
            <div className="flex flex-col gap-3 py-2">
              <Skeleton className="h-7 w-4/5 rounded-xl" />
              <Skeleton className="h-7 w-3/5 rounded-xl" />
              <Skeleton className="h-7 w-11/12 rounded-xl" />
              <Skeleton className="h-7 w-2/3 rounded-xl" />
              <Skeleton className="h-7 w-3/4 rounded-xl" />
            </div>
          ) : query.isError ? (
            <Alert variant="error">
              <AlertCircleIcon aria-hidden="true" />
              <AlertDescription>
                {query.error instanceof Error
                  ? query.error.message
                  : '加载歌词失败'}
              </AlertDescription>
            </Alert>
          ) : !activeVariant || !parsed || !parsed.plainText.trim() ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LyricsIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>暂无歌词</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : isSyncedView && currentTrack ? (
            open ? (
              <SyncedLyrics
                getAudioElement={getAudioElement}
                key={activeVariant.id}
                lines={amllLines}
                onSeekSeconds={seek}
              />
            ) : (
              <div className="min-h-0 flex-1 rounded-[20px] bg-background" />
            )
          ) : (
            <div
              data-base-ui-swipe-ignore
              className="lyrics-plain flex-1 touch-pan-y overflow-y-auto whitespace-pre-wrap break-words rounded-[20px] bg-background px-4 py-4 font-sans text-foreground text-sm leading-loose"
            >
              {parsed.plainText}
            </div>
          )}
        </DrawerPanel>

        <DrawerFooter className="flex-row items-center justify-between">
          <span className="truncate text-muted-foreground text-xs">
            {variantMeta ?? ''}
          </span>
          {hasTranslation && (
            <Button
              aria-label="显示译文"
              aria-pressed={translations}
              className={cn(
                'ms-auto',
                !translations && 'text-muted-foreground',
              )}
              size="icon"
              variant={translations ? 'secondary' : 'ghost'}
              onClick={() => setTranslations((value) => !value)}
            >
              <TranslateIcon className="size-5" />
            </Button>
          )}
          {!expanded && (
            <DrawerClose render={<Button type="button" variant="ghost" />}>
              关闭
            </DrawerClose>
          )}
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  )
}
