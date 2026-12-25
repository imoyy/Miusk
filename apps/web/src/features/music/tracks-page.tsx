import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type {
  GenreResponse,
  LibraryResponse,
  TrackResponse,
  UserProfileResponse,
} from '@miusk/shared'
import ArrowDownIcon from '~icons/material-symbols/arrow-downward-rounded'
import ArrowUpIcon from '~icons/material-symbols/arrow-upward-rounded'
import CloseIcon from '~icons/material-symbols/close-rounded'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import { TrackIcon } from '@/components/icons'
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
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { usePlayer } from '@/features/player/player-context'
import { AddToPlaylistDialog } from './add-to-playlist-dialog'
import type { BrowseScope, SortOrder } from './albums-page'
import { PaginationBar } from './pagination-bar'
import { TrackDetailDrawer } from './track-detail-drawer'
import { TrackTable } from './track-table'
import { useFavorites } from './use-favorites'

export type TrackSort =
  | 'title'
  | 'artist'
  | 'year'
  | 'duration'
  | 'bitrate'
  | 'recent'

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
    (sort === 'recent' || sort === 'year' || sort === 'bitrate' ? 'desc' : 'asc')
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

  const libraryItems = [
    { value: '', label: '全部曲库' },
    ...libraries.map((lib) => ({ value: lib.id, label: lib.name })),
  ]

  const genreItems = [
    { value: '', label: '全部流派' },
    ...genres.map((genre) => ({ value: genre.id, label: genre.name })),
  ]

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
      {/* 筛选工具栏 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:max-w-xs" variant="pill">
            <InputGroupInput
              aria-label="搜索曲目"
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="搜索"
              size="sm"
              type="search"
              value={searchInput}
            />
            <InputGroupAddon align="inline-start">
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
          </InputGroup>

          <ConnectedButtonGroup<BrowseScope>
            aria-label="曲目范围"
            onValueChange={(nextScope) =>
              updateSearch({ scope: nextScope, page: undefined })
            }
            value={scope}
          >
            <ConnectedButtonGroupItem value="all">全部</ConnectedButtonGroupItem>
            <ConnectedButtonGroupItem value="favorites">
              收藏
            </ConnectedButtonGroupItem>
          </ConnectedButtonGroup>

          {scope === 'all' && libraries.length > 1 && (
            <Select
              items={libraryItems}
              onValueChange={(val) =>
                updateSearch({ libraryId: val || undefined, page: undefined })
              }
              value={libraryId}
            >
              <SelectTrigger aria-label="筛选曲库" className="w-36" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {libraryItems.map((item) => (
                  <SelectItem key={item.value || '__all__'} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          )}

          {scope === 'all' && genres.length > 0 && (
            <Select
              items={genreItems}
              onValueChange={(val) =>
                updateSearch({ genreId: val || undefined, page: undefined })
              }
              value={genreId}
            >
              <SelectTrigger aria-label="筛选流派" className="w-36" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {genreItems.map((item) => (
                  <SelectItem key={item.value || '__all__'} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          )}

          {scope === 'all' && (
            <div className="inline-flex items-center gap-1.5">
              <Select
                items={TRACK_SORT_ITEMS}
                onValueChange={(val) => {
                  if (!val) return
                  const nextSort = val as TrackSort
                  const defaultOrder: SortOrder =
                    nextSort === 'recent' ||
                    nextSort === 'year' ||
                    nextSort === 'bitrate'
                      ? 'desc'
                      : 'asc'
                  updateSearch({
                    sort: nextSort,
                    order: defaultOrder,
                    page: undefined,
                  })
                }}
                value={sort}
              >
                <SelectTrigger aria-label="排序方式" className="w-28" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {TRACK_SORT_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label={order === 'asc' ? '切换为降序' : '切换为升序'}
                      onClick={() =>
                        updateSearch({
                          order: order === 'asc' ? 'desc' : 'asc',
                          page: undefined,
                        })
                      }
                      size="icon-sm"
                      type="button"
                      variant="secondary"
                    />
                  }
                >
                  {order === 'asc' ? (
                    <ArrowUpIcon aria-hidden="true" />
                  ) : (
                    <ArrowDownIcon aria-hidden="true" />
                  )}
                </TooltipTrigger>
                <TooltipPopup>
                  {order === 'asc' ? '当前升序，点击降序' : '当前降序，点击升序'}
                </TooltipPopup>
              </Tooltip>
            </div>
          )}

          {hasFilters && (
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
              variant="ghost"
            >
              <CloseIcon aria-hidden="true" />
              清除
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-muted-foreground text-xs tabular-nums">
            共 {displayedTotal.toLocaleString('zh-CN')} 首曲目
          </span>
          <Button
            disabled={displayedTracks.length === 0}
            onClick={() => playQueue(displayedTracks, 0)}
            size="sm"
            type="button"
          >
            <PlayIcon aria-hidden="true" />
            播放当前列表
          </Button>
        </div>
      </div>

      {/* 曲目列表 */}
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
