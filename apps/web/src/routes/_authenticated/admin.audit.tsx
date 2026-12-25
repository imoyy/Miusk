import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { formatAuditEventType, hasPermission, hasRole } from '@miusk/shared'
import type { AuditLogResponse } from '@miusk/shared'
import RefreshCwIcon from '~icons/material-symbols/refresh-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import XIcon from '~icons/material-symbols/close-rounded'
import { AuditLogIcon } from '@/components/icons'
import { CopyButton } from '@/components/layout/copy-button'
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
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { SegmentedList, SegmentedListItem } from '@/components/ui/segmented-list'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowAction,
} from '@/components/ui/table'
import { formatDateTime, formatShortDateTime } from '@/lib/format'
import { unwrapResult } from '@/lib/loader-result'
import { cn } from '@/lib/utils'
import { listAuditLogsFn } from '@/server/auth.functions'

type ResultFilter = 'ALL' | 'SUCCESS' | 'FAILED'

export const Route = createFileRoute('/_authenticated/admin/audit')({
  validateSearch: (search: Record<string, unknown>): { logId?: string } => ({
    logId: typeof search.logId === 'string' && search.logId ? search.logId : undefined,
  }),
  beforeLoad: ({ context }) => {
    const allowed =
      hasRole(context.user, 'ADMIN') &&
      hasPermission(context.user, 'USERS_MANAGE')
    if (!allowed) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async () => {
    return { logs: unwrapResult(await listAuditLogsFn(), '/admin/audit') }
  },
  component: AdminAuditPage,
})

function TruncatedText({ children }: { children: string | null | undefined }) {
  if (!children) return <span>—</span>
  return (
    <span
      className="block max-w-24 truncate leading-normal lg:max-w-32 xl:max-w-40"
      title={children}
    >
      {children}
    </span>
  )
}

function AdminAuditPage() {
  const { logs } = Route.useLoaderData()
  const { logId } = Route.useSearch()
  const router = useRouter()

  const [searchQuery, setSearchQuery] = useState('')
  const [resultFilter, setResultFilter] = useState<ResultFilter>('ALL')
  const [selectedLog, setSelectedLog] = useState<AuditLogResponse | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (!logId) return
    const target = logs.find((item) => item.id === logId)
    if (target) {
      setSelectedLog(target)
      setDrawerOpen(true)
    }
  }, [logId, logs])

  const openDrawer = (log: AuditLogResponse) => {
    setSelectedLog(log)
    setDrawerOpen(true)
  }

  const hasFilters = searchQuery.trim().length > 0 || resultFilter !== 'ALL'

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return logs.filter((log) => {
      if (resultFilter === 'SUCCESS' && !log.success) return false
      if (resultFilter === 'FAILED' && log.success) return false
      if (!query) return true
      const eventLabel =
        `${formatAuditEventType(log.eventType)}${log.success ? '成功' : '失败'}`.toLowerCase()
      return (
        eventLabel.includes(query) ||
        log.eventType.toLowerCase().includes(query) ||
        (log.actorUsername?.toLowerCase().includes(query) ?? false) ||
        (log.targetUsername?.toLowerCase().includes(query) ?? false) ||
        (log.ipAddress?.toLowerCase().includes(query) ?? false) ||
        (log.detail?.toLowerCase().includes(query) ?? false)
      )
    })
  }, [logs, searchQuery, resultFilter])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await router.invalidate()
    } finally {
      setRefreshing(false)
    }
  }

  const clearFilters = () => {
    setSearchQuery('')
    setResultFilter('ALL')
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <InputGroup className="w-full sm:max-w-xs" variant="pill">
              <InputGroupInput
                aria-label="搜索审计日志"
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

            <ConnectedButtonGroup<ResultFilter>
              aria-label="按结果筛选"
              onValueChange={(value) => setResultFilter(value)}
              size="sm"
              value={resultFilter}
            >
              <ConnectedButtonGroupItem value="ALL">全部</ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="SUCCESS">成功</ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="FAILED">失败</ConnectedButtonGroupItem>
            </ConnectedButtonGroup>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3">
            <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
              {hasFilters
                ? `匹配 ${filteredLogs.length} / ${logs.length}`
                : `${logs.length} 条记录`}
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

        {filteredLogs.length === 0 ? (
          <div className="rounded-[20px] bg-card">
            <Empty className="py-12 md:py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <AuditLogIcon />
                </EmptyMedia>
                <EmptyTitle className="text-base">
                  {hasFilters ? '没有匹配的审计记录' : '暂无审计日志'}
                </EmptyTitle>
                <EmptyDescription>
                  {hasFilters
                    ? '请尝试调整搜索关键词或结果筛选。'
                    : '系统的认证、会话与管理操作记录将显示在这里。'}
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
                <TableHead>事件</TableHead>
                <TableHead>结果</TableHead>
                <TableHead className="hidden sm:table-cell">操作者</TableHead>
                <TableHead className="hidden lg:table-cell">目标</TableHead>
                <TableHead className="hidden xl:table-cell">IP</TableHead>
                <TableHead className="text-end">时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLogs.map((log) => {
                const isSelected = drawerOpen && selectedLog?.id === log.id
                return (
                  <TableRow
                    data-state={isSelected ? 'selected' : undefined}
                    key={log.id}
                  >
                    <TableCell className="font-medium text-sm">
                      <TableRowAction onClick={() => openDrawer(log)}>
                        {formatAuditEventType(log.eventType)}
                      </TableRowAction>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'size-1.5 rounded-full',
                            log.success ? 'bg-success' : 'bg-destructive',
                            isSelected && 'ring-2 ring-popover/80',
                          )}
                        />
                        <span
                          className={cn(
                            isSelected
                              ? 'text-selected-foreground'
                              : log.success
                                ? 'text-foreground'
                                : 'text-destructive-foreground',
                          )}
                        >
                          {log.success ? '成功' : '失败'}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-sm sm:table-cell">
                      <TruncatedText>{log.actorUsername}</TruncatedText>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'hidden text-sm lg:table-cell',
                        isSelected
                          ? 'text-selected-foreground/80'
                          : 'text-muted-foreground',
                      )}
                    >
                      <TruncatedText>{log.targetUsername}</TruncatedText>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'hidden font-mono text-xs xl:table-cell',
                        isSelected
                          ? 'text-selected-foreground/80'
                          : 'text-muted-foreground',
                      )}
                    >
                      <TruncatedText>{log.ipAddress}</TruncatedText>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'whitespace-nowrap text-end text-xs tabular-nums',
                        isSelected
                          ? 'text-selected-foreground/80'
                          : 'text-muted-foreground',
                      )}
                    >
                      <span className="lg:hidden">
                        {formatShortDateTime(log.createdAt)}
                      </span>
                      <span className="max-lg:hidden">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* 详情抽屉 */}
      <Drawer
        onOpenChange={(open) => {
          setDrawerOpen(open)
          if (!open && logId) {
            void router.navigate({ to: '/admin/audit', search: {}, replace: true })
          }
        }}
        open={drawerOpen}
        position="right"
      >
        <DrawerPopup showCloseButton variant="inset">
          {selectedLog && (
            <>
              <DrawerHeader>
                <div className="flex items-center gap-2 pe-8">
                  <DrawerTitle>
                    {formatAuditEventType(selectedLog.eventType)}
                  </DrawerTitle>
                  <Badge variant={selectedLog.success ? 'success' : 'error'}>
                    {selectedLog.success ? '成功' : '失败'}
                  </Badge>
                </div>
                <DrawerDescription className="tabular-nums">
                  {formatDateTime(selectedLog.createdAt)}
                </DrawerDescription>
              </DrawerHeader>

              <DrawerPanel>
                <SegmentedList>
                  <SegmentedListItem
                    title="操作者"
                    trailing={selectedLog.actorUsername ?? '—'}
                  />
                  <SegmentedListItem
                    title="目标账户"
                    trailing={selectedLog.targetUsername ?? '—'}
                  />
                  <SegmentedListItem
                    title="IP 地址"
                    trailing={
                      <>
                        <span className="font-mono text-xs">
                          {selectedLog.ipAddress ?? '—'}
                        </span>
                        {selectedLog.ipAddress && (
                          <CopyButton
                            label="复制"
                            toastMessage="IP 地址已复制"
                            value={selectedLog.ipAddress}
                            variant="ghost"
                          />
                        )}
                      </>
                    }
                  />
                  <SegmentedListItem
                    description={
                      <span className="break-all font-mono text-xs">
                        {selectedLog.eventType}
                      </span>
                    }
                    title="事件标识"
                  />
                  {selectedLog.detail && (
                    <SegmentedListItem
                      description={
                        <span className="break-all font-mono text-xs">
                          {selectedLog.detail}
                        </span>
                      }
                      title="详细信息"
                    />
                  )}
                  {selectedLog.userAgent && (
                    <SegmentedListItem
                      description={
                        <span className="break-all font-mono text-xs">
                          {selectedLog.userAgent}
                        </span>
                      }
                      title="客户端信息"
                    />
                  )}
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
    </div>
  )
}
