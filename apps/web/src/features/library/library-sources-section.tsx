import { useMemo, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError, formatScanPhase } from '@miusk/shared'
import type {
  LibraryResponse,
  ScanProgressEvent,
  ScanType,
} from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import EllipsisIcon from '~icons/material-symbols/more-horiz'
import FolderOpenIcon from '~icons/material-symbols/folder-open-outline-rounded'
import PencilIcon from '~icons/material-symbols/edit-outline-rounded'
import PlayArrowIcon from '~icons/material-symbols/play-arrow-rounded'
import PlusIcon from '~icons/material-symbols/add-rounded'
import PowerIcon from '~icons/material-symbols/power-settings-new-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import StopIcon from '~icons/material-symbols/stop-rounded'
import SyncIcon from '~icons/material-symbols/sync-rounded'
import Trash2Icon from '~icons/material-symbols/delete-outline-rounded'
import XIcon from '~icons/material-symbols/close-rounded'
import type { FormEvent } from 'react'
import { MusicLibraryIcon } from '@/components/icons'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu'
import { Switch } from '@/components/ui/switch'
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
import { formatClientError, formatDateTime, formatShortDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  createLibraryFn,
  deleteLibraryFn,
  triggerScanFn,
  updateLibraryFn,
} from '@/server/library.functions'

type StatusFilter = 'ALL' | 'ENABLED' | 'DISABLED'

interface LibrarySourcesSectionProps {
  libraries: LibraryResponse[]
  activeScanByLibrary: Map<string, ScanProgressEvent>
  canScan: boolean
  canAdmin: boolean
  cancellingIds: ReadonlySet<string>
  onStopScan: (libraryId: string) => void
}

export function LibrarySourcesSection({
  libraries,
  activeScanByLibrary,
  canScan,
  canAdmin,
  cancellingIds,
  onStopScan,
}: LibrarySourcesSectionProps) {
  const router = useRouter()
  const doCreateLibrary = useServerFn(createLibraryFn)
  const doUpdateLibrary = useServerFn(updateLibraryFn)
  const doDeleteLibrary = useServerFn(deleteLibraryFn)
  const doTriggerScan = useServerFn(triggerScanFn)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [startingIds, setStartingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const [togglingIds, setTogglingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )

  const [formOpen, setFormOpen] = useState(false)
  const [editingLibrary, setEditingLibrary] = useState<LibraryResponse | null>(
    null,
  )
  const [formName, setFormName] = useState('')
  const [formRootUri, setFormRootUri] = useState('')
  const [formReadonly, setFormReadonly] = useState(false)
  const [formEnabled, setFormEnabled] = useState(true)
  const [formPending, setFormPending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [targetScanLibrary, setTargetScanLibrary] =
    useState<LibraryResponse | null>(null)
  const [targetScanOpen, setTargetScanOpen] = useState(false)
  const [targetSubPath, setTargetSubPath] = useState('')
  const [targetScanPending, setTargetScanPending] = useState(false)
  const [targetScanError, setTargetScanError] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<LibraryResponse | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const hasFilters = searchQuery.trim().length > 0 || statusFilter !== 'ALL'

  const filteredLibraries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return libraries.filter((lib) => {
      if (statusFilter === 'ENABLED' && !lib.isEnabled) return false
      if (statusFilter === 'DISABLED' && lib.isEnabled) return false
      if (!query) return true
      return (
        lib.name.toLowerCase().includes(query) ||
        lib.rootUri.toLowerCase().includes(query)
      )
    })
  }, [libraries, searchQuery, statusFilter])

  const clearFilters = () => {
    setSearchQuery('')
    setStatusFilter('ALL')
  }

  const openCreateDialog = () => {
    setEditingLibrary(null)
    setFormName('')
    setFormRootUri('')
    setFormReadonly(false)
    setFormEnabled(true)
    setFormError(null)
    setFormOpen(true)
  }

  const openEditDialog = (library: LibraryResponse) => {
    setEditingLibrary(library)
    setFormName(library.name)
    setFormRootUri(library.rootUri)
    setFormReadonly(library.isReadonly)
    setFormEnabled(library.isEnabled)
    setFormError(null)
    setFormOpen(true)
  }

  const openTargetScanDialog = (library: LibraryResponse) => {
    setTargetScanLibrary(library)
    setTargetSubPath('')
    setTargetScanError(null)
    setTargetScanOpen(true)
  }

  const openDeleteDialog = (library: LibraryResponse) => {
    setDeleteTarget(library)
    setDeleteError(null)
    setDeleteOpen(true)
  }

  const isEditDirty =
    editingLibrary !== null &&
    (formName.trim() !== editingLibrary.name ||
      formRootUri.trim() !== editingLibrary.rootUri ||
      formReadonly !== editingLibrary.isReadonly ||
      formEnabled !== editingLibrary.isEnabled)

  const handleSaveLibrary = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (editingLibrary && !isEditDirty) return
    setFormError(null)
    setFormPending(true)
    try {
      const result = editingLibrary
        ? await doUpdateLibrary({
            data: {
              id: editingLibrary.id,
              name: formName.trim(),
              rootUri: formRootUri.trim(),
              isReadonly: formReadonly,
              isEnabled: formEnabled,
            },
          })
        : await doCreateLibrary({
            data: {
              name: formName.trim(),
              rootUri: formRootUri.trim(),
              isReadonly: formReadonly,
              isEnabled: formEnabled,
            },
          })
      if (!result.ok) {
        setFormError(formatLibraryError(result.error))
        return
      }
      setFormOpen(false)
      toastManager.add({
        title: editingLibrary ? '曲库已更新' : '曲库已添加',
        description: `已保存「${result.data.name}」。`,
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setFormError(
        formatClientError(
          error,
          editingLibrary ? '更新曲库失败' : '添加曲库失败',
        ),
      )
    } finally {
      setFormPending(false)
    }
  }

  const handleStartScan = async (
    library: LibraryResponse,
    scanType: Exclude<ScanType, 'TARGET_PATH'>,
  ) => {
    setStartingIds((prev) => new Set(prev).add(library.id))
    try {
      const result = await doTriggerScan({
        data: { libraryId: library.id, scanType },
      })
      if (!result.ok) {
        toastManager.add({
          title: '启动扫描失败',
          description: formatLibraryError(result.error),
          type: 'error',
        })
        return
      }
      toastManager.add({
        title: scanType === 'FULL' ? '已启动全量扫描' : '已启动增量扫描',
        description: `正在扫描「${library.name}」。`,
        type: 'info',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '启动扫描失败',
        description: formatClientError(error, '启动扫描失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setStartingIds((prev) => {
        const next = new Set(prev)
        next.delete(library.id)
        return next
      })
    }
  }

  const handleTargetScanSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!targetScanLibrary) return
    setTargetScanError(null)
    setTargetScanPending(true)
    try {
      const result = await doTriggerScan({
        data: {
          libraryId: targetScanLibrary.id,
          scanType: 'TARGET_PATH',
          targetSubPath: targetSubPath.trim(),
        },
      })
      if (!result.ok) {
        setTargetScanError(formatLibraryError(result.error))
        return
      }
      setTargetScanOpen(false)
      toastManager.add({
        title: '已启动指定路径扫描',
        description: `正在扫描「${targetScanLibrary.name}」下的 ${targetSubPath.trim()}。`,
        type: 'info',
      })
      await router.invalidate()
    } catch (error) {
      setTargetScanError(
        formatClientError(error, '启动扫描失败，请检查路径格式'),
      )
    } finally {
      setTargetScanPending(false)
    }
  }

  const handleToggleEnabled = async (library: LibraryResponse) => {
    setTogglingIds((prev) => new Set(prev).add(library.id))
    try {
      const nextEnabled = !library.isEnabled
      const result = await doUpdateLibrary({
        data: { id: library.id, isEnabled: nextEnabled },
      })
      if (!result.ok) {
        toastManager.add({
          title: '操作失败',
          description: formatLibraryError(result.error),
          type: 'error',
        })
        return
      }
      toastManager.add({
        title: nextEnabled ? '已启用曲库' : '已停用曲库',
        description: `「${library.name}」状态已更新。`,
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '操作失败',
        description: formatClientError(error, '更新曲库状态失败'),
        type: 'error',
      })
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev)
        next.delete(library.id)
        return next
      })
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    setDeletePending(true)
    try {
      const result = await doDeleteLibrary({ data: { id: deleteTarget.id } })
      if (!result.ok) {
        setDeleteError(formatLibraryError(result.error))
        return
      }
      const deletedName = deleteTarget.name
      setDeleteOpen(false)
      toastManager.add({
        title: '曲库已删除',
        description: `已移除「${deletedName}」及其索引数据。`,
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setDeleteError(formatClientError(error, '删除曲库失败'))
    } finally {
      setDeletePending(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:max-w-xs" variant="pill">
            <InputGroupInput
              aria-label="搜索曲库"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="搜索"
              size="sm"
              type="search"
              value={searchQuery}
            />
            <InputGroupAddon align="inline-start">
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
            {searchQuery && (
              <InputGroupAddon align="inline-end">
                <Button
                  aria-label="清除搜索"
                  onClick={() => setSearchQuery('')}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </InputGroupAddon>
            )}
          </InputGroup>

          <ConnectedButtonGroup<StatusFilter>
            aria-label="按状态筛选"
            onValueChange={setStatusFilter}
            size="sm"
            value={statusFilter}
          >
            <ConnectedButtonGroupItem value="ALL">全部</ConnectedButtonGroupItem>
            <ConnectedButtonGroupItem value="ENABLED">
              已启用
            </ConnectedButtonGroupItem>
            <ConnectedButtonGroupItem value="DISABLED">
              已停用
            </ConnectedButtonGroupItem>
          </ConnectedButtonGroup>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3">
          <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
            {hasFilters
              ? `匹配 ${filteredLibraries.length} / ${libraries.length}`
              : `${libraries.length} 个曲库`}
          </span>
          {canAdmin && (
            <Button onClick={openCreateDialog} size="sm" type="button">
              <PlusIcon aria-hidden="true" />
              添加曲库
            </Button>
          )}
        </div>
      </div>

      {filteredLibraries.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <Empty className="py-12 md:py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MusicLibraryIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">
                {hasFilters ? '没有匹配的曲库' : '尚未添加曲库'}
              </EmptyTitle>
              <EmptyDescription>
                {hasFilters
                  ? '请尝试调整搜索关键词或筛选条件。'
                  : canAdmin
                    ? '添加服务器上的音乐目录后即可开始扫描索引。'
                    : '暂无可管理的音乐库目录。'}
              </EmptyDescription>
            </EmptyHeader>
            {hasFilters ? (
              <EmptyContent>
                <Button
                  onClick={clearFilters}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  清除筛选
                </Button>
              </EmptyContent>
            ) : (
              canAdmin && (
                <EmptyContent>
                  <Button onClick={openCreateDialog} size="sm" type="button">
                    <PlusIcon aria-hidden="true" />
                    添加曲库
                  </Button>
                </EmptyContent>
              )
            )}
          </Empty>
        </div>
      ) : (
        <Table variant="segmented">
          <TableHeader>
            <TableRow>
              <TableHead>曲库</TableHead>
              <TableHead className="tabular-nums">曲目</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="hidden lg:table-cell">最近扫描</TableHead>
              <TableHead className="text-end">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredLibraries.map((lib) => {
              const activeScan = activeScanByLibrary.get(lib.id)
              const isScanning = Boolean(activeScan) || lib.isScanning
              const isStarting = startingIds.has(lib.id)
              const isCancelling = cancellingIds.has(lib.id)
              const isToggling = togglingIds.has(lib.id)
              const scanPercent =
                activeScan && activeScan.totalFiles > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (activeScan.scannedFiles / activeScan.totalFiles) * 100,
                      ),
                    )
                  : null
              const primaryAction = canAdmin
                ? () => openEditDialog(lib)
                : canScan
                  ? () => openTargetScanDialog(lib)
                  : undefined

              const nameBlock = (
                <div className="flex min-w-0 max-w-44 flex-col gap-0.5 leading-tight sm:max-w-72 lg:max-w-96">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-medium text-sm" title={lib.name}>
                      {lib.name}
                    </span>
                    {lib.isReadonly && (
                      <Badge size="sm" variant="secondary">
                        只读
                      </Badge>
                    )}
                  </div>
                  <span
                    className="truncate font-mono text-muted-foreground text-xs"
                    title={lib.rootUri}
                  >
                    {lib.rootUri}
                  </span>
                </div>
              )

              return (
                <TableRow key={lib.id}>
                  <TableCell>
                    {primaryAction ? (
                      <TableRowAction onClick={primaryAction}>
                        {nameBlock}
                      </TableRowAction>
                    ) : (
                      nameBlock
                    )}
                  </TableCell>
                  <TableCell className="text-sm tabular-nums">
                    {lib.trackCount.toLocaleString('zh-CN')}
                  </TableCell>
                  <TableCell>
                    {isScanning ? (
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span
                          aria-hidden="true"
                          className="size-1.5 animate-pulse rounded-full bg-primary"
                        />
                        <span className="font-medium text-primary">
                          {activeScan
                            ? formatScanPhase(activeScan.phase)
                            : '扫描中'}
                          {scanPercent !== null ? ` ${scanPercent}%` : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'size-1.5 rounded-full',
                            lib.isEnabled
                              ? 'bg-success'
                              : 'bg-muted-foreground/45',
                          )}
                        />
                        <span
                          className={
                            lib.isEnabled
                              ? 'text-foreground'
                              : 'text-muted-foreground'
                          }
                        >
                          {lib.isEnabled ? '已启用' : '已停用'}
                        </span>
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground text-xs tabular-nums lg:table-cell">
                    <span className="xl:hidden">
                      {lib.lastScannedAt
                        ? formatShortDateTime(lib.lastScannedAt)
                        : '从未扫描'}
                    </span>
                    <span className="max-xl:hidden">
                      {formatDateTime(lib.lastScannedAt, '从未扫描')}
                    </span>
                  </TableCell>
                  <TableCell className="text-end">
                    <TableRowControls>
                      {canScan &&
                        (isScanning ? (
                          <Button
                            loading={isCancelling}
                            onClick={() => onStopScan(lib.id)}
                            size="xs"
                            type="button"
                            variant="destructive-outline"
                          >
                            <StopIcon aria-hidden="true" />
                            停止
                          </Button>
                        ) : (
                          <Button
                            loading={isStarting}
                            onClick={() => handleStartScan(lib, 'INCREMENTAL')}
                            size="xs"
                            type="button"
                            variant="secondary"
                          >
                            <PlayArrowIcon aria-hidden="true" />
                            扫描
                          </Button>
                        ))}

                      <Menu>
                        <MenuTrigger
                          render={
                            <Button
                              aria-label={`操作 ${lib.name}`}
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                            />
                          }
                        >
                          <EllipsisIcon aria-hidden="true" />
                        </MenuTrigger>
                        <MenuPopup align="end">
                          {canScan && (
                            <>
                              <MenuItem
                                disabled={isScanning || isStarting}
                                onClick={() =>
                                  handleStartScan(lib, 'INCREMENTAL')
                                }
                              >
                                <PlayArrowIcon aria-hidden="true" />
                                增量扫描
                              </MenuItem>
                              <MenuItem
                                disabled={isScanning || isStarting}
                                onClick={() => handleStartScan(lib, 'FULL')}
                              >
                                <SyncIcon aria-hidden="true" />
                                全量重扫
                              </MenuItem>
                              <MenuItem
                                disabled={isScanning || isStarting}
                                onClick={() => openTargetScanDialog(lib)}
                              >
                                <FolderOpenIcon aria-hidden="true" />
                                扫描指定子目录…
                              </MenuItem>
                              {isScanning && (
                                <MenuItem
                                  disabled={isCancelling}
                                  onClick={() => onStopScan(lib.id)}
                                  variant="destructive"
                                >
                                  <StopIcon aria-hidden="true" />
                                  停止扫描
                                </MenuItem>
                              )}
                            </>
                          )}
                          {canScan && canAdmin && <MenuSeparator />}
                          {canAdmin && (
                            <>
                              <MenuItem onClick={() => openEditDialog(lib)}>
                                <PencilIcon aria-hidden="true" />
                                编辑曲库
                              </MenuItem>
                              <MenuItem
                                disabled={isToggling}
                                onClick={() => handleToggleEnabled(lib)}
                              >
                                <PowerIcon aria-hidden="true" />
                                {lib.isEnabled ? '停用曲库' : '启用曲库'}
                              </MenuItem>
                              <MenuSeparator />
                              <MenuItem
                                disabled={isScanning}
                                onClick={() => openDeleteDialog(lib)}
                                variant="destructive"
                              >
                                <Trash2Icon aria-hidden="true" />
                                删除曲库
                              </MenuItem>
                            </>
                          )}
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

      {/* 添加 / 编辑曲库弹窗 */}
      <Dialog onOpenChange={setFormOpen} open={formOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>
              {editingLibrary ? `编辑曲库：${editingLibrary.name}` : '添加曲库'}
            </DialogTitle>
            <DialogDescription>
              填写服务器可访问的本地音乐目录绝对路径。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleSaveLibrary}>
            <DialogPanel className="flex flex-col gap-4">
              {formError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="library-name">曲库名称</FieldLabel>
                <Input
                  id="library-name"
                  maxLength={128}
                  name="name"
                  onChange={(event) => setFormName(event.target.value)}
                  placeholder="例如：无损收藏"
                  required
                  type="text"
                  value={formName}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="library-root">目录路径</FieldLabel>
                <Input
                  className="[&_input]:font-mono"
                  id="library-root"
                  maxLength={1024}
                  name="rootUri"
                  onChange={(event) => setFormRootUri(event.target.value)}
                  placeholder="/music"
                  required
                  type="text"
                  value={formRootUri}
                />
                <FieldDescription>
                  仅扫描该目录及子目录下的音频文件与封面、歌词文件。
                </FieldDescription>
              </Field>

              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="library-readonly">只读模式</Label>
                  <span className="text-muted-foreground text-xs">
                    开启后后续不会向该目录的音频文件回写标签。
                  </span>
                </div>
                <Switch
                  checked={formReadonly}
                  id="library-readonly"
                  onCheckedChange={setFormReadonly}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="library-enabled">启用曲库</Label>
                  <span className="text-muted-foreground text-xs">
                    停用后仍保留配置，但不会在日常维护中默认处理。
                  </span>
                </div>
                <Switch
                  checked={formEnabled}
                  id="library-enabled"
                  onCheckedChange={setFormEnabled}
                />
              </div>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button
                disabled={editingLibrary !== null && !isEditDirty}
                loading={formPending}
                type="submit"
              >
                {editingLibrary ? '保存' : '添加'}
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>

      {/* 指定子目录扫描弹窗 */}
      <Dialog onOpenChange={setTargetScanOpen} open={targetScanOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>扫描指定子目录</DialogTitle>
            <DialogDescription>
              仅扫描「{targetScanLibrary?.name}」中的指定目录，适合新专辑入库。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleTargetScanSubmit}>
            <DialogPanel className="flex flex-col gap-4">
              {targetScanError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{targetScanError}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="scan-target-subpath">相对路径</FieldLabel>
                <Input
                  className="[&_input]:font-mono"
                  id="scan-target-subpath"
                  name="targetSubPath"
                  onChange={(event) => setTargetSubPath(event.target.value)}
                  placeholder="例如：Jazz/Blue Train"
                  required
                  type="text"
                  value={targetSubPath}
                />
                <FieldDescription>
                  相对于曲库根目录（{targetScanLibrary?.rootUri}）。
                </FieldDescription>
              </Field>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button loading={targetScanPending} type="submit">
                开始扫描
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>

      {/* 删除曲库确认 */}
      <AlertDialog onOpenChange={setDeleteOpen} open={deleteOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>
              删除曲库「{deleteTarget?.name}」？
            </AlertDialogTitle>
            <AlertDialogDescription>
              将移除曲库配置及其索引的曲目、专辑与艺人记录，磁盘上的音频文件不会被删除。此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <div className="px-6 pt-2">
              <Alert variant="error">
                <AlertCircleIcon aria-hidden="true" />
                <AlertDescription>{deleteError}</AlertDescription>
              </Alert>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" />}>
              取消
            </AlertDialogClose>
            <Button
              loading={deletePending}
              onClick={handleDelete}
              type="button"
              variant="destructive"
            >
              确认删除
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  )
}
