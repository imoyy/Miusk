import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { AlbumResponse, GenreResponse } from '@miusk/shared'
import ArrowDownIcon from '~icons/material-symbols/arrow-downward-rounded'
import ArrowUpIcon from '~icons/material-symbols/arrow-upward-rounded'
import CloseIcon from '~icons/material-symbols/close-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import { AlbumIcon } from '@/components/icons'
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
import { AlbumCard } from './catalog-cards'
import { PaginationBar } from './pagination-bar'
import { useFavorites } from './use-favorites'

export type AlbumSort = 'title' | 'artist' | 'year' | 'tracks' | 'recent'
export type SortOrder = 'asc' | 'desc'
export type BrowseScope = 'all' | 'favorites'

export interface AlbumsSearchParams {
  q?: string
  genreId?: string
  sort?: AlbumSort
  order?: SortOrder
  scope?: BrowseScope
  page?: number
}

const ALBUM_SORT_ITEMS: Array<{ value: AlbumSort; label: string }> = [
  { value: 'title', label: '名称' },
  { value: 'artist', label: '艺术家' },
  { value: 'year', label: '年份' },
  { value: 'tracks', label: '曲目数' },
  { value: 'recent', label: '最近添加' },
]

export const ALBUMS_PAGE_SIZE = 36

interface AlbumsPageProps {
  albums: AlbumResponse[]
  total: number
  genres: GenreResponse[]
  search: AlbumsSearchParams
}

export function AlbumsPage({ albums, total, genres, search }: AlbumsPageProps) {
  const navigate = useNavigate({ from: '/albums/' })
  const { favorites, isLoading: favoritesLoading } = useFavorites()

  const scope: BrowseScope = search.scope ?? 'all'
  const sort: AlbumSort = search.sort ?? 'title'
  const order: SortOrder =
    search.order ?? (sort === 'recent' || sort === 'year' ? 'desc' : 'asc')
  const page = search.page ?? 1
  const genreId = search.genreId ?? ''

  const [searchInput, setSearchInput] = useState(search.q ?? '')

  useEffect(() => {
    setSearchInput(search.q ?? '')
  }, [search.q])

  const updateSearch = (patch: Partial<AlbumsSearchParams>) => {
    void navigate({
      search: (prev) => {
        const next: AlbumsSearchParams = { ...prev, ...patch }
        if (!next.q?.trim()) delete next.q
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

  const genreItems = [
    { value: '', label: '全部流派' },
    ...genres.map((genre) => ({ value: genre.id, label: genre.name })),
  ]

  const isSearching = Boolean(search.q?.trim())
  const hasFilters = Boolean(search.q?.trim() || genreId)

  const displayedAlbums =
    scope === 'favorites'
      ? favorites.albums.filter((album) => {
          const q = searchInput.trim().toLowerCase()
          if (!q) return true
          return (
            album.title.toLowerCase().includes(q) ||
            album.displayArtist.toLowerCase().includes(q)
          )
        })
      : albums

  const displayedTotal = scope === 'favorites' ? displayedAlbums.length : total

  return (
    <div className="flex flex-col gap-5">
      {/* 筛选工具栏 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:max-w-xs" variant="pill">
            <InputGroupInput
              aria-label="搜索专辑"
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
            aria-label="专辑范围"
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

          {scope === 'all' && !isSearching && genres.length > 0 && (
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

          {scope === 'all' && !isSearching && (
            <div className="inline-flex items-center gap-1.5">
              <Select
                items={ALBUM_SORT_ITEMS}
                onValueChange={(val) => {
                  if (!val) return
                  const nextSort = val as AlbumSort
                  const defaultOrder: SortOrder =
                    nextSort === 'recent' || nextSort === 'year'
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
                  {ALBUM_SORT_ITEMS.map((item) => (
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
                updateSearch({ q: undefined, genreId: undefined, page: undefined })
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

        <span className="text-muted-foreground text-xs tabular-nums">
          共 {displayedTotal.toLocaleString('zh-CN')} 张专辑
        </span>
      </div>

      {/* 专辑网格 */}
      {scope === 'favorites' && favoritesLoading ? (
        <div className="rounded-[20px] bg-card py-16 text-center text-muted-foreground text-sm">
          正在加载收藏专辑…
        </div>
      ) : displayedAlbums.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <Empty className="py-14 md:py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlbumIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">
                {scope === 'favorites'
                  ? '暂无收藏专辑'
                  : hasFilters
                    ? '未找到匹配的专辑'
                    : '曲库中还没有专辑'}
              </EmptyTitle>
              <EmptyDescription>
                {scope === 'favorites'
                  ? '点击专辑封面右上角的爱心即可加入收藏。'
                  : hasFilters
                    ? '请尝试调整搜索词或清除筛选条件。'
                    : '完成曲库扫描后，专辑封面会显示在这里。'}
              </EmptyDescription>
            </EmptyHeader>
            {hasFilters && (
              <EmptyContent>
                <Button
                  onClick={() => {
                    setSearchInput('')
                    updateSearch({
                      q: undefined,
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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {displayedAlbums.map((album) => (
            <AlbumCard album={album} key={album.id} />
          ))}
        </div>
      )}

      {scope === 'all' && !isSearching && (
        <PaginationBar
          limit={ALBUMS_PAGE_SIZE}
          onPageChange={(nextPage) => updateSearch({ page: nextPage })}
          page={page}
          total={total}
        />
      )}
    </div>
  )
}
