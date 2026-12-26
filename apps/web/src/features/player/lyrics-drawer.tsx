import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type { LyricLine } from '@applemusic-like-lyrics/core'
import type {
  LyricPlayerProps,
  LyricPlayerRef,
} from '@applemusic-like-lyrics/react'
import type { ComponentType, RefAttributes } from 'react'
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
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { formatLyricsSource } from '@/lib/format'
import { cn } from '@/lib/utils'
import { getTrackLyricsFn } from '@/server/catalog.functions'
import { toAmllLyricLines } from './amll-adapter'
import { parseLyrics } from './lrc'
import { usePlayer } from './player-context'

type AmllLyricPlayerComponent = ComponentType<
  LyricPlayerProps &
    RefAttributes<LyricPlayerRef> & {
      className?: string
    }
>

interface LyricsDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function useDocumentHidden(): boolean {
  const [hidden, setHidden] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.visibilityState === 'hidden'
      : false,
  )

  useEffect(() => {
    if (typeof document === 'undefined') return
    const onVisibilityChange = () => {
      setHidden(document.visibilityState === 'hidden')
    }
    onVisibilityChange()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  return hidden
}

interface SyncedAmllViewProps {
  lines: LyricLine[]
  isPlaying: boolean
  onSeekSeconds: (seconds: number) => void
  getAudioElement: () => HTMLAudioElement | null
}

/**
 * Strictly client-only, lazily imported wrapper around AMLL `<LyricPlayer />`.
 * Only mounted while the lyrics drawer is open with synced lines, so zero
 * `requestAnimationFrame` work runs when closed or when the tab is hidden.
 */
function SyncedAmllView({
  lines,
  isPlaying,
  onSeekSeconds,
  getAudioElement,
}: SyncedAmllViewProps) {
  const [PlayerComponent, setPlayerComponent] =
    useState<AmllLyricPlayerComponent | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const playerRef = useRef<LyricPlayerRef | null>(null)
  const isHidden = useDocumentHidden()

  useEffect(() => {
    if (typeof window === 'undefined') return
    let cancelled = false
    Promise.all([
      import('@applemusic-like-lyrics/core/style.css'),
      import('@applemusic-like-lyrics/react'),
    ])
      .then(([, mod]) => {
        if (!cancelled) {
          setPlayerComponent(() => mod.LyricPlayer as AmllLyricPlayerComponent)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadFailed(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const initialTimeMs = useMemo(() => {
    if (!PlayerComponent) return 0
    const audio = getAudioElement()
    return Math.max(0, Math.round((audio?.currentTime || 0) * 1000))
  }, [PlayerComponent, getAudioElement, lines])

  // Sync audio playback position imperatively to AMLL to avoid 60fps React re-renders.
  useEffect(() => {
    if (!PlayerComponent || isHidden) return
    const audio = getAudioElement()
    if (!audio) return

    const pushTime = (isSeeking: boolean) => {
      const instance = playerRef.current?.lyricPlayer
      if (!instance) return
      const ms = Math.max(0, Math.round((audio.currentTime || 0) * 1000))
      instance.setCurrentTime(ms, isSeeking)
    }

    pushTime(true)
    const onTimeUpdate = () => pushTime(false)
    const onSeeked = () => pushTime(true)
    const onPlay = () => pushTime(true)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('seeked', onSeeked)
    audio.addEventListener('play', onPlay)
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('seeked', onSeeked)
      audio.removeEventListener('play', onPlay)
    }
  }, [PlayerComponent, getAudioElement, lines, isHidden])

  if (loadFailed) {
    return (
      <div className="flex flex-col gap-3 rounded-[20px] bg-background px-4 py-4">
        <p className="text-muted-foreground text-xs">
          同步歌词组件加载失败，已切换为纯文本显示。
        </p>
        <div className="whitespace-pre-wrap break-words text-foreground text-sm leading-relaxed">
          {lines.map((line) => line.words[0]?.word ?? '').join('\n')}
        </div>
      </div>
    )
  }

  if (!PlayerComponent) {
    return (
      <div className="flex flex-col gap-3 px-2 py-4">
        <Skeleton className="h-7 w-4/5 rounded-xl" />
        <Skeleton className="h-7 w-3/5 rounded-xl" />
        <Skeleton className="h-7 w-11/12 rounded-xl" />
        <Skeleton className="h-7 w-2/3 rounded-xl" />
        <Skeleton className="h-7 w-3/4 rounded-xl" />
      </div>
    )
  }

  return (
    <div className="miusk-amll-lyrics min-h-0 w-full flex-1 overflow-hidden rounded-[20px] bg-background touch-pan-y">
      <PlayerComponent
        alignAnchor="center"
        alignPosition={0.35}
        className="h-full w-full"
        currentTime={initialTimeMs}
        disabled={isHidden}
        enableBlur={false}
        enableScale
        enableSpring
        isSeeking
        lyricLines={lines}
        onLyricLineClick={(event) => {
          const target = lines[event.lineIndex]
          if (!target) return
          const seconds = target.startTime / 1000
          onSeekSeconds(seconds)
          playerRef.current?.lyricPlayer?.setCurrentTime(
            Math.max(0, Math.round(target.startTime)),
            true,
          )
        }}
        playing={isPlaying && !isHidden}
        ref={playerRef}
      />
    </div>
  )
}

export function LyricsDrawer({ open, onOpenChange }: LyricsDrawerProps) {
  const { currentTrack, isPlaying, duration, seek, getAudioElement } =
    usePlayer()
  const fetchLyrics = useServerFn(getTrackLyricsFn)
  const [selectedId, setSelectedId] = useState<string | null>(null)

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

  const activeVariant = useMemo(() => {
    if (variants.length === 0) return null
    if (selectedId) {
      const found = variants.find((item) => item.id === selectedId)
      if (found) return found
    }
    return variants.find((item) => item.isPrimary) ?? variants[0]
  }, [variants, selectedId])

  const parsed = useMemo(() => {
    if (!activeVariant) return null
    return parseLyrics(activeVariant.content, activeVariant.isSynced)
  }, [activeVariant])

  const amllLines = useMemo(() => {
    if (!parsed || !parsed.isSynced) return []
    const trackDurationMs =
      duration > 0 ? duration * 1000 : (currentTrack?.durationMs ?? 0)
    return toAmllLyricLines(parsed.lines, trackDurationMs)
  }, [parsed, duration, currentTrack?.durationMs])

  const variantMeta = activeVariant
    ? [
        formatLyricsSource(activeVariant.sourceType),
        parsed?.isSynced ? '时间轴' : '纯文本',
        activeVariant.lang || null,
      ]
        .filter(Boolean)
        .join(' · ')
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
    <Drawer onOpenChange={onOpenChange} open={open} position="right">
      <DrawerPopup showCloseButton variant="inset">
        <DrawerHeader>
          <DrawerTitle>歌词</DrawerTitle>
          <DrawerDescription className="truncate">
            {currentTrack
              ? `${currentTrack.title} · ${currentTrack.displayArtist}`
              : '未选择曲目'}
          </DrawerDescription>
          {variants.length > 1 && activeVariant && (
            <ConnectedButtonGroup
              aria-label="歌词来源"
              className="mt-2 self-start"
              onValueChange={(nextValue) => {
                if (typeof nextValue === 'string') setSelectedId(nextValue)
              }}
              value={activeVariant.id}
            >
              {variants.map((item) => (
                <ConnectedButtonGroupItem key={item.id} value={item.id}>
                  {formatLyricsSource(item.sourceType)}
                  {item.lang ? ` · ${item.lang}` : ''}
                </ConnectedButtonGroupItem>
              ))}
            </ConnectedButtonGroup>
          )}
        </DrawerHeader>

        <DrawerPanel
          className={cn(
            'flex min-h-0 flex-1 flex-col gap-3',
            isSyncedView && 'overflow-hidden touch-pan-y',
          )}
          scrollable={!isSyncedView}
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
                <EmptyDescription>
                  当前曲目尚未收录内嵌或同名 LRC 歌词。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : isSyncedView ? (
            open ? (
              <SyncedAmllView
                getAudioElement={getAudioElement}
                isPlaying={isPlaying}
                lines={amllLines}
                onSeekSeconds={seek}
              />
            ) : (
              <div className="min-h-0 flex-1 rounded-[20px] bg-background" />
            )
          ) : (
            <div className="flex-1 overflow-y-auto whitespace-pre-wrap break-words rounded-[20px] bg-background px-4 py-4 font-sans text-foreground text-sm leading-loose">
              {parsed.plainText}
            </div>
          )}
        </DrawerPanel>

        <DrawerFooter className="items-center justify-between">
          <span className="truncate text-muted-foreground text-xs">
            {variantMeta ?? ''}
          </span>
          <DrawerClose render={<Button type="button" variant="ghost" />}>
            关闭
          </DrawerClose>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  )
}
