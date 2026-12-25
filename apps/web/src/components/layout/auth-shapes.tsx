import { animate, useReducedMotion } from 'motion/react'
import { useRef } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { CAT_BODY, CAT_EYES } from '@/lib/favicon'
import { SPRING_FAST, SPRING_JELLY, SPRING_TURN } from '@/lib/motion'

/** 花瓣数与凹谷深度（占半径的比例）；深度为 0 时是圆。 */
type Form = readonly [lobes: number, depth: number]

interface BlobProps {
  id: string
  x: number
  y: number
  radius: number
  fill: string
  /** 每次点击依次换成下一个形状。 */
  forms: readonly Form[]
  /** 每次点击转过的角度。 */
  turn: number
  children?: ReactNode
}

const POINTS = 180

/** 所有形状的点数相同，因此任意两个形状之间都能直接插值变形。 */
function blobPath(radius: number, [lobes, depth]: Form): string {
  const points = Array.from({ length: POINTS }, (_, index) => {
    const angle = (index / POINTS) * Math.PI * 2
    const valley = (1 - Math.cos(lobes * angle)) / 2
    const distance = radius * (1 - depth * valley)
    // 从正上方开始，奇数瓣的形状才会左右对称。
    const px = (distance * Math.sin(angle)).toFixed(2)
    const py = (-distance * Math.cos(angle)).toFixed(2)
    return `${px} ${py}`
  })
  return `M${points.join('L')}Z`
}

/**
 * 固定位置的外层加可弹动的内层。
 * 隐形圆撑出以原点为中心的包围盒，变形时旋转和缩放的中心才不会漂移。
 */
function Shape({
  id,
  x,
  y,
  extent,
  children,
}: {
  id: string
  x: number
  y: number
  extent: number
  children: ReactNode
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="cursor-pointer" data-shape={id}>
        <circle fill="none" r={extent} />
        {children}
      </g>
    </g>
  )
}

function Blob({ id, x, y, radius, fill, forms, children }: BlobProps) {
  return (
    <Shape extent={radius} id={id} x={x} y={y}>
      <g data-part="spin">
        <circle fill="none" r={radius} />
        <path d={blobPath(radius, forms[0])} data-part="outline" fill={fill} />
        {children}
      </g>
    </Shape>
  )
}

const BLOBS: readonly BlobProps[] = [
  {
    id: 'record',
    x: 158,
    y: 150,
    radius: 118,
    fill: 'var(--selected)',
    forms: [
      [12, 0.07],
      [8, 0.11],
      [0, 0],
    ],
    turn: 150,
    children: (
      <>
        <g fill="none" stroke="var(--primary)" strokeLinecap="round">
          <path
            d="M-76 0A76 76 0 0 1 0-76M76 0A76 76 0 0 1 0 76"
            opacity="0.4"
            strokeWidth="6"
          />
        </g>
        <circle fill="var(--primary)" r="42" />
        <circle fill="var(--card)" r="10" />
      </>
    ),
  },
  {
    id: 'sun',
    x: 448,
    y: 122,
    radius: 84,
    fill: 'var(--chart-2)',
    forms: [
      [8, 0.13],
      [5, 0.16],
      [12, 0.09],
    ],
    turn: 90,
  },
  {
    id: 'clover',
    x: 482,
    y: 326,
    radius: 98,
    fill: 'var(--chart-5)',
    forms: [
      [4, 0.28],
      [6, 0.18],
      [3, 0.2],
    ],
    turn: 135,
    children: <circle fill="var(--card)" r="22" />,
  },
  {
    id: 'pebble',
    x: 88,
    y: 646,
    radius: 66,
    fill: 'var(--chart-2)',
    forms: [
      [3, 0.17],
      [4, 0.16],
      [5, 0.15],
    ],
    turn: 120,
  },
  {
    id: 'cookie',
    x: 262,
    y: 660,
    radius: 70,
    fill: 'var(--selected)',
    forms: [
      [6, 0.14],
      [4, 0.22],
      [9, 0.09],
    ],
    turn: 60,
    children: <circle cy="-26" fill="var(--primary)" r="11" />,
  },
]

const BARS = [44, 100, 68, 34]
const CAPSULE_TRAVEL = 60

function findPart(shape: Element, name: string) {
  return shape.querySelector<SVGGraphicsElement>(`[data-part="${name}"]`)
}

function getCenter(element: Element) {
  const rect = element.getBoundingClientRect()
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

/** 认证页的装饰图形：按下压扁，松开弹回并各自变化，周围图形随距离依次被推开。 */
export default function AuthShapes() {
  const reducedMotion = useReducedMotion()
  const pressed = useRef<SVGGElement | null>(null)
  const clicks = useRef<Record<string, number>>({})

  const react = (shape: SVGGElement) => {
    const id = shape.dataset.shape ?? ''
    const count = (clicks.current[id] ?? 0) + 1
    clicks.current[id] = count

    const blob = BLOBS.find((item) => item.id === id)
    if (blob) {
      const spin = findPart(shape, 'spin')
      const outline = findPart(shape, 'outline')
      const form = blob.forms[count % blob.forms.length]
      if (spin) animate(spin, { rotate: count * blob.turn }, SPRING_TURN)
      if (outline) {
        animate(outline, { d: blobPath(blob.radius, form) }, SPRING_JELLY)
      }
      return
    }

    if (id === 'cat') {
      for (const eye of shape.querySelectorAll('[data-part="eye"]')) {
        animate(eye, { scaleY: [1, 0.08, 1] }, { duration: 0.28 })
      }
    } else if (id === 'capsule') {
      const knob = findPart(shape, 'knob')
      const x = count % 2 === 0 ? 0 : CAPSULE_TRAVEL * 2
      if (knob) animate(knob, { x }, SPRING_JELLY)
    } else if (id === 'bars') {
      shape.querySelectorAll('[data-part="bar"]').forEach((bar, index) => {
        animate(
          bar,
          { y: 0 },
          { ...SPRING_JELLY, delay: index * 0.05, velocity: -700 },
        )
      })
    }
  }

  const ripple = (event: PointerEvent<SVGSVGElement>) => {
    const svg = event.currentTarget
    const reach = Math.hypot(svg.clientWidth, svg.clientHeight)
    for (const shape of svg.querySelectorAll<SVGGElement>('[data-shape]')) {
      if (shape === pressed.current) continue
      const center = getCenter(shape)
      const dx = center.x - event.clientX
      const dy = center.y - event.clientY
      const distance = Math.hypot(dx, dy) || 1
      const strength = Math.max(0, 1 - distance / reach)
      const transition = { ...SPRING_JELLY, delay: distance / 4000 }
      animate(
        shape,
        { x: 0, y: 0, scale: 1 },
        {
          x: { ...transition, velocity: (dx / distance) * strength * 420 },
          y: { ...transition, velocity: (dy / distance) * strength * 420 },
          scale: { ...transition, velocity: strength * 2.4 },
        },
      )
    }
  }

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (reducedMotion || event.button !== 0) return
    const shape = (event.target as Element).closest<SVGGElement>('[data-shape]')
    pressed.current = shape
    // 捕获指针，拖到图形外松开时也能弹回。
    event.currentTarget.setPointerCapture(event.pointerId)
    if (shape) animate(shape, { scaleX: 1.14, scaleY: 0.78 }, SPRING_FAST)
    ripple(event)
  }

  const handleRelease = (event: PointerEvent<SVGSVGElement>) => {
    const shape = pressed.current
    pressed.current = null
    if (!shape) return
    animate(
      shape,
      { scaleX: 1, scaleY: 1 },
      {
        scaleX: { ...SPRING_JELLY, velocity: -3 },
        scaleY: { ...SPRING_JELLY, velocity: 5 },
      },
    )
    if (event.type === 'pointerup') react(shape)
  }

  return (
    <svg
      className="size-full select-none overflow-visible"
      fill="none"
      onPointerCancel={handleRelease}
      onPointerDown={handlePointerDown}
      onPointerUp={handleRelease}
      viewBox="0 0 600 760"
    >
      {/* 透明底，让点击空白处也能推动图形 */}
      <rect fill="transparent" height="760" width="600" />

      {BLOBS.map((blob) => (
        <Blob key={blob.id} {...blob} />
      ))}

      <Shape extent={140} id="cat" x={226} y={430}>
        <g transform="scale(4.9) translate(-32 -32.5)">
          <path d={CAT_BODY} fill="var(--primary)" />
          {CAT_EYES.map((eye) => (
            <path d={eye} data-part="eye" fill="var(--card)" key={eye} />
          ))}
        </g>
      </Shape>

      <Shape extent={96} id="capsule" x={456} y={522}>
        <g transform="rotate(-32)">
          <rect
            fill="var(--selected)"
            height="72"
            rx="36"
            width="192"
            x="-96"
            y="-36"
          />
          <circle
            cx={-CAPSULE_TRAVEL}
            data-part="knob"
            fill="var(--primary)"
            r="22"
          />
        </g>
      </Shape>

      <Shape extent={76} id="bars" x={466} y={672}>
        {BARS.map((height, index) => (
          <rect
            data-part="bar"
            fill="var(--primary)"
            height={height}
            key={height}
            rx="13"
            width="26"
            x={-71 + index * 38.7}
            y={52 - height}
          />
        ))}
      </Shape>
    </svg>
  )
}
