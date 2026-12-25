import type { SVGProps } from 'react'

export const SPRING_MOTION =
  'transition-[transform,opacity,rx] duration-250 ease-spring motion-reduce:transition-none'

export interface StatefulIconProps extends SVGProps<SVGSVGElement> {
  active?: boolean
}
