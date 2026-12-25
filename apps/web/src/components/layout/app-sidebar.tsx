import { Link, useRouterState } from '@tanstack/react-router'
import { hasPermission, hasRole } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import ChevronsUpDownIcon from '~icons/material-symbols/unfold-more-rounded'
import LogOutIcon from '~icons/material-symbols/logout-rounded'
import {
  AuditLogIcon,
  DashboardIcon,
  MusicLibraryIcon,
  SettingsIcon,
  UsersIcon,
} from '@/components/icons'
import { Logo } from '@/components/layout/logo'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { formatRoleLabel, getUserInitials } from '@/lib/format'

interface AppSidebarProps {
  user: UserProfileResponse
  onLogout: () => void
  isLoggingOut: boolean
}

export function AppSidebar({ user, onLogout, isLoggingOut }: AppSidebarProps) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const { state, isMobile, setOpenMobile } = useSidebar()
  const isCollapsedRail = state === 'collapsed' && !isMobile
  const isDashboardActive = pathname === '/dashboard'
  const isLibrariesActive = pathname.startsWith('/libraries')
  const isSettingsActive = pathname.startsWith('/settings')
  const isUsersActive = pathname.startsWith('/admin/users')
  const isAuditActive = pathname.startsWith('/admin/audit')

  const canManageLibraries =
    hasPermission(user, 'LIBRARY_SCAN') || hasPermission(user, 'SYSTEM_ADMIN')
  const canManageUsers =
    hasRole(user, 'ADMIN') && hasPermission(user, 'USERS_MANAGE')

  const closeMobile = () => setOpenMobile(false)

  return (
    <Sidebar collapsible="icon" variant="inset">
      {/* 切换按钮固定在第一行最左侧，展开和收起时都不移动 */}
      <SidebarHeader className="h-16 flex-row items-center overflow-hidden">
        <SidebarTrigger className="max-md:hidden" />
        <Link
          className="flex min-w-0 items-center gap-2 rounded-lg px-1 font-heading font-semibold text-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:hidden"
          onClick={closeMobile}
          to="/dashboard"
        >
          <Logo />
          <span className="truncate">Miusk</span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isDashboardActive}
                  render={<Link onClick={closeMobile} to="/dashboard" />}
                  tooltip="概览"
                >
                  <DashboardIcon active={isDashboardActive} />
                  <span>概览</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {canManageLibraries && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={isLibrariesActive}
                    render={<Link onClick={closeMobile} to="/libraries" />}
                    tooltip="曲库管理"
                  >
                    <MusicLibraryIcon active={isLibrariesActive} />
                    <span>曲库管理</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isSettingsActive}
                  render={<Link onClick={closeMobile} to="/settings" />}
                  tooltip="设置"
                >
                  <SettingsIcon active={isSettingsActive} />
                  <span>设置</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {canManageUsers && (
          <SidebarGroup>
            <SidebarGroupLabel>访问与安全</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={isUsersActive}
                    render={<Link onClick={closeMobile} to="/admin/users" />}
                    tooltip="用户管理"
                  >
                    <UsersIcon active={isUsersActive} />
                    <span>用户管理</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={isAuditActive}
                    render={<Link onClick={closeMobile} to="/admin/audit" />}
                    tooltip="审计日志"
                  >
                    <AuditLogIcon active={isAuditActive} />
                    <span>审计日志</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <Menu>
              <MenuTrigger
                render={
                  <SidebarMenuButton
                    className="data-[popup-open]:bg-sidebar-accent data-[popup-open]:text-sidebar-accent-foreground"
                    size="lg"
                    tooltip={user.displayName}
                  />
                }
              >
                <Avatar className="[--avatar-size:--spacing(8)]">
                  <AvatarFallback className="bg-primary/12 font-medium text-foreground text-xs">
                    {getUserInitials(user.displayName, user.username)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-1 flex-col text-start leading-tight">
                  <span className="truncate font-medium text-foreground text-sm">
                    {user.displayName}
                  </span>
                  <span className="truncate text-muted-foreground text-xs">
                    @{user.username}
                  </span>
                </div>
                <ChevronsUpDownIcon
                  aria-hidden="true"
                  className="ms-auto size-4 shrink-0 text-muted-foreground"
                />
              </MenuTrigger>

              <MenuPopup
                align={isCollapsedRail ? 'end' : 'center'}
                className={
                  isCollapsedRail ? 'w-60' : 'w-(--anchor-width) min-w-52'
                }
                side={isCollapsedRail ? 'right' : 'top'}
              >
                <div className="flex items-center gap-2.5 px-2 py-2">
                  <Avatar className="[--avatar-size:--spacing(8)]">
                    <AvatarFallback className="bg-muted font-medium text-foreground text-xs">
                      {getUserInitials(user.displayName, user.username)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate font-medium text-foreground text-sm">
                      {user.displayName}
                    </span>
                    <span className="truncate text-muted-foreground text-xs">
                      {formatRoleLabel(user.role)} · @{user.username}
                    </span>
                  </div>
                </div>

                <MenuSeparator />

                <MenuItem
                  disabled={isLoggingOut}
                  onClick={onLogout}
                  variant="destructive"
                >
                  <LogOutIcon aria-hidden="true" />
                  退出登录
                </MenuItem>
              </MenuPopup>
            </Menu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
