import { useState } from 'react'
import PanelLeftIcon from '~icons/material-symbols/left-panel-open-outline-rounded'
import KeyboardIcon from '~icons/material-symbols/keyboard-outline-rounded'
import NavigationIcon from '~icons/material-symbols/near-me-outline-rounded'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import {
  SegmentedList,
  SegmentedListItem,
  SegmentedListSwitchItem,
} from '@/components/ui/segmented-list'
import { useSidebar } from '@/components/ui/sidebar'

export function PageSectionDemoSection() {
  const [showDescription, setShowDescription] = useState(true)

  return (
    <PageSection
      description="PageSection：宽屏左 1 份标题、右 3 份内容横向铺满；窄屏折叠为单栏。"
      title="页面分区"
    >
      <SegmentedList>
        <SegmentedListSwitchItem
          checked={showDescription}
          description="切换下方预览中左侧说明文字的显示"
          onCheckedChange={setShowDescription}
          title="显示分区说明"
        />
      </SegmentedList>

      <div className="mt-4 rounded-[20px] bg-card p-5">
        <PageSection
          description={
            showDescription
              ? '左侧标题与说明自动对齐，右侧内容占满剩余空间。'
              : undefined
          }
          title="示例分区"
        >
          <div className="flex flex-col gap-2 rounded-2xl bg-background p-4 text-sm">
            <span className="font-medium">右栏内容区（3fr）</span>
            <span className="text-muted-foreground text-xs">
              宽屏下与左栏（1fr）保持 1:3 比例并横向铺满容器，窄屏自动堆叠。
            </span>
          </div>
        </PageSection>
      </div>
    </PageSection>
  )
}

export function SidebarDemoSection() {
  const { state, isMobile, toggleSidebar } = useSidebar()

  return (
    <PageSection
      description="Sidebar：本页左侧即实时运行自维护侧边栏，含图标折叠、原地不位移切换按钮与选中胶囊高亮。"
      title="侧边栏"
    >
      <SegmentedList>
        <SegmentedListItem
          description={
            isMobile
              ? '当前为移动端抽屉模式'
              : '点击按钮或侧栏左上角触发器切换'
          }
          icon={<PanelLeftIcon aria-hidden="true" />}
          title="展开 / 折叠状态"
          trailing={
            <>
              <span className="text-muted-foreground text-xs">
                {state === 'expanded' ? '已展开' : '图标栏'}
              </span>
              <Button
                onClick={toggleSidebar}
                size="sm"
                type="button"
                variant="secondary"
              >
                {state === 'expanded' ? '折叠侧边栏' : '展开侧边栏'}
              </Button>
            </>
          }
        />

        <SegmentedListItem
          description="任意位置按下快捷键切换侧边栏"
          icon={<KeyboardIcon aria-hidden="true" />}
          title="键盘快捷键"
          trailing={<Kbd>⌘B / Ctrl+B</Kbd>}
        />

        <SegmentedListItem
          description="左侧目录项在滚动时自动同步高亮（bg-selected），折叠为图标栏后悬停显示 Tooltip。"
          icon={<NavigationIcon aria-hidden="true" />}
          title="导航交互要点"
        />
      </SegmentedList>
    </PageSection>
  )
}
