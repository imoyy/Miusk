import ContrastIcon from '~icons/material-symbols/contrast'
import MonitorIcon from '~icons/material-symbols/desktop-windows-outline-rounded'
import MoonIcon from '~icons/material-symbols/dark-mode-outline-rounded'
import PaletteIcon from '~icons/material-symbols/palette-outline-rounded'
import RotateCcwIcon from '~icons/material-symbols/restart-alt-rounded'
import SunIcon from '~icons/material-symbols/light-mode-outline-rounded'
import SunMoonIcon from '~icons/material-symbols/brightness-6-outline-rounded'
import SwatchBookIcon from '~icons/material-symbols/style-outline-rounded'
import { ColorPicker, ColorSwatch } from '@/components/color-picker'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import {
  SegmentedList,
  SegmentedListItem,
  SegmentedListSwitchItem,
} from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { MONET_SEED_PRESETS } from '@/lib/monet'
import { useTheme } from '@/lib/theme'
import type { ThemeMode } from '@/lib/theme'
import { cn } from '@/lib/utils'

const PREVIEW_SWATCHES: ReadonlyArray<{
  label: string
  swatchClassName: string
}> = [
  { label: '主色', swatchClassName: 'bg-primary' },
  { label: '选中', swatchClassName: 'bg-selected' },
  { label: '次级', swatchClassName: 'bg-secondary' },
  { label: '底色', swatchClassName: 'bg-background ring-1 ring-border/60' },
  { label: '侧栏', swatchClassName: 'bg-sidebar' },
  { label: '成功', swatchClassName: 'bg-success' },
  { label: '警告', swatchClassName: 'bg-warning' },
  { label: '危险', swatchClassName: 'bg-destructive' },
]

export function AppearanceSection() {
  const { theme, setTheme, monet, setMonet, resetMonet } = useTheme()
  const colorsDisabled = !monet.enabled

  const handleReset = () => {
    resetMonet()
    toastManager.add({
      title: '已恢复默认外观设置',
      type: 'success',
    })
  }

  return (
    <div className="flex flex-col gap-10">
      <PageSection title="外观">
        <SegmentedList>
          <SegmentedListItem
            icon={<SunMoonIcon />}
            title="外观模式"
            trailing={
              <ConnectedButtonGroup<ThemeMode>
                aria-label="外观模式"
                onValueChange={(value) => setTheme(value)}
                size="sm"
                value={theme}
              >
                <ConnectedButtonGroupItem value="light">
                  <SunIcon aria-hidden="true" />
                  <span>浅色</span>
                </ConnectedButtonGroupItem>
                <ConnectedButtonGroupItem value="dark">
                  <MoonIcon aria-hidden="true" />
                  <span>深色</span>
                </ConnectedButtonGroupItem>
                <ConnectedButtonGroupItem value="system">
                  <MonitorIcon aria-hidden="true" />
                  <span>跟随系统</span>
                </ConnectedButtonGroupItem>
              </ConnectedButtonGroup>
            }
          />

          <SegmentedListSwitchItem
            checked={monet.enabled}
            description="界面配色跟随所选主题色"
            icon={<PaletteIcon />}
            onCheckedChange={(enabled) => setMonet({ enabled })}
            title="动态色彩"
          />

          <SegmentedListItem
            className={cn(colorsDisabled && 'opacity-50')}
            icon={<SwatchBookIcon />}
            title="主题色"
            trailing={
              <div className="flex flex-wrap items-center gap-2">
                {MONET_SEED_PRESETS.map((preset) => (
                  <ColorSwatch
                    color={preset.hex}
                    disabled={colorsDisabled}
                    key={preset.hex}
                    label={preset.name}
                    onClick={() => setMonet({ seedColor: preset.hex })}
                    selected={
                      monet.seedColor.toLowerCase() === preset.hex.toLowerCase()
                    }
                  />
                ))}
                <ColorPicker
                  disabled={colorsDisabled}
                  label="自定义主题色"
                  onValueChange={(hex) => setMonet({ seedColor: hex })}
                  value={monet.seedColor}
                />
              </div>
            }
          />

          <SegmentedListItem
            className={cn(colorsDisabled && 'opacity-50')}
            icon={<ContrastIcon />}
            title="对比度"
            trailing={
              <ConnectedButtonGroup<string>
                aria-label="对比度"
                disabled={colorsDisabled}
                onValueChange={(value) =>
                  setMonet({ contrastLevel: Number(value) })
                }
                size="sm"
                value={String(monet.contrastLevel)}
              >
                <ConnectedButtonGroupItem value="0">
                  标准
                </ConnectedButtonGroupItem>
                <ConnectedButtonGroupItem value="0.5">
                  中等
                </ConnectedButtonGroupItem>
                <ConnectedButtonGroupItem value="1">
                  高
                </ConnectedButtonGroupItem>
              </ConnectedButtonGroup>
            }
          />

          <SegmentedListItem
            description="还原动态色彩、主题色与对比度为初始值"
            icon={<RotateCcwIcon />}
            title="恢复默认"
            trailing={
              <Button
                onClick={handleReset}
                size="sm"
                type="button"
                variant="secondary"
              >
                恢复默认
              </Button>
            }
          />
        </SegmentedList>
      </PageSection>

      <PageSection title="色板预览">
        <div className="grid grid-cols-4 gap-3 rounded-[20px] bg-card p-4 sm:grid-cols-8">
          {PREVIEW_SWATCHES.map((swatch) => (
            <div
              className="flex flex-col items-center gap-1.5"
              key={swatch.label}
            >
              <div
                className={cn('h-10 w-full rounded-xl', swatch.swatchClassName)}
              />
              <span className="text-muted-foreground text-xs">
                {swatch.label}
              </span>
            </div>
          ))}
        </div>
      </PageSection>
    </div>
  )
}
