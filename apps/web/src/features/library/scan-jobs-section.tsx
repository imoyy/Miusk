import { useEffect, useMemo, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import {
  formatLibraryError,
  formatScanStatus,
  formatScanType,
} from '@miusk/shared'
import type {
  LibraryResponse,
  ScanJobDetailResponse,
  ScanJobResponse,
  ScanStatus,
} from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import RefreshCwIcon from '~icons/material-symbols/refresh-rounded'
import SyncIcon from '~icons/material-symbols/sync-rounded'
import WarningIcon from '~icons/material-symbols/warning-outline-rounded'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { SegmentedList, SegmentedListItem } from '@/components/ui/segmented-list'
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowAction,
} from '@/components/ui/table'
import {
  formatClientError,
  formatDateTime,
  formatElapsedDuration,
  formatShortDateTime,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import { getScanJobDetailFn } from '@/server/library.functions'

type StatusFilter = 'ALL' | 'COMPLETED' | 'FAILED' | 'CANCELLED'

interface ScanJobsSectionProps {
  jobs: ScanJobResponse[]
  libraries: LibraryResponse[]
  initialJobId?: string
  onClearJobId?: () => void
}

function getStatusDotClass(status: ScanStatus): string {
  switch (status) {
    case 'COMPLETED':
      return 'bg-success'
    case 'FAILED':
      return 'bg-destructive'
    case 'RUNNING':
    case 'QUEUED':
      return 'bg-primary animate-pulse'
    case 'CANCELLED':
      return 'bg-muted-foreground/50'
  }
}

function getStatusBadgeVariant(
  status: ScanStatus,
): 'success' | 'error' | 'selected' | 'secondary' {
  switch (status) {
    case 'COMPLETED':
      return 'success'
    case 'FAILED':
      return 'error'
    case 'RUNNING':
    case 'QUEUED':
      return 'selected'
    case 'CANCELLED':
      return 'secondary'
  }
}

export function ScanJobsSection({
  jobs,
  libraries,
  initialJobId,
  onClearJobId,
}: ScanJobsSectionProps) {
  const router = useRouter()
  const fetchJobDetail = useServerFn(getScanJobDetailFn)

  const [libraryFilter, setLibraryFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [refreshing, setRefreshing] = useState(false)

  const [selectedJob, setSelectedJob] = useState<ScanJobResponse | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [detail, setDetail] = useState<ScanJobDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const libraryNameById = useMemo(
    () => new Map(libraries.map((lib) => [lib.id, lib.name])),
    [libraries],
  )

  const librarySelectItems = useMemo(
    () => [
      { label: '全部曲库', value: 'ALL' },
      ...libraries.map((lib) => ({ label: lib.name, value: lib.id })),
    ],
    [libraries],
  )

  useEffect(() => {
    if (!initialJobId) return
    const target = jobs.find((item) => item.id === initialJobId)
    if (target) {
      setSelectedJob(target)
      setDrawerOpen(true)
    }
  }, [initialJobId, jobs])

  useEffect(() => {
    if (!drawerOpen || !selectedJob) return
    let cancelled = false
    setDetail(null)
    setDetailError(null)
    setDetailLoading(true)

    void fetchJobDetail({ data: { jobId: selectedJob.id } })
      .then((result) => {
        if (cancelled) return
        if (!result.ok) {
          setDetailError(formatLibraryError(result.error))
          return
        }
        setDetail(result.data)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setDetailError(formatClientError(error, '加载扫描详情失败'))
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [drawerOpen, selectedJob, fetchJobDetail])

  const openDrawer = (job: ScanJobResponse) => {
    setSelectedJob(job)
    setDrawerOpen(true)
  }

  const hasFilters = libraryFilter !== 'ALL' || statusFilter !== 'ALL'

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (libraryFilter !== 'ALL' && job.libraryId !== libraryFilter) return false
      if (statusFilter !== 'ALL' && job.status !== statusFilter) return false
      return true
    })
  }, [jobs, libraryFilter, statusFilter])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await router.invalidate()
    } finally {
      setRefreshing(false)
    }
  }

  const clearFilters = () => {
    setLibraryFilter('ALL')
    setStatusFilter('ALL')
  }

  const activeJob = detail?.job ?? selectedJob

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Select
            items={librarySelectItems}
            onValueChange={(value) => {
              if (typeof value === 'string') setLibraryFilter(value)
            }}
            value={libraryFilter}
          >
            <SelectTrigger
              aria-label="按曲库筛选"
              className="w-full sm:w-44"
              size="sm"
            >
              <SelectValue placeholder="全部曲库" />
            </SelectTrigger>
            <SelectPopup>
              {librarySelectItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>

          <ConnectedButtonGroup<StatusFilter>
            aria-label="按状态筛选"
            onValueChange={setStatusFilter}
            size="sm"
            value={statusFilter}
          >
            <ConnectedButtonGroupItem value="ALL">全部</ConnectedButtonGroupItem>
            <ConnectedButtonGroupItem value="COMPLETED">
              已完成
            </ConnectedButtonGroupItem>
            <ConnectedButtonGroupItem value="FAILED">失败</ConnectedButtonGroupItem>
            <ConnectedButtonGroupItem value="CANCELLED">
              已取消
            </ConnectedButtonGroupItem>
          </ConnectedButtonGroup>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3">
          <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
            {hasFilters
              ? `匹配 ${filteredJobs.length} / ${jobs.length}`
              : `${jobs.length} 条记录`}
          </span>
          <Button
            loading={refreshing}
            onClick={handleRefresh}
            size="sm"
            type="button"
            variant="secondary"
          >
            <RefreshCwIcon aria-hidden="true" />
            刷新
          </Button>
        </div>
      </div>

      {filteredJobs.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <Empty className="py-12 md:py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SyncIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="text-base">
                {hasFilters ? '没有匹配的扫描记录' : '暂无扫描记录'}
              </EmptyTitle>
              <EmptyDescription>
                {hasFilters
                  ? '请尝试调整曲库或状态筛选。'
                  : '在“曲库目录”发起扫描后，进度结果与异常文件将记录在这里。'}
              </EmptyDescription>
            </EmptyHeader>
            {hasFilters && (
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
            )}
          </Empty>
        </div>
      ) : (
        <Table variant="segmented">
          <TableHeader>
            <TableRow>
              <TableHead>曲库与方式</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="hidden sm:table-cell">变更</TableHead>
              <TableHead className="hidden lg:table-cell">耗时</TableHead>
              <TableHead className="text-end">开始时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredJobs.map((job) => {
              const isSelected = drawerOpen && selectedJob?.id === job.id
              const libName = job.libraryId
                ? (libraryNameById.get(job.libraryId) ?? '已删除曲库')
                : '全部曲库'

              return (
                <TableRow
                  data-state={isSelected ? 'selected' : undefined}
                  key={job.id}
                >
                  <TableCell>
                    <TableRowAction onClick={() => openDrawer(job)}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="max-w-36 truncate font-medium text-sm sm:max-w-52">
                          {libName}
                        </span>
                        <Badge
                          size="sm"
                          variant={isSelected ? 'default' : 'secondary'}
                        >
                          {formatScanType(job.scanType)}
                        </Badge>
                      </div>
                    </TableRowAction>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-1.5 rounded-full',
                          getStatusDotClass(job.status),
                          isSelected && 'ring-2 ring-popover/80',
                        )}
                      />
                      <span
                        className={cn(
                          isSelected
                            ? 'text-selected-foreground'
                            : job.status === 'FAILED'
                              ? 'text-destructive-foreground'
                              : job.status === 'CANCELLED'
                                ? 'text-muted-foreground'
                                : 'text-foreground',
                        )}
                      >
                        {formatScanStatus(job.status)}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell
                    className={cn(
                      'hidden text-xs tabular-nums sm:table-cell',
                      isSelected
                        ? 'text-selected-foreground/85'
                        : 'text-muted-foreground',
                    )}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <span>+{job.addedCount}</span>
                      <span>~{job.updatedCount}</span>
                      {job.errorCount > 0 && (
                        <span
                          className={
                            isSelected
                              ? 'font-medium text-selected-foreground'
                              : 'font-medium text-destructive-foreground'
                          }
                        >
                          异常 {job.errorCount}
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell
                    className={cn(
                      'hidden whitespace-nowrap text-xs tabular-nums lg:table-cell',
                      isSelected
                        ? 'text-selected-foreground/85'
                        : 'text-muted-foreground',
                    )}
                  >
                    {formatElapsedDuration(job.startedAt, job.finishedAt)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'whitespace-nowrap text-end text-xs tabular-nums',
                      isSelected
                        ? 'text-selected-foreground/85'
                        : 'text-muted-foreground',
                    )}
                  >
                    <span className="lg:hidden">
                      {job.startedAt ? formatShortDateTime(job.startedAt) : '—'}
                    </span>
                    <span className="max-lg:hidden">
                      {formatDateTime(job.startedAt)}
                    </span>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      {/* 扫描详情抽屉 */}
      <Drawer
        onOpenChange={(open) => {
          setDrawerOpen(open)
          if (!open && initialJobId) {
            onClearJobId?.()
          }
        }}
        open={drawerOpen}
        position="right"
      >
        <DrawerPopup showCloseButton variant="inset">
          {activeJob && (
            <>
              <DrawerHeader>
                <div className="flex flex-wrap items-center gap-2 pe-8">
                  <DrawerTitle>
                    {activeJob.libraryId
                      ? (libraryNameById.get(activeJob.libraryId) ?? '已删除曲库')
                      : '全部曲库'}
                  </DrawerTitle>
                  <Badge variant={getStatusBadgeVariant(activeJob.status)}>
                    {formatScanStatus(activeJob.status)}
                  </Badge>
                </div>
                <DrawerDescription className="tabular-nums">
                  {formatScanType(activeJob.scanType)} ·{' '}
                  {formatDateTime(activeJob.startedAt)}
                </DrawerDescription>
              </DrawerHeader>

              <DrawerPanel className="flex flex-col gap-5">
                <SegmentedList>
                  <SegmentedListItem
                    title="文件统计"
                    trailing={
                      <span className="tabular-nums">
                        {activeJob.scannedFiles} / {activeJob.totalFiles}
                      </span>
                    }
                  />
                  <SegmentedListItem
                    title="新增 / 更新"
                    trailing={
                      <span className="tabular-nums">
                        +{activeJob.addedCount} / ~{activeJob.updatedCount}
                      </span>
                    }
                  />
                  <SegmentedListItem
                    title="未变化 / 缺失"
                    trailing={
                      <span className="tabular-nums">
                        {activeJob.unchangedCount} / {activeJob.missingCount}
                      </span>
                    }
                  />
                  <SegmentedListItem
                    title="异常文件"
                    trailing={
                      <span
                        className={cn(
                          'tabular-nums',
                          activeJob.errorCount > 0 &&
                            'font-medium text-destructive-foreground',
                        )}
                      >
                        {activeJob.errorCount}
                      </span>
                    }
                  />
                  <SegmentedListItem
                    title="耗时"
                    trailing={
                      <span className="tabular-nums">
                        {formatElapsedDuration(
                          activeJob.startedAt,
                          activeJob.finishedAt,
                        )}
                      </span>
                    }
                  />
                  <SegmentedListItem
                    title="开始时间"
                    trailing={
                      <span className="text-xs tabular-nums">
                        {formatDateTime(activeJob.startedAt)}
                      </span>
                    }
                  />
                  <SegmentedListItem
                    title="结束时间"
                    trailing={
                      <span className="text-xs tabular-nums">
                        {formatDateTime(activeJob.finishedAt)}
                      </span>
                    }
                  />
                  {activeJob.errorMessage && (
                    <SegmentedListItem
                      description={
                        <span className="break-all text-destructive-foreground text-xs">
                          {activeJob.errorMessage}
                        </span>
                      }
                      title="错误信息"
                    />
                  )}
                </SegmentedList>

                <div className="flex flex-col gap-2">
                  <h3 className="font-medium text-muted-foreground text-xs">
                    异常文件明细
                  </h3>

                  {detailLoading && (
                    <div className="flex flex-col gap-1.5">
                      <Skeleton className="h-14 w-full rounded-[16px]" />
                      <Skeleton className="h-14 w-full rounded-[16px]" />
                    </div>
                  )}

                  {!detailLoading && detailError && (
                    <Alert variant="error">
                      <AlertCircleIcon aria-hidden="true" />
                      <AlertDescription>{detailError}</AlertDescription>
                    </Alert>
                  )}

                  {!detailLoading && !detailError && detail && (
                    detail.issues.length === 0 ? (
                      <p className="rounded-[16px] bg-background px-4 py-3 text-muted-foreground text-xs">
                        本次扫描未发现异常文件。
                      </p>
                    ) : (
                      <SegmentedList>
                        {detail.issues.map((issue) => (
                          <SegmentedListItem
                            description={
                              <span className="flex flex-col gap-1">
                                <span className="text-foreground text-xs">
                                  {issue.message}
                                </span>
                                <span className="font-mono text-muted-foreground text-[11px]">
                                  {issue.code}
                                </span>
                              </span>
                            }
                            icon={
                              issue.severity === 'ERROR' ? (
                                <AlertCircleIcon className="text-destructive-foreground" />
                              ) : (
                                <WarningIcon className="text-warning-foreground" />
                              )
                            }
                            key={issue.id}
                            title={
                              <span className="break-all font-mono font-normal text-xs">
                                {issue.relativePath}
                              </span>
                            }
                            trailing={
                              <Badge
                                size="sm"
                                variant={
                                  issue.severity === 'ERROR'
                                    ? 'error'
                                    : 'warning'
                                }
                              >
                                {issue.severity === 'ERROR' ? '错误' : '警告'}
                              </Badge>
                            }
                          />
                        ))}
                      </SegmentedList>
                    )
                  )}
                </div>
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
    </div>
  )
}
