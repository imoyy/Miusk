import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError, hasPermission, hasRole } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import KeyRoundIcon from '~icons/material-symbols/key-outline-rounded'
import MonitorIcon from '~icons/material-symbols/desktop-windows-outline-rounded'
import PlayIcon from '~icons/material-symbols/play-arrow-rounded'
import UserIcon from '~icons/material-symbols/person-outline-rounded'
import type { SVGProps } from 'react'
import {
  AlbumIcon,
  ArtistIcon,
  AuditLogIcon,
  DashboardIcon,
  MusicLibraryIcon,
  PaletteIcon,
  PlaylistIcon,
  ThemeToggleIcon,
  TrackIcon,
  UsersIcon,
} from '@/components/icons'
import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPanel,
  CommandSeparator,
} from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'
import { Spinner } from '@/components/ui/spinner'
import { ArtworkImage } from '@/features/music/artwork'
import { usePlayer } from '@/features/player/player-context'
import { formatClientError } from '@/lib/format'
import { useTheme } from '@/lib/theme'
import { searchCatalogFn } from '@/server/catalog.functions'
import {
  COMMAND_SEARCH_DEBOUNCE_MS,
  COMMAND_SEARCH_REQUEST_LIMIT,
  INITIAL_CATALOG_SEARCH_STATE,
  buildCommandPaletteGroups,
  getCommandPaletteItemValue,
  isCommandPaletteItem,
  matchesCommandPaletteItem,
  normalizeCommandQuery,
  resolveCatalogSearchView,
} from './command-palette-search'
import type {
  CatalogSearchState,
  CommandActionItem,
  CommandPaletteGroup,
  CommandPaletteItem,
} from './command-palette-search'

function LightThemeIcon(props: SVGProps<SVGSVGElement>) {
  return <ThemeToggleIcon {...props} mode="light" />
}

function DarkThemeIcon(props: SVGProps<SVGSVGElement>) {
  return <ThemeToggleIcon {...props} mode="dark" />
}

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: UserProfileResponse
}

export function CommandPalette({
  open,
  onOpenChange,
  user,
}: CommandPaletteProps) {
  const router = useRouter()
  const { setTheme } = useTheme()
  const { currentTrack, isPlaying, playTrack } = usePlayer()
  const runSearchCatalog = useServerFn(searchCatalogFn)
  const searchCatalogRef = useRef(runSearchCatalog)
  searchCatalogRef.current = runSearchCatalog

  const [query, setQuery] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [searchState, setSearchState] = useState<CatalogSearchState>(
    INITIAL_CATALOG_SEARCH_STATE,
  )
  const [highlightedKind, setHighlightedKind] = useState<
    CommandPaletteItem['kind'] | null
  >(null)
  const requestSeqRef = useRef(0)

  const canReadLibrary = hasPermission(user, 'LIBRARY_READ')
  const canManageLibraries =
    hasPermission(user, 'LIBRARY_SCAN') || hasPermission(user, 'SYSTEM_ADMIN')
  const canScan = hasPermission(user, 'LIBRARY_SCAN')
  const canManageUsers =
    hasRole(user, 'ADMIN') && hasPermission(user, 'USERS_MANAGE')

  const normalizedQuery = normalizeCommandQuery(query)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onOpenChange])

  useEffect(() => {
    void retryCount

    if (!open) {
      requestSeqRef.current += 1
      setQuery('')
      setSearchState(INITIAL_CATALOG_SEARCH_STATE)
      setHighlightedKind(null)
      return
    }

    if (!canReadLibrary || !normalizedQuery) {
      requestSeqRef.current += 1
      setSearchState(INITIAL_CATALOG_SEARCH_STATE)
      return
    }

    const requestSeq = ++requestSeqRef.current
    let cancelled = false

    setSearchState({
      status: 'loading',
      query: normalizedQuery,
      data: null,
      error: null,
    })

    const timerId = window.setTimeout(() => {
      void (async () => {
        try {
          const result = await searchCatalogRef.current({
            data: {
              q: normalizedQuery,
              limit: COMMAND_SEARCH_REQUEST_LIMIT,
            },
          })
          if (cancelled || requestSeqRef.current !== requestSeq) return
          if (!result.ok) {
            setSearchState({
              status: 'error',
              query: normalizedQuery,
              data: null,
              error: formatLibraryError(result.error),
            })
            return
          }
          setSearchState({
            status: 'success',
            query: normalizedQuery,
            data: result.data,
            error: null,
          })
        } catch (error) {
          if (cancelled || requestSeqRef.current !== requestSeq) return
          setSearchState({
            status: 'error',
            query: normalizedQuery,
            data: null,
            error: formatClientError(error, '曲库搜索失败，请稍后重试'),
          })
        }
      })()
    }, COMMAND_SEARCH_DEBOUNCE_MS)

    return () => {
      cancelled = true
      window.clearTimeout(timerId)
      requestSeqRef.current += 1
    }
  }, [open, canReadLibrary, normalizedQuery, retryCount])

  const staticGroups = useMemo<CommandPaletteGroup[]>(() => {
    const navigationItems: CommandActionItem[] = [
      {
        kind: 'command',
        id: 'nav-dashboard',
        label: '概览',
        keywords: 'dashboard home 首页 仪表盘',
        icon: DashboardIcon,
        onSelect: () => {
          void router.navigate({ to: '/dashboard' })
        },
      },
    ]

    if (canReadLibrary) {
      navigationItems.push(
        {
          kind: 'command',
          id: 'nav-albums',
          label: '专辑',
          keywords: 'albums cover 专辑 唱片 封面',
          icon: AlbumIcon,
          onSelect: () => {
            void router.navigate({ to: '/albums' })
          },
        },
        {
          kind: 'command',
          id: 'nav-artists',
          label: '艺术家',
          keywords: 'artists singer band 艺术家 歌手 乐队',
          icon: ArtistIcon,
          onSelect: () => {
            void router.navigate({ to: '/artists' })
          },
        },
        {
          kind: 'command',
          id: 'nav-tracks',
          label: '曲目',
          keywords: 'tracks songs music 曲目 歌曲 音乐',
          icon: TrackIcon,
          onSelect: () => {
            void router.navigate({ to: '/tracks' })
          },
        },
        {
          kind: 'command',
          id: 'nav-playlists',
          label: '歌单',
          keywords: 'playlists favorites starred 歌单 收藏 喜欢',
          icon: PlaylistIcon,
          onSelect: () => {
            void router.navigate({ to: '/playlists' })
          },
        },
      )
    }

    if (canManageLibraries) {
      navigationItems.push({
        kind: 'command',
        id: 'nav-libraries',
        label: '曲库',
        keywords: 'library libraries music 曲库 目录 音乐库 曲库管理',
        icon: MusicLibraryIcon,
        onSelect: () => {
          void router.navigate({ to: '/libraries', search: { tab: 'sources' } })
        },
      })
      if (canScan) {
        navigationItems.push({
          kind: 'command',
          id: 'nav-library-scans',
          label: '扫描记录',
          keywords: 'scan jobs history 扫描 任务 记录 日志',
          icon: MusicLibraryIcon,
          onSelect: () => {
            void router.navigate({ to: '/libraries', search: { tab: 'scans' } })
          },
        })
      }
      navigationItems.push({
        kind: 'command',
        id: 'nav-library-rules',
        label: canScan ? '扫描规则与索引' : '索引维护',
        keywords: 'rules artist split search index 拆分 白名单 分隔符 索引',
        icon: MusicLibraryIcon,
        onSelect: () => {
          void router.navigate({ to: '/libraries', search: { tab: 'rules' } })
        },
      })
    }

    if (canManageUsers) {
      navigationItems.push(
        {
          kind: 'command',
          id: 'nav-users',
          label: '用户管理',
          keywords: 'users admin 账户 角色 权限',
          icon: UsersIcon,
          onSelect: () => {
            void router.navigate({ to: '/admin/users' })
          },
        },
        {
          kind: 'command',
          id: 'nav-audit',
          label: '审计日志',
          keywords: 'audit logs 安全 记录 事件',
          icon: AuditLogIcon,
          onSelect: () => {
            void router.navigate({ to: '/admin/audit' })
          },
        },
      )
    }

    const settingsItems: CommandActionItem[] = [
      {
        kind: 'command',
        id: 'settings-general',
        label: '外观与主题',
        keywords: 'settings general theme appearance 设置 通用 主题 配色 外观',
        icon: PaletteIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'general' } })
        },
      },
      {
        kind: 'command',
        id: 'settings-account',
        label: '账户与登录设备',
        keywords:
          'account profile password sessions devices 账户 个人资料 昵称 显示名称 邮箱 密码 安全 登录设备 会话',
        icon: UserIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'account' } })
        },
      },
      {
        kind: 'command',
        id: 'settings-client',
        label: '客户端凭据',
        keywords: 'client subsonic opensubsonic api key 应用密码 客户端 凭据',
        icon: KeyRoundIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'client' } })
        },
      },
    ]

    const themeItems: CommandActionItem[] = [
      {
        kind: 'command',
        id: 'theme-light',
        label: '切换到浅色外观',
        keywords: 'light theme 亮色 白天',
        icon: LightThemeIcon,
        onSelect: () => setTheme('light'),
      },
      {
        kind: 'command',
        id: 'theme-dark',
        label: '切换到深色外观',
        keywords: 'dark theme 暗色 夜间',
        icon: DarkThemeIcon,
        onSelect: () => setTheme('dark'),
      },
      {
        kind: 'command',
        id: 'theme-system',
        label: '外观跟随系统',
        keywords: 'system auto theme 自动',
        icon: MonitorIcon,
        onSelect: () => setTheme('system'),
      },
    ]

    return [
      { id: 'nav', value: '导航', items: navigationItems },
      { id: 'settings', value: '设置', items: settingsItems },
      { id: 'theme', value: '外观', items: themeItems },
    ]
  }, [
    canReadLibrary,
    canManageLibraries,
    canScan,
    canManageUsers,
    router,
    setTheme,
  ])

  const searchView = resolveCatalogSearchView(
    searchState,
    normalizedQuery,
    canReadLibrary,
  )

  const groups = useMemo(
    () =>
      buildCommandPaletteGroups({
        normalizedQuery,
        staticGroups,
        catalogResult: searchView.data,
      }),
    [normalizedQuery, staticGroups, searchView.data],
  )

  const handleSelect = (item: CommandPaletteItem) => {
    onOpenChange(false)
    switch (item.kind) {
      case 'command':
        item.onSelect()
        return
      case 'track':
        playTrack(item.track, item.queue, item.queueIndex)
        return
      case 'album':
        void router.navigate({
          to: '/albums/$albumId',
          params: { albumId: item.album.id },
        })
        return
      case 'artist':
        void router.navigate({
          to: '/artists/$artistId',
          params: { artistId: item.artist.id },
        })
        return
    }
  }

  return (
    <CommandDialog onOpenChange={onOpenChange} open={open}>
      <CommandDialogPopup className="max-h-[min(30rem,75dvh)]">
        <Command
          filter={matchesCommandPaletteItem}
          items={groups}
          itemToStringValue={getCommandPaletteItemValue}
          onItemHighlighted={(highlighted) => {
            setHighlightedKind(
              isCommandPaletteItem(highlighted) ? highlighted.kind : null,
            )
          }}
          onValueChange={(nextValue, eventDetails) => {
            if (eventDetails.reason === 'item-press') return
            setQuery(nextValue)
          }}
          value={query}
        >
          <CommandInput
            aria-label={
              canReadLibrary ? '搜索曲目、专辑、艺术家或命令' : '搜索命令'
            }
            clearProps={{ 'aria-label': '清空搜索' }}
            placeholder="搜索"
            showClear
            {...(searchView.isSearching
              ? { startAddon: <Spinner className="size-4" /> }
              : {})}
          />
          <CommandPanel className="flex flex-col">
            {searchView.error && (
              <div className="shrink-0 px-3 pt-2.5 pb-2">
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{searchView.error}</AlertDescription>
                  <AlertAction>
                    <Button
                      onClick={() => setRetryCount((prev) => prev + 1)}
                      size="xs"
                      type="button"
                      variant="ghost"
                    >
                      重试
                    </Button>
                  </AlertAction>
                </Alert>
              </div>
            )}
            <CommandEmpty>
              {searchView.isSearching
                ? '正在搜索曲库…'
                : searchView.error
                  ? null
                  : '未找到匹配的结果'}
            </CommandEmpty>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <CommandList>
                {(group: CommandPaletteGroup, index: number) => (
                  <div key={group.id}>
                    {index > 0 && <CommandSeparator />}
                    <CommandGroup items={group.items}>
                      <CommandGroupLabel>{group.value}</CommandGroupLabel>
                      <CommandCollection>
                        {(item: CommandPaletteItem) => {
                          if (item.kind === 'command') {
                            const Icon = item.icon
                            return (
                              <CommandItem
                                key={item.id}
                                onClick={() => handleSelect(item)}
                                value={item}
                              >
                                <Icon aria-hidden="true" className="size-4.5" />
                                <span className="truncate">{item.label}</span>
                              </CommandItem>
                            )
                          }

                          if (item.kind === 'track') {
                            const isCurrent =
                              currentTrack?.id === item.track.id
                            return (
                              <CommandItem
                                className="group min-h-12"
                                key={item.id}
                                onClick={() => handleSelect(item)}
                                value={item}
                              >
                                <ArtworkImage
                                  artworkId={item.track.artworkId}
                                  className="size-9 rounded-[10px]"
                                  iconClassName="size-4.5"
                                  kind="track"
                                  thumbnail
                                />
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                  <span
                                    className="truncate font-medium leading-snug"
                                    title={item.label}
                                  >
                                    {item.label}
                                  </span>
                                  <span
                                    className="truncate font-normal text-muted-foreground text-xs leading-snug group-data-highlighted:text-selected-foreground/75"
                                    title={item.subtitle}
                                  >
                                    {item.subtitle}
                                  </span>
                                </span>
                                <span className="ms-auto flex shrink-0 items-center gap-1 font-normal text-muted-foreground text-xs tabular-nums group-data-highlighted:text-selected-foreground/75">
                                  {isCurrent && (
                                    <PlayIcon
                                      aria-hidden="true"
                                      className={
                                        isPlaying
                                          ? 'size-3.5 text-primary group-data-highlighted:text-selected-foreground'
                                          : 'size-3.5'
                                      }
                                    />
                                  )}
                                  <span>{item.durationLabel}</span>
                                </span>
                              </CommandItem>
                            )
                          }

                          if (item.kind === 'album') {
                            return (
                              <CommandItem
                                className="group min-h-12"
                                key={item.id}
                                onClick={() => handleSelect(item)}
                                value={item}
                              >
                                <ArtworkImage
                                  artworkId={item.album.artworkId}
                                  className="size-9 rounded-[10px]"
                                  iconClassName="size-4.5"
                                  kind="album"
                                  thumbnail
                                />
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                  <span
                                    className="truncate font-medium leading-snug"
                                    title={item.label}
                                  >
                                    {item.label}
                                  </span>
                                  <span
                                    className="truncate font-normal text-muted-foreground text-xs leading-snug group-data-highlighted:text-selected-foreground/75"
                                    title={item.subtitle}
                                  >
                                    {item.subtitle}
                                  </span>
                                </span>
                                {item.album.trackCount > 0 && (
                                  <span className="ms-auto hidden shrink-0 font-normal text-muted-foreground text-xs tabular-nums group-data-highlighted:text-selected-foreground/75 sm:inline">
                                    {item.album.trackCount} 首
                                  </span>
                                )}
                              </CommandItem>
                            )
                          }

                          return (
                            <CommandItem
                              className="group min-h-12"
                              key={item.id}
                              onClick={() => handleSelect(item)}
                              value={item}
                            >
                              <ArtworkImage
                                artworkId={item.artist.artworkId}
                                className="size-9"
                                iconClassName="size-4.5"
                                kind="artist"
                                shape="circle"
                                thumbnail
                              />
                              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span
                                  className="truncate font-medium leading-snug"
                                  title={item.label}
                                >
                                  {item.label}
                                </span>
                                <span
                                  className="truncate font-normal text-muted-foreground text-xs leading-snug group-data-highlighted:text-selected-foreground/75"
                                  title={item.subtitle}
                                >
                                  {item.subtitle}
                                </span>
                              </span>
                            </CommandItem>
                          )
                        }}
                      </CommandCollection>
                    </CommandGroup>
                  </div>
                )}
              </CommandList>
            </div>
          </CommandPanel>
          <CommandFooter>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                <span className="ms-0.5">选择</span>
              </span>
              <span className="flex items-center gap-1">
                <Kbd>↵</Kbd>
                <span className="ms-0.5">
                  {highlightedKind === 'track' ? '播放' : '打开'}
                </span>
              </span>
            </div>
            <span className="flex items-center gap-1">
              <Kbd>Esc</Kbd>
              <span className="ms-0.5">关闭</span>
            </span>
          </CommandFooter>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  )
}
