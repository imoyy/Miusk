import { useState } from 'react'
import type {
  ArtistDetailResponse,
  TrackResponse,
  UserProfileResponse,
} from '@miusk/shared'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import ShuffleIcon from '~icons/material-symbols/shuffle-rounded'
import { Button } from '@/components/ui/button'
import { usePlayer } from '@/features/player/player-context'
import { AddToPlaylistDialog } from './add-to-playlist-dialog'
import { ArtworkImage } from './artwork'
import { AlbumCard } from './catalog-cards'
import { FavoriteButton } from './favorite-button'
import { TrackDetailDrawer } from './track-detail-drawer'
import { shuffleTracks } from './track-row-utils'
import { TrackTable } from './track-table'

interface ArtistDetailPageProps {
  detail: ArtistDetailResponse
  user: UserProfileResponse
}

export function ArtistDetailPage({ detail, user }: ArtistDetailPageProps) {
  const { artist, albums, tracks } = detail
  const { playQueue } = usePlayer()

  const [detailTrackId, setDetailTrackId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [playlistTrack, setPlaylistTrack] = useState<TrackResponse | null>(null)
  const [playlistDialogOpen, setPlaylistDialogOpen] = useState(false)

  const openTrackDetail = (trackId: string) => {
    setDetailTrackId(trackId)
    setDetailOpen(true)
  }

  const openAddToPlaylist = (track: TrackResponse) => {
    setPlaylistTrack(track)
    setPlaylistDialogOpen(true)
  }

  return (
    <div className="flex flex-col gap-8">
      {/* 艺术家头部 */}
      <section className="flex flex-col gap-5 rounded-[24px] bg-card p-5 sm:flex-row sm:items-end sm:gap-6 sm:p-6">
        <ArtworkImage
          artworkId={artist.artworkId}
          className="size-36 sm:size-44"
          kind="artist"
          shape="circle"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 className="font-heading font-semibold text-2xl leading-tight tracking-tight sm:text-3xl">
              {artist.name}
            </h2>
            <span className="text-muted-foreground text-sm tabular-nums">
              {artist.albumCount} 张专辑 · {artist.trackCount} 首曲目
            </span>
            {artist.biography && (
              <p className="mt-1 line-clamp-4 max-w-3xl text-muted-foreground text-sm leading-relaxed">
                {artist.biography}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              disabled={tracks.length === 0}
              onClick={() => playQueue(tracks, 0)}
              type="button"
            >
              <PlayIcon aria-hidden="true" />
              播放全部曲目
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
              entityId={artist.id}
              entityType="ARTIST"
              label={artist.name}
              meta={{ artist }}
              showLabel
              size="default"
              variant="secondary"
            />
          </div>
        </div>
      </section>

      {/* 关联专辑 */}
      {albums.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-medium text-base text-primary">关联专辑</h3>
            <span className="text-muted-foreground text-xs tabular-nums">
              共 {albums.length} 张
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {albums.map((album) => (
              <AlbumCard album={album} key={album.id} />
            ))}
          </div>
        </section>
      )}

      {/* 曲目列表 */}
      {tracks.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-medium text-base text-primary">相关曲目</h3>
            <span className="text-muted-foreground text-xs tabular-nums">
              共 {tracks.length} 首
            </span>
          </div>
          <TrackTable
            onAddToPlaylist={openAddToPlaylist}
            onInspectTrack={openTrackDetail}
            showArtist={false}
            showYear
            tracks={tracks}
          />
        </section>
      )}

      <TrackDetailDrawer
        onOpenChange={setDetailOpen}
        open={detailOpen}
        trackId={detailTrackId}
        user={user}
      />

      {playlistTrack && (
        <AddToPlaylistDialog
          onOpenChange={setPlaylistDialogOpen}
          open={playlistDialogOpen}
          title={playlistTrack.title}
          trackIds={[playlistTrack.id]}
          user={user}
        />
      )}
    </div>
  )
}
