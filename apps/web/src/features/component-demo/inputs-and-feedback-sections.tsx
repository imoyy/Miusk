import { useState } from 'react'
import type { ReactNode } from 'react'
import CloseIcon from '~icons/material-symbols/close-rounded'
import InboxIcon from '~icons/material-symbols/inbox-outline-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import { CopyButton } from '@/components/layout/copy-button'
import { PageSection } from '@/components/layout/page-section'
import { PasswordInput } from '@/components/layout/password-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import {
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectPopup,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toastManager } from '@/components/ui/toast'

const TOAST_EXAMPLES = [
  { label: '成功', toast: { title: '邮箱已更新', type: 'success' } },
  {
    label: '失败',
    toast: {
      title: '下线设备失败',
      description: '无法连接服务，请稍后重试。',
      type: 'error',
    },
  },
  {
    label: '警告',
    toast: { title: '存储空间不足', type: 'warning' },
  },
  { label: '信息', toast: { title: '有新版本可用', type: 'info' } },
  { label: '进行中', toast: { title: '正在扫描音乐库', type: 'loading' } },
  {
    label: '可撤销',
    toast: { title: '设备已下线', actionProps: { children: '撤销' } },
  },
]

function DemoPanel({
  title,
  meta,
  children,
}: {
  title: string
  meta?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="rounded-[4px] bg-card px-5 py-4 first:rounded-t-[20px] last:rounded-b-[20px]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-muted-foreground text-xs">
          {title}
        </span>
        {meta && <span className="text-muted-foreground text-xs">{meta}</span>}
      </div>
      {children}
    </div>
  )
}

const QUALITY_ITEMS = [
  { value: 'flac', label: 'FLAC · 无损原盘' },
  { value: 'alac', label: 'ALAC · 苹果无损' },
  { value: 'opus', label: 'Opus · 160 kbps' },
  { value: 'mp3', label: 'MP3 · 320 kbps' },
]

const SORT_ITEMS = [
  { value: 'recent', label: '最近添加' },
  { value: 'title', label: '标题排序' },
  { value: 'artist', label: '艺人排序' },
]

export function InputDemoSection() {
  const [query, setQuery] = useState('')
  const [textValue, setTextValue] = useState('无损主曲库')
  const [passwordValue, setPasswordValue] = useState('')

  return (
    <PageSection
      description="Input 与 InputGroup：柔和底色无边框输入，聚焦时切换为亮底与主题色描边；搜索栏使用 pill 变体。"
      title="输入与搜索"
    >
      <div className="flex flex-col gap-0.5">
        <DemoPanel
          meta={query ? `当前关键词：${query}` : '输入后右侧显示清除按钮'}
          title="胶囊搜索栏（InputGroup · pill）"
        >
          <div className="flex flex-wrap items-center gap-4">
            <InputGroup className="w-full sm:max-w-xs" variant="pill">
              <InputGroupInput
                aria-label="紧凑搜索示例"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索"
                size="sm"
                type="search"
                value={query}
              />
              <InputGroupAddon align="inline-start">
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
              {query && (
                <InputGroupAddon align="inline-end">
                  <Button
                    aria-label="清除搜索"
                    onClick={() => setQuery('')}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                  >
                    <CloseIcon aria-hidden="true" />
                  </Button>
                </InputGroupAddon>
              )}
            </InputGroup>

            <InputGroup className="w-full sm:max-w-xs" variant="pill">
              <InputGroupInput
                aria-label="默认高度搜索示例"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="默认高度（40px）…"
                type="search"
                value={query}
              />
              <InputGroupAddon align="inline-start">
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
            </InputGroup>
          </div>
        </DemoPanel>

        <DemoPanel title="文本框尺寸（sm / default / lg）">
          <div className="grid items-center gap-3 sm:grid-cols-3">
            <Input
              aria-label="小号输入框"
              placeholder="sm · 32px"
              size="sm"
              type="text"
            />
            <Input
              aria-label="默认输入框"
              onChange={(event) => setTextValue(event.target.value)}
              placeholder="default · 40px"
              type="text"
              value={textValue}
            />
            <Input
              aria-label="大号输入框"
              placeholder="lg · 44px"
              size="lg"
              type="text"
            />
          </div>
        </DemoPanel>

        <DemoPanel title="密码框、错误态与禁用态">
          <div className="grid gap-3 sm:grid-cols-3">
            <PasswordInput
              aria-label="密码输入示例"
              onChange={(event) => setPasswordValue(event.target.value)}
              placeholder="输入密码…"
              value={passwordValue}
            />
            <Input
              aria-invalid="true"
              aria-label="校验错误示例"
              defaultValue="invalid@value"
              type="text"
            />
            <Input
              aria-label="禁用输入框示例"
              defaultValue="只读禁用内容"
              disabled
              type="text"
            />
          </div>
        </DemoPanel>
      </div>
    </PageSection>
  )
}

export function SelectDemoSection() {
  const [quality, setQuality] = useState('flac')
  const [sort, setSort] = useState('recent')

  return (
    <PageSection
      description="Select：触发器与输入框保持一致的柔和底色，弹层与菜单统一 24px / 18px 同心圆角及右侧对勾。"
      title="选择器"
    >
      <div className="flex flex-col gap-0.5">
        <DemoPanel title="尺寸与分组选项">
          <div className="grid items-center gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Select
              items={SORT_ITEMS}
              onValueChange={(value) => {
                if (value) setSort(value)
              }}
              value={sort}
            >
              <SelectTrigger aria-label="小号选择器" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {SORT_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>

            <Select
              items={QUALITY_ITEMS}
              onValueChange={(value) => {
                if (value) setQuality(value)
              }}
              value={quality}
            >
              <SelectTrigger aria-label="音质选择器">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectGroup>
                  <SelectGroupLabel>无损格式</SelectGroupLabel>
                  <SelectItem value="flac">FLAC · 无损原盘</SelectItem>
                  <SelectItem value="alac">ALAC · 苹果无损</SelectItem>
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectGroupLabel>压缩格式</SelectGroupLabel>
                  <SelectItem value="opus">Opus · 160 kbps</SelectItem>
                  <SelectItem value="mp3">MP3 · 320 kbps</SelectItem>
                </SelectGroup>
              </SelectPopup>
            </Select>

            <Select disabled items={SORT_ITEMS} value="recent">
              <SelectTrigger aria-label="禁用选择器" size="lg">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {SORT_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        </DemoPanel>
      </div>
    </PageSection>
  )
}

export function FeedbackDemoSection() {
  return (
    <PageSection
      description="Badge（全圆角胶囊）、Kbd（按键提示）、CopyButton（默认 secondary）、Toast 与 Empty（无叠块图标容器）。"
      title="状态与反馈"
    >
      <div className="flex flex-col gap-0.5">
        <DemoPanel title="徽章变体与尺寸（Badge）">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">默认</Badge>
              <Badge variant="selected">选中</Badge>
              <Badge variant="secondary">次要</Badge>
              <Badge variant="outline">描边</Badge>
              <Badge variant="success">已启用</Badge>
              <Badge variant="info">管理员</Badge>
              <Badge variant="warning">待处理</Badge>
              <Badge variant="error">失败</Badge>
              <Badge variant="destructive">危险</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge size="sm" variant="selected">
                sm
              </Badge>
              <Badge size="default" variant="selected">
                default
              </Badge>
              <Badge size="lg" variant="selected">
                lg
              </Badge>
            </div>
          </div>
        </DemoPanel>

        <DemoPanel title="快捷键与复制按钮（Kbd / CopyButton）">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <Kbd>⌘K</Kbd>
              <KbdGroup>
                <Kbd>Ctrl</Kbd>
                <Kbd>Shift</Kbd>
                <Kbd>P</Kbd>
              </KbdGroup>
            </div>

            <div className="flex items-center gap-2">
              <CopyButton
                label="复制（默认 secondary）"
                toastMessage="示例文本已复制"
                value="miusk-demo-token"
              />
              <CopyButton
                label="复制（ghost）"
                toastMessage="示例文本已复制"
                value="miusk-demo-token"
                variant="ghost"
              />
            </div>
          </div>
        </DemoPanel>

        <DemoPanel title="轻提示（Toast）">
          <div className="flex flex-wrap items-center gap-2">
            {TOAST_EXAMPLES.map((example) => (
              <Button
                key={example.label}
                onClick={() => toastManager.add(example.toast)}
                size="sm"
                type="button"
                variant="secondary"
              >
                {example.label}
              </Button>
            ))}
          </div>
        </DemoPanel>

        <DemoPanel title="空状态（Empty）">
          <Empty className="py-8 md:py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <InboxIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>暂无内容</EmptyTitle>
              <EmptyDescription>
                使用单一圆角底色图标容器，不再叠放斜角边框方块。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" type="button" variant="secondary">
                示例操作
              </Button>
            </EmptyContent>
          </Empty>
        </DemoPanel>
      </div>
    </PageSection>
  )
}
