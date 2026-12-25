import { useState } from 'react'
import {
  Outlet,
  createFileRoute,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import SearchIcon from '~icons/material-symbols/search-rounded'
import { ThemeToggleIcon } from '@/components/icons'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { CommandPalette } from '@/components/layout/command-palette'
import { FullPageError } from '@/components/layout/route-fallbacks'
import { TopBar } from '@/components/layout/top-bar'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import {
  SidebarInset,
  SidebarProvider,
} from '@/components/ui/sidebar'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  getCommandPaletteShortcut,
  isSidebarInitiallyOpen,
} from '@/lib/request-env'
import { useTheme } from '@/lib/theme'
import { getCurrentUserFn, logoutFn } from '@/server/auth.functions'

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': '概览',
  '/libraries': '曲库管理',
  '/settings': '设置',
  '/admin/users': '用户管理',
  '/admin/audit': '审计日志',
}

function getPageTitle(pathname: string): string {
  return PAGE_TITLES[pathname.replace(/\/$/, '')] ?? ''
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
    const title = getPageTitle(matches.at(-1)?.pathname ?? '')
    return title ? { meta: [{ title: `${title} · Miusk` }] } : {}
  },
  component: AuthenticatedLayout,
  errorComponent: FullPageError,
})

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext()
  const router = useRouter()
  const submitLogout = useServerFn(logoutFn)
  const { resolvedTheme, setTheme } = useTheme()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)

  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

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
        <TopBar title={getPageTitle(pathname)}>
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

        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </SidebarInset>

      <CommandPalette
        onOpenChange={setCommandOpen}
        open={commandOpen}
        user={user}
      />
    </SidebarProvider>
  )
}
