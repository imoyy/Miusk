import type { Transition } from 'motion/react'

/** 由阻尼比换算 motion 使用的阻尼系数；阻尼比越小回弹越明显，1 为不回弹。 */
function spring(stiffness: number, dampingRatio: number) {
  return {
    type: 'spring',
    stiffness,
    damping: 2 * dampingRatio * Math.sqrt(stiffness),
  } as const
}

/** 小部件的位移、旋转、缩放（M3 Expressive fast spatial）。透明度不回弹。 */
export const SPRING_FAST: Transition = {
  ...spring(800, 0.6),
  opacity: spring(1600, 1),
}

/** 装饰图形专用，回弹比界面控件夸张。 */
export const SPRING_JELLY = spring(420, 0.3)
export const SPRING_TURN = spring(140, 0.45)
