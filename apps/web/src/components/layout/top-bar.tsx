import type { ReactNode } from 'react'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'

interface TopBarProps {
  title: string
  /** 右侧的全局操作，例如搜索与明暗切换。 */
  children?: ReactNode
}

/** 应用顶栏。页面标题只在这里出现，也是该页唯一的 h1。 */
export function TopBar({ title, children }: TopBarProps) {
  return (
    <header className="sticky top-0 z-10 shrink-0 border-b bg-background/85 backdrop-blur-md md:rounded-t-xl">
      {/* 与正文同宽，标题和内容左对齐 */}
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-4 sm:px-6 lg:px-8">
        <SidebarTrigger className="md:hidden" />
        <Separator className="me-1 h-4 md:hidden" orientation="vertical" />
        <h1 className="min-w-0 truncate font-heading font-semibold text-lg tracking-tight">
          {title}
        </h1>
        <div className="ms-auto flex items-center gap-1.5">{children}</div>
      </div>
    </header>
  )
}
