import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type {
  PlayedAlbumResponse,
  PlayedTrackResponse,
  TrackResponse,
} from '@miusk/shared'
import PauseIcon from '~icons/material-symbols/pause-rounded'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import { AlbumIcon, TrackIcon } from '@/components/icons'
import { Button } from '@/components/ui/button'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  SegmentedList,
  SegmentedListItem,
} from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { ArtworkImage } from '@/features/music/artwork'
import { usePlayer } from '@/features/player/player-context'
import {
  formatClientError,
  formatShortDateTime,
  formatTrackDuration,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import { getAlbumDetailFn } from '@/server/catalog.functions'

type ListeningKind = 'tracks' | 'albums'
type ListeningMode = 'recent' | 'frequent'

interface ListeningOverviewProps {
  recentTracks: PlayedTrackResponse[]
  recentAlbums: PlayedAlbumResponse[]
  frequentTracks: PlayedTrackResponse[]
  frequentAlbums: PlayedAlbumResponse[]
  hasLibraryTracks: boolean
  onSelectTrack: (trackId: string) => void
}

export function ListeningOverview({
  recentTracks,
  recentAlbums,
  frequentTracks,
  frequentAlbums,
  hasLibraryTracks,
  onSelectTrack,
}: ListeningOverviewProps) {
  const [recentKind, setRecentKind] = useState<ListeningKind>('tracks')
  const [frequentKind, setFrequentKind] = useState<ListeningKind>('tracks')

  const hasAnyHistory =
    recentTracks.length > 0 ||
    recentAlbums.length > 0 ||
    frequentTracks.length > 0 ||
    frequentAlbums.length > 0

  if (!hasAnyHistory) {
    return (
      <section className="flex flex-col gap-3">
        <h2 className="font-medium text-base text-primary">听歌记录</h2>
        <div className="rounded-[20px] bg-card">
          <Empty className="py-10 md:py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TrackIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">暂无播放记录</EmptyTitle>
              <EmptyDescription>
                播放曲库中的音乐后，最近播放与常听内容会显示在这里。
              </EmptyDescription>
            </EmptyHeader>
            {hasLibraryTracks && (
              <EmptyContent>
                <Button
                  render={<Link to="/tracks" />}
                  size="sm"
                  variant="secondary"
                >
                  浏览曲目
                </Button>
              </EmptyContent>
            )}
          </Empty>
        </div>
      </section>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <ListeningColumn
        albums={recentAlbums}
        kind={recentKind}
        mode="recent"
        onKindChange={setRecentKind}
        onSelectTrack={onSelectTrack}
        title="最近播放"
        tracks={recentTracks}
      />
      <ListeningColumn
        albums={frequentAlbums}
        kind={frequentKind}
        mode="frequent"
        onKindChange={setFrequentKind}
        onSelectTrack={onSelectTrack}
        title="常听"
        tracks={frequentTracks}
      />
    </div>
  )
}

interface ListeningColumnProps {
  title: string
  mode: ListeningMode
  kind: ListeningKind
  onKindChange: (kind: ListeningKind) => void
  tracks: PlayedTrackResponse[]
  albums: PlayedAlbumResponse[]
  onSelectTrack: (trackId: string) => void
}

function ListeningColumn({
  title,
  mode,
  kind,
  onKindChange,
  tracks,
  albums,
  onSelectTrack,
}: ListeningColumnProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-medium text-base text-primary">{title}</h2>
        <ConnectedButtonGroup<ListeningKind>
          aria-label={`${title}维度`}
          onValueChange={(value) => onKindChange(value)}
          size="sm"
          value={kind}
        >
          <ConnectedButtonGroupItem value="tracks">
            曲目
          </ConnectedButtonGroupItem>
          <ConnectedButtonGroupItem value="albums">
            专辑
          </ConnectedButtonGroupItem>
        </ConnectedButtonGroup>
      </div>

      {kind === 'tracks' ? (
        <PlayedTrackList
          items={tracks}
          mode={mode}
          onSelectTrack={onSelectTrack}
        />
      ) : (
        <PlayedAlbumGrid items={albums} mode={mode} />
      )}
    </section>
  )
}

function PlayedTrackList({
  items,
  mode,
  onSelectTrack,
}: {
  items: PlayedTrackResponse[]
  mode: ListeningMode
  onSelectTrack: (trackId: string) => void
}) {
  const { currentTrack, isPlaying, playTrack, togglePlay } = usePlayer()

  if (items.length === 0) {
    return (
      <div className="rounded-[20px] bg-card">
        <Empty className="py-10 md:py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TrackIcon />
            </EmptyMedia>
            <EmptyTitle className="text-base">暂无曲目播放记录</EmptyTitle>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }

  const queue: TrackResponse[] = items.map((item) => item.track)

  return (
    <SegmentedList>
      {items.map((item) => {
        const { track } = item
        const isCurrent = currentTrack?.id === track.id
        const isCurrentPlaying = isCurrent && isPlaying
        const subtitle = item.albumTitle
          ? `${track.displayArtist} · ${item.albumTitle}`
          : track.displayArtist

        return (
          <SegmentedListItem
            className="group"
            key={track.id}
            title={
              <div className="flex min-w-0 items-center gap-3">
                <button
                  aria-label={
                    isCurrentPlaying
                      ? `暂停「${track.title}」`
                      : `播放「${track.title}」`
                  }
                  className="relative block size-10 shrink-0 cursor-pointer overflow-hidden rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    if (isCurrent) togglePlay()
                    else playTrack(track, queue)
                  }}
                  type="button"
                >
                  <ArtworkImage
                    artworkId={track.artworkId}
                    className="size-10 rounded-[10px]"
                    kind="track"
                    thumbnail
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity',
                      isCurrent
                        ? 'opacity-100'
                        : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100',
                    )}
                  >
                    {isCurrentPlaying ? (
                      <PauseIcon className="size-5" />
                    ) : (
                      <PlayIcon className="size-5" />
                    )}
                  </span>
                </button>
                <button
                  className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 rounded-lg text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onSelectTrack(track.id)}
                  type="button"
                >
                  <span
                    className={cn(
                      'truncate font-medium text-sm hover:underline',
                      isCurrent && 'text-primary',
                    )}
                    title={track.title}
                  >
                    {track.title}
                  </span>
                  <span
                    className="truncate font-normal text-muted-foreground text-xs"
                    title={subtitle}
                  >
                    {subtitle}
                  </span>
                </button>
              </div>
            }
            trailing={
              <span className="flex items-center gap-2.5 whitespace-nowrap text-xs tabular-nums">
                {mode === 'frequent' ? (
                  <>
                    <span className="font-medium text-foreground">
                      {item.playCount.toLocaleString('zh-CN')} 次
                    </span>
                    <span className="hidden text-muted-foreground sm:inline">
                      {formatTrackDuration(track.durationMs)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-muted-foreground">
                      {formatShortDateTime(item.lastPlayedAt)}
                    </span>
                    <span className="hidden text-muted-foreground sm:inline">
                      {formatTrackDuration(track.durationMs)}
                    </span>
                  </>
                )}
              </span>
            }
          />
        )
      })}
    </SegmentedList>
  )
}

function PlayedAlbumGrid({
  items,
  mode,
}: {
  items: PlayedAlbumResponse[]
  mode: ListeningMode
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-[20px] bg-card">
        <Empty className="py-10 md:py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AlbumIcon />
            </EmptyMedia>
            <EmptyTitle className="text-base">暂无专辑播放记录</EmptyTitle>
            <EmptyDescription>
              已播放的曲目未归属专辑时，专辑统计暂不展示。
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <PlayedAlbumCard item={item} key={item.album.id} mode={mode} />
      ))}
    </div>
  )
}

function PlayedAlbumCard({
  item,
  mode,
}: {
  item: PlayedAlbumResponse
  mode: ListeningMode
}) {
  const { album } = item
  const { playQueue } = usePlayer()
  const fetchAlbum = useServerFn(getAlbumDetailFn)
  const [loadingPlay, setLoadingPlay] = useState(false)

  const handleQuickPlay = async (
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault()
    event.stopPropagation()
    if (loadingPlay) return
    setLoadingPlay(true)
    try {
      const result = await fetchAlbum({ data: { id: album.id } })
      if (!result.ok) {
        toastManager.add({
          title: '播放失败',
          description: formatLibraryError(result.error),
          type: 'error',
        })
        return
      }
      if (result.data.tracks.length === 0) {
        toastManager.add({ title: '该专辑暂无可播放曲目', type: 'info' })
        return
      }
      playQueue(result.data.tracks, 0)
    } catch (error) {
      toastManager.add({
        title: '播放失败',
        description: formatClientError(error, '无法读取专辑曲目'),
        type: 'error',
      })
    } finally {
      setLoadingPlay(false)
    }
  }

  const statText =
    mode === 'frequent'
      ? `${item.playCount.toLocaleString('zh-CN')} 次播放`
      : formatShortDateTime(item.lastPlayedAt)

  return (
    <div className="group flex flex-col gap-2 rounded-[20px] bg-card p-2.5 transition-[background-color,border-radius] duration-250 ease-spring hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_3%)]">
      <div className="relative aspect-square w-full overflow-hidden rounded-[14px]">
        <Link
          aria-label={`查看专辑「${album.title}」`}
          className="block size-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          params={{ albumId: album.id }}
          to="/albums/$albumId"
        >
          <ArtworkImage
            artworkId={album.artworkId}
            className="size-full rounded-[14px]"
            kind="album"
          />
        </Link>
        <Button
          aria-label={`播放专辑「${album.title}」`}
          className="absolute end-2 bottom-2 translate-y-1 opacity-0 shadow-lg/20 transition-[opacity,translate,border-radius] duration-200 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100"
          loading={loadingPlay}
          onClick={handleQuickPlay}
          size="icon-sm"
          type="button"
        >
          <PlayIcon aria-hidden="true" />
        </Button>
      </div>

      <div className="flex min-w-0 flex-col gap-0.5 px-1 pb-0.5">
        <Link
          className="truncate font-medium text-foreground text-sm outline-none hover:underline focus-visible:underline"
          params={{ albumId: album.id }}
          title={album.title}
          to="/albums/$albumId"
        >
          {album.title}
        </Link>
        <span
          className="truncate text-muted-foreground text-xs"
          title={album.displayArtist}
        >
          {album.displayArtist}
        </span>
        <span className="truncate text-muted-foreground/85 text-xs tabular-nums">
          {statText}
        </span>
      </div>
    </div>
  )
}
