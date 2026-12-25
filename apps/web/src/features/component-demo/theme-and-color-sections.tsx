import { useState } from 'react'
import MonitorIcon from '~icons/material-symbols/desktop-windows-outline-rounded'
import RotateCcwIcon from '~icons/material-symbols/restart-alt-rounded'
import { PaletteIcon, ThemeToggleIcon } from '@/components/icons'
import { ColorPicker, ColorSwatch } from '@/components/color-picker'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import {
  SegmentedList,
  SegmentedListActionItem,
  SegmentedListItem,
  SegmentedListSwitchItem,
} from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { MONET_SEED_PRESETS } from '@/lib/monet'
import { useTheme } from '@/lib/theme'
import type { ThemeMode } from '@/lib/theme'

type ContrastValue = '0' | '0.5' | '1'

const CHECKERBOARD =
  'repeating-conic-gradient(color-mix(in srgb, var(--foreground) 14%, transparent) 0% 25%, transparent 0% 50%) 50% / 10px 10px'

const COLOR_ROLES: ReadonlyArray<{
  label: string
  token: string
  className: string
}> = [
  {
    label: '页面底色',
    token: 'bg-background',
    className: 'bg-background text-foreground ring-1 ring-inset ring-border',
  },
  {
    label: '表面容器',
    token: 'bg-card',
    className: 'bg-card text-card-foreground',
  },
  {
    label: '主色',
    token: 'bg-primary',
    className: 'bg-primary text-primary-foreground',
  },
  {
    label: '次级色',
    token: 'bg-secondary',
    className: 'bg-secondary text-secondary-foreground',
  },
  {
    label: '选中容器',
    token: 'bg-selected',
    className: 'bg-selected text-selected-foreground',
  },
  {
    label: '柔和底色',
    token: 'bg-muted',
    className: 'bg-muted text-muted-foreground',
  },
  {
    label: '危险',
    token: 'bg-destructive',
    className: 'bg-destructive text-white dark:text-background',
  },
  {
    label: '成功',
    token: 'bg-success',
    className: 'bg-success text-white',
  },
  {
    label: '警告',
    token: 'bg-warning',
    className: 'bg-warning text-white',
  },
  {
    label: '信息',
    token: 'bg-info',
    className: 'bg-info text-white',
  },
]

function toContrastValue(level: number): ContrastValue {
  if (level >= 0.75) return '1'
  if (level >= 0.25) return '0.5'
  return '0'
}

export function ThemeToolbarSection() {
  const { theme, resolvedTheme, setTheme, monet, setMonet, resetMonet } =
    useTheme()
  const isPresetSelected = MONET_SEED_PRESETS.some(
    (preset) => preset.hex.toLowerCase() === monet.seedColor.toLowerCase(),
  )

  const handleReset = () => {
    resetMonet()
    toastManager.add({
      title: '已恢复默认主题设置',
      type: 'success',
    })
  }

  return (
    <PageSection
      description="切换外观、动态色彩与对比度，实时预览下方所有组件。"
      title="主题与色彩角色"
    >
      <SegmentedList>
        <SegmentedListItem
          icon={<ThemeToggleIcon mode={resolvedTheme} />}
          title="外观模式"
          trailing={
            <ConnectedButtonGroup<ThemeMode>
              aria-label="外观模式"
              onValueChange={(value) => setTheme(value)}
              size="sm"
              value={theme}
            >
              <ConnectedButtonGroupItem value="light">
                <ThemeToggleIcon mode="light" />
                浅色
              </ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="dark">
                <ThemeToggleIcon mode="dark" />
                深色
              </ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="system">
                <MonitorIcon aria-hidden="true" />
                跟随系统
              </ConnectedButtonGroupItem>
            </ConnectedButtonGroup>
          }
        />

        <SegmentedListSwitchItem
          checked={monet.enabled}
          description="关闭后恢复中性配色"
          icon={<PaletteIcon active={monet.enabled} />}
          onCheckedChange={(enabled) => setMonet({ enabled })}
          title="动态色彩"
        />

        <SegmentedListItem
          title="主题色"
          trailing={
            <div className="flex flex-wrap items-center gap-2">
              {MONET_SEED_PRESETS.map((preset) => (
                <ColorSwatch
                  color={preset.hex}
                  disabled={!monet.enabled}
                  key={preset.hex}
                  label={`选择主题色：${preset.name}`}
                  onClick={() => setMonet({ seedColor: preset.hex })}
                  selected={
                    monet.enabled &&
                    monet.seedColor.toLowerCase() === preset.hex.toLowerCase()
                  }
                />
              ))}
              <ColorPicker
                disabled={!monet.enabled}
                label="自定义主题色"
                onValueChange={(seedColor) => setMonet({ seedColor })}
                selected={monet.enabled && !isPresetSelected}
                value={monet.seedColor}
              />
            </div>
          }
        />

        <SegmentedListItem
          title="对比度"
          trailing={
            <ConnectedButtonGroup<ContrastValue>
              aria-label="对比度"
              onValueChange={(value) =>
                setMonet({ contrastLevel: Number(value) })
              }
              size="sm"
              value={toContrastValue(monet.contrastLevel)}
            >
              <ConnectedButtonGroupItem disabled={!monet.enabled} value="0">
                标准
              </ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem disabled={!monet.enabled} value="0.5">
                中等
              </ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem disabled={!monet.enabled} value="1">
                高
              </ConnectedButtonGroupItem>
            </ConnectedButtonGroup>
          }
        />

        <SegmentedListActionItem
          icon={<RotateCcwIcon aria-hidden="true" />}
          onClick={handleReset}
          title="恢复默认主题"
        />
      </SegmentedList>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {COLOR_ROLES.map((role) => (
          <div
            className={`flex min-w-0 flex-col gap-0.5 rounded-2xl px-3 py-2.5 ${role.className}`}
            key={role.token}
          >
            <span className="font-medium text-xs">{role.label}</span>
            <span className="truncate font-mono text-[11px] opacity-80">
              {role.token}
            </span>
          </div>
        ))}
      </div>
    </PageSection>
  )
}

export function ColorPickerDemoSection() {
  const { setMonet } = useTheme()
  const [solidColor, setSolidColor] = useState('#2e7d5b')
  const [alphaColor, setAlphaColor] = useState('#2e7d5bcc')

  const applyAsThemeColor = () => {
    setMonet({ enabled: true, seedColor: solidColor })
    toastManager.add({
      title: '已应用为主题色',
      description: solidColor.toUpperCase(),
      type: 'success',
    })
  }

  return (
    <PageSection
      description="ColorPicker 与 ColorSwatch，支持 Hex / RGB / HSL、吸管、收藏和可选透明度。"
      title="取色器"
    >
      <SegmentedList>
        <SegmentedListItem
          description={
            <>
              当前选中{' '}
              <span className="font-mono text-foreground">
                {solidColor.toUpperCase()}
              </span>
            </>
          }
          title="预设颜色圆点"
          trailing={
            <div className="flex flex-wrap items-center gap-2">
              {MONET_SEED_PRESETS.map((preset) => (
                <ColorSwatch
                  color={preset.hex}
                  key={preset.hex}
                  label={`预览预设色：${preset.name}`}
                  onClick={() => setSolidColor(preset.hex)}
                  selected={
                    solidColor.toLowerCase() === preset.hex.toLowerCase()
                  }
                />
              ))}
            </div>
          }
        />

        <SegmentedListItem
          description="输出 #rrggbb，用于不透明场景"
          title="基础取色（不透明）"
          trailing={
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-foreground text-xs uppercase">
                {solidColor}
              </span>
              <ColorPicker
                label="基础取色器"
                onValueChange={setSolidColor}
                value={solidColor}
              />
              <Button
                onClick={applyAsThemeColor}
                size="sm"
                type="button"
                variant="secondary"
              >
                设为主题色
              </Button>
            </div>
          }
        />

        <SegmentedListItem
          description="启用 alpha 后显示透明度滑条与百分比输入，输出 #rrggbbaa"
          title="透明度取色（alpha）"
          trailing={
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-6 w-10 rounded-full border border-foreground/10"
                style={{
                  background: `linear-gradient(${alphaColor}, ${alphaColor}), ${CHECKERBOARD}`,
                }}
              />
              <span className="font-mono text-foreground text-xs uppercase">
                {alphaColor}
              </span>
              <ColorPicker
                alpha
                label="透明度取色器"
                onValueChange={setAlphaColor}
                value={alphaColor}
              />
            </div>
          }
        />

        <SegmentedListItem
          title="禁用状态"
          trailing={
            <div className="flex items-center gap-2.5">
              <ColorSwatch
                color={solidColor}
                disabled
                label="禁用的颜色圆点"
                onClick={() => {}}
              />
              <ColorPicker
                disabled
                label="禁用的取色器"
                onValueChange={setSolidColor}
                value={solidColor}
              />
            </div>
          }
        />
      </SegmentedList>
    </PageSection>
  )
}
