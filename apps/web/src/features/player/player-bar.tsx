import { useEffect, useState } from 'react'
import type { UserProfileResponse } from '@miusk/shared'
import CloseIcon from '~icons/material-symbols/close-rounded'
import DeleteOutlineIcon from '~icons/material-symbols/delete-outline-rounded'
import LyricsIcon from '~icons/material-symbols/lyrics-outline-rounded'
import PauseIcon from '~icons/material-symbols/pause-rounded'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import QueueMusicIcon from '~icons/material-symbols/queue-music-rounded'
import RepeatIcon from '~icons/material-symbols/repeat-rounded'
import RepeatOneIcon from '~icons/material-symbols/repeat-one-rounded'
import ShuffleIcon from '~icons/material-symbols/shuffle-rounded'
import SkipNextIcon from '~icons/material-symbols/skip-next-rounded'
import SkipPreviousIcon from '~icons/material-symbols/skip-previous-rounded'
import VolumeOffIcon from '~icons/material-symbols/volume-off-rounded'
import VolumeUpIcon from '~icons/material-symbols/volume-up-rounded'
import { Button } from '@/components/ui/button'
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
  SegmentedList,
  SegmentedListItem,
} from '@/components/ui/segmented-list'
import { Slider } from '@/components/ui/slider'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { ArtworkImage } from '@/features/music/artwork'
import { FavoriteButton } from '@/features/music/favorite-button'
import { TrackDetailDrawer } from '@/features/music/track-detail-drawer'
import { formatTrackDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LyricsDrawer } from './lyrics-drawer'
import { getPlayModeLabel } from './playback-mode'
import { usePlayer } from './player-context'

type ActivePlayerDrawer = 'queue' | 'lyrics' | 'detail' | null

interface GlobalPlayerBarProps {
  user: UserProfileResponse
}

export function GlobalPlayerBar({ user }: GlobalPlayerBarProps) {
  const {
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    muted,
    playMode,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    cyclePlayMode,
    jumpToIndex,
    removeFromQueue,
    clearQueue,
    closePlayer,
  } = usePlayer()

  const [activeDrawer, setActiveDrawer] = useState<ActivePlayerDrawer>(null)
  const [detailTrackId, setDetailTrackId] = useState<string | null>(null)

  useEffect(() => {
    if (!currentTrack) {
      setActiveDrawer(null)
      setDetailTrackId(null)
    }
  }, [currentTrack])

  if (!currentTrack) return null

  const queueOpen = activeDrawer === 'queue'
  const lyricsOpen = activeDrawer === 'lyrics'
  const detailOpen = activeDrawer === 'detail'

  const effectiveDuration =
    duration > 0 ? duration : currentTrack.durationMs / 1000
  const safeMax = effectiveDuration > 0 ? effectiveDuration : 1
  const clampedTime = Math.min(currentTime, safeMax)
  const displayVolume = muted ? 0 : volume
  const playModeLabel = getPlayModeLabel(playMode)
  const PlayModeIcon =
    playMode === 'repeat-one'
      ? RepeatOneIcon
      : playMode === 'shuffle'
        ? ShuffleIcon
        : RepeatIcon

  const openTrackDetail = (id: string) => {
    setDetailTrackId(id)
    setActiveDrawer('detail')
  }

  return (
    <>
      <div className="pointer-events-none sticky bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] z-20 mx-auto w-full max-w-5xl px-3 sm:bottom-[max(1rem,env(safe-area-inset-bottom,0px))] sm:px-6">
        <div
          aria-label="全局试听播放器"
          className="pointer-events-auto flex flex-col gap-2 rounded-[24px] border border-border/70 bg-popover/95 px-3.5 py-2.5 text-popover-foreground shadow-xl/14 backdrop-blur-md dark:shadow-xl/50"
          role="region"
        >
          {/* 顶部进度条（桌面与移动统一，点击即可拖动定位） */}
          <div className="flex items-center gap-2.5 px-0.5">
            <span className="w-9 shrink-0 text-end text-[11px] text-muted-foreground tabular-nums">
              {formatTrackDuration(clampedTime * 1000)}
            </span>
            <Slider
              aria-label="播放进度"
              className="[&_[data-slot=slider-control]]:min-w-0"
              max={safeMax}
              min={0}
              onValueChange={(value) => {
                const nextVal = Array.isArray(value) ? value[0] : value
                if (typeof nextVal === 'number') seek(nextVal)
              }}
              step={0.5}
              value={clampedTime}
            />
            <span className="w-9 shrink-0 text-[11px] text-muted-foreground tabular-nums">
              {formatTrackDuration(effectiveDuration * 1000)}
            </span>
          </div>

          {/* 主控行 */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            {/* 左：封面与曲目信息 */}
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                aria-label="查看当前曲目详情"
                className="shrink-0 cursor-pointer rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => openTrackDetail(currentTrack.id)}
                type="button"
              >
                <ArtworkImage
                  artworkId={currentTrack.artworkId}
                  className="size-10 rounded-[10px]"
                  kind="track"
                />
              </button>
              <div className="flex min-w-0 flex-col">
                <button
                  className="truncate text-start font-medium text-foreground text-sm outline-none hover:underline focus-visible:underline"
                  onClick={() => openTrackDetail(currentTrack.id)}
                  title={currentTrack.title}
                  type="button"
                >
                  {currentTrack.title}
                </button>
                <span
                  className="truncate text-muted-foreground text-xs"
                  title={currentTrack.displayArtist}
                >
                  {currentTrack.displayArtist}
                </span>
              </div>
              <FavoriteButton
                className="hidden shrink-0 sm:inline-flex"
                entityId={currentTrack.id}
                entityType="TRACK"
                label={currentTrack.title}
                meta={{ track: currentTrack }}
                size="icon-xs"
              />
            </div>

            {/* 中：播控按钮 */}
            <div className="flex items-center justify-center gap-1">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="上一首"
                      onClick={prev}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    />
                  }
                >
                  <SkipPreviousIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>上一首</TooltipPopup>
              </Tooltip>

              <Button
                aria-label={isPlaying ? '暂停' : '播放'}
                loading={isLoading}
                onClick={togglePlay}
                size="icon"
                type="button"
              >
                {isPlaying ? (
                  <PauseIcon aria-hidden="true" className="size-5" />
                ) : (
                  <PlayIcon aria-hidden="true" className="size-5" />
                )}
              </Button>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="下一首"
                      disabled={queue.length === 0}
                      onClick={next}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    />
                  }
                >
                  <SkipNextIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>下一首</TooltipPopup>
              </Tooltip>
            </div>

            {/* 右：播放模式、歌词、队列、音量、关闭 */}
            <div className="hidden items-center justify-end gap-1 md:flex">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label={`播放模式：${playModeLabel}`}
                      onClick={cyclePlayMode}
                      size="icon-sm"
                      type="button"
                      variant={playMode === 'repeat-all' ? 'ghost' : 'secondary'}
                    />
                  }
                >
                  <PlayModeIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>{playModeLabel}</TooltipPopup>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="歌词"
                      onClick={() => setActiveDrawer('lyrics')}
                      size="icon-sm"
                      type="button"
                      variant={lyricsOpen ? 'secondary' : 'ghost'}
                    />
                  }
                >
                  <LyricsIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>歌词</TooltipPopup>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="播放队列"
                      onClick={() => setActiveDrawer('queue')}
                      size="icon-sm"
                      type="button"
                      variant={queueOpen ? 'secondary' : 'ghost'}
                    />
                  }
                >
                  <QueueMusicIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>播放队列（{queue.length}）</TooltipPopup>
              </Tooltip>

              <div className="ms-0.5 flex items-center gap-1.5">
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        aria-label={muted || volume === 0 ? '取消静音' : '静音'}
                        onClick={toggleMute}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                      />
                    }
                  >
                    {muted || volume === 0 ? (
                      <VolumeOffIcon aria-hidden="true" />
                    ) : (
                      <VolumeUpIcon aria-hidden="true" />
                    )}
                  </TooltipTrigger>
                  <TooltipPopup>
                    {muted || volume === 0 ? '取消静音' : '静音'}
                  </TooltipPopup>
                </Tooltip>
                <Slider
                  aria-label="音量"
                  className="w-20 [&_[data-slot=slider-control]]:min-w-0"
                  max={1}
                  min={0}
                  onValueChange={(value) => {
                    const nextVal = Array.isArray(value) ? value[0] : value
                    if (typeof nextVal === 'number') setVolume(nextVal)
                  }}
                  step={0.02}
                  value={displayVolume}
                />
              </div>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="关闭播放器"
                      onClick={closePlayer}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    />
                  }
                >
                  <CloseIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>关闭播放器</TooltipPopup>
              </Tooltip>
            </div>
          </div>

          {/* 窄屏快捷操作行 */}
          <div className="flex items-center justify-between gap-1 md:hidden">
            <FavoriteButton
              className="sm:hidden"
              entityId={currentTrack.id}
              entityType="TRACK"
              label={currentTrack.title}
              meta={{ track: currentTrack }}
              size="icon-xs"
            />
            <div className="ms-auto flex items-center gap-1">
              <Button
                aria-label={`播放模式：${playModeLabel}`}
                onClick={cyclePlayMode}
                size="icon-xs"
                type="button"
                variant={playMode === 'repeat-all' ? 'ghost' : 'secondary'}
              >
                <PlayModeIcon aria-hidden="true" />
              </Button>
              <Button
                aria-label="歌词"
                onClick={() => setActiveDrawer('lyrics')}
                size="icon-xs"
                type="button"
                variant={lyricsOpen ? 'secondary' : 'ghost'}
              >
                <LyricsIcon aria-hidden="true" />
              </Button>
              <Button
                aria-label={`播放队列（${queue.length}）`}
                onClick={() => setActiveDrawer('queue')}
                size="xs"
                type="button"
                variant={queueOpen ? 'secondary' : 'ghost'}
              >
                <QueueMusicIcon aria-hidden="true" />
                <span className="tabular-nums">{queue.length}</span>
              </Button>
              <Button
                aria-label="关闭播放器"
                onClick={closePlayer}
                size="icon-xs"
                type="button"
                variant="ghost"
              >
                <CloseIcon aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 播放队列抽屉 */}
      <Drawer
        onOpenChange={(open) =>
          setActiveDrawer((prev) =>
            open ? 'queue' : prev === 'queue' ? null : prev,
          )
        }
        open={queueOpen}
        position="right"
      >
        <DrawerPopup showCloseButton variant="inset">
          <DrawerHeader>
            <DrawerTitle>播放队列</DrawerTitle>
            <DrawerDescription className="tabular-nums">
              共 {queue.length} 首曲目
            </DrawerDescription>
          </DrawerHeader>
          <DrawerPanel>
            <SegmentedList>
              {queue.map((item, index) => {
                const isActive = index === currentIndex
                return (
                  <SegmentedListItem
                    className={cn(isActive && 'bg-selected text-selected-foreground')}
                    key={`${item.id}-${index}`}
                    title={
                      <button
                        className="flex w-full min-w-0 cursor-pointer items-center gap-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
                        onClick={() => jumpToIndex(index)}
                        type="button"
                      >
                        <ArtworkImage
                          artworkId={item.artworkId}
                          className="size-9 rounded-[10px]"
                          kind="track"
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span
                            className={cn(
                              'truncate text-sm',
                              isActive
                                ? 'font-semibold text-selected-foreground'
                                : 'font-medium text-foreground',
                            )}
                          >
                            {item.title}
                          </span>
                          <span
                            className={cn(
                              'truncate font-normal text-xs',
                              isActive
                                ? 'text-selected-foreground/80'
                                : 'text-muted-foreground',
                            )}
                          >
                            {item.displayArtist}
                          </span>
                        </span>
                      </button>
                    }
                    trailing={
                      <span className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'text-xs tabular-nums',
                            isActive
                              ? 'text-selected-foreground/80'
                              : 'text-muted-foreground',
                          )}
                        >
                          {formatTrackDuration(item.durationMs)}
                        </span>
                        <Button
                          aria-label={`移除「${item.title}」`}
                          onClick={() => removeFromQueue(index)}
                          size="icon-xs"
                          type="button"
                          variant="ghost"
                        >
                          <CloseIcon aria-hidden="true" />
                        </Button>
                      </span>
                    }
                  />
                )
              })}
            </SegmentedList>
          </DrawerPanel>
          <DrawerFooter>
            <Button
              onClick={() => {
                clearQueue()
                setActiveDrawer(null)
              }}
              type="button"
              variant="destructive-outline"
            >
              <DeleteOutlineIcon aria-hidden="true" />
              清空队列
            </Button>
            <DrawerClose render={<Button type="button" variant="ghost" />}>
              关闭
            </DrawerClose>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>

      <LyricsDrawer
        onOpenChange={(open) =>
          setActiveDrawer((prev) =>
            open ? 'lyrics' : prev === 'lyrics' ? null : prev,
          )
        }
        open={lyricsOpen}
      />

      <TrackDetailDrawer
        onOpenChange={(open) =>
          setActiveDrawer((prev) =>
            open ? 'detail' : prev === 'detail' ? null : prev,
          )
        }
        open={detailOpen}
        trackId={detailTrackId}
        user={user}
      />
    </>
  )
}
