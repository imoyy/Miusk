import { useId } from 'react'
import type { ReactElement, SVGProps } from 'react'
import { cn } from '@/lib/utils'
import { SPRING_MOTION, type StatefulIconProps } from './shared'

export interface ThemeToggleIconProps extends SVGProps<SVGSVGElement> {
  /** 'light' 显示太阳，'dark' 显示新月；切换时弹性过渡。 */
  mode?: 'light' | 'dark'
}

/** 明暗外观图标：实心核心加光晕/星点，支持太阳与新月间平滑形变。 */
export function ThemeToggleIcon({
  mode = 'light',
  className,
  ...props
}: ThemeToggleIconProps): ReactElement {
  const maskId = useId()
  const isDark = mode === 'dark'

  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      {...props}
    >
      <defs>
        <mask id={maskId}>
          <rect fill="white" height="24" width="24" />
          <circle
            className={SPRING_MOTION}
            cx="16.4"
            cy="8"
            fill="black"
            r="6"
            style={{
              transform: isDark
                ? 'translate(0px, 0px)'
                : 'translate(10px, -10px)',
            }}
          />
        </mask>
      </defs>
      <circle
        className={SPRING_MOTION}
        cx="12"
        cy="12"
        fill="currentColor"
        r="9"
        style={{
          opacity: isDark ? 0 : 0.28,
          transform: isDark ? 'scale(0.7)' : 'scale(1)',
          transformOrigin: '12px 12px',
        }}
      />
      <circle
        className={SPRING_MOTION}
        cx="12"
        cy="12"
        fill="currentColor"
        fillOpacity="0.95"
        mask={`url(#${maskId})`}
        r="7.4"
        style={{
          transform: isDark ? 'scale(1.06)' : 'scale(0.7)',
          transformOrigin: '12px 12px',
        }}
      />
      <circle
        className={SPRING_MOTION}
        cx="17.8"
        cy="7"
        fill="currentColor"
        r="2.1"
        style={{
          opacity: isDark ? 0.36 : 0,
          transform: isDark ? 'scale(1)' : 'scale(0.3)',
          transformOrigin: '17.8px 7px',
        }}
      />
    </svg>
  )
}

/** 主题色板图标：四分圆盘分段色阶，2px 十字切缝，激活态旋转 90°。 */
export function PaletteIcon({
  active = false,
  className,
  ...props
}: StatefulIconProps): ReactElement {
  const clipId = useId()

  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      {...props}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="12" cy="12" r="9.5" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <g
          className={SPRING_MOTION}
          style={{
            transform: active ? 'rotate(90deg)' : 'rotate(0deg)',
            transformOrigin: '12px 12px',
          }}
        >
          <rect
            fill="currentColor"
            fillOpacity="0.95"
            height="10"
            rx="1.8"
            width="10"
            x="1"
            y="1"
          />
          <rect
            fill="currentColor"
            fillOpacity="0.6"
            height="10"
            rx="1.8"
            width="10"
            x="13"
            y="1"
          />
          <rect
            fill="currentColor"
            fillOpacity="0.36"
            height="10"
            rx="1.8"
            width="10"
            x="1"
            y="13"
          />
          <rect
            fill="currentColor"
            fillOpacity="0.18"
            height="10"
            rx="1.8"
            width="10"
            x="13"
            y="13"
          />
        </g>
      </g>
    </svg>
  )
}
