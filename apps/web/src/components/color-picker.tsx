import { useRef, useState } from 'react'
import MinusIcon from '~icons/material-symbols/remove-rounded'
import PipetteIcon from '~icons/material-symbols/colorize-rounded'
import PlusIcon from '~icons/material-symbols/add-rounded'
import type { KeyboardEvent, PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverPopup, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { SliderPrimitive } from '@/components/ui/slider'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  hexToHsv,
  hexToRgb,
  hslToHsv,
  hsvToHex,
  hsvToHsl,
  parseHex,
  rgbToHsv,
} from '@/lib/color'
import type { ColorTriplet, Hsv } from '@/lib/color'
import { cn } from '@/lib/utils'

const FAVORITES_STORAGE_KEY = 'miusk_favorite_colors'

const CHECKERBOARD =
  'repeating-conic-gradient(color-mix(in srgb, var(--foreground) 14%, transparent) 0% 25%, transparent 0% 50%) 50% / 12px 12px'

const HUE_GRADIENT =
  'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)'

type ColorFormat = 'hex' | 'rgb' | 'hsl'

const FORMAT_ITEMS: ReadonlyArray<{ value: ColorFormat; label: string }> = [
  { value: 'hex', label: 'Hex' },
  { value: 'rgb', label: 'RGB' },
  { value: 'hsl', label: 'HSL' },
]

const CHANNELS: Record<
  Exclude<ColorFormat, 'hex'>,
  ReadonlyArray<{ label: string; short: string; max: number }>
> = {
  rgb: [
    { label: '红', short: 'R', max: 255 },
    { label: '绿', short: 'G', max: 255 },
    { label: '蓝', short: 'B', max: 255 },
  ],
  hsl: [
    { label: '色相', short: 'H', max: 360 },
    { label: '饱和度', short: 'S', max: 100 },
    { label: '亮度', short: 'L', max: 100 },
  ],
}

// EyeDropper 尚未进入 TypeScript 的 DOM 类型。
interface EyeDropperWindow {
  EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> }
}

const clampPercent = (value: number) => Math.min(100, Math.max(0, value))

function alphaFromHex(hex: string): number {
  return hex.length === 9
    ? Math.round((Number.parseInt(hex.slice(7), 16) / 255) * 100)
    : 100
}

function toHex(hsv: Hsv, alphaPercent: number, alpha: boolean): string {
  if (!alpha) return hsvToHex(hsv)
  const suffix = Math.round((alphaPercent / 100) * 255)
    .toString(16)
    .padStart(2, '0')
  return hsvToHex(hsv) + suffix
}

function normalizeFavorite(item: string, alpha: boolean): string | null {
  const parsed = parseHex(item)
  if (!parsed) return null
  return alpha ? parsed : parsed.slice(0, 7)
}

function readFavorites(alpha: boolean): string[] {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]',
    )
    if (!Array.isArray(stored)) return []
    const seen = new Set<string>()
    const result: string[] = []
    for (const item of stored) {
      if (typeof item !== 'string') continue
      const normalized = normalizeFavorite(item, alpha)
      if (!normalized || seen.has(normalized)) continue
      seen.add(normalized)
      result.push(normalized)
    }
    return result
  } catch {
    return []
  }
}

interface ColorSwatchProps {
  color: string
  label: string
  selected?: boolean
  disabled?: boolean
  className?: string
  onClick: () => void
}

/** 可点选的单个颜色，用于预设颜色和收藏颜色。 */
export function ColorSwatch({
  color,
  label,
  selected = false,
  disabled,
  className,
  onClick,
}: ColorSwatchProps) {
  return (
    <button
      aria-label={label}
      aria-pressed={selected}
      className={cn(
        'size-8 shrink-0 cursor-pointer rounded-[16px] border border-foreground/10 outline-none transition-[border-radius] duration-250 ease-spring active:rounded-[8px] motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:pointer-events-none disabled:opacity-50',
        selected && 'ring-2 ring-foreground ring-offset-2 ring-offset-card',
        className,
      )}
      disabled={disabled}
      onClick={onClick}
      style={{ background: `linear-gradient(${color}, ${color}), ${CHECKERBOARD}` }}
      type="button"
    />
  )
}

interface ColorPickerProps {
  /** #rrggbb；启用 alpha 时也接受 #rrggbbaa。 */
  value: string
  onValueChange: (value: string) => void
  /** 触发按钮的可访问名称。 */
  label: string
  /** 允许调整透明度，输出变为 #rrggbbaa。 */
  alpha?: boolean
  /** 触发按钮是否呈现选中外圈（与预设色并排时仅在选中自定义色时传 true）。 */
  selected?: boolean
  disabled?: boolean
  className?: string
}

/** 圆点按钮，点击后弹出取色面板。 */
export function ColorPicker({
  value,
  onValueChange,
  label,
  alpha = false,
  selected = false,
  disabled,
  className,
}: ColorPickerProps) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={label}
        className={cn(
          'size-8 shrink-0 cursor-pointer rounded-[16px] border border-foreground/20 p-0.5 outline-none transition-[border-radius] duration-250 ease-spring active:rounded-[8px] motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:pointer-events-none disabled:opacity-50',
          selected && 'border-transparent ring-2 ring-foreground ring-offset-2 ring-offset-card',
          className,
        )}
        disabled={disabled}
      >
        <span
          className="block size-full rounded-[inherit]"
          style={{ background: `linear-gradient(${value}, ${value}), ${CHECKERBOARD}` }}
        />
      </PopoverTrigger>
      <PopoverPopup
        aria-label={label}
        className="w-80"
        sideOffset={8}
      >
        <ColorPanel alpha={alpha} onValueChange={onValueChange} value={value} />
      </PopoverPopup>
    </Popover>
  )
}

function ColorPanel({
  value,
  onValueChange,
  alpha,
}: Pick<ColorPickerProps, 'value' | 'onValueChange'> & { alpha: boolean }) {
  // 面板内部以 HSV 为准：十六进制无法记住灰色和黑色的色相。
  const [hsv, setHsv] = useState(() => hexToHsv(value))
  const [alphaPercent, setAlphaPercent] = useState(() => alphaFromHex(value))
  const [prevValue, setPrevValue] = useState(value)
  const [format, setFormat] = useState<ColorFormat>('hex')
  const [favorites, setFavorites] = useState(() => readFavorites(alpha))

  const current = toHex(hsv, alphaPercent, alpha)

  // 外部改动（例如点了预设颜色）时才同步，自己发出的值不回写。
  if (value !== prevValue) {
    setPrevValue(value)
    if (value.toLowerCase() !== current) {
      setHsv(hexToHsv(value))
      setAlphaPercent(alphaFromHex(value))
    }
  }

  const update = (nextHsv: Hsv, nextAlpha = alphaPercent) => {
    setHsv(nextHsv)
    setAlphaPercent(nextAlpha)
    onValueChange(toHex(nextHsv, nextAlpha, alpha))
  }

  const updateFromHex = (hex: string) => {
    update(hexToHsv(hex), hex.length === 9 ? alphaFromHex(hex) : alphaPercent)
  }

  const isFavorite = favorites.includes(current)
  const toggleFavorite = () => {
    const raw = (() => {
      try {
        const stored: unknown = JSON.parse(
          window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]',
        )
        return Array.isArray(stored)
          ? stored.filter((item): item is string => typeof item === 'string')
          : favorites
      } catch {
        return favorites
      }
    })()
    const nextStored = isFavorite
      ? raw.filter((item) => normalizeFavorite(item, alpha) !== current)
      : [...raw, current]
    const nextVisible = isFavorite
      ? favorites.filter((item) => item !== current)
      : [...favorites, current]
    setFavorites(nextVisible)
    try {
      window.localStorage.setItem(
        FAVORITES_STORAGE_KEY,
        JSON.stringify(nextStored),
      )
    } catch {
      // 无法写入本地存储时，收藏只在本次打开期间有效
    }
  }

  const { EyeDropper } = window as EyeDropperWindow
  const pickFromScreen = async () => {
    if (!EyeDropper) return
    try {
      const { sRGBHex } = await new EyeDropper().open()
      const hex = parseHex(sRGBHex)
      if (hex) updateFromHex(hex)
    } catch {
      // 用户按 Esc 取消取色
    }
  }

  const opaque = hsvToHex(hsv)
  const triplet: ColorTriplet =
    format === 'hsl' ? hsvToHsl(hsv) : hexToRgb(opaque)

  return (
    <div className="flex flex-col gap-4">
      <SaturationArea hsv={hsv} onChange={update} />

      <div className="flex items-center gap-3">
        {EyeDropper && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="从屏幕吸取颜色"
                  onClick={pickFromScreen}
                  size="icon"
                  variant="ghost"
                />
              }
            >
              <PipetteIcon aria-hidden="true" className="size-5" />
            </TooltipTrigger>
            <TooltipPopup>从屏幕吸取颜色</TooltipPopup>
          </Tooltip>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <ColorSlider
            background={HUE_GRADIENT}
            label="色相"
            max={360}
            onChange={(h) => update({ ...hsv, h })}
            thumbColor={hsvToHex({ h: hsv.h, s: 100, v: 100 })}
            value={hsv.h}
          />
          {alpha && (
            <ColorSlider
              background={`linear-gradient(to right, transparent, ${opaque}), ${CHECKERBOARD}`}
              label="不透明度"
              max={100}
              onChange={(next) => update(hsv, next)}
              thumbColor={opaque}
              value={alphaPercent}
            />
          )}
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Select
          items={FORMAT_ITEMS}
          onValueChange={(next) => {
            if (next) setFormat(next)
          }}
          value={format}
        >
          <SelectTrigger
            aria-label="颜色格式"
            className="me-1 w-19 min-w-0 shrink-0"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectPopup>
            {FORMAT_ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>

        {format === 'hex' ? (
          <DraftInput
            label="十六进制颜色值"
            onCommit={(text) => {
              const hex = parseHex(text)
              if (hex) updateFromHex(hex)
            }}
            prefix="#"
            value={opaque.slice(1).toUpperCase()}
          />
        ) : (
          CHANNELS[format].map((channel, index) => (
            <DraftInput
              key={channel.label}
              label={channel.label}
              onCommit={(text) => {
                const parsed = Number.parseFloat(text)
                if (Number.isNaN(parsed)) return
                const next: ColorTriplet = [...triplet]
                next[index] = Math.min(channel.max, Math.max(0, parsed))
                update(format === 'hsl' ? hslToHsv(next) : rgbToHsv(next))
              }}
              prefix={channel.short}
              value={String(Math.round(triplet[index] ?? 0))}
            />
          ))
        )}

        {alpha && (
          <DraftInput
            label="不透明度百分比"
            onCommit={(text) => {
              const parsed = Number.parseInt(text, 10)
              if (!Number.isNaN(parsed)) update(hsv, clampPercent(parsed))
            }}
            suffix="%"
            value={String(alphaPercent)}
          />
        )}
      </div>

      <Separator />

      <div aria-label="收藏的颜色" className="flex flex-wrap gap-2" role="group">
        {favorites.map((color) => (
          <ColorSwatch
            className="size-7 rounded-[8px] ring-offset-popover active:rounded-[4px]"
            color={color}
            key={color}
            label={`使用收藏的颜色 ${color.toUpperCase()}`}
            onClick={() => updateFromHex(color)}
            selected={color === current}
          />
        ))}
        <button
          aria-label={isFavorite ? '取消收藏当前颜色' : '收藏当前颜色'}
          className="flex size-7 cursor-pointer items-center justify-center rounded-[8px] border border-muted-foreground/50 border-dashed text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          onClick={toggleFavorite}
          type="button"
        >
          {isFavorite ? (
            <MinusIcon aria-hidden="true" className="size-4" />
          ) : (
            <PlusIcon aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
    </div>
  )
}

function SaturationArea({
  hsv,
  onChange,
}: {
  hsv: Hsv
  onChange: (hsv: Hsv) => void
}) {
  const thumbRef = useRef<HTMLDivElement>(null)

  const moveTo = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    onChange({
      h: hsv.h,
      s: clampPercent(((event.clientX - rect.left) / rect.width) * 100),
      v: clampPercent(100 - ((event.clientY - rect.top) / rect.height) * 100),
    })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 1
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    onChange({
      h: hsv.h,
      s: clampPercent(hsv.s + move[0]),
      v: clampPercent(hsv.v + move[1]),
    })
  }

  return (
    <div
      className="relative h-44 cursor-crosshair touch-none rounded-2xl"
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        thumbRef.current?.focus({ preventScroll: true })
        moveTo(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) moveTo(event)
      }}
      style={{
        background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${hsv.h} 100% 50%)`,
      }}
    >
      <div
        aria-label="饱和度与明度"
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={Math.round(hsv.s)}
        aria-valuetext={`饱和度 ${Math.round(hsv.s)}%，明度 ${Math.round(hsv.v)}%`}
        className="absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.3)] outline-none focus-visible:ring-3 focus-visible:ring-ring"
        onKeyDown={handleKeyDown}
        ref={thumbRef}
        role="slider"
        style={{
          left: `${hsv.s}%`,
          top: `${100 - hsv.v}%`,
          backgroundColor: hsvToHex(hsv),
        }}
        tabIndex={0}
      />
    </div>
  )
}

function ColorSlider({
  label,
  value,
  max,
  background,
  thumbColor,
  onChange,
}: {
  label: string
  value: number
  max: number
  background: string
  thumbColor: string
  onChange: (value: number) => void
}) {
  return (
    <SliderPrimitive.Root
      max={max}
      min={0}
      onValueChange={(next) => onChange(next)}
      thumbAlignment="edge"
      value={value}
    >
      <SliderPrimitive.Control className="flex h-7 cursor-pointer touch-none items-center">
        <SliderPrimitive.Track
          className="h-6 w-full rounded-full"
          style={{ background }}
        >
          <SliderPrimitive.Thumb
            className="size-7 rounded-full border-3 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.2)] outline-none has-focus-visible:ring-3 has-focus-visible:ring-ring"
            getAriaLabel={() => label}
            style={{ backgroundColor: thumbColor }}
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

/** 输入过程中保留草稿，失焦或回车时才提交，无效内容恢复原值。 */
function DraftInput({
  label,
  value,
  prefix,
  suffix,
  onCommit,
}: {
  label: string
  value: string
  prefix?: string
  suffix?: string
  onCommit: (text: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft)
    setDraft(null)
  }

  return (
    <div className="relative flex min-w-0 flex-1 items-center">
      {prefix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute start-1.5 z-1 select-none font-medium text-[10px] text-muted-foreground"
        >
          {prefix}
        </span>
      )}
      <Input
        aria-label={label}
        className={cn(
          'min-w-0 flex-1 tabular-nums [&_input]:px-1 [&_input]:text-center',
          prefix && '[&_input]:ps-3.5',
          suffix && '[&_input]:pe-3.5',
        )}
        onBlur={commit}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          commit()
        }}
        size="sm"
        spellCheck={false}
        type="text"
        value={draft ?? value}
      />
      {suffix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute end-1.5 z-1 select-none font-medium text-[10px] text-muted-foreground"
        >
          {suffix}
        </span>
      )}
    </div>
  )
}
