import type { SVGProps } from 'react'
import { SPRING_FAST } from '@/lib/motion'

/** 图标状态动效的公共属性；首次渲染直接显示当前状态，不播放入场。 */
export const ICON_MOTION = {
  initial: false,
  transition: SPRING_FAST,
} as const

export interface StatefulIconProps extends SVGProps<SVGSVGElement> {
  active?: boolean
}
