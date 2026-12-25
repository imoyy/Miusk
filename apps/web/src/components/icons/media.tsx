import * as m from 'motion/react-m'
import { useId } from 'react'
import type { ReactElement } from 'react'
import { cn } from '@/lib/utils'
import { ICON_MOTION, type StatefulIconProps } from './shared'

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
        <m.g
          {...ICON_MOTION}
          animate={{ x: active ? 2.4 : 0 }}
          opacity="0.38"
        >
          <circle
            cx="14.2"
            cy="12"
            fill="currentColor"
            mask={`url(#${holeMaskId})`}
            r="6.8"
          />
        </m.g>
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

/** 专辑图标：半透明黑胶圆盘配实心中心圆标与镂空轴孔，激活态轻旋放大。 */
export function AlbumIcon({
  active = false,
  className,
  ...props
}: StatefulIconProps): ReactElement {
  const maskId = useId()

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
          <circle cx="12" cy="12" fill="black" r="1.9" />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <m.circle
          {...ICON_MOTION}
          animate={{ opacity: active ? 0.52 : 0.34, scale: active ? 1.04 : 1 }}
          cx="12"
          cy="12"
          fill="currentColor"
          r="9"
          style={{ originX: '12px', originY: '12px' }}
        />
        <m.circle
          {...ICON_MOTION}
          animate={{ scale: active ? 0.94 : 1 }}
          cx="12"
          cy="12"
          fill="currentColor"
          fillOpacity="0.95"
          r="4.2"
          style={{ originX: '12px', originY: '12px' }}
        />
      </g>
    </svg>
  )
}

/** 艺术家图标：圆润单人实心主体配右侧半透明声波弧块，激活态轻微右移。 */
export function ArtistIcon({
  active = false,
  className,
  ...props
}: StatefulIconProps): ReactElement {
  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      {...props}
    >
      <m.g
        {...ICON_MOTION}
        animate={{ opacity: active ? 0.56 : 0.34, x: active ? 1.3 : 0 }}
      >
        <rect
          fill="currentColor"
          height="10.5"
          rx="1.8"
          width="3.6"
          x="16.8"
          y="6.8"
        />
      </m.g>
      <circle cx="10.2" cy="7.6" fill="currentColor" fillOpacity="0.95" r="3.7" />
      <rect
        fill="currentColor"
        fillOpacity="0.95"
        height="7.6"
        rx="3.8"
        width="12.6"
        x="3.9"
        y="12.9"
      />
    </svg>
  )
}

/** 曲目图标：三根圆角等宽竖条律动块，交替不透明度，激活态轻微弹性起伏。 */
export function TrackIcon({
  active = false,
  className,
  ...props
}: StatefulIconProps): ReactElement {
  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      {...props}
    >
      <m.rect
        {...ICON_MOTION}
        animate={{ scaleY: active ? 0.72 : 1 }}
        fill="currentColor"
        fillOpacity="0.95"
        height="11.5"
        rx="2.3"
        style={{ originY: '12px' }}
        width="4.6"
        x="3.2"
        y="6.25"
      />
      <m.rect
        {...ICON_MOTION}
        animate={{ opacity: active ? 0.58 : 0.36, scaleY: active ? 1.12 : 1 }}
        fill="currentColor"
        height="15.5"
        rx="2.3"
        style={{ originY: '12px' }}
        width="4.6"
        x="9.7"
        y="4.25"
      />
      <m.rect
        {...ICON_MOTION}
        animate={{ scaleY: active ? 1.28 : 1 }}
        fill="currentColor"
        fillOpacity="0.95"
        height="9"
        rx="2.3"
        style={{ originY: '12px' }}
        width="4.6"
        x="16.2"
        y="7.5"
      />
    </svg>
  )
}

/** 歌单图标：三条圆角胶囊列表配右下角播放角标，激活态播放标轻推。 */
export function PlaylistIcon({
  active = false,
  className,
  ...props
}: StatefulIconProps): ReactElement {
  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      {...props}
    >
      <rect
        fill="currentColor"
        fillOpacity="0.34"
        height="3.4"
        rx="1.7"
        width="17.2"
        x="3.4"
        y="4.5"
      />
      <rect
        fill="currentColor"
        fillOpacity="0.95"
        height="3.4"
        rx="1.7"
        width="17.2"
        x="3.4"
        y="10.2"
      />
      <rect
        fill="currentColor"
        fillOpacity="0.34"
        height="3.4"
        rx="1.7"
        width="9.6"
        x="3.4"
        y="15.9"
      />
      <m.path
        {...ICON_MOTION}
        animate={{ x: active ? 1.1 : 0 }}
        d="M15.1 15.15a.9.9 0 0 1 1.38-.76l3.35 2.08a.9.9 0 0 1 0 1.52l-3.35 2.08a.9.9 0 0 1-1.38-.76z"
        fill="currentColor"
        fillOpacity="0.95"
      />
    </svg>
  )
}
