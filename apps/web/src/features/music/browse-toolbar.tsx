import { useState, type ReactNode } from 'react'
import ArrowDownIcon from '~icons/material-symbols/arrow-downward-rounded'
import ArrowUpIcon from '~icons/material-symbols/arrow-upward-rounded'
import CloseIcon from '~icons/material-symbols/close-rounded'
import FavoriteIcon from '~icons/material-symbols/favorite-rounded'
import FavoriteOutlineIcon from '~icons/material-symbols/favorite-outline-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import TuneIcon from '~icons/material-symbols/tune-rounded'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerClose,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu'
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipPopup, TooltipTrigger } from '@/components/ui/tooltip'
import type { SortOrder } from './albums-page'

interface FilterValues {
  libraryId?: string
  genreId?: string
}

interface BrowseFilters {
  libraries?: { id: string; name: string }[]
  genres: { id: string; name: string }[]
  values: FilterValues
  onChange: (patch: FilterValues) => void
}

function filterFields({ libraries = [], genres }: BrowseFilters) {
  return [
    { key: 'libraryId', label: '曲库', options: libraries, min: 2 },
    { key: 'genreId', label: '流派', options: genres, min: 1 },
  ] as const
}

function FilterDrawer({ filters }: { filters: BrowseFilters }) {
  const [draft, setDraft] = useState<FilterValues>({})
  const fields = filterFields(filters).filter(
    ({ key, options, min }) => options.length >= min || filters.values[key],
  )
  if (!fields.length) return null
  const active = fields.some(({ key }) => filters.values[key])

  return (
    <Drawer
      onOpenChange={(open) => {
        if (open) setDraft(filters.values)
      }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <DrawerTrigger
              render={
                <Button
                  aria-label="筛选"
                  size="icon-sm"
                  variant={active ? 'default' : 'ghost'}
                />
              }
            />
          }
        >
          <TuneIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPopup>筛选</TooltipPopup>
      </Tooltip>
      <DrawerPopup className="mx-auto max-w-lg" showBar>
        <DrawerHeader>
          <DrawerTitle>筛选</DrawerTitle>
        </DrawerHeader>
        <DrawerPanel>
          <div className="flex flex-col gap-4">
            {fields.map(({ key, label, options }) => {
              const items = [
                { value: '', label: `全部${label}` },
                ...options.map(({ id, name }) => ({ value: id, label: name })),
              ]
              return (
                <div
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-6"
                  key={key}
                >
                  <span className="text-sm font-medium">{label}</span>
                  <Select
                    items={items}
                    onValueChange={(value) =>
                      setDraft({ ...draft, [key]: value || undefined })
                    }
                    value={draft[key] ?? ''}
                  >
                    <SelectTrigger
                      aria-label={`筛选${label}`}
                      className="min-w-0 w-full"
                    >
                      <SelectValue placeholder={`全部${label}`} />
                    </SelectTrigger>
                    <SelectPopup
                      alignItemWithTrigger={false}
                      className="w-(--anchor-width) max-w-(--available-width)"
                    >
                      {items.map((item) => (
                        <SelectItem
                          className="shrink-0"
                          key={item.value}
                          value={item.value}
                        >
                          <span className="block whitespace-normal wrap-anywhere">
                            {item.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>
                </div>
              )
            })}
          </div>
        </DrawerPanel>
        <DrawerFooter className="flex-row items-center justify-between">
          <Button
            onClick={() =>
              setDraft({ libraryId: undefined, genreId: undefined })
            }
            variant="ghost"
          >
            重置
          </Button>
          <DrawerClose
            render={<Button onClick={() => filters.onChange(draft)} />}
          >
            应用筛选
          </DrawerClose>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  )
}

interface BrowseToolbarProps<T extends string> {
  label: string
  query: string
  onQueryChange: (query: string) => void
  favorites: boolean
  onToggleFavorites: () => void
  filters?: BrowseFilters
  sortItems: { value: T; label: string }[]
  sort: T
  order: SortOrder
  onSortChange: (sort: T, order?: SortOrder) => void
  count: string
  onClear: () => void
  children?: ReactNode
}

export function BrowseToolbar<T extends string>({
  label,
  query,
  onQueryChange,
  favorites,
  onToggleFavorites,
  filters,
  sortItems,
  sort,
  order,
  onSortChange,
  count,
  onClear,
  children,
}: BrowseToolbarProps<T>) {
  const Heart = favorites ? FavoriteIcon : FavoriteOutlineIcon
  const Arrow = order === 'asc' ? ArrowUpIcon : ArrowDownIcon
  const sortLabel = sortItems.find((item) => item.value === sort)?.label
  const active = filters
    ? filterFields(filters).filter(({ key }) => filters.values[key])
    : []

  return (
    <div className="@container flex flex-col gap-2">
      <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center @xl:gap-4">
        <InputGroup className="@xl:max-w-md" variant="pill">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={`搜索${label}`}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={`搜索${label}`}
            type="search"
            value={query}
          />
          <InputGroupAddon
            align="inline-end"
            className="has-[>button]:me-0 has-[>button]:pe-1"
          >
            <span
              className="shrink-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums"
              role="status"
            >
              {count}
            </span>
            {filters && <FilterDrawer filters={filters} />}
          </InputGroupAddon>
        </InputGroup>
        <div className="flex shrink-0 items-center gap-1 @xl:flex-1">
          <Button
            aria-pressed={favorites}
            className="@max-xl:px-2.5 aria-pressed:bg-primary/10 aria-pressed:text-primary"
            onClick={onToggleFavorites}
            variant="ghost"
          >
            <Heart aria-hidden="true" />
            收藏
          </Button>
          {sortItems.length > 0 && (
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    className="@max-xl:px-2.5"
                    aria-label={`排序：${sortLabel}，${order === 'asc' ? '升序' : '降序'}`}
                    variant="ghost"
                  />
                }
              >
                {sortLabel}
                <Arrow aria-hidden="true" />
              </MenuTrigger>
              <MenuPopup align="start">
                <MenuRadioGroup
                  aria-label="排序方式"
                  onValueChange={(value) => onSortChange(value)}
                  value={sort}
                >
                  {sortItems.map((item) => (
                    <MenuRadioItem key={item.value} value={item.value}>
                      {item.label}
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
                <MenuSeparator />
                <MenuRadioGroup
                  aria-label="排列顺序"
                  onValueChange={(value) => onSortChange(sort, value)}
                  value={order}
                >
                  <MenuRadioItem value="asc">
                    <ArrowUpIcon />
                    升序
                  </MenuRadioItem>
                  <MenuRadioItem value="desc">
                    <ArrowDownIcon />
                    降序
                  </MenuRadioItem>
                </MenuRadioGroup>
              </MenuPopup>
            </Menu>
          )}
          {children && <div className="ms-auto">{children}</div>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted-foreground empty:hidden">
        {filters &&
          active.map(({ key, label, options }) => {
            const name =
              options.find((option) => option.id === filters.values[key])
                ?.name ?? label
            return (
              <Button
                aria-label={`移除${label}筛选：${name}`}
                className="min-w-0 max-w-full bg-primary/10 text-primary"
                key={key}
                onClick={() => filters.onChange({ [key]: undefined })}
                size="sm"
                variant="ghost"
              >
                <span className="truncate">{name}</span>
                <CloseIcon aria-hidden="true" />
              </Button>
            )
          })}
        {(query || active.length > 1) && (
          <Button onClick={onClear} size="sm" variant="ghost">
            清除
          </Button>
        )}
      </div>
    </div>
  )
}
