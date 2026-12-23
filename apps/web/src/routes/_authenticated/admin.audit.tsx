import { createFileRoute, redirect } from '@tanstack/react-router'
import { formatAuditEventType, hasPermission, hasRole } from '@miusk/shared'
import { Badge } from '@/components/ui/badge'
import {
  CardFrame,
  CardFrameDescription,
  CardFrameHeader,
  CardFrameTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { listAuditLogsFn } from '@/server/auth.functions'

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

  return (
    <CardFrame>
      <CardFrameHeader>
        <CardFrameTitle>安全审计日志</CardFrameTitle>
        <CardFrameDescription>
          展示最近 {logs.length} 条认证、会话与用户管理事件。
        </CardFrameDescription>
      </CardFrameHeader>
      <Table variant="card">
        <TableHeader>
          <TableRow>
            <TableHead>时间</TableHead>
            <TableHead>事件</TableHead>
            <TableHead>结果</TableHead>
            <TableHead>操作者</TableHead>
            <TableHead>目标</TableHead>
            <TableHead>IP</TableHead>
            <TableHead>详情</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.length === 0 ? (
            <TableRow>
              <TableCell
                className="py-8 text-center text-muted-foreground"
                colSpan={7}
              >
                暂无审计日志
              </TableCell>
            </TableRow>
          ) : (
            logs.map((log) => (
              <TableRow key={log.id}>
                <TableCell className="text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString('zh-CN')}
                </TableCell>
                <TableCell className="font-medium">
                  {formatAuditEventType(log.eventType)}
                </TableCell>
                <TableCell>
                  <Badge variant={log.success ? 'success' : 'error'}>
                    {log.success ? '成功' : '失败'}
                  </Badge>
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {log.actorUsername ?? '—'}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {log.targetUsername ?? '—'}
                </TableCell>
                <TableCell className="font-mono text-muted-foreground text-xs">
                  {log.ipAddress ?? '—'}
                </TableCell>
                <TableCell className="font-mono text-muted-foreground text-xs">
                  {log.detail ?? '—'}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </CardFrame>
  )
}
