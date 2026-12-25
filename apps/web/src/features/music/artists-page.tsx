import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { ArtistResponse } from '@miusk/shared'
import ArrowDownIcon from '~icons/material-symbols/arrow-downward-rounded'
import ArrowUpIcon from '~icons/material-symbols/arrow-upward-rounded'
import CloseIcon from '~icons/material-symbols/close-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import { ArtistIcon } from '@/components/icons'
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
import type { BrowseScope, SortOrder } from './albums-page'
import { ArtistCard } from './catalog-cards'
import { PaginationBar } from './pagination-bar'
import { useFavorites } from './use-favorites'

export type ArtistSort = 'name' | 'albums' | 'tracks' | 'recent'

export interface ArtistsSearchParams {
  q?: string
  sort?: ArtistSort
  order?: SortOrder
  scope?: BrowseScope
  page?: number
}

const ARTIST_SORT_ITEMS: Array<{ value: ArtistSort; label: string }> = [
  { value: 'name', label: '名称' },
  { value: 'albums', label: '专辑数' },
  { value: 'tracks', label: '曲目数' },
  { value: 'recent', label: '最近添加' },
]

export const ARTISTS_PAGE_SIZE = 36

interface ArtistsPageProps {
  artists: ArtistResponse[]
  total: number
  search: ArtistsSearchParams
}

export function ArtistsPage({ artists, total, search }: ArtistsPageProps) {
  const navigate = useNavigate({ from: '/artists/' })
  const { favorites, isLoading: favoritesLoading } = useFavorites()

  const scope: BrowseScope = search.scope ?? 'all'
  const sort: ArtistSort = search.sort ?? 'name'
  const order: SortOrder =
    search.order ?? (sort === 'name' ? 'asc' : 'desc')
  const page = search.page ?? 1

  const [searchInput, setSearchInput] = useState(search.q ?? '')

  useEffect(() => {
    setSearchInput(search.q ?? '')
  }, [search.q])

  const updateSearch = (patch: Partial<ArtistsSearchParams>) => {
    void navigate({
      search: (prev) => {
        const next: ArtistsSearchParams = { ...prev, ...patch }
        if (!next.q?.trim()) delete next.q
        if (!next.sort || next.sort === 'name') delete next.sort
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

  const isSearching = Boolean(search.q?.trim())

  const displayedArtists =
    scope === 'favorites'
      ? favorites.artists.filter((artist) => {
          const q = searchInput.trim().toLowerCase()
          if (!q) return true
          return artist.name.toLowerCase().includes(q)
        })
      : artists

  const displayedTotal = scope === 'favorites' ? displayedArtists.length : total

  return (
    <div className="flex flex-col gap-5">
      {/* 工具栏 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:max-w-xs" variant="pill">
            <InputGroupInput
              aria-label="搜索艺术家"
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
            aria-label="艺术家范围"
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

          {scope === 'all' && !isSearching && (
            <div className="inline-flex items-center gap-1.5">
              <Select
                items={ARTIST_SORT_ITEMS}
                onValueChange={(val) => {
                  if (!val) return
                  const nextSort = val as ArtistSort
                  updateSearch({
                    sort: nextSort,
                    order: nextSort === 'name' ? 'asc' : 'desc',
                    page: undefined,
                  })
                }}
                value={sort}
              >
                <SelectTrigger aria-label="排序方式" className="w-28" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {ARTIST_SORT_ITEMS.map((item) => (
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

          {isSearching && (
            <Button
              onClick={() => {
                setSearchInput('')
                updateSearch({ q: undefined, page: undefined })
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
          共 {displayedTotal.toLocaleString('zh-CN')} 位艺术家
        </span>
      </div>

      {/* 艺术家网格 */}
      {scope === 'favorites' && favoritesLoading ? (
        <div className="rounded-[20px] bg-card py-16 text-center text-muted-foreground text-sm">
          正在加载收藏艺术家…
        </div>
      ) : displayedArtists.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <Empty className="py-14 md:py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ArtistIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">
                {scope === 'favorites'
                  ? '暂无收藏艺术家'
                  : isSearching
                    ? '未找到匹配的艺术家'
                    : '曲库中还没有艺术家'}
              </EmptyTitle>
              <EmptyDescription>
                {scope === 'favorites'
                  ? '点击艺术家卡片右上角的爱心即可加入收藏。'
                  : isSearching
                    ? '请尝试调整搜索词。'
                    : '完成曲库扫描后，艺术家会显示在这里。'}
              </EmptyDescription>
            </EmptyHeader>
            {isSearching && (
              <EmptyContent>
                <Button
                  onClick={() => {
                    setSearchInput('')
                    updateSearch({ q: undefined, page: undefined })
                  }}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  清除搜索
                </Button>
              </EmptyContent>
            )}
          </Empty>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {displayedArtists.map((artist) => (
            <ArtistCard artist={artist} key={artist.id} />
          ))}
        </div>
      )}

      {scope === 'all' && !isSearching && (
        <PaginationBar
          limit={ARTISTS_PAGE_SIZE}
          onPageChange={(nextPage) => updateSearch({ page: nextPage })}
          page={page}
          total={total}
        />
      )}
    </div>
  )
}
