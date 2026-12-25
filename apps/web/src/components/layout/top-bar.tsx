import { Link } from '@tanstack/react-router'
import ArrowBackIcon from '~icons/material-symbols/arrow-back-rounded'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'

export interface TopBarParent {
  label: string
  to: '/albums' | '/artists' | '/tracks' | '/playlists' | '/libraries'
}

interface TopBarProps {
  title: string
  /** 仅用于真正的下级页面，例如「专辑 › Blue Train」。 */
  parent?: TopBarParent
  /** 右侧的全局操作，例如搜索与明暗切换。 */
  children?: ReactNode
}

/** 应用顶栏。页面标题只在这里出现，也是该页唯一的 h1。 */
export function TopBar({ title, parent, children }: TopBarProps) {
  return (
    <header className="sticky top-0 z-10 shrink-0 border-b bg-background/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
      {/* 与正文同宽，标题和内容左对齐 */}
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-4 sm:px-6 lg:px-8">
        <SidebarTrigger className="md:hidden" />
        <Separator className="me-1 h-4 md:hidden" orientation="vertical" />
        {parent && (
          <>
            <Button
              aria-label={`返回${parent.label}`}
              className="sm:hidden"
              render={<Link to={parent.to} />}
              size="icon-sm"
              variant="ghost"
            >
              <ArrowBackIcon aria-hidden="true" />
            </Button>
            <Link
              className="hidden shrink-0 items-center font-heading font-medium text-muted-foreground text-lg tracking-tight transition-colors hover:text-foreground sm:inline-flex"
              to={parent.to}
            >
              {parent.label}
            </Link>
            <ChevronRightIcon
              aria-hidden="true"
              className="hidden size-5 shrink-0 text-muted-foreground/60 sm:block"
            />
          </>
        )}
        <h1 className="min-w-0 truncate font-heading font-semibold text-lg tracking-tight">
          {title}
        </h1>
        <div className="ms-auto flex items-center gap-1.5">{children}</div>
      </div>
    </header>
  )
}
