import { Link, useRouterState } from '@tanstack/react-router'
import { hasPermission, hasRole } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import {
  ChevronsUpDownIcon,
  ClipboardListIcon,
  KeyRoundIcon,
  LaptopIcon,
  LayoutDashboardIcon,
  LockIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  MusicIcon,
  PaletteIcon,
  SunIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Menu,
  MenuGroup,
  MenuItem,
  MenuLinkItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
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
  useSidebar,
} from '@/components/ui/sidebar'
import { formatRoleLabel, getUserInitials } from '@/lib/format'
import { useTheme } from '@/lib/theme'
import type { ThemeMode } from '@/lib/theme'

interface AppSidebarProps {
  user: UserProfileResponse
  onLogout: () => void
  isLoggingOut: boolean
}

export function AppSidebar({ user, onLogout, isLoggingOut }: AppSidebarProps) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const { setOpenMobile } = useSidebar()
  const { theme, setTheme } = useTheme()

  const canManageUsers =
    hasRole(user, 'ADMIN') && hasPermission(user, 'USERS_MANAGE')

  const closeMobile = () => setOpenMobile(false)

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link onClick={closeMobile} to="/dashboard" />}
              size="lg"
              tooltip="Miusk 控制台"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <MusicIcon aria-hidden="true" className="size-4" />
              </div>
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-heading font-semibold text-foreground text-sm">
                  Miusk
                </span>
                <span className="truncate text-muted-foreground text-xs">
                  管理控制台
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === '/dashboard'}
                  render={<Link onClick={closeMobile} to="/dashboard" />}
                  tooltip="概览"
                >
                  <LayoutDashboardIcon aria-hidden="true" />
                  <span>概览</span>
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
                    isActive={pathname.startsWith('/admin/users')}
                    render={<Link onClick={closeMobile} to="/admin/users" />}
                    tooltip="用户管理"
                  >
                    <UsersIcon aria-hidden="true" />
                    <span>用户管理</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname.startsWith('/admin/audit')}
                    render={<Link onClick={closeMobile} to="/admin/audit" />}
                    tooltip="审计日志"
                  >
                    <ClipboardListIcon aria-hidden="true" />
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
                  <AvatarFallback className="bg-muted font-medium text-foreground text-xs">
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

              <MenuPopup align="start" className="w-60" side="top">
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

                <MenuGroup>
                  <MenuLinkItem
                    render={
                      <Link
                        onClick={closeMobile}
                        search={{ tab: 'profile' }}
                        to="/settings"
                      />
                    }
                  >
                    <UserIcon aria-hidden="true" />
                    个人资料
                  </MenuLinkItem>
                  <MenuLinkItem
                    render={
                      <Link
                        onClick={closeMobile}
                        search={{ tab: 'password' }}
                        to="/settings"
                      />
                    }
                  >
                    <LockIcon aria-hidden="true" />
                    修改密码
                  </MenuLinkItem>
                  <MenuLinkItem
                    render={
                      <Link
                        onClick={closeMobile}
                        search={{ tab: 'sessions' }}
                        to="/settings"
                      />
                    }
                  >
                    <LaptopIcon aria-hidden="true" />
                    登录设备
                  </MenuLinkItem>
                  <MenuLinkItem
                    render={
                      <Link
                        onClick={closeMobile}
                        search={{ tab: 'subsonic' }}
                        to="/settings"
                      />
                    }
                  >
                    <KeyRoundIcon aria-hidden="true" />
                    Subsonic 凭据
                  </MenuLinkItem>
                </MenuGroup>

                <MenuSeparator />

                <MenuSub>
                  <MenuSubTrigger>
                    <PaletteIcon aria-hidden="true" />
                    外观
                  </MenuSubTrigger>
                  <MenuSubPopup className="w-40">
                    <MenuRadioGroup
                      onValueChange={(value) => {
                        if (
                          value === 'light' ||
                          value === 'dark' ||
                          value === 'system'
                        ) {
                          setTheme(value as ThemeMode)
                        }
                      }}
                      value={theme}
                    >
                      <MenuRadioItem value="light">
                        <span className="flex items-center gap-2">
                          <SunIcon aria-hidden="true" className="size-3.5" />
                          浅色
                        </span>
                      </MenuRadioItem>
                      <MenuRadioItem value="dark">
                        <span className="flex items-center gap-2">
                          <MoonIcon aria-hidden="true" className="size-3.5" />
                          深色
                        </span>
                      </MenuRadioItem>
                      <MenuRadioItem value="system">
                        <span className="flex items-center gap-2">
                          <MonitorIcon aria-hidden="true" className="size-3.5" />
                          跟随系统
                        </span>
                      </MenuRadioItem>
                    </MenuRadioGroup>
                  </MenuSubPopup>
                </MenuSub>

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
