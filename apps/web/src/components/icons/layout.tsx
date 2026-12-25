import * as m from 'motion/react-m'
import { useId } from 'react'
import type { ReactElement, SVGProps } from 'react'
import { cn } from '@/lib/utils'
import { ICON_MOTION, type StatefulIconProps } from './shared'

export interface SidebarPanelIconProps extends SVGProps<SVGSVGElement> {
  open?: boolean
}

/** 侧边栏双色块图标：大外角配小内角与 2px 缝隙，随展开/收起弹性滑动。 */
export function SidebarPanelIcon({
  open = true,
  className,
  ...props
}: SidebarPanelIconProps): ReactElement {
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
          <rect height="17" rx="5.5" width="19" x="2.5" y="3.5" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <m.g
          {...ICON_MOTION}
          animate={{ x: open ? 0 : -3.1 }}
        >
          <rect
            fill="currentColor"
            fillOpacity="0.95"
            height="17"
            rx="1.8"
            width="10.8"
            x="-1"
            y="3.5"
          />
          <rect
            fill="currentColor"
            fillOpacity="0.3"
            height="17"
            rx="1.8"
            width="13.5"
            x="11.8"
            y="3.5"
          />
        </m.g>
      </g>
    </svg>
  )
}

/** 页面分区双栏图标：左侧标题块配右侧堆叠内容区。 */
export function PageSectionIcon({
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
          <rect height="17" rx="5.5" width="19" x="2.5" y="3.5" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: active ? 0.22 : 0.95 }}
          fill="currentColor"
          height="9.2"
          rx="2"
          width="7.2"
          x="1"
          y="2"
        />
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: active ? 0.95 : 0.22 }}
          fill="currentColor"
          height="9"
          rx="2"
          width="7.2"
          x="1"
          y="13.2"
        />
        <rect
          fill="currentColor"
          fillOpacity="0.34"
          height="9.2"
          rx="1.8"
          width="13"
          x="10.2"
          y="2"
        />
        <rect
          fill="currentColor"
          fillOpacity="0.34"
          height="9"
          rx="1.8"
          width="13"
          x="10.2"
          y="13.2"
        />
      </g>
    </svg>
  )
}

/** 分段列表图标：三行独立色块，外角大圆角、内角小圆角、2px 行距。 */
export function SegmentedListIcon({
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
          <rect height="19" rx="5.5" width="19" x="2.5" y="2.5" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: active ? 0.3 : 0.95 }}
          fill="currentColor"
          height="6.5"
          rx="1.8"
          width="19"
          x="2.5"
          y="1"
        />
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: active ? 0.95 : 0.3 }}
          fill="currentColor"
          height="5"
          rx="1.8"
          width="19"
          x="2.5"
          y="9.5"
        />
        <rect
          fill="currentColor"
          fillOpacity="0.3"
          height="6.5"
          rx="1.8"
          width="19"
          x="2.5"
          y="16.5"
        />
      </g>
    </svg>
  )
}

/** 分段表格图标：浅色表头条加两行双列分段色块。 */
export function SegmentedTableIcon({
  active = false,
  className,
  ...props
}: StatefulIconProps): ReactElement {
  const clipId = useId()
  const primaryOpacity = active ? 0.36 : 0.95
  const secondaryOpacity = active ? 0.95 : 0.36

  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      {...props}
    >
      <defs>
        <clipPath id={clipId}>
          <rect height="18" rx="5.5" width="19" x="2.5" y="3" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect
          fill="currentColor"
          fillOpacity="0.3"
          height="6"
          rx="1.5"
          width="22"
          x="1"
          y="1"
        />
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: primaryOpacity }}
          fill="currentColor"
          height="5"
          rx="1.6"
          width="8.5"
          x="1"
          y="9"
        />
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: secondaryOpacity }}
          fill="currentColor"
          height="5"
          rx="1.6"
          width="11.5"
          x="11.5"
          y="9"
        />
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: primaryOpacity }}
          fill="currentColor"
          height="6.5"
          rx="1.6"
          width="8.5"
          x="1"
          y="16"
        />
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: secondaryOpacity }}
          fill="currentColor"
          height="6.5"
          rx="1.6"
          width="11.5"
          x="11.5"
          y="16"
        />
      </g>
    </svg>
  )
}

/** 连接式按钮组图标：选中段为全圆胶囊，未选段为小内角拼合。 */
export function ButtonGroupIcon({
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
          <rect height="11" rx="5.5" width="20" x="2" y="6.5" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: active ? 0.3 : 0.95, rx: active ? 2 : 5.5 }}
          fill="currentColor"
          height="11"
          width="9"
          x="2"
          y="6.5"
        />
        <m.rect
          {...ICON_MOTION}
          animate={{ opacity: active ? 0.95 : 0.3, rx: active ? 5.5 : 2 }}
          fill="currentColor"
          height="11"
          width="9"
          x="13"
          y="6.5"
        />
      </g>
    </svg>
  )
}
