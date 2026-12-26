import { useState } from 'react'
import {
  Outlet,
  createFileRoute,
  redirect,
  useMatches,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import SearchIcon from '~icons/material-symbols/search-rounded'
import type {
  AlbumDetailResponse,
  ArtistDetailResponse,
  PlaylistDetailResponse,
  UserProfileResponse,
} from '@miusk/shared'
import { ThemeToggleIcon } from '@/components/icons'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { CommandPalette } from '@/components/layout/command-palette'
import { FullPageError } from '@/components/layout/route-fallbacks'
import { TopBar } from '@/components/layout/top-bar'
import type { TopBarParent } from '@/components/layout/top-bar'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { GlobalPlayerBar } from '@/features/player/player-bar'
import { PlayerProvider, usePlayer } from '@/features/player/player-context'
import {
  getCommandPaletteShortcut,
  isSidebarInitiallyOpen,
} from '@/lib/request-env'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { getCurrentUserFn, logoutFn } from '@/server/auth.functions'

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': '概览',
  '/albums': '专辑',
  '/artists': '艺术家',
  '/tracks': '曲目',
  '/playlists': '歌单',
  '/libraries': '曲库',
  '/settings': '设置',
  '/admin/users': '用户管理',
  '/admin/audit': '审计日志',
}

function getPageTitle(pathname: string): string {
  return PAGE_TITLES[pathname.replace(/\/$/, '')] ?? ''
}

interface TopBarMeta {
  title: string
  parent?: TopBarParent
}

function resolveTopBarMeta(
  pathname: string,
  matches: ReadonlyArray<{ routeId: string; loaderData?: unknown }>,
): TopBarMeta {
  const leaf = matches.at(-1)
  if (leaf?.routeId === '/_authenticated/albums/$albumId') {
    const data = leaf.loaderData as AlbumDetailResponse | undefined
    return {
      title: data?.album?.title ?? '专辑详情',
      parent: { label: '专辑', to: '/albums' },
    }
  }
  if (leaf?.routeId === '/_authenticated/artists/$artistId') {
    const data = leaf.loaderData as ArtistDetailResponse | undefined
    return {
      title: data?.artist?.name ?? '艺术家详情',
      parent: { label: '艺术家', to: '/artists' },
    }
  }
  if (leaf?.routeId === '/_authenticated/playlists/$playlistId') {
    const data = leaf.loaderData as PlaylistDetailResponse | undefined
    return {
      title: data?.playlist?.name ?? '歌单详情',
      parent: { label: '歌单', to: '/playlists' },
    }
  }
  return { title: getPageTitle(pathname) }
}

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUserFn()
    if (!user) {
      throw redirect({
        to: '/login',
        search: { redirect: `${location.pathname}${location.searchStr}` },
      })
    }
    return { user }
  },
  head: ({ matches }) => {
    const leaf = matches.at(-1)
    const meta = resolveTopBarMeta(leaf?.pathname ?? '', matches)
    return meta.title ? { meta: [{ title: `${meta.title} · Miusk` }] } : {}
  },
  component: AuthenticatedLayout,
  errorComponent: FullPageError,
})

function AuthenticatedShell({ user }: { user: UserProfileResponse }) {
  const router = useRouter()
  const submitLogout = useServerFn(logoutFn)
  const { resolvedTheme, setTheme } = useTheme()
  const { currentTrack } = usePlayer()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)

  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const matches = useMatches()
  const topBarMeta = resolveTopBarMeta(pathname, matches)

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      await submitLogout()
      await router.invalidate()
      await router.navigate({ to: '/login' })
    } finally {
      setIsLoggingOut(false)
    }
  }

  const toggleTheme = () => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  }

  const themeLabel =
    resolvedTheme === 'dark' ? '切换为浅色外观' : '切换为深色外观'

  return (
    <SidebarProvider defaultOpen={isSidebarInitiallyOpen()}>
      <AppSidebar
        isLoggingOut={isLoggingOut}
        onLogout={handleLogout}
        user={user}
      />

      <SidebarInset className="min-w-0">
        <TopBar parent={topBarMeta.parent} title={topBarMeta.title}>
          <Button
            className="hidden h-8 w-48 justify-between gap-2 text-muted-foreground sm:inline-flex lg:w-56"
            onClick={() => setCommandOpen(true)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <span className="flex min-w-0 items-center gap-2">
              <SearchIcon aria-hidden="true" className="mx-0 size-4 shrink-0" />
              <span className="truncate">搜索</span>
            </span>
            <Kbd>{getCommandPaletteShortcut()}</Kbd>
          </Button>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="打开命令面板"
                  className="sm:hidden"
                  onClick={() => setCommandOpen(true)}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <SearchIcon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipPopup>搜索</TooltipPopup>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={themeLabel}
                  onClick={toggleTheme}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <ThemeToggleIcon
                className="size-5"
                mode={resolvedTheme === 'dark' ? 'light' : 'dark'}
              />
            </TooltipTrigger>
            <TooltipPopup>{themeLabel}</TooltipPopup>
          </Tooltip>
        </TopBar>

        <div
          className={cn(
            'mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8',
            currentTrack && 'pb-[calc(10rem+max(0.75rem,env(safe-area-inset-bottom,0px)))] md:pb-12',
          )}
        >
          <Outlet />
        </div>

        <GlobalPlayerBar user={user} />
      </SidebarInset>

      <CommandPalette
        onOpenChange={setCommandOpen}
        open={commandOpen}
        user={user}
      />
    </SidebarProvider>
  )
}

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext()
  return (
    <PlayerProvider key={user.id} userId={user.id}>
      <AuthenticatedShell user={user} />
    </PlayerProvider>
  )
}
