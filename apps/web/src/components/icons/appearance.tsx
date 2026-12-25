import * as m from 'motion/react-m'
import { useId } from 'react'
import type { ReactElement, SVGProps } from 'react'
import { cn } from '@/lib/utils'
import { ICON_MOTION, type StatefulIconProps } from './shared'

export interface ThemeToggleIconProps extends SVGProps<SVGSVGElement> {
  /** 'light' 显示太阳，'dark' 显示新月；切换时弹性过渡。 */
  mode?: 'light' | 'dark'
}

const SUN_RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const

/** 明暗外观图标：实心核心加短光芒线条，支持太阳与新月间平滑形变。 */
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
          <m.circle
            {...ICON_MOTION}
            animate={{ x: isDark ? 0 : 10, y: isDark ? 0 : -10 }}
            cx="16.4"
            cy="8"
            fill="black"
            r="6"
          />
        </mask>
      </defs>
      <m.g
        {...ICON_MOTION}
        animate={{
          opacity: isDark ? 0 : 0.55,
          scale: isDark ? 0.45 : 1,
          rotate: isDark ? -45 : 0,
        }}
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
        style={{ transformOrigin: '12px 12px' }}
      >
        {SUN_RAY_ANGLES.map((angle) => (
          <line
            key={angle}
            transform={`rotate(${angle} 12 12)`}
            x1="12"
            x2="12"
            y1="2.2"
            y2="4.2"
          />
        ))}
      </m.g>
      <m.circle
        {...ICON_MOTION}
        animate={{ scale: isDark ? 1.06 : 0.68 }}
        cx="12"
        cy="12"
        fill="currentColor"
        fillOpacity="0.95"
        mask={`url(#${maskId})`}
        r="7.4"
      />
      <m.circle
        {...ICON_MOTION}
        animate={{ opacity: isDark ? 0.36 : 0, scale: isDark ? 1 : 0.3 }}
        cx="17.8"
        cy="7"
        fill="currentColor"
        r="2.1"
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
        <m.g
          {...ICON_MOTION}
          animate={{ rotate: active ? 90 : 0 }}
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
        </m.g>
      </g>
    </svg>
  )
}
