import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import FullscreenIcon from '~icons/material-symbols/fullscreen-rounded'
import ExitFullscreenIcon from '~icons/material-symbols/fullscreen-exit-rounded'
import MyLocationIcon from '~icons/material-symbols/my-location-rounded'
import TranslateIcon from '~icons/material-symbols/translate-rounded'
import {
  Lyrics,
  type LyricsHandle,
  buildLyricsTimeline,
  parseLyrics,
} from '@miusk/lyrics'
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
import { Tooltip, TooltipPopup, TooltipTrigger } from '@/components/ui/tooltip'
import { buildLyricsVariantLabels, formatLyricsMeta } from '@/lib/format'
import { cn } from '@/lib/utils'
import { getTrackLyricsFn } from '@/server/catalog.functions'
import { usePlayer } from './player-context'

interface LyricsDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function LyricsDrawer({ open, onOpenChange }: LyricsDrawerProps) {
  const { currentTrack, duration, seek, getAudioElement } = usePlayer()
  const fetchLyrics = useServerFn(getTrackLyricsFn)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [expanded, setExpanded] = useState(false)
  const [translations, setTranslations] = useState(true)
  const lyricsRef = useRef<LyricsHandle>(null)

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

  const lines = useMemo(() => {
    if (!parsed || !parsed.isSynced) return []
    return buildLyricsTimeline(parsed.lines, stableTrackDurationMs)
  }, [parsed, stableTrackDurationMs])

  const hasTranslation = useMemo(
    () => lines.some((line) => line.translation),
    [lines],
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
    lines.length > 0,
  )

  useEffect(() => {
    if (!open) setExpanded(false)
  }, [open])

  const Title = expanded ? Dialog.Title : DrawerTitle
  const Description = expanded ? Dialog.Description : DrawerDescription
  const header = (
    <>
      <div className={cn('flex items-center gap-2', !expanded && 'pe-9')}>
        <div className="min-w-0 flex-1">
          <Title className="truncate font-heading font-semibold leading-tight">
            {expanded ? (currentTrack?.title ?? '歌词') : '歌词'}
          </Title>
          <Description className="mt-1 truncate text-muted-foreground text-sm">
            {currentTrack
              ? expanded
                ? currentTrack.displayArtist
                : `${currentTrack.title} · ${currentTrack.displayArtist}`
              : '未选择曲目'}
          </Description>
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
            <ConnectedButtonGroupItem key={entry.item.id} value={entry.item.id}>
              {variantLabels[index]}
            </ConnectedButtonGroupItem>
          ))}
        </ConnectedButtonGroup>
      )}
    </>
  )
  const panel = (
    <>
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
          <Lyrics
            ref={lyricsRef}
            key={activeVariant.id}
            lines={lines}
            showTranslation={translations}
            audio={getAudioElement}
            onSeek={seek}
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
    </>
  )
  const footer = (
    <>
      <span className="truncate text-muted-foreground text-xs">
        {variantMeta ?? ''}
      </span>
      <div className="ms-auto flex shrink-0 items-center gap-1">
        {isSyncedView && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="定位当前行"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => lyricsRef.current?.scrollToCurrent()}
                  size="icon"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <MyLocationIcon aria-hidden="true" className="size-5" />
            </TooltipTrigger>
            <TooltipPopup>定位当前行</TooltipPopup>
          </Tooltip>
        )}
        {hasTranslation && (
          <Button
            aria-label="显示译文"
            aria-pressed={translations}
            className={cn(!translations && 'text-muted-foreground')}
            size="icon"
            type="button"
            variant={translations ? 'secondary' : 'ghost'}
            onClick={() => setTranslations((value) => !value)}
          >
            <TranslateIcon aria-hidden="true" className="size-5" />
          </Button>
        )}
        {!expanded && (
          <DrawerClose render={<Button type="button" variant="ghost" />}>
            关闭
          </DrawerClose>
        )}
      </div>
    </>
  )

  if (expanded) {
    return (
      <Dialog.Root
        open={open}
        onOpenChange={(visible) => {
          if (!visible) setExpanded(false)
        }}
      >
        <Dialog.Portal>
          <Dialog.Popup className="lyrics-expanded fixed inset-0 z-50 flex min-h-0 flex-col text-foreground outline-none">
            <header className="flex flex-col gap-2 pt-6 pb-3">{header}</header>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden py-1">
              {panel}
            </div>
            <footer className="flex items-center justify-between gap-2 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]">
              {footer}
            </footer>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    )
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} position="right">
      <DrawerPopup showCloseButton variant="inset">
        <DrawerHeader>{header}</DrawerHeader>
        <DrawerPanel
          data-base-ui-swipe-ignore
          className="flex min-h-0 flex-1 touch-pan-y flex-col overflow-hidden"
          scrollable={false}
        >
          {panel}
        </DrawerPanel>
        <DrawerFooter className="flex-row items-center justify-between">
          {footer}
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  )
}
