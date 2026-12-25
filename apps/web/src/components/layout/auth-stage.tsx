import MoonIcon from '~icons/material-symbols/dark-mode-outline-rounded'
import MusicIcon from '~icons/material-symbols/music-note-rounded'
import SunIcon from '~icons/material-symbols/light-mode-outline-rounded'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

interface AuthStageProps {
  title: string
  description?: ReactNode
  children: ReactNode
  maxWidth?: 'sm' | 'md'
}

/** 认证与阻断页左右分屏：左侧无框表单，右侧随主题色变化的几何装饰。 */
export function AuthStage({
  title,
  description,
  children,
  maxWidth = 'sm',
}: AuthStageProps) {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-2">
      <div className="flex min-h-dvh flex-col px-6 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-heading font-semibold text-base tracking-tight">
            <MusicIcon aria-hidden="true" className="size-5 text-primary" />
            <span>Miusk</span>
          </div>

          <Button
            aria-label={
              resolvedTheme === 'dark' ? '切换为浅色外观' : '切换为深色外观'
            }
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            {resolvedTheme === 'dark' ? (
              <SunIcon aria-hidden="true" />
            ) : (
              <MoonIcon aria-hidden="true" />
            )}
          </Button>
        </header>

        <div
          className={cn(
            'mx-auto my-auto flex w-full flex-col gap-7 py-10',
            maxWidth === 'sm' ? 'max-w-sm' : 'max-w-md',
          )}
        >
          <div className="flex flex-col gap-2">
            <h1 className="font-heading font-semibold text-3xl tracking-tight">
              {title}
            </h1>
            {description && (
              <p className="text-muted-foreground text-sm leading-relaxed">
                {description}
              </p>
            )}
          </div>

          {children}
        </div>

        <div aria-hidden="true" className="h-8" />
      </div>

      <div aria-hidden="true" className="hidden p-4 lg:flex">
        <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-[28px] bg-card p-10">
          <svg
            className="h-full max-h-[560px] w-full max-w-[560px]"
            fill="none"
            viewBox="0 0 480 480"
          >
            {/* 柔和背景色块 */}
            <rect
              fill="var(--background)"
              height="440"
              rx="36"
              width="440"
              x="20"
              y="20"
            />

            {/* 唱片同心圆（左上） */}
            <circle cx="156" cy="164" fill="var(--primary)" r="86" />
            <circle
              cx="156"
              cy="164"
              fill="none"
              opacity="0.24"
              r="62"
              stroke="var(--primary-foreground)"
              strokeWidth="4"
            />
            <circle cx="156" cy="164" fill="var(--selected)" r="30" />
            <circle cx="156" cy="164" fill="var(--card)" r="10" />

            {/* 胶囊条（右上） */}
            <rect
              fill="var(--selected)"
              height="68"
              rx="34"
              width="148"
              x="272"
              y="76"
            />
            <circle cx="306" cy="110" fill="var(--primary)" r="16" />

            {/* 圆角方块（右中） */}
            <rect
              fill="var(--chart-2)"
              height="108"
              opacity="0.88"
              rx="28"
              width="108"
              x="312"
              y="174"
            />
            <circle cx="366" cy="228" fill="var(--background)" r="22" />

            {/* 四瓣花形（左下） */}
            <g transform="translate(116 344)">
              <circle cx="-26" cy="-26" fill="var(--selected)" r="34" />
              <circle cx="26" cy="-26" fill="var(--selected)" r="34" />
              <circle cx="-26" cy="26" fill="var(--selected)" r="34" />
              <circle cx="26" cy="26" fill="var(--selected)" r="34" />
              <circle cx="0" cy="0" fill="var(--primary)" r="22" />
            </g>

            {/* 半圆（中下） */}
            <path
              d="M214 334a62 62 0 0 1 124 0z"
              fill="var(--primary)"
              opacity="0.86"
            />
            <rect
              fill="var(--chart-3)"
              height="36"
              opacity="0.72"
              rx="18"
              width="124"
              x="214"
              y="352"
            />

            {/* 右下音柱 */}
            <rect
              fill="var(--selected)"
              height="52"
              rx="14"
              width="28"
              x="362"
              y="344"
            />
            <rect
              fill="var(--primary)"
              height="92"
              rx="14"
              width="28"
              x="398"
              y="304"
            />
            <rect
              fill="var(--chart-2)"
              height="36"
              opacity="0.85"
              rx="12"
              width="24"
              x="266"
              y="206"
            />
          </svg>
        </div>
      </div>
    </main>
  )
}
