import { useState } from 'react'
import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { hasPermission } from '@miusk/shared'
import {
  ClipboardListIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MusicIcon,
  SettingsIcon,
  UsersIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { getCurrentUserFn, logoutFn } from '@/server/auth.functions'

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
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const canManageUsers = hasPermission(user, 'USERS_MANAGE')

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

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link
            className="flex items-center gap-2 font-heading font-semibold text-sm"
            to="/dashboard"
          >
            <MusicIcon aria-hidden="true" className="size-4" />
            <span>Miusk</span>
          </Link>

          <nav aria-label="主导航" className="flex items-center gap-1 overflow-x-auto">
            <Button
              render={
                <Link
                  activeProps={{ className: 'bg-accent text-foreground' }}
                  to="/dashboard"
                />
              }
              size="sm"
              variant="ghost"
            >
              <LayoutDashboardIcon aria-hidden="true" />
              概览
            </Button>

            <Button
              render={
                <Link
                  activeProps={{ className: 'bg-accent text-foreground' }}
                  to="/settings"
                />
              }
              size="sm"
              variant="ghost"
            >
              <SettingsIcon aria-hidden="true" />
              安全与凭据
            </Button>

            {canManageUsers && (
              <>
                <Button
                  render={
                    <Link
                      activeProps={{ className: 'bg-accent text-foreground' }}
                      to="/admin/users"
                    />
                  }
                  size="sm"
                  variant="ghost"
                >
                  <UsersIcon aria-hidden="true" />
                  用户管理
                </Button>

                <Button
                  render={
                    <Link
                      activeProps={{ className: 'bg-accent text-foreground' }}
                      to="/admin/audit"
                    />
                  }
                  size="sm"
                  variant="ghost"
                >
                  <ClipboardListIcon aria-hidden="true" />
                  审计日志
                </Button>
              </>
            )}
          </nav>

          <div className="ms-auto flex items-center gap-2">
            <div className="hidden items-center gap-2 md:flex">
              <span className="text-muted-foreground text-sm">{user.displayName}</span>
              <Badge variant={user.role === 'ADMIN' ? 'info' : 'secondary'}>
                {user.role}
              </Badge>
            </div>
            <Button
              loading={isLoggingOut}
              onClick={handleLogout}
              size="sm"
              type="button"
              variant="outline"
            >
              <LogOutIcon aria-hidden="true" />
              退出登录
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  )
}
