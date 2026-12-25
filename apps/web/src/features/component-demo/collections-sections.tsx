import { useMemo, useState } from 'react'
import ArrowDownRightIcon from '~icons/material-symbols/south-east-rounded'
import BellOffIcon from '~icons/material-symbols/notifications-off-outline-rounded'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import Disc3Icon from '~icons/material-symbols/album-outline-rounded'
import EllipsisIcon from '~icons/material-symbols/more-horiz'
import FolderOpenIcon from '~icons/material-symbols/folder-open-outline-rounded'
import LockIcon from '~icons/material-symbols/lock-outline-rounded'
import MusicIcon from '~icons/material-symbols/music-note-rounded'
import RotateCcwIcon from '~icons/material-symbols/restart-alt-rounded'
import SparklesIcon from '~icons/material-symbols/auto-awesome-outline-rounded'
import Trash2Icon from '~icons/material-symbols/delete-outline-rounded'
import { PageSection } from '@/components/layout/page-section'
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
} from '@/components/ui/drawer'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu'
import {
  SegmentedList,
  SegmentedListActionItem,
  SegmentedListItem,
  SegmentedListSwitchItem,
} from '@/components/ui/segmented-list'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowAction,
  TableRowControls,
} from '@/components/ui/table'
import { toastManager } from '@/components/ui/toast'

type LibraryStatus = 'ACTIVE' | 'PAUSED'
type TableFilter = 'ALL' | 'ACTIVE' | 'SINGLE' | 'EMPTY'

interface DemoLibraryItem {
  id: string
  name: string
  path: string
  status: LibraryStatus
  tracks: number
  updatedAt: string
}

const INITIAL_LIBRARIES: DemoLibraryItem[] = [
  {
    id: 'lib-lossless',
    name: '无损主曲库',
    path: '/music/lossless',
    status: 'ACTIVE',
    tracks: 12840,
    updatedAt: '2026-12-25 11:20',
  },
  {
    id: 'lib-soundtrack',
    name: '电影原声',
    path: '/music/ost',
    status: 'ACTIVE',
    tracks: 3421,
    updatedAt: '2026-12-24 22:05',
  },
  {
    id: 'lib-classical',
    name: '古典现场',
    path: '/music/classical',
    status: 'PAUSED',
    tracks: 986,
    updatedAt: '2026-12-18 16:40',
  },
  {
    id: 'lib-podcast',
    name: '播客存档',
    path: '/music/podcasts',
    status: 'ACTIVE',
    tracks: 412,
    updatedAt: '2026-12-25 09:15',
  },
]

export function SegmentedListDemoSection() {
  const [selectedPreset, setSelectedPreset] = useState<'a' | 'b'>('a')
  const [autoLyrics, setAutoLyrics] = useState(true)

  return (
    <PageSection
      description="SegmentedList：2px 行距露出页面底色，外角 20px、内角 4px，交互行悬停/按压时内角平滑放大。"
      title="分段列表"
    >
      <SegmentedList>
        <SegmentedListItem
          description="静态信息行，右侧放置状态说明"
          icon={<MusicIcon aria-hidden="true" />}
          title="音频直出模式"
          trailing="FLAC · 原样直出"
        />

        <SegmentedListActionItem
          description="点击整行切换选中状态（bg-selected + 20px 圆角）"
          icon={<Disc3Icon aria-hidden="true" />}
          onClick={() => setSelectedPreset('a')}
          selected={selectedPreset === 'a'}
          title="均衡模式"
          trailing={selectedPreset === 'a' ? '当前选中' : undefined}
        />

        <SegmentedListActionItem
          description="可与上方行对比未选中态与悬停圆角过渡"
          icon={<Disc3Icon aria-hidden="true" />}
          onClick={() => setSelectedPreset('b')}
          selected={selectedPreset === 'b'}
          title="高动态模式"
          trailing={selectedPreset === 'b' ? '当前选中' : undefined}
        />

        <SegmentedListActionItem
          description="右侧按钮浮在整行点击层之上，互不干扰"
          icon={<SparklesIcon aria-hidden="true" />}
          onClick={() =>
            toastManager.add({
              title: '触发整行动作',
              type: 'info',
            })
          }
          title="整行动作与独立控件"
          trailing={
            <Button
              onClick={() =>
                toastManager.add({
                  title: '触发右侧按钮（未触发整行）',
                  type: 'success',
                })
              }
              size="sm"
              type="button"
              variant="secondary"
            >
              测试隔离
            </Button>
          }
        />

        <SegmentedListActionItem
          description="通过 render 属性渲染为链接"
          icon={<ArrowDownRightIcon aria-hidden="true" />}
          render={<a href="#table" />}
          title="跳转到下方分段表格"
          trailing={<ChevronRightIcon aria-hidden="true" className="size-4" />}
        />

        <SegmentedListActionItem
          description="不可点击，降低不透明度"
          disabled
          icon={<LockIcon aria-hidden="true" />}
          onClick={() => {}}
          title="禁用操作行"
        />

        <SegmentedListSwitchItem
          checked={autoLyrics}
          description="点击整行任意位置即可切换开关"
          icon={<SparklesIcon aria-hidden="true" />}
          onCheckedChange={setAutoLyrics}
          title="自动补全歌词"
        />

        <SegmentedListSwitchItem
          checked={false}
          description="开关与整行同时禁用"
          disabled
          icon={<BellOffIcon aria-hidden="true" />}
          onCheckedChange={() => {}}
          title="禁用开关行"
        />
      </SegmentedList>

      <div className="mt-4">
        <SegmentedList>
          <SegmentedListActionItem
            description="仅有一行时四角均为 20px 大圆角"
            icon={<FolderOpenIcon aria-hidden="true" />}
            onClick={() =>
              toastManager.add({
                title: '点击了单行分段列表',
                type: 'info',
              })
            }
            title="单行分段列表"
          />
        </SegmentedList>
      </div>
    </PageSection>
  )
}

export function TableDemoSection() {
  const [items, setItems] = useState<DemoLibraryItem[]>(INITIAL_LIBRARIES)
  const [filter, setFilter] = useState<TableFilter>('ALL')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [inspectItem, setInspectItem] = useState<DemoLibraryItem | null>(null)
  const [inspectOpen, setInspectOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DemoLibraryItem | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const openInspect = (item: DemoLibraryItem) => {
    setInspectItem(item)
    setInspectOpen(true)
  }

  const openDelete = (item: DemoLibraryItem) => {
    setDeleteTarget(item)
    setDeleteOpen(true)
  }

  const visibleRows = useMemo(() => {
    if (filter === 'EMPTY') return []
    if (filter === 'ACTIVE') return items.filter((item) => item.status === 'ACTIVE')
    if (filter === 'SINGLE') return items.slice(0, 1)
    return items
  }, [filter, items])

  const canReset = items.length !== INITIAL_LIBRARIES.length || selectedId !== null

  const handleReset = () => {
    setItems(INITIAL_LIBRARIES)
    setSelectedId(null)
    setFilter('ALL')
    toastManager.add({ title: '已重置示例表格数据', type: 'info' })
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    const targetName = deleteTarget.name
    setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id))
    if (selectedId === deleteTarget.id) setSelectedId(null)
    if (inspectItem?.id === deleteTarget.id) setInspectOpen(false)
    setDeleteOpen(false)
    toastManager.add({
      title: `已移除「${targetName}」`,
      description: '仅影响当前页面的示例数据',
      type: 'success',
    })
  }

  return (
    <PageSection
      description='Table variant="segmented"：保留语义表头与列对齐；点整行打开详情抽屉，行尾菜单独立响应。'
      title="分段表格"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <ConnectedButtonGroup<TableFilter>
          aria-label="表格示例筛选"
          onValueChange={(value) => setFilter(value)}
          size="sm"
          value={filter}
        >
          <ConnectedButtonGroupItem value="ALL">全部</ConnectedButtonGroupItem>
          <ConnectedButtonGroupItem value="ACTIVE">
            已启用
          </ConnectedButtonGroupItem>
          <ConnectedButtonGroupItem value="SINGLE">
            仅 1 条
          </ConnectedButtonGroupItem>
          <ConnectedButtonGroupItem value="EMPTY">
            空状态
          </ConnectedButtonGroupItem>
        </ConnectedButtonGroup>

        {canReset && (
          <Button
            onClick={handleReset}
            size="sm"
            type="button"
            variant="secondary"
          >
            <RotateCcwIcon aria-hidden="true" />
            重置示例
          </Button>
        )}
      </div>

      {visibleRows.length === 0 ? (
        <Empty className="rounded-[20px] bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Disc3Icon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>暂无匹配的曲库</EmptyTitle>
            <EmptyDescription>
              切换筛选条件或恢复示例数据以查看分段表格。
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              onClick={() => {
                setFilter('ALL')
                if (items.length === 0) setItems(INITIAL_LIBRARIES)
              }}
              size="sm"
              type="button"
              variant="secondary"
            >
              显示全部曲库
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Table variant="segmented">
          <TableHeader>
            <TableRow>
              <TableHead>曲库名称</TableHead>
              <TableHead className="hidden sm:table-cell">存储路径</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="text-end">曲目数</TableHead>
              <TableHead className="w-12 text-end">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((item) => {
              const isSelected = selectedId === item.id
              return (
                <TableRow
                  data-state={isSelected ? 'selected' : undefined}
                  key={item.id}
                >
                  <TableCell className="font-medium">
                    <TableRowAction onClick={() => openInspect(item)}>
                      {item.name}
                    </TableRowAction>
                  </TableCell>
                  <TableCell className="hidden font-mono text-muted-foreground text-xs in-data-[state=selected]:text-selected-foreground/80 sm:table-cell">
                    {item.path}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={item.status === 'ACTIVE' ? 'success' : 'secondary'}
                    >
                      {item.status === 'ACTIVE' ? '已启用' : '已暂停'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {item.tracks.toLocaleString('zh-CN')}
                  </TableCell>
                  <TableCell className="text-end">
                    <TableRowControls>
                      <Menu>
                        <MenuTrigger
                          render={
                            <Button
                              aria-label={`${item.name} 更多操作`}
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                            />
                          }
                        >
                          <EllipsisIcon aria-hidden="true" />
                        </MenuTrigger>
                        <MenuPopup align="end">
                          <MenuItem
                            onClick={() =>
                              setSelectedId(isSelected ? null : item.id)
                            }
                          >
                            {isSelected ? '取消选中' : '选中此行'}
                          </MenuItem>
                          <MenuItem onClick={() => openInspect(item)}>
                            查看详情
                          </MenuItem>
                          <MenuSeparator />
                          <MenuItem
                            onClick={() => openDelete(item)}
                            variant="destructive"
                          >
                            <Trash2Icon aria-hidden="true" />
                            移除示例
                          </MenuItem>
                        </MenuPopup>
                      </Menu>
                    </TableRowControls>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      <Drawer
        onOpenChange={setInspectOpen}
        open={inspectOpen}
        position="right"
      >
        <DrawerPopup showCloseButton variant="inset">
          {inspectItem && (
            <>
              <DrawerHeader>
                <div className="flex items-center gap-2 pe-8">
                  <DrawerTitle>
                    {inspectItem.name}
                  </DrawerTitle>
                  <Badge
                    variant={
                      inspectItem.status === 'ACTIVE' ? 'success' : 'secondary'
                    }
                  >
                    {inspectItem.status === 'ACTIVE' ? '已启用' : '已暂停'}
                  </Badge>
                </div>
                <DrawerDescription className="tabular-nums">
                  最近更新：{inspectItem.updatedAt}
                </DrawerDescription>
              </DrawerHeader>

              <DrawerPanel>
                <SegmentedList>
                  <SegmentedListItem
                    title="曲目数量"
                    trailing={inspectItem.tracks.toLocaleString('zh-CN')}
                  />
                  <SegmentedListItem
                    description={
                      <span className="break-all font-mono text-xs">
                        {inspectItem.path}
                      </span>
                    }
                    title="存储路径"
                  />
                  <SegmentedListItem
                    description={
                      <span className="break-all font-mono text-xs">
                        {inspectItem.id}
                      </span>
                    }
                    title="示例标识"
                  />
                </SegmentedList>
              </DrawerPanel>

              <DrawerFooter>
                <DrawerClose render={<Button type="button" variant="ghost" />}>
                  关闭
                </DrawerClose>
              </DrawerFooter>
            </>
          )}
        </DrawerPopup>
      </Drawer>

      <AlertDialog
        onOpenChange={setDeleteOpen}
        open={deleteOpen}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>移除示例曲库？</AlertDialogTitle>
            <AlertDialogDescription>
              将从当前演示表格中移除「{deleteTarget?.name}」，点击“重置示例”可随时恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" />}>
              取消
            </AlertDialogClose>
            <Button onClick={confirmDelete} type="button" variant="destructive">
              确认移除
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </PageSection>
  )
}
