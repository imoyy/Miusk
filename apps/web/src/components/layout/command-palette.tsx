import { useEffect, useMemo } from 'react'
import { useRouter } from '@tanstack/react-router'
import { hasPermission, hasRole } from '@miusk/shared'
import type { UserProfileResponse } from '@miusk/shared'
import KeyRoundIcon from '~icons/material-symbols/key-outline-rounded'
import MonitorIcon from '~icons/material-symbols/desktop-windows-outline-rounded'
import UserIcon from '~icons/material-symbols/person-outline-rounded'
import type { ComponentType, SVGProps } from 'react'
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

function LightThemeIcon(props: SVGProps<SVGSVGElement>) {
  return <ThemeToggleIcon {...props} mode="light" />
}

function DarkThemeIcon(props: SVGProps<SVGSVGElement>) {
  return <ThemeToggleIcon {...props} mode="dark" />
}

interface CommandEntry {
  id: string
  label: string
  keywords: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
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
  const canReadLibrary = hasPermission(user, 'LIBRARY_READ')
  const canManageLibraries =
    hasPermission(user, 'LIBRARY_SCAN') || hasPermission(user, 'SYSTEM_ADMIN')
  const canScan = hasPermission(user, 'LIBRARY_SCAN')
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
        icon: DashboardIcon,
        onSelect: () => {
          void router.navigate({ to: '/dashboard' })
        },
      },
    ]

    if (canReadLibrary) {
      navigationItems.push(
        {
          id: 'nav-albums',
          label: '专辑',
          keywords: 'albums cover 专辑 唱片 封面',
          icon: AlbumIcon,
          onSelect: () => {
            void router.navigate({ to: '/albums' })
          },
        },
        {
          id: 'nav-artists',
          label: '艺术家',
          keywords: 'artists singer band 艺术家 歌手 乐队',
          icon: ArtistIcon,
          onSelect: () => {
            void router.navigate({ to: '/artists' })
          },
        },
        {
          id: 'nav-tracks',
          label: '曲目',
          keywords: 'tracks songs music 曲目 歌曲 音乐',
          icon: TrackIcon,
          onSelect: () => {
            void router.navigate({ to: '/tracks' })
          },
        },
        {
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
          icon: AuditLogIcon,
          onSelect: () => {
            void router.navigate({ to: '/admin/audit' })
          },
        },
      )
    }

    const settingsItems: CommandEntry[] = [
      {
        id: 'settings-general',
        label: '外观与主题',
        keywords: 'settings general theme appearance 设置 通用 主题 配色 外观',
        icon: PaletteIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'general' } })
        },
      },
      {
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
        id: 'settings-client',
        label: '客户端凭据',
        keywords: 'client subsonic opensubsonic api key 应用密码 客户端 凭据',
        icon: KeyRoundIcon,
        onSelect: () => {
          void router.navigate({ to: '/settings', search: { tab: 'client' } })
        },
      },
    ]

    const themeItems: CommandEntry[] = [
      {
        id: 'theme-light',
        label: '切换到浅色外观',
        keywords: 'light theme 亮色 白天',
        icon: LightThemeIcon,
        onSelect: () => setTheme('light'),
      },
      {
        id: 'theme-dark',
        label: '切换到深色外观',
        keywords: 'dark theme 暗色 夜间',
        icon: DarkThemeIcon,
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
      { value: '设置', items: settingsItems },
      { value: '外观', items: themeItems },
    ]
  }, [canReadLibrary, canManageLibraries, canScan, canManageUsers, router, setTheme])

  const handleSelect = (item: CommandEntry) => {
    onOpenChange(false)
    item.onSelect()
  }

  return (
    <CommandDialog onOpenChange={onOpenChange} open={open}>
      <CommandDialogPopup>
        <Command
          filter={(item, query) => {
            const q = query.trim().toLowerCase()
            if (!q) return true
            if (typeof item === 'object' && item !== null && 'label' in item) {
              const entry = item as CommandEntry
              return `${entry.label} ${entry.keywords}`.toLowerCase().includes(q)
            }
            return String(item ?? '').toLowerCase().includes(q)
          }}
          items={groups}
          itemToStringValue={(item) => {
            if (typeof item === 'object' && item !== null && 'label' in item) {
              return (item as CommandEntry).label
            }
            return String(item ?? '')
          }}
        >
          <CommandInput placeholder="搜索" />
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
                            <Icon aria-hidden="true" className="size-4.5" />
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
