import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import type { ComponentType, SVGProps } from 'react'
import ArrowDropDownCircleIcon from '~icons/material-symbols/arrow-drop-down-circle-outline-rounded'
import ArrowLeftIcon from '~icons/material-symbols/arrow-back-rounded'
import DialogsIcon from '~icons/material-symbols/dialogs-outline-rounded'
import LabelIcon from '~icons/material-symbols/label-outline-rounded'
import MenuIcon from '~icons/material-symbols/menu-rounded'
import MousePointerClickIcon from '~icons/material-symbols/ads-click-rounded'
import PipetteIcon from '~icons/material-symbols/colorize-rounded'
import TextFieldsIcon from '~icons/material-symbols/text-fields-rounded'
import ToggleRightIcon from '~icons/material-symbols/toggle-on-outline-rounded'
import {
  ButtonGroupIcon,
  MusicLibraryIcon,
  PageSectionIcon,
  PaletteIcon,
  SegmentedListIcon,
  SegmentedTableIcon,
  SidebarPanelIcon,
  ThemeToggleIcon,
} from '@/components/icons'
import { Logo } from '@/components/layout/logo'
import { TopBar } from '@/components/layout/top-bar'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { isSidebarInitiallyOpen } from '@/lib/request-env'
import { useTheme } from '@/lib/theme'
import {
  SegmentedListDemoSection,
  TableDemoSection,
} from './collections-sections'
import {
  ButtonDemoSection,
  ButtonGroupDemoSection,
  SwitchDemoSection,
} from './controls-sections'
import { IconsDemoSection } from './icons-section'
import {
  FeedbackDemoSection,
  InputDemoSection,
  SelectDemoSection,
} from './inputs-and-feedback-sections'
import {
  PageSectionDemoSection,
  SidebarDemoSection,
} from './layout-sections'
import { MenuDemoSection } from './menu-section'
import { OverlaysDemoSection } from './overlays-section'
import {
  ColorPickerDemoSection,
  ThemeToolbarSection,
} from './theme-and-color-sections'

interface NavItem {
  id: string
  label: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
}

interface NavGroup {
  label: string
  items: readonly NavItem[]
}

const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: '主题',
    items: [
      { id: 'theme', label: '主题与色彩角色', icon: PaletteIcon },
      { id: 'icons', label: '定制图标', icon: MusicLibraryIcon },
      { id: 'color-picker', label: '取色器', icon: PipetteIcon },
    ],
  },
  {
    label: '基础控件',
    items: [
      { id: 'button', label: '按钮', icon: MousePointerClickIcon },
      { id: 'button-group', label: '按钮组', icon: ButtonGroupIcon },
      { id: 'switch', label: '开关', icon: ToggleRightIcon },
      { id: 'input', label: '输入与搜索', icon: TextFieldsIcon },
      {
        id: 'select',
        label: '选择器',
        icon: ArrowDropDownCircleIcon,
      },
      { id: 'feedback', label: '状态与反馈', icon: LabelIcon },
      { id: 'menu', label: '菜单', icon: MenuIcon },
    ],
  },
  {
    label: '数据与列表',
    items: [
      { id: 'segmented-list', label: '分段列表', icon: SegmentedListIcon },
      { id: 'table', label: '分段表格', icon: SegmentedTableIcon },
    ],
  },
  {
    label: '浮层',
    items: [{ id: 'overlays', label: '弹窗与提示', icon: DialogsIcon }],
  },
  {
    label: '布局与导航',
    items: [
      { id: 'page-section', label: '页面分区', icon: PageSectionIcon },
      { id: 'sidebar', label: '侧边栏', icon: SidebarPanelIcon },
    ],
  },
]

const ALL_ITEMS = NAV_GROUPS.flatMap((group) => group.items)

export function ComponentDemoPage() {
  return (
    <SidebarProvider defaultOpen={isSidebarInitiallyOpen()}>
      <ComponentDemoShell />
    </SidebarProvider>
  )
}

function ComponentDemoShell() {
  const { resolvedTheme, setTheme } = useTheme()
  const { setOpenMobile } = useSidebar()
  const [activeSection, setActiveSection] = useState<string>('theme')

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )
        const top = visible[0]
        if (top?.target.id) {
          setActiveSection(top.target.id)
        }
      },
      { rootMargin: '-15% 0px -70% 0px' },
    )

    for (const item of ALL_ITEMS) {
      const element = document.getElementById(item.id)
      if (element) observer.observe(element)
    }

    return () => observer.disconnect()
  }, [])

  const navigateToSection = (id: string) => {
    setActiveSection(id)
    setOpenMobile(false)
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const toggleTheme = () => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  }

  return (
    <>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader className="h-16 flex-row items-center overflow-hidden">
          <SidebarTrigger className="max-md:hidden" />
          <div className="flex min-w-0 items-center gap-2 px-1 font-heading font-semibold text-foreground text-sm group-data-[collapsible=icon]:hidden">
            <Logo />
            <span className="truncate">Miusk</span>
          </div>
        </SidebarHeader>

        <SidebarContent>
          {NAV_GROUPS.map((group) => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const Icon = item.icon
                    return (
                      <SidebarMenuItem key={item.id}>
                        <SidebarMenuButton
                          isActive={activeSection === item.id}
                          onClick={() => navigateToSection(item.id)}
                          tooltip={item.label}
                        >
                          <Icon aria-hidden="true" />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                render={<Link to="/" />}
                tooltip="返回控制台"
              >
                <ArrowLeftIcon aria-hidden="true" />
                <span>返回控制台</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SidebarInset className="min-w-0">
        <TopBar title="组件展示">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={
                    resolvedTheme === 'dark' ? '切换为浅色外观' : '切换为深色外观'
                  }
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
            <TooltipPopup>
              {resolvedTheme === 'dark' ? '切换为浅色外观' : '切换为深色外观'}
            </TooltipPopup>
          </Tooltip>
        </TopBar>

        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-10 px-4 py-6 pb-16 sm:px-6 lg:px-8">
          <div className="scroll-mt-20" id="theme">
            <ThemeToolbarSection />
          </div>
          <div className="scroll-mt-20" id="icons">
            <IconsDemoSection />
          </div>
          <div className="scroll-mt-20" id="color-picker">
            <ColorPickerDemoSection />
          </div>
          <div className="scroll-mt-20" id="button">
            <ButtonDemoSection />
          </div>
          <div className="scroll-mt-20" id="button-group">
            <ButtonGroupDemoSection />
          </div>
          <div className="scroll-mt-20" id="switch">
            <SwitchDemoSection />
          </div>
          <div className="scroll-mt-20" id="input">
            <InputDemoSection />
          </div>
          <div className="scroll-mt-20" id="select">
            <SelectDemoSection />
          </div>
          <div className="scroll-mt-20" id="feedback">
            <FeedbackDemoSection />
          </div>
          <div className="scroll-mt-20" id="menu">
            <MenuDemoSection />
          </div>
          <div className="scroll-mt-20" id="segmented-list">
            <SegmentedListDemoSection />
          </div>
          <div className="scroll-mt-20" id="table">
            <TableDemoSection />
          </div>
          <div className="scroll-mt-20" id="overlays">
            <OverlaysDemoSection />
          </div>
          <div className="scroll-mt-20" id="page-section">
            <PageSectionDemoSection />
          </div>
          <div className="scroll-mt-20" id="sidebar">
            <SidebarDemoSection />
          </div>
        </div>
      </SidebarInset>
    </>
  )
}
