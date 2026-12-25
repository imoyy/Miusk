import { useState } from 'react'
import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { MoonIcon, SearchIcon, SunIcon } from 'lucide-react'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { CommandPalette } from '@/components/layout/command-palette'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Separator } from '@/components/ui/separator'
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useTheme } from '@/lib/theme'
import { getCurrentUserFn, logoutFn } from '@/server/auth.functions'

const SETTINGS_TAB_LABELS: Record<string, string> = {
  appearance: '外观与主题',
  profile: '个人资料',
  password: '修改密码',
  sessions: '登录设备',
  subsonic: 'Subsonic 凭据',
}

interface BreadcrumbMeta {
  parent?: { label: string; to?: string }
  current: string
}

function getBreadcrumbMeta(pathname: string, search: Record<string, unknown>): BreadcrumbMeta {
  if (pathname.startsWith('/admin/users')) {
    return { parent: { label: '访问与安全' }, current: '用户管理' }
  }
  if (pathname.startsWith('/admin/audit')) {
    return { parent: { label: '访问与安全' }, current: '审计日志' }
  }
  if (pathname.startsWith('/settings')) {
    const rawTab = typeof search.tab === 'string' ? search.tab : 'appearance'
    const tabLabel = SETTINGS_TAB_LABELS[rawTab] ?? '外观与主题'
    return {
      parent: { label: '设置', to: '/settings' },
      current: tabLabel,
    }
  }
  return { current: '概览' }
}

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUserFn()
    if (!user) {
      throw redirect({
        to: '/login',
        search: { redirect: location.pathname },
      })
    }
    return { user }
  },
  component: AuthenticatedLayout,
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
  const search = useRouterState({
    select: (state) => state.location.search as Record<string, unknown>,
  })

  const breadcrumb = getBreadcrumbMeta(pathname, search)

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

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar
          isLoggingOut={isLoggingOut}
          onLogout={handleLogout}
          user={user}
        />

        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-10 flex h-13 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur-md md:rounded-t-xl sm:px-6">
            <SidebarTrigger className="md:hidden" />
            <Separator className="me-1 h-4 md:hidden" orientation="vertical" />

            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap">
                {breadcrumb.parent && (
                  <>
                    <BreadcrumbItem className="hidden sm:inline-flex">
                      {breadcrumb.parent.to ? (
                        <BreadcrumbLink
                          render={<Link to={breadcrumb.parent.to} />}
                        >
                          {breadcrumb.parent.label}
                        </BreadcrumbLink>
                      ) : (
                        <span>{breadcrumb.parent.label}</span>
                      )}
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="hidden sm:inline-flex" />
                  </>
                )}
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="truncate font-medium">
                    {breadcrumb.current}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            <div className="ms-auto flex items-center gap-1.5">
              <Button
                className="hidden h-8 w-48 justify-between gap-2 text-muted-foreground sm:inline-flex lg:w-56"
                onClick={() => setCommandOpen(true)}
                size="sm"
                type="button"
                variant="outline"
              >
                <span className="flex items-center gap-2 truncate">
                  <SearchIcon aria-hidden="true" className="size-3.5" />
                  <span>搜索或跳转…</span>
                </span>
                <Kbd>⌘K</Kbd>
              </Button>
              <Button
                aria-label="打开命令面板"
                className="sm:hidden"
                onClick={() => setCommandOpen(true)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <SearchIcon aria-hidden="true" />
              </Button>
              <Button
                aria-label={resolvedTheme === 'dark' ? '切换为浅色外观' : '切换为深色外观'}
                onClick={toggleTheme}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                {resolvedTheme === 'dark' ? (
                  <SunIcon aria-hidden="true" />
                ) : (
                  <MoonIcon aria-hidden="true" />
                )}
              </Button>
            </div>
          </header>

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
    </TooltipProvider>
  )
}
