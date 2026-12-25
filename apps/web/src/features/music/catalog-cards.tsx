import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type { AlbumResponse, ArtistResponse } from '@miusk/shared'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'
import { usePlayer } from '@/features/player/player-context'
import { formatClientError } from '@/lib/format'
import { cn } from '@/lib/utils'
import { getAlbumDetailFn } from '@/server/catalog.functions'
import { ArtworkImage } from './artwork'
import { FavoriteButton } from './favorite-button'

interface AlbumCardProps {
  album: AlbumResponse
  className?: string
}

export function AlbumCard({ album, className }: AlbumCardProps) {
  const { playQueue } = usePlayer()
  const fetchAlbum = useServerFn(getAlbumDetailFn)
  const [loadingPlay, setLoadingPlay] = useState(false)

  const handleQuickPlay = async (event: React.MouseEvent<HTMLButtonElement>) => {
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

  return (
    <div
      className={cn(
        'group flex flex-col gap-2.5 rounded-[20px] bg-card p-2.5 transition-[background-color,border-radius] duration-250 ease-spring hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_3%)]',
        className,
      )}
    >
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

        <FavoriteButton
          className="absolute top-2 end-2 bg-popover/85 opacity-0 backdrop-blur-sm transition-opacity duration-200 aria-pressed:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100"
          entityId={album.id}
          entityType="ALBUM"
          label={album.title}
          meta={{ album }}
          size="icon-xs"
          variant="ghost"
        />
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
        <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
          <span className="truncate" title={album.displayArtist}>
            {album.displayArtist}
          </span>
          {album.year != null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 tabular-nums">{album.year}</span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

interface ArtistCardProps {
  artist: ArtistResponse
  className?: string
}

export function ArtistCard({ artist, className }: ArtistCardProps) {
  return (
    <div
      className={cn(
        'group relative flex flex-col items-center gap-3 rounded-[20px] bg-card p-3.5 text-center transition-[background-color,border-radius] duration-250 ease-spring hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_3%)]',
        className,
      )}
    >
      <FavoriteButton
        className="absolute top-2.5 end-2.5 opacity-0 transition-opacity duration-200 aria-pressed:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100"
        entityId={artist.id}
        entityType="ARTIST"
        label={artist.name}
        meta={{ artist }}
        size="icon-xs"
        variant="ghost"
      />

      <Link
        aria-label={`查看艺术家「${artist.name}」`}
        className="block aspect-square w-full max-w-36 overflow-hidden rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        params={{ artistId: artist.id }}
        to="/artists/$artistId"
      >
        <ArtworkImage
          artworkId={artist.artworkId}
          className="size-full"
          kind="artist"
          shape="circle"
        />
      </Link>

      <div className="flex w-full min-w-0 flex-col gap-0.5">
        <Link
          className="truncate font-medium text-foreground text-sm outline-none hover:underline focus-visible:underline"
          params={{ artistId: artist.id }}
          title={artist.name}
          to="/artists/$artistId"
        >
          {artist.name}
        </Link>
        <span className="truncate text-muted-foreground text-xs tabular-nums">
          {artist.albumCount} 张专辑 · {artist.trackCount} 首曲目
        </span>
      </div>
    </div>
  )
}
