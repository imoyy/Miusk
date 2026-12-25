import { useState } from 'react'
import ArrowDownWideNarrowIcon from '~icons/material-symbols/sort-rounded'
import AudioLinesIcon from '~icons/material-symbols/graphic-eq-rounded'
import CopyIcon from '~icons/material-symbols/content-copy-outline-rounded'
import EllipsisIcon from '~icons/material-symbols/more-horiz'
import EyeOffIcon from '~icons/material-symbols/visibility-off-outline-rounded'
import ListIcon from '~icons/material-symbols/format-list-bulleted-rounded'
import RefreshCwIcon from '~icons/material-symbols/refresh-rounded'
import RotateCcwIcon from '~icons/material-symbols/restart-alt-rounded'
import SlidersHorizontalIcon from '~icons/material-symbols/tune-rounded'
import Trash2Icon from '~icons/material-symbols/delete-outline-rounded'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from '@/components/ui/menu'
import { toastManager } from '@/components/ui/toast'

type StyleMode = 'compact' | 'comfortable' | 'spacious'
type SortMode = 'default' | 'latency' | 'name'
type QualityMode = 'lossless' | 'balanced' | 'original'

const STYLE_LABELS: Record<StyleMode, string> = {
  compact: '紧凑',
  comfortable: '标准',
  spacious: '宽松',
}

const SORT_LABELS: Record<SortMode, string> = {
  default: '默认',
  latency: '延迟',
  name: '名称',
}

const QUALITY_LABELS: Record<QualityMode, string> = {
  lossless: '无损优先',
  balanced: '均衡流量',
  original: '原样直出',
}

export function MenuDemoSection() {
  const [styleMode, setStyleMode] = useState<StyleMode>('comfortable')
  const [sortBy, setSortBy] = useState<SortMode>('latency')
  const [quality, setQuality] = useState<QualityMode>('lossless')
  const [hideOffline, setHideOffline] = useState(false)

  const [showFormat, setShowFormat] = useState(true)
  const [showBitrate, setShowBitrate] = useState(true)

  const handleReset = () => {
    setStyleMode('comfortable')
    setSortBy('latency')
    setQuality('lossless')
    setHideOffline(false)
    toastManager.add({ title: '已恢复菜单默认设置', type: 'info' })
  }

  return (
    <PageSection
      description="Menu：24px 大圆角弹层与 18px 同心圆角菜单项，子菜单以层叠卡片就地浮起展开，选中态融入主题色与右侧对勾。"
      title="菜单"
    >
      <div className="flex flex-col gap-0.5">
        <div className="rounded-[4px] bg-card px-5 py-4 first:rounded-t-[20px] last:rounded-b-[20px]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-muted-foreground text-xs">
              层叠展开子菜单（含单选与开关项）
            </span>
            <span className="text-muted-foreground text-xs">
              {STYLE_LABELS[styleMode]} · {SORT_LABELS[sortBy]} ·{' '}
              {QUALITY_LABELS[quality]} · {hideOffline ? '已隐藏离线' : '显示全部'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Menu>
              <MenuTrigger render={<Button type="button" variant="secondary" />}>
                <SlidersHorizontalIcon aria-hidden="true" />
                视图与排序
              </MenuTrigger>
              <MenuPopup align="end" className="w-56">
                <MenuSub>
                  <MenuSubTrigger>
                    <ListIcon aria-hidden="true" />
                    风格
                  </MenuSubTrigger>
                  <MenuSubPopup>
                    <MenuRadioGroup
                      onValueChange={(value) => setStyleMode(value as StyleMode)}
                      value={styleMode}
                    >
                      <MenuRadioItem value="compact">紧凑</MenuRadioItem>
                      <MenuRadioItem value="comfortable">标准</MenuRadioItem>
                      <MenuRadioItem value="spacious">宽松</MenuRadioItem>
                    </MenuRadioGroup>
                  </MenuSubPopup>
                </MenuSub>

                <MenuSub>
                  <MenuSubTrigger>
                    <ArrowDownWideNarrowIcon aria-hidden="true" />
                    排序
                  </MenuSubTrigger>
                  <MenuSubPopup>
                    <MenuRadioGroup
                      onValueChange={(value) => setSortBy(value as SortMode)}
                      value={sortBy}
                    >
                      <MenuRadioItem value="default">默认</MenuRadioItem>
                      <MenuRadioItem value="latency">延迟</MenuRadioItem>
                      <MenuRadioItem value="name">名称</MenuRadioItem>
                    </MenuRadioGroup>
                  </MenuSubPopup>
                </MenuSub>

                <MenuSub>
                  <MenuSubTrigger>
                    <AudioLinesIcon aria-hidden="true" />
                    播放质量
                  </MenuSubTrigger>
                  <MenuSubPopup>
                    <MenuRadioGroup
                      onValueChange={(value) => setQuality(value as QualityMode)}
                      value={quality}
                    >
                      <MenuRadioItem value="lossless">无损优先</MenuRadioItem>
                      <MenuRadioItem value="balanced">均衡流量</MenuRadioItem>
                      <MenuRadioItem value="original">原样直出</MenuRadioItem>
                    </MenuRadioGroup>
                  </MenuSubPopup>
                </MenuSub>

                <MenuSeparator />

                <MenuCheckboxItem
                  checked={hideOffline}
                  onCheckedChange={setHideOffline}
                  variant="switch"
                >
                  <EyeOffIcon aria-hidden="true" />
                  隐藏离线曲库
                </MenuCheckboxItem>

                <MenuItem
                  onClick={() =>
                    toastManager.add({ title: '已刷新曲库列表', type: 'success' })
                  }
                >
                  <RefreshCwIcon aria-hidden="true" />
                  立即刷新
                  <MenuShortcut>⌘R</MenuShortcut>
                </MenuItem>

                <MenuSeparator />

                <MenuItem onClick={handleReset} variant="destructive">
                  <RotateCcwIcon aria-hidden="true" />
                  恢复默认
                </MenuItem>
              </MenuPopup>
            </Menu>

            <span className="text-muted-foreground text-xs">
              点击“风格 / 排序 / 播放质量”展开层叠卡片，点击顶部标题收起。
            </span>
          </div>
        </div>

        <div className="rounded-[4px] bg-card px-5 py-4 first:rounded-t-[20px] last:rounded-b-[20px]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-muted-foreground text-xs">
              分组动作与多选菜单
            </span>
            <span className="text-muted-foreground text-xs">
              已显示：{[showFormat && '格式', showBitrate && '码率']
                .filter(Boolean)
                .join('、') || '无'}
            </span>
          </div>

          <Menu>
            <MenuTrigger render={<Button type="button" variant="secondary" />}>
              <EllipsisIcon aria-hidden="true" />
              分组与多选
            </MenuTrigger>
            <MenuPopup align="start" className="w-56">
              <MenuGroup>
                <MenuGroupLabel>显示列</MenuGroupLabel>
                <MenuCheckboxItem
                  checked={showFormat}
                  onCheckedChange={setShowFormat}
                >
                  音频格式
                </MenuCheckboxItem>
                <MenuCheckboxItem
                  checked={showBitrate}
                  onCheckedChange={setShowBitrate}
                >
                  码率信息
                </MenuCheckboxItem>
              </MenuGroup>

              <MenuSeparator />

              <MenuGroup>
                <MenuGroupLabel>快捷动作</MenuGroupLabel>
                <MenuItem
                  onClick={() =>
                    toastManager.add({ title: '已复制曲目链接', type: 'success' })
                  }
                >
                  <CopyIcon aria-hidden="true" />
                  复制链接
                  <MenuShortcut>⌘C</MenuShortcut>
                </MenuItem>
                <MenuItem
                  onClick={() =>
                    toastManager.add({ title: '仅演示危险项样式', type: 'info' })
                  }
                  variant="destructive"
                >
                  <Trash2Icon aria-hidden="true" />
                  移除曲目
                </MenuItem>
              </MenuGroup>
            </MenuPopup>
          </Menu>
        </div>
      </div>
    </PageSection>
  )
}
