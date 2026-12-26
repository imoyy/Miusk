import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type {
  GenreResponse,
  LibraryResponse,
  TrackResponse,
  UserProfileResponse,
} from '@miusk/shared'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import { TrackIcon } from '@/components/icons'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { usePlayer } from '@/features/player/player-context'
import { AddToPlaylistDialog } from './add-to-playlist-dialog'
import type { BrowseScope, SortOrder } from './albums-page'
import { BrowseToolbar } from './browse-toolbar'
import { PaginationBar } from './pagination-bar'
import { TrackDetailDrawer } from './track-detail-drawer'
import { TrackTable } from './track-table'
import { useFavorites } from './use-favorites'

export type TrackSort =
  'title' | 'artist' | 'year' | 'duration' | 'bitrate' | 'recent'

export interface TracksSearchParams {
  q?: string
  libraryId?: string
  genreId?: string
  sort?: TrackSort
  order?: SortOrder
  scope?: BrowseScope
  page?: number
}

const TRACK_SORT_ITEMS: Array<{ value: TrackSort; label: string }> = [
  { value: 'title', label: '曲名' },
  { value: 'artist', label: '艺术家' },
  { value: 'year', label: '年份' },
  { value: 'duration', label: '时长' },
  { value: 'bitrate', label: '码率' },
  { value: 'recent', label: '最近添加' },
]

export const TRACKS_PAGE_SIZE = 50

interface TracksPageProps {
  tracks: TrackResponse[]
  total: number
  libraries: LibraryResponse[]
  genres: GenreResponse[]
  search: TracksSearchParams
  user: UserProfileResponse
}

export function TracksPage({
  tracks,
  total,
  libraries,
  genres,
  search,
  user,
}: TracksPageProps) {
  const navigate = useNavigate({ from: '/tracks' })
  const { playQueue } = usePlayer()
  const { favorites, isLoading: favoritesLoading } = useFavorites()

  const scope: BrowseScope = search.scope ?? 'all'
  const sort: TrackSort = search.sort ?? 'title'
  const order: SortOrder =
    search.order ??
    (sort === 'recent' || sort === 'year' || sort === 'bitrate'
      ? 'desc'
      : 'asc')
  const page = search.page ?? 1
  const libraryId = search.libraryId ?? ''
  const genreId = search.genreId ?? ''

  const [searchInput, setSearchInput] = useState(search.q ?? '')
  const [detailTrackId, setDetailTrackId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [playlistTrack, setPlaylistTrack] = useState<TrackResponse | null>(null)
  const [playlistDialogOpen, setPlaylistDialogOpen] = useState(false)

  useEffect(() => {
    setSearchInput(search.q ?? '')
  }, [search.q])

  const updateSearch = (patch: Partial<TracksSearchParams>) => {
    void navigate({
      search: (prev) => {
        const next: TracksSearchParams = { ...prev, ...patch }
        if (!next.q?.trim()) delete next.q
        if (!next.libraryId) delete next.libraryId
        if (!next.genreId) delete next.genreId
        if (!next.sort || next.sort === 'title') delete next.sort
        if (!next.order) delete next.order
        if (!next.scope || next.scope === 'all') delete next.scope
        if (!next.page || next.page <= 1) delete next.page
        return next
      },
      replace: true,
    })
  }

  useEffect(() => {
    const trimmed = searchInput.trim()
    const current = (search.q ?? '').trim()
    if (trimmed === current) return
    const timer = window.setTimeout(() => {
      updateSearch({ q: trimmed || undefined, page: undefined })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput, search.q])

  const hasFilters = Boolean(search.q?.trim() || libraryId || genreId)

  const displayedTracks =
    scope === 'favorites'
      ? favorites.tracks.filter((track) => {
          const q = searchInput.trim().toLowerCase()
          if (!q) return true
          return (
            track.title.toLowerCase().includes(q) ||
            track.displayArtist.toLowerCase().includes(q)
          )
        })
      : tracks

  const displayedTotal = scope === 'favorites' ? displayedTracks.length : total

  const openTrackDetail = (trackId: string) => {
    setDetailTrackId(trackId)
    setDetailOpen(true)
  }

  const openAddToPlaylist = (track: TrackResponse) => {
    setPlaylistTrack(track)
    setPlaylistDialogOpen(true)
  }

  return (
    <div className="flex flex-col gap-5">
      <BrowseToolbar
        label="曲目"
        query={searchInput}
        onQueryChange={setSearchInput}
        favorites={scope === 'favorites'}
        onToggleFavorites={() =>
          updateSearch({
            scope: scope === 'all' ? 'favorites' : 'all',
            page: undefined,
          })
        }
        filters={
          scope === 'all'
            ? {
                libraries,
                genres,
                values: { libraryId, genreId },
                onChange: (patch) =>
                  updateSearch({ ...patch, page: undefined }),
              }
            : undefined
        }
        sortItems={scope === 'all' ? TRACK_SORT_ITEMS : []}
        sort={sort}
        order={order}
        onSortChange={(sort, order) =>
          updateSearch({ sort, order, page: undefined })
        }
        count={
          scope === 'favorites' && favoritesLoading
            ? '正在加载收藏…'
            : `${displayedTotal.toLocaleString('zh-CN')} 首曲目`
        }
        onClear={() => {
          setSearchInput('')
          updateSearch({
            q: undefined,
            libraryId: undefined,
            genreId: undefined,
            page: undefined,
          })
        }}
      >
        <Button
          aria-label="播放当前列表"
          disabled={displayedTracks.length === 0}
          onClick={() => playQueue(displayedTracks, 0)}
        >
          <PlayIcon aria-hidden="true" />
          播放
        </Button>
      </BrowseToolbar>

      {scope === 'favorites' && favoritesLoading ? (
        <div className="rounded-[20px] bg-card py-16 text-center text-muted-foreground text-sm">
          正在加载收藏曲目…
        </div>
      ) : displayedTracks.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <Empty className="py-14 md:py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TrackIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">
                {scope === 'favorites'
                  ? '暂无收藏曲目'
                  : hasFilters
                    ? '未找到匹配的曲目'
                    : '曲库中还没有曲目'}
              </EmptyTitle>
              <EmptyDescription>
                {scope === 'favorites'
                  ? '点击任意曲目右侧的爱心即可加入收藏。'
                  : hasFilters
                    ? '请尝试调整搜索词或清除筛选条件。'
                    : '完成曲库扫描后，曲目会显示在这里。'}
              </EmptyDescription>
            </EmptyHeader>
            {hasFilters && (
              <EmptyContent>
                <Button
                  onClick={() => {
                    setSearchInput('')
                    updateSearch({
                      q: undefined,
                      libraryId: undefined,
                      genreId: undefined,
                      page: undefined,
                    })
                  }}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  清除筛选
                </Button>
              </EmptyContent>
            )}
          </Empty>
        </div>
      ) : (
        <TrackTable
          onAddToPlaylist={openAddToPlaylist}
          onInspectTrack={openTrackDetail}
          showYear
          tracks={displayedTracks}
        />
      )}

      {scope === 'all' && (
        <PaginationBar
          limit={TRACKS_PAGE_SIZE}
          onPageChange={(nextPage) => updateSearch({ page: nextPage })}
          page={page}
          total={total}
        />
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
