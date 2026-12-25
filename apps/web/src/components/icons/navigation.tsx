import { useId } from 'react'
import type { ReactElement } from 'react'
import { cn } from '@/lib/utils'
import { SPRING_MOTION, type StatefulIconProps } from './shared'

/** 概览仪表盘图标：四块错落 Bento 分段色块，激活态弹性换位。 */
export function DashboardIcon({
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
        <g
          className={SPRING_MOTION}
          style={{
            transform: active ? 'translateY(-3px)' : 'translateY(0px)',
          }}
        >
          <rect
            fill="currentColor"
            fillOpacity="0.95"
            height="14.5"
            rx="1.8"
            width="12"
            x="-1"
            y="-2"
          />
          <rect
            fill="currentColor"
            fillOpacity="0.3"
            height="12"
            rx="1.8"
            width="12"
            x="-1"
            y="14.5"
          />
        </g>
        <g
          className={SPRING_MOTION}
          style={{
            transform: active ? 'translateY(3px)' : 'translateY(0px)',
          }}
        >
          <rect
            fill="currentColor"
            fillOpacity="0.3"
            height="11.5"
            rx="1.8"
            width="12"
            x="13"
            y="-2"
          />
          <rect
            fill="currentColor"
            fillOpacity="0.95"
            height="14.5"
            rx="1.8"
            width="12"
            x="13"
            y="11.5"
          />
        </g>
      </g>
    </svg>
  )
}

/** 用户管理图标：前景实心与后景半透明圆润双人像。 */
export function UsersIcon({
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
      <g
        className={SPRING_MOTION}
        style={{
          opacity: active ? 0.55 : 0.32,
          transform: active ? 'translateX(1.3px)' : 'translateX(0px)',
        }}
      >
        <circle cx="16.4" cy="8.6" fill="currentColor" r="2.9" />
        <rect
          fill="currentColor"
          height="6.6"
          rx="3.3"
          width="7.6"
          x="13.5"
          y="13.4"
        />
      </g>
      <circle cx="9.2" cy="7.6" fill="currentColor" fillOpacity="0.95" r="3.6" />
      <rect
        fill="currentColor"
        fillOpacity="0.95"
        height="7.4"
        rx="3.7"
        width="12.4"
        x="3"
        y="13"
      />
    </svg>
  )
}

/** 审计日志图标：顶部实心标头配分段记录底块与胶囊条。 */
export function AuditLogIcon({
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
          <rect height="19" rx="5" width="17" x="3.5" y="2.5" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect
          fill="currentColor"
          fillOpacity="0.95"
          height="6.5"
          rx="1.6"
          width="20"
          x="2"
          y="1"
        />
        <rect
          fill="currentColor"
          fillOpacity="0.28"
          height="13.5"
          rx="1.8"
          width="20"
          x="2"
          y="9.5"
        />
      </g>
      <rect
        className={SPRING_MOTION}
        fill="currentColor"
        fillOpacity="0.95"
        height="2.4"
        rx="1.2"
        style={{
          transform: active ? 'scaleX(1.45)' : 'scaleX(1)',
          transformOrigin: '6.5px 13.4px',
        }}
        width="6.5"
        x="6.5"
        y="12.2"
      />
      <rect
        className={SPRING_MOTION}
        fill="currentColor"
        fillOpacity="0.52"
        height="2.4"
        rx="1.2"
        style={{
          transform: active ? 'scaleX(0.68)' : 'scaleX(1)',
          transformOrigin: '6.5px 17.4px',
        }}
        width="11"
        x="6.5"
        y="16.2"
      />
    </svg>
  )
}

/** 系统设置图标：柔和圆角八瓣外盘配实心内核，激活态转 22.5° 并加深外盘。 */
export function SettingsIcon({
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
          <circle cx="12" cy="12" fill="black" r="5.3" />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <g
          className={SPRING_MOTION}
          style={{
            opacity: active ? 0.55 : 0.34,
            // 外盘每 45° 重合一次，转 22.5° 才能看出区别
            transform: active ? 'rotate(22.5deg)' : 'rotate(0deg)',
            transformOrigin: '12px 12px',
          }}
        >
          <rect
            fill="currentColor"
            height="15"
            rx="4.2"
            width="15"
            x="4.5"
            y="4.5"
          />
          <rect
            fill="currentColor"
            height="15"
            rx="4.2"
            transform="rotate(45 12 12)"
            width="15"
            x="4.5"
            y="4.5"
          />
        </g>
      </g>
      <circle cx="12" cy="12" fill="currentColor" fillOpacity="0.95" r="3.4" />
    </svg>
  )
}
