import { LazyMotion, MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'

const loadFeatures = () =>
  import('@/lib/motion-features').then((module) => module.default)

/** 动画引擎在首屏之后异步加载，因此组件需使用 `motion/react-m` 的 m.*，不能用 motion.*。 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  )
}
