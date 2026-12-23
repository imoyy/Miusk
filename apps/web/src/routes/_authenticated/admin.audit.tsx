import { useMemo, useState } from 'react'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { formatAuditEventType, hasPermission, hasRole } from '@miusk/shared'
import type { AuditLogResponse } from '@miusk/shared'
import {
  ClipboardListIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react'
import { CopyButton } from '@/components/layout/copy-button'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CardFrame } from '@/components/ui/card'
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
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control'
import { Separator } from '@/components/ui/separator'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { listAuditLogsFn } from '@/server/auth.functions'

type ResultFilter = 'ALL' | 'SUCCESS' | 'FAILED'

export const Route = createFileRoute('/_authenticated/admin/audit')({
  beforeLoad: ({ context }) => {
    const allowed =
      hasRole(context.user, 'ADMIN') &&
      hasPermission(context.user, 'USERS_MANAGE')
    if (!allowed) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async () => {
    const result = await listAuditLogsFn()
    if (!result.ok) {
      if (result.status === 401) {
        throw redirect({
          to: '/login',
          search: { redirect: '/admin/audit' },
        })
      }
      if (result.status === 403) {
        throw redirect({ to: '/forbidden' })
      }
      throw new Error(result.error.message)
    }
    return { logs: result.data }
  },
  component: AdminAuditPage,
})

function AdminAuditPage() {
  const { logs } = Route.useLoaderData()
  const router = useRouter()

  const [searchQuery, setSearchQuery] = useState('')
  const [resultFilter, setResultFilter] = useState<ResultFilter>('ALL')
  const [selectedLog, setSelectedLog] = useState<AuditLogResponse | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const hasFilters = searchQuery.trim().length > 0 || resultFilter !== 'ALL'

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return logs.filter((log) => {
      if (resultFilter === 'SUCCESS' && !log.success) return false
      if (resultFilter === 'FAILED' && log.success) return false
      if (!query) return true
      const eventLabel = formatAuditEventType(log.eventType).toLowerCase()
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
      <PageHeader
        action={
          <Button
            loading={refreshing}
            onClick={handleRefresh}
            size="sm"
            type="button"
            variant="outline"
          >
            <RefreshCwIcon aria-hidden="true" />
            刷新
          </Button>
        }
        description={`记录最近 ${logs.length} 条认证、会话与账户操作`}
        title="审计日志"
      />

      <CardFrame>
        <div className="relative flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupInput
                aria-label="搜索审计日志"
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="搜索事件、操作者、目标或 IP…"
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

            <SegmentedControl size="sm">
              <SegmentedControlItem
                aria-pressed={resultFilter === 'ALL'}
                data-pressed={resultFilter === 'ALL' ? '' : undefined}
                onClick={() => setResultFilter('ALL')}
                type="button"
              >
                全部
              </SegmentedControlItem>
              <SegmentedControlItem
                aria-pressed={resultFilter === 'SUCCESS'}
                data-pressed={resultFilter === 'SUCCESS' ? '' : undefined}
                onClick={() => setResultFilter('SUCCESS')}
                type="button"
              >
                成功
              </SegmentedControlItem>
              <SegmentedControlItem
                aria-pressed={resultFilter === 'FAILED'}
                data-pressed={resultFilter === 'FAILED' ? '' : undefined}
                onClick={() => setResultFilter('FAILED')}
                type="button"
              >
                失败
              </SegmentedControlItem>
            </SegmentedControl>
          </div>

          <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
            {hasFilters
              ? `匹配 ${filteredLogs.length} / ${logs.length}`
              : `${logs.length} 条记录`}
          </span>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="border-t bg-card">
            <Empty className="py-12 md:py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ClipboardListIcon aria-hidden="true" />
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
                    variant="outline"
                  >
                    清除筛选
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          </div>
        ) : (
          <Table variant="card">
            <TableHeader>
              <TableRow>
                <TableHead>时间</TableHead>
                <TableHead>事件</TableHead>
                <TableHead>结果</TableHead>
                <TableHead>操作者</TableHead>
                <TableHead>目标</TableHead>
                <TableHead>IP</TableHead>
                <TableHead className="text-end">详情</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                    {formatDateTime(log.createdAt)}
                  </TableCell>
                  <TableCell className="font-medium text-sm">
                    {formatAuditEventType(log.eventType)}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-1.5 rounded-full',
                          log.success ? 'bg-success' : 'bg-destructive',
                        )}
                      />
                      <span
                        className={
                          log.success
                            ? 'text-foreground'
                            : 'text-destructive-foreground'
                        }
                      >
                        {log.success ? '成功' : '失败'}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">
                    {log.actorUsername ?? '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {log.targetUsername ?? '—'}
                  </TableCell>
                  <TableCell className="font-mono text-muted-foreground text-xs">
                    {log.ipAddress ?? '—'}
                  </TableCell>
                  <TableCell className="text-end">
                    <Button
                      onClick={() => setSelectedLog(log)}
                      size="xs"
                      type="button"
                      variant="ghost"
                    >
                      查看
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardFrame>

      {/* 详情抽屉 */}
      <Drawer
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null)
        }}
        open={selectedLog !== null}
        position="right"
      >
        <DrawerPopup showCloseButton variant="inset">
          {selectedLog && (
            <>
              <DrawerHeader>
                <div className="flex items-center gap-2 pe-8">
                  <DrawerTitle className="font-semibold text-lg">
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

              <DrawerPanel className="flex flex-col gap-5">
                <dl className="flex flex-col gap-3.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">事件标识</dt>
                    <dd className="font-mono text-xs">{selectedLog.eventType}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">操作者</dt>
                    <dd className="font-medium">
                      {selectedLog.actorUsername ?? '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">目标账户</dt>
                    <dd>{selectedLog.targetUsername ?? '—'}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">IP 地址</dt>
                    <dd className="flex items-center gap-2">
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
                    </dd>
                  </div>
                </dl>

                {selectedLog.detail && (
                  <>
                    <Separator />
                    <div className="flex flex-col gap-2">
                      <span className="font-medium text-muted-foreground text-xs">
                        详细信息
                      </span>
                      <div className="break-all rounded-lg border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
                        {selectedLog.detail}
                      </div>
                    </div>
                  </>
                )}

                {selectedLog.userAgent && (
                  <>
                    <Separator />
                    <div className="flex flex-col gap-2">
                      <span className="font-medium text-muted-foreground text-xs">
                        客户端信息
                      </span>
                      <div className="break-all rounded-lg border bg-muted/50 p-3 font-mono text-muted-foreground text-xs leading-relaxed">
                        {selectedLog.userAgent}
                      </div>
                    </div>
                  </>
                )}
              </DrawerPanel>

              <DrawerFooter variant="bare">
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
