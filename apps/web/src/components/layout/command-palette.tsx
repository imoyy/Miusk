import { useEffect, useMemo } from 'react'
import { useRouter } from '@tanstack/react-router'
import { hasPermission, hasRole } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import {
  ClipboardListIcon,
  KeyRoundIcon,
  LaptopIcon,
  LayoutDashboardIcon,
  LockIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  SunIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react'
import type { ComponentType } from 'react'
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
import { useTheme } from '@/lib/theme'

interface CommandEntry {
  id: string
  label: string
  keywords: string
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
  onSelect: () => void
}

interface CommandGroupData {
  value: string
  items: CommandEntry[]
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
  const canManageUsers =
    hasRole(user, 'ADMIN') && hasPermission(user, 'USERS_MANAGE')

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

  const groups = useMemo<CommandGroupData[]>(() => {
    const navigationItems: CommandEntry[] = [
      {
        id: 'nav-dashboard',
        label: '概览',
        keywords: 'dashboard home 首页 仪表盘',
        icon: LayoutDashboardIcon,
        onSelect: () => {
          void router.navigate({ to: '/dashboard' })
        },
      },
    ]

    if (canManageUsers) {
      navigationItems.push(
        {
          id: 'nav-users',
          label: '用户管理',
          keywords: 'users admin 账户 角色 权限',
          icon: UsersIcon,
          onSelect: () => {
            void router.navigate({ to: '/admin/users' })
          },
        },
        {
          id: 'nav-audit',
          label: '审计日志',
          keywords: 'audit logs 安全 记录 事件',
          icon: ClipboardListIcon,
          onSelect: () => {
            void router.navigate({ to: '/admin/audit' })
          },
        },
      )
    }

    const accountItems: CommandEntry[] = [
      {
        id: 'settings-appearance',
        label: '外观与主题',
        keywords: 'settings theme monet appearance 设置 主题 配色 外观 彩虹',
        icon: PaletteIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'appearance' } })
        },
      },
      {
        id: 'settings-profile',
        label: '个人资料',
        keywords: 'profile 昵称 显示名称 邮箱',
        icon: UserIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'profile' } })
        },
      },
      {
        id: 'settings-password',
        label: '修改密码',
        keywords: 'password security 登录密码',
        icon: LockIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'password' } })
        },
      },
      {
        id: 'settings-sessions',
        label: '登录设备',
        keywords: 'sessions devices 会话 在线设备',
        icon: LaptopIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'sessions' } })
        },
      },
      {
        id: 'settings-subsonic',
        label: 'Subsonic 凭据',
        keywords: 'subsonic opensubsonic api key 应用密码 客户端',
        icon: KeyRoundIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'subsonic' } })
        },
      },
    ]

    const themeItems: CommandEntry[] = [
      {
        id: 'theme-light',
        label: '切换到浅色外观',
        keywords: 'light theme 亮色 白天',
        icon: SunIcon,
        onSelect: () => setTheme('light'),
      },
      {
        id: 'theme-dark',
        label: '切换到深色外观',
        keywords: 'dark theme 暗色 夜间',
        icon: MoonIcon,
        onSelect: () => setTheme('dark'),
      },
      {
        id: 'theme-system',
        label: '外观跟随系统',
        keywords: 'system auto theme 自动',
        icon: MonitorIcon,
        onSelect: () => setTheme('system'),
      },
    ]

    return [
      { value: '导航', items: navigationItems },
      { value: '账户与凭据', items: accountItems },
      { value: '外观', items: themeItems },
    ]
  }, [canManageUsers, router, setTheme])

  const handleSelect = (item: CommandEntry) => {
    onOpenChange(false)
    item.onSelect()
  }

  return (
    <CommandDialog onOpenChange={onOpenChange} open={open}>
      <CommandDialogPopup>
        <Command
          items={groups}
          itemToStringValue={(item) => {
            if (typeof item === 'object' && item !== null && 'label' in item) {
              const entry = item as CommandEntry
              return `${entry.label} ${entry.keywords}`
            }
            return String(item ?? '')
          }}
        >
          <CommandInput placeholder="搜索页面、账户设置或操作…" />
          <CommandPanel>
            <CommandEmpty>未找到匹配的结果</CommandEmpty>
            <CommandList>
              {(group: CommandGroupData, index: number) => (
                <div key={group.value}>
                  {index > 0 && <CommandSeparator />}
                  <CommandGroup items={group.items}>
                    <CommandGroupLabel>{group.value}</CommandGroupLabel>
                    <CommandCollection>
                      {(item: CommandEntry) => {
                        const Icon = item.icon
                        return (
                          <CommandItem
                            key={item.id}
                            onClick={() => handleSelect(item)}
                            value={item}
                          >
                            <Icon
                              aria-hidden="true"
                              className="size-4 text-muted-foreground"
                            />
                            <span>{item.label}</span>
                          </CommandItem>
                        )
                      }}
                    </CommandCollection>
                  </CommandGroup>
                </div>
              )}
            </CommandList>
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
                <span className="ms-0.5">打开</span>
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
