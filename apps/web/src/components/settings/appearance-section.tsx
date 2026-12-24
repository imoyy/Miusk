import { useEffect, useRef, useState } from 'react'
import {
  CheckIcon,
  ImagePlusIcon,
  MonitorIcon,
  MoonIcon,
  RotateCcwIcon,
  SunIcon,
} from 'lucide-react'
import type { ChangeEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from '@/components/ui/frame'
import { Input } from '@/components/ui/input'
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control'
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { toastManager } from '@/components/ui/toast'
import {
  MONET_SEED_PRESETS,
  MONET_VARIANT_OPTIONS,
  extractSeedColorFromImageFile,
  isMonetVariant,
  isValidHexColor,
} from '@/lib/monet'
import { useTheme } from '@/lib/theme'
import type { ThemeMode } from '@/lib/theme'
import { cn } from '@/lib/utils'

const THEME_MODE_OPTIONS: ReadonlyArray<{
  value: ThemeMode
  label: string
  icon: typeof SunIcon
}> = [
  { value: 'light', label: '浅色', icon: SunIcon },
  { value: 'dark', label: '深色', icon: MoonIcon },
  { value: 'system', label: '跟随系统', icon: MonitorIcon },
]

const CONTRAST_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: '标准' },
  { value: 0.5, label: '中等' },
  { value: 1, label: '高对比度' },
]

const PREVIEW_SWATCHES: ReadonlyArray<{
  label: string
  swatchClassName: string
}> = [
  { label: '主色', swatchClassName: 'bg-primary' },
  { label: '次级', swatchClassName: 'bg-secondary' },
  { label: '表面', swatchClassName: 'bg-background' },
  { label: '侧栏', swatchClassName: 'bg-sidebar' },
  { label: '强调', swatchClassName: 'bg-accent' },
  { label: '成功', swatchClassName: 'bg-success' },
  { label: '警告', swatchClassName: 'bg-warning' },
  { label: '危险', swatchClassName: 'bg-destructive' },
]

const VARIANT_SELECT_ITEMS = MONET_VARIANT_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}))

export function AppearanceSection() {
  const { theme, setTheme, monet, setMonet, resetMonet } = useTheme()
  const [hexDraft, setHexDraft] = useState(monet.seedColor)
  const [extracting, setExtracting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setHexDraft(monet.seedColor)
  }, [monet.seedColor])

  const activeVariantOption =
    MONET_VARIANT_OPTIONS.find((item) => item.value === monet.variant) ??
    MONET_VARIANT_OPTIONS[0]

  const handleHexInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value
    setHexDraft(nextValue)
    if (isValidHexColor(nextValue)) {
      setMonet({ seedColor: nextValue.trim().toLowerCase() })
    }
  }

  const handleHexInputBlur = () => {
    if (!isValidHexColor(hexDraft)) {
      setHexDraft(monet.seedColor)
    }
  }

  const handleColorPickerChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextHex = event.target.value.toLowerCase()
    setHexDraft(nextHex)
    setMonet({ seedColor: nextHex })
  }

  const handleImageSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setExtracting(true)
    try {
      const extractedHex = await extractSeedColorFromImageFile(file)
      setMonet({ seedColor: extractedHex })
      setHexDraft(extractedHex)
      toastManager.add({
        title: '已从图片提取主题色',
        description: extractedHex.toUpperCase(),
        type: 'success',
      })
    } catch (error) {
      toastManager.add({
        title: '提取主题色失败',
        description:
          error instanceof Error ? error.message : '请换一张图片重试。',
        type: 'error',
      })
    } finally {
      setExtracting(false)
    }
  }

  const handleReset = () => {
    resetMonet()
    toastManager.add({
      title: '已恢复默认主题设置',
      type: 'success',
    })
  }

  const monetDisabled = !monet.enabled

  return (
    <div className="max-w-2xl">
      <Frame>
        <FrameHeader>
          <FrameTitle>外观与主题</FrameTitle>
          <FrameDescription>
            调整明暗模式与 Monet 动态色彩（基于 Material Color Utilities SPEC 2025）。
          </FrameDescription>
        </FrameHeader>

        <FramePanel className="flex flex-col gap-6">
          {/* 外观模式 */}
          <div className="flex flex-col gap-2">
            <span className="font-medium text-sm">外观模式</span>
            <SegmentedControl aria-label="外观模式">
              {THEME_MODE_OPTIONS.map((option) => {
                const Icon = option.icon
                const isActive = theme === option.value
                return (
                  <SegmentedControlItem
                    aria-pressed={isActive}
                    data-pressed={isActive ? '' : undefined}
                    key={option.value}
                    onClick={() => setTheme(option.value)}
                    type="button"
                  >
                    <Icon aria-hidden="true" className="size-3.5" />
                    <span>{option.label}</span>
                  </SegmentedControlItem>
                )
              })}
            </SegmentedControl>
          </div>

          <Separator />

          {/* Monet 开关 */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <label
                className="cursor-pointer font-medium text-sm"
                htmlFor="monet-enabled-switch"
              >
                Monet 动态色彩
              </label>
              <p className="text-muted-foreground text-xs">
                开启后根据种子色生成全站表面、边框与语义色；关闭后回归中性单色画布。
              </p>
            </div>
            <Switch
              checked={monet.enabled}
              id="monet-enabled-switch"
              onCheckedChange={(checked) => setMonet({ enabled: checked })}
            />
          </div>

          {/* Monet 参数控制区 */}
          <div
            aria-disabled={monetDisabled || undefined}
            className={cn(
              'flex flex-col gap-5 transition-opacity',
              monetDisabled && 'pointer-events-none opacity-50',
            )}
          >
            {/* 色彩风格 */}
            <Field className="max-w-md">
              <FieldLabel htmlFor="monet-variant">色彩风格</FieldLabel>
              <Select
                disabled={monetDisabled}
                items={VARIANT_SELECT_ITEMS}
                onValueChange={(value) => {
                  if (isMonetVariant(value)) {
                    setMonet({ variant: value })
                  }
                }}
                value={monet.variant}
              >
                <SelectTrigger id="monet-variant">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {MONET_VARIANT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
              {activeVariantOption && (
                <FieldDescription>
                  {activeVariantOption.description}
                </FieldDescription>
              )}
            </Field>

            {/* 种子色 */}
            <div className="flex flex-col gap-2.5">
              <span className="font-medium text-sm">种子色</span>
              <div className="flex flex-wrap items-center gap-2">
                {MONET_SEED_PRESETS.map((preset) => {
                  const isSelected =
                    monet.seedColor.toLowerCase() === preset.hex.toLowerCase()
                  return (
                    <button
                      aria-label={`选择种子色：${preset.name}（${preset.hex}）`}
                      aria-pressed={isSelected}
                      className={cn(
                        'relative flex size-8 cursor-pointer items-center justify-center rounded-full border border-black/10 transition-transform outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border-white/15',
                        isSelected &&
                          'ring-2 ring-ring ring-offset-2 ring-offset-background',
                      )}
                      disabled={monetDisabled}
                      key={preset.hex}
                      onClick={() => setMonet({ seedColor: preset.hex })}
                      style={{ backgroundColor: preset.hex }}
                      title={`${preset.name} ${preset.hex.toUpperCase()}`}
                      type="button"
                    >
                      {isSelected && (
                        <CheckIcon
                          aria-hidden="true"
                          className="size-4 text-white drop-shadow-xs"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                <label className="relative flex size-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-input bg-background">
                  <span className="sr-only">选择自定义种子色</span>
                  <input
                    className="absolute -inset-2 size-12 cursor-pointer border-0 bg-transparent p-0"
                    disabled={monetDisabled}
                    onChange={handleColorPickerChange}
                    type="color"
                    value={monet.seedColor}
                  />
                </label>

                <Input
                  aria-label="自定义种子色十六进制值"
                  className="w-32 font-mono uppercase"
                  disabled={monetDisabled}
                  maxLength={7}
                  onBlur={handleHexInputBlur}
                  onChange={handleHexInputChange}
                  placeholder="#4F6DF5"
                  type="text"
                  value={hexDraft}
                />

                <input
                  accept="image/*"
                  aria-hidden="true"
                  className="hidden"
                  disabled={monetDisabled}
                  onChange={handleImageSelect}
                  ref={fileInputRef}
                  tabIndex={-1}
                  type="file"
                />

                <Button
                  disabled={monetDisabled}
                  loading={extracting}
                  onClick={() => fileInputRef.current?.click()}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <ImagePlusIcon aria-hidden="true" />
                  从图片取色
                </Button>
              </div>
            </div>

            {/* 对比度等级 */}
            <div className="flex flex-col gap-2">
              <span className="font-medium text-sm">对比度等级</span>
              <SegmentedControl aria-label="对比度等级">
                {CONTRAST_OPTIONS.map((option) => {
                  const isActive = monet.contrastLevel === option.value
                  return (
                    <SegmentedControlItem
                      aria-pressed={isActive}
                      data-pressed={isActive ? '' : undefined}
                      disabled={monetDisabled}
                      key={option.value}
                      onClick={() => setMonet({ contrastLevel: option.value })}
                      type="button"
                    >
                      {option.label}
                    </SegmentedControlItem>
                  )
                })}
              </SegmentedControl>
            </div>
          </div>

          <Separator />

          {/* 实时色板预览 */}
          <div className="flex flex-col gap-2.5">
            <span className="font-medium text-sm">实时色板预览</span>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {PREVIEW_SWATCHES.map((swatch) => (
                <div className="flex flex-col items-center gap-1.5" key={swatch.label}>
                  <div
                    className={cn(
                      'h-8 w-full rounded-md border border-border',
                      swatch.swatchClassName,
                    )}
                  />
                  <span className="text-muted-foreground text-xs">
                    {swatch.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </FramePanel>

        <FrameFooter className="flex justify-end py-3">
          <Button
            onClick={handleReset}
            size="sm"
            type="button"
            variant="outline"
          >
            <RotateCcwIcon aria-hidden="true" />
            恢复默认
          </Button>
        </FrameFooter>
      </Frame>
    </div>
  )
}
