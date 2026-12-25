import { useId } from 'react'
import type { ReactElement } from 'react'
import { cn } from '@/lib/utils'
import { SPRING_MOTION, type StatefulIconProps } from './shared'

/** 黑胶曲库图标：大圆角唱片封套配探出的半透明黑胶唱片，激活态向右滑出。 */
export function MusicLibraryIcon({
  active = false,
  className,
  ...props
}: StatefulIconProps): ReactElement {
  const sleeveMaskId = useId()
  const holeMaskId = useId()

  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      {...props}
    >
      <defs>
        <mask id={sleeveMaskId}>
          <rect fill="white" height="24" width="24" />
          <rect fill="black" height="19" rx="5.2" width="15" x="1.5" y="2.5" />
        </mask>
        <mask id={holeMaskId}>
          <rect fill="white" height="24" width="24" />
          <circle cx="14.2" cy="12" fill="black" r="2.2" />
        </mask>
      </defs>
      <g mask={`url(#${sleeveMaskId})`}>
        <g
          className={SPRING_MOTION}
          opacity="0.38"
          style={{
            transform: active ? 'translateX(2.4px)' : 'translateX(0px)',
          }}
        >
          <circle
            cx="14.2"
            cy="12"
            fill="currentColor"
            mask={`url(#${holeMaskId})`}
            r="6.8"
          />
        </g>
      </g>
      <rect
        fill="currentColor"
        fillOpacity="0.95"
        height="17"
        rx="4.2"
        width="12.2"
        x="2.5"
        y="3.5"
      />
    </svg>
  )
}
