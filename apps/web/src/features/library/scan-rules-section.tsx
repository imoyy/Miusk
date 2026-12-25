import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type { ArtistSplitConfig } from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import DatabaseIcon from '~icons/material-symbols/database-outline'
import GroupIcon from '~icons/material-symbols/group-outline-rounded'
import PlusIcon from '~icons/material-symbols/add-rounded'
import RefreshCwIcon from '~icons/material-symbols/refresh-rounded'
import TuneIcon from '~icons/material-symbols/tune-rounded'
import XIcon from '~icons/material-symbols/close-rounded'
import type { FormEvent } from 'react'
import { PageSection } from '@/components/layout/page-section'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  SegmentedList,
  SegmentedListActionItem,
  SegmentedListItem,
  SegmentedListSwitchItem,
} from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import {
  rebuildSearchIndexFn,
  updateArtistSplitConfigFn,
} from '@/server/library.functions'

interface ScanRulesSectionProps {
  config: ArtistSplitConfig | null
  canScan: boolean
  canAdmin: boolean
}

type ListEditorKind = 'separators' | 'whitelist'

function formatSeparatorDisplay(value: string): string {
  if (value === ' ') return '空格'
  if (value.trim() === '') return `空白(${value.length})`
  return value
}

export function ScanRulesSection({
  config,
  canScan,
  canAdmin,
}: ScanRulesSectionProps) {
  const router = useRouter()
  const doUpdateConfig = useServerFn(updateArtistSplitConfigFn)
  const doRebuildIndex = useServerFn(rebuildSearchIndexFn)

  const [savingSwitch, setSavingSwitch] = useState(false)
  const [rebuilding, setRebuilding] = useState(false)

  const [editorKind, setEditorKind] = useState<ListEditorKind | null>(null)
  const [draftItems, setDraftItems] = useState<string[]>([])
  const [newItemText, setNewItemText] = useState('')
  const [editorPending, setEditorPending] = useState(false)
  const [editorError, setEditorError] = useState<string | null>(null)

  const saveConfig = async (
    next: ArtistSplitConfig,
    successTitle: string,
  ): Promise<boolean> => {
    try {
      const result = await doUpdateConfig({ data: next })
      if (!result.ok) {
        toastManager.add({
          title: '保存失败',
          description: formatLibraryError(result.error),
          type: 'error',
        })
        return false
      }
      toastManager.add({
        title: successTitle,
        type: 'success',
      })
      await router.invalidate()
      return true
    } catch (error) {
      toastManager.add({
        title: '保存失败',
        description: formatClientError(error, '保存扫描规则失败'),
        type: 'error',
      })
      return false
    }
  }

  const handleToggleEnabled = async (enabled: boolean) => {
    if (!config || !canAdmin) return
    setSavingSwitch(true)
    try {
      await saveConfig(
        { ...config, enabled },
        enabled ? '已启用艺人名称拆分' : '已关闭艺人名称拆分',
      )
    } finally {
      setSavingSwitch(false)
    }
  }

  const handleToggleBrackets = async (splitBracketedFeatures: boolean) => {
    if (!config || !canAdmin) return
    setSavingSwitch(true)
    try {
      await saveConfig(
        { ...config, splitBracketedFeatures },
        splitBracketedFeatures ? '已启用括号合作艺人拆分' : '已关闭括号合作艺人拆分',
      )
    } finally {
      setSavingSwitch(false)
    }
  }

  const openEditor = (kind: ListEditorKind) => {
    if (!config || !canAdmin) return
    setEditorKind(kind)
    setDraftItems(
      kind === 'separators' ? [...config.separators] : [...config.whitelist],
    )
    setNewItemText('')
    setEditorError(null)
  }

  const addDraftItem = () => {
    if (!editorKind) return
    // 分隔符保留用户输入的空格（如 " / "），白名单去除首尾空白。
    const candidate =
      editorKind === 'separators' ? newItemText : newItemText.trim()
    if (!candidate) return
    if (draftItems.includes(candidate)) {
      setNewItemText('')
      return
    }
    const maxLen = editorKind === 'separators' ? 32 : 128
    if (candidate.length > maxLen) {
      setEditorError(`单项长度不能超过 ${maxLen} 个字符`)
      return
    }
    setEditorError(null)
    setDraftItems((prev) => [...prev, candidate])
    setNewItemText('')
  }

  const removeDraftItem = (target: string) => {
    setDraftItems((prev) => prev.filter((item) => item !== target))
  }

  const handleSaveList = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!config || !editorKind) return
    setEditorError(null)
    setEditorPending(true)
    try {
      const next: ArtistSplitConfig =
        editorKind === 'separators'
          ? { ...config, separators: draftItems }
          : { ...config, whitelist: draftItems }
      const result = await doUpdateConfig({ data: next })
      if (!result.ok) {
        setEditorError(formatLibraryError(result.error))
        return
      }
      const title =
        editorKind === 'separators' ? '分隔符已保存' : '保留白名单已保存'
      setEditorKind(null)
      toastManager.add({ title, type: 'success' })
      await router.invalidate()
    } catch (error) {
      setEditorError(formatClientError(error, '保存失败，请稍后重试'))
    } finally {
      setEditorPending(false)
    }
  }

  const handleRebuildIndex = async () => {
    setRebuilding(true)
    try {
      const result = await doRebuildIndex()
      if (!result.ok) {
        toastManager.add({
          title: '重建失败',
          description: formatLibraryError(result.error),
          type: 'error',
        })
        return
      }
      toastManager.add({
        title: '搜索索引已重建',
        type: 'success',
      })
    } catch (error) {
      toastManager.add({
        title: '重建失败',
        description: formatClientError(error, '重建搜索索引失败'),
        type: 'error',
      })
    } finally {
      setRebuilding(false)
    }
  }

  const separatorSummary =
    config && config.separators.length > 0
      ? config.separators.map(formatSeparatorDisplay).join(' · ')
      : '未配置'
  const whitelistSummary =
    config && config.whitelist.length > 0
      ? `${config.whitelist.slice(0, 4).join('、')}${config.whitelist.length > 4 ? ` 等 ${config.whitelist.length} 项` : ''}`
      : '未配置'

  return (
    <div className="flex flex-col gap-10">
      {canScan && config && (
        <PageSection
          description="扫描时自动识别多位艺术家并建立关联，仅对之后的扫描生效。"
          title="艺术家智能拆分"
        >
          <SegmentedList>
            <SegmentedListSwitchItem
              checked={config.enabled}
              description="按下方分隔符将复合艺术家字段拆分为独立条目。"
              disabled={!canAdmin || savingSwitch}
              icon={<GroupIcon />}
              onCheckedChange={handleToggleEnabled}
              title="启用艺人名称拆分"
            />

            <SegmentedListSwitchItem
              checked={config.splitBracketedFeatures}
              description="识别如 (feat. A) 或 [with B] 形式的合作艺人。"
              disabled={!canAdmin || !config.enabled || savingSwitch}
              icon={<TuneIcon />}
              onCheckedChange={handleToggleBrackets}
              title="拆分括号内的合作艺人"
            />

            {canAdmin ? (
              <SegmentedListActionItem
                description={separatorSummary}
                onClick={() => openEditor('separators')}
                title="分隔符"
                trailing={
                  <ChevronRightIcon aria-hidden="true" className="size-4" />
                }
              />
            ) : (
              <SegmentedListItem
                description={separatorSummary}
                title="分隔符"
              />
            )}

            {canAdmin ? (
              <SegmentedListActionItem
                description={whitelistSummary}
                onClick={() => openEditor('whitelist')}
                title="保留白名单"
                trailing={
                  <ChevronRightIcon aria-hidden="true" className="size-4" />
                }
              />
            ) : (
              <SegmentedListItem
                description={whitelistSummary}
                title="保留白名单"
              />
            )}
          </SegmentedList>
        </PageSection>
      )}

      {canAdmin && (
        <PageSection
          description="从现有曲库记录重新构建搜索索引，不会读取磁盘音频文件。"
          title="搜索索引"
        >
          <SegmentedList>
            <SegmentedListItem
              description="当搜索结果与曲库内容不一致时使用。"
              icon={<DatabaseIcon />}
              title="重建搜索索引"
              trailing={
                <Button
                  loading={rebuilding}
                  onClick={handleRebuildIndex}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <RefreshCwIcon aria-hidden="true" />
                  立即重建
                </Button>
              }
            />
          </SegmentedList>
        </PageSection>
      )}

      {/* 分隔符 / 白名单编辑弹窗 */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) setEditorKind(null)
        }}
        open={editorKind !== null}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>
              {editorKind === 'separators' ? '编辑分隔符' : '编辑保留白名单'}
            </DialogTitle>
            <DialogDescription>
              {editorKind === 'separators'
                ? '匹配到这些文本时会拆分艺术家名称；保留前后空格以精确匹配。'
                : '名单内的完整名称不会被拆分，例如 AC/DC、Simon & Garfunkel。'}
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleSaveList}>
            <DialogPanel className="flex flex-col gap-4">
              {editorError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{editorError}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="split-rule-input">
                  {editorKind === 'separators' ? '添加分隔符' : '添加名称'}
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    className={
                      editorKind === 'separators'
                        ? 'flex-1 [&_input]:font-mono'
                        : 'flex-1'
                    }
                    id="split-rule-input"
                    onChange={(event) => setNewItemText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        addDraftItem()
                      }
                    }}
                    placeholder={
                      editorKind === 'separators'
                        ? '例如：feat. 或  / '
                        : '例如：AC/DC'
                    }
                    type="text"
                    value={newItemText}
                  />
                  <Button
                    disabled={
                      editorKind === 'separators'
                        ? newItemText.length === 0
                        : newItemText.trim().length === 0
                    }
                    onClick={addDraftItem}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    <PlusIcon aria-hidden="true" />
                    添加
                  </Button>
                </div>
                {editorKind === 'separators' && (
                  <FieldDescription>
                    输入后点击“添加”或按回车加入列表。
                  </FieldDescription>
                )}
              </Field>

              <div className="flex min-h-14 flex-wrap items-start gap-2 rounded-[16px] bg-background p-3">
                {draftItems.length === 0 ? (
                  <span className="text-muted-foreground text-xs">
                    当前列表为空。
                  </span>
                ) : (
                  draftItems.map((item) => (
                    <Badge
                      className="gap-1 pe-1"
                      key={item}
                      variant="secondary"
                    >
                      <span
                        className={
                          editorKind === 'separators' ? 'font-mono' : undefined
                        }
                      >
                        {editorKind === 'separators'
                          ? formatSeparatorDisplay(item)
                          : item}
                      </span>
                      <button
                        aria-label={`移除 ${item}`}
                        className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                        onClick={() => removeDraftItem(item)}
                        type="button"
                      >
                        <XIcon aria-hidden="true" className="size-3" />
                      </button>
                    </Badge>
                  ))
                )}
              </div>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button loading={editorPending} type="submit">
                保存
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>
    </div>
  )
}
