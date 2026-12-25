import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  AuditLogIcon,
  ButtonGroupIcon,
  DashboardIcon,
  MusicLibraryIcon,
  PageSectionIcon,
  PaletteIcon,
  SegmentedListIcon,
  SegmentedTableIcon,
  SettingsIcon,
  SidebarPanelIcon,
  ThemeToggleIcon,
  UsersIcon,
} from '@/components/icons'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import { SegmentedList, SegmentedListItem } from '@/components/ui/segmented-list'
import { cn } from '@/lib/utils'

type IconTone = 'foreground' | 'primary'

interface IconShowcaseItem {
  id: string
  label: string
  category: string
  render: (active: boolean, className: string) => ReactNode
}

const CUSTOM_ICONS: readonly IconShowcaseItem[] = [
  {
    id: 'sidebar-panel',
    label: '侧边栏切换',
    category: '布局',
    render: (active, className) => (
      <SidebarPanelIcon className={className} open={!active} />
    ),
  },
  {
    id: 'dashboard',
    label: '概览仪表盘',
    category: '导航',
    render: (active, className) => (
      <DashboardIcon active={active} className={className} />
    ),
  },
  {
    id: 'segmented-list',
    label: '分段列表',
    category: '布局',
    render: (active, className) => (
      <SegmentedListIcon active={active} className={className} />
    ),
  },
  {
    id: 'segmented-table',
    label: '分段表格',
    category: '数据',
    render: (active, className) => (
      <SegmentedTableIcon active={active} className={className} />
    ),
  },
  {
    id: 'button-group',
    label: '连接按钮组',
    category: '控件',
    render: (active, className) => (
      <ButtonGroupIcon active={active} className={className} />
    ),
  },
  {
    id: 'page-section',
    label: '页面分区',
    category: '布局',
    render: (active, className) => (
      <PageSectionIcon active={active} className={className} />
    ),
  },
  {
    id: 'theme-toggle',
    label: '明暗切换',
    category: '外观',
    render: (active, className) => (
      <ThemeToggleIcon
        className={className}
        mode={active ? 'dark' : 'light'}
      />
    ),
  },
  {
    id: 'palette',
    label: '主题色板',
    category: '外观',
    render: (active, className) => (
      <PaletteIcon active={active} className={className} />
    ),
  },
  {
    id: 'users',
    label: '用户管理',
    category: '导航',
    render: (active, className) => (
      <UsersIcon active={active} className={className} />
    ),
  },
  {
    id: 'audit-log',
    label: '审计日志',
    category: '导航',
    render: (active, className) => (
      <AuditLogIcon active={active} className={className} />
    ),
  },
  {
    id: 'settings',
    label: '系统设置',
    category: '导航',
    render: (active, className) => (
      <SettingsIcon active={active} className={className} />
    ),
  },
  {
    id: 'music-library',
    label: '黑胶曲库',
    category: '品牌',
    render: (active, className) => (
      <MusicLibraryIcon active={active} className={className} />
    ),
  },
]

export function IconsDemoSection() {
  const [tone, setTone] = useState<IconTone>('foreground')
  const [activeMap, setActiveMap] = useState<Record<string, boolean>>({})

  const allActive = CUSTOM_ICONS.every((item) => Boolean(activeMap[item.id]))

  const toggleItem = (id: string) => {
    setActiveMap((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const toggleAll = () => {
    const next = !allActive
    setActiveMap(
      Object.fromEntries(CUSTOM_ICONS.map((item) => [item.id, next])),
    )
  }

  return (
    <PageSection
      description="分段双色块体系：无细描边、大外角配小内角、2px 缝隙，点击任意卡片触发弹性状态变化。"
      title="定制图标"
    >
      <SegmentedList>
        <SegmentedListItem
          icon={<MusicLibraryIcon active={allActive} />}
          title="预览控制"
          trailing={
            <>
              <ConnectedButtonGroup<IconTone>
                aria-label="图标色彩"
                onValueChange={setTone}
                size="sm"
                value={tone}
              >
                <ConnectedButtonGroupItem value="foreground">
                  跟随文字
                </ConnectedButtonGroupItem>
                <ConnectedButtonGroupItem value="primary">
                  主题色
                </ConnectedButtonGroupItem>
              </ConnectedButtonGroup>
              <Button
                onClick={toggleAll}
                size="sm"
                type="button"
                variant="secondary"
              >
                {allActive ? '恢复默认态' : '切换全部状态'}
              </Button>
            </>
          }
        />
      </SegmentedList>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {CUSTOM_ICONS.map((item) => {
          const isActive = Boolean(activeMap[item.id])
          return (
            <button
              aria-pressed={isActive}
              className={cn(
                'flex cursor-pointer flex-col justify-between gap-3 rounded-[20px] bg-card p-3.5 text-start outline-none transition-[border-radius,background-color] duration-250 ease-spring hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_5%)] active:rounded-xl focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-colors',
                isActive && 'bg-selected/65',
              )}
              key={item.id}
              onClick={() => toggleItem(item.id)}
              type="button"
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="truncate font-medium text-sm">
                  {item.label}
                </span>
                <span className="shrink-0 text-muted-foreground text-xs">
                  {item.category}
                </span>
              </div>

              <div
                className={cn(
                  'flex w-full items-center justify-around py-1',
                  tone === 'primary' ? 'text-primary' : 'text-foreground',
                )}
              >
                <span className="inline-flex size-8 items-center justify-center rounded-full bg-background">
                  {item.render(isActive, 'size-5')}
                </span>
                {item.render(isActive, 'size-7')}
              </div>
            </button>
          )
        })}
      </div>
    </PageSection>
  )
}
