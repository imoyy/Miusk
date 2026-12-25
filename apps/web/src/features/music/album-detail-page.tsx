import { Fragment, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import type {
  AlbumDetailResponse,
  TrackResponse,
  UserProfileResponse,
} from '@miusk/shared'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import PlaylistAddIcon from '~icons/material-symbols/playlist-add-rounded'
import ShuffleIcon from '~icons/material-symbols/shuffle-rounded'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { TrackIcon } from '@/components/icons'
import { usePlayer } from '@/features/player/player-context'
import { formatTotalDuration } from '@/lib/format'
import { AddToPlaylistDialog } from './add-to-playlist-dialog'
import { ArtworkImage } from './artwork'
import { FavoriteButton } from './favorite-button'
import { TrackDetailDrawer } from './track-detail-drawer'
import { shuffleTracks } from './track-row-utils'
import { TrackTable } from './track-table'

interface AlbumDetailPageProps {
  detail: AlbumDetailResponse
  user: UserProfileResponse
}

export function AlbumDetailPage({ detail, user }: AlbumDetailPageProps) {
  const { album, artists, genres, tracks } = detail
  const { playQueue } = usePlayer()

  const [detailTrackId, setDetailTrackId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [playlistTrackIds, setPlaylistTrackIds] = useState<string[]>([])
  const [playlistTitle, setPlaylistTitle] = useState<string | undefined>()
  const [playlistDialogOpen, setPlaylistDialogOpen] = useState(false)

  const discGroups = useMemo(() => {
    const groups = new Map<number, TrackResponse[]>()
    for (const track of tracks) {
      const disc = track.discNumber || 1
      const list = groups.get(disc)
      if (list) list.push(track)
      else groups.set(disc, [track])
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0])
  }, [tracks])

  const hasMultipleDiscs = discGroups.length > 1 || album.discTotal > 1

  const openTrackDetail = (trackId: string) => {
    setDetailTrackId(trackId)
    setDetailOpen(true)
  }

  const openAddTrackToPlaylist = (track: TrackResponse) => {
    setPlaylistTrackIds([track.id])
    setPlaylistTitle(track.title)
    setPlaylistDialogOpen(true)
  }

  const openAddAlbumToPlaylist = () => {
    setPlaylistTrackIds(tracks.map((track) => track.id))
    setPlaylistTitle(album.title)
    setPlaylistDialogOpen(true)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 专辑头图与操作区 */}
      <section className="flex flex-col gap-5 rounded-[24px] bg-card p-5 sm:flex-row sm:items-end sm:gap-6 sm:p-6">
        <ArtworkImage
          artworkId={album.artworkId}
          className="size-40 rounded-[18px] shadow-md/10 sm:size-48"
          kind="album"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 className="font-heading font-semibold text-2xl leading-tight tracking-tight sm:text-3xl">
              {album.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-sm">
              {artists.length > 0 ? (
                <span>
                  {artists.map((artist, index) => (
                    <Fragment key={`${artist.artistId}-${index}`}>
                      {index > 0 && ' · '}
                      <Link
                        className="font-medium text-foreground hover:underline"
                        params={{ artistId: artist.artistId }}
                        to="/artists/$artistId"
                      >
                        {artist.name}
                      </Link>
                    </Fragment>
                  ))}
                </span>
              ) : album.primaryArtistId ? (
                <Link
                  className="font-medium text-foreground hover:underline"
                  params={{ artistId: album.primaryArtistId }}
                  to="/artists/$artistId"
                >
                  {album.displayArtist}
                </Link>
              ) : (
                <span className="font-medium text-foreground">
                  {album.displayArtist}
                </span>
              )}
              {(album.releaseDate || album.year) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {album.releaseDate ?? album.year}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{album.trackCount} 首曲目</span>
              {album.totalDurationMs > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatTotalDuration(album.totalDurationMs)}
                  </span>
                </>
              )}
            </div>

            {genres.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {genres.map((genre) => (
                  <Badge
                    key={genre.id}
                    render={
                      <Link search={{ genreId: genre.id }} to="/albums" />
                    }
                    size="sm"
                    variant="secondary"
                  >
                    {genre.name}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              disabled={tracks.length === 0}
              onClick={() => playQueue(tracks, 0)}
              type="button"
            >
              <PlayIcon aria-hidden="true" />
              播放全部
            </Button>
            <Button
              disabled={tracks.length === 0}
              onClick={() => playQueue(shuffleTracks(tracks), 0)}
              type="button"
              variant="secondary"
            >
              <ShuffleIcon aria-hidden="true" />
              随机播放
            </Button>
            <FavoriteButton
              entityId={album.id}
              entityType="ALBUM"
              label={album.title}
              meta={{ album }}
              showLabel
              size="default"
              variant="secondary"
            />
            <Button
              disabled={tracks.length === 0}
              onClick={openAddAlbumToPlaylist}
              type="button"
              variant="secondary"
            >
              <PlaylistAddIcon aria-hidden="true" />
              添加到歌单
            </Button>
          </div>
        </div>
      </section>

      {/* 曲目列表 */}
      {tracks.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TrackIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">该专辑暂无曲目</EmptyTitle>
            </EmptyHeader>
          </Empty>
        </div>
      ) : hasMultipleDiscs ? (
        <div className="flex flex-col gap-6">
          {discGroups.map(([discNumber, discTracks]) => {
            const subtitle = discTracks.find((item) => item.discSubtitle)?.discSubtitle
            return (
              <section className="flex flex-col gap-2.5" key={discNumber}>
                <h3 className="px-1 font-medium text-muted-foreground text-sm">
                  第 {discNumber} 碟{subtitle ? ` · ${subtitle}` : ''}
                </h3>
                <TrackTable
                  mode="trackNumber"
                  onAddToPlaylist={openAddTrackToPlaylist}
                  onInspectTrack={openTrackDetail}
                  queueTracks={tracks}
                  showAlbumLink={false}
                  showArtist={album.isCompilation}
                  tracks={discTracks}
                />
              </section>
            )
          })}
        </div>
      ) : (
        <TrackTable
          mode="trackNumber"
          onAddToPlaylist={openAddTrackToPlaylist}
          onInspectTrack={openTrackDetail}
          queueTracks={tracks}
          showAlbumLink={false}
          showArtist={album.isCompilation}
          tracks={tracks}
        />
      )}

      <TrackDetailDrawer
        onOpenChange={setDetailOpen}
        open={detailOpen}
        trackId={detailTrackId}
        user={user}
      />

      <AddToPlaylistDialog
        onOpenChange={setPlaylistDialogOpen}
        open={playlistDialogOpen}
        title={playlistTitle}
        trackIds={playlistTrackIds}
        user={user}
      />
    </div>
  )
}
