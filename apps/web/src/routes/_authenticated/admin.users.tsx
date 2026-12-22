import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission, hasRole } from '@miusk/shared'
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
import { listAdminUsersFn } from '@/server/auth.functions'

export const Route = createFileRoute('/_authenticated/admin/users')({
  beforeLoad: ({ context }) => {
    const allowed =
      hasRole(context.user, 'ADMIN') &&
      hasPermission(context.user, 'USERS_MANAGE')
    if (!allowed) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async () => {
    const result = await listAdminUsersFn()
    if (!result.ok) {
      if (result.status === 401) {
        throw redirect({
          to: '/login',
          search: { redirect: '/admin/users' },
        })
      }
      if (result.status === 403) {
        throw redirect({ to: '/forbidden' })
      }
      throw new Error(result.error.message)
    }
    return { users: result.users }
  },
  component: AdminUsersPage,
})

function AdminUsersPage() {
  const { users } = Route.useLoaderData()

  return (
    <CardFrame>
      <CardFrameHeader>
        <CardFrameTitle>用户管理</CardFrameTitle>
        <CardFrameDescription>
          共 {users.length} 个账户（需 ADMIN 角色与 USERS_MANAGE 权限）。
        </CardFrameDescription>
      </CardFrameHeader>
      <Table variant="card">
        <TableHeader>
          <TableRow>
            <TableHead>用户名</TableHead>
            <TableHead>显示名称</TableHead>
            <TableHead>邮箱</TableHead>
            <TableHead>角色</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>注册时间</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.length === 0 ? (
            <TableRow>
              <TableCell
                className="py-8 text-center text-muted-foreground"
                colSpan={6}
              >
                暂无用户数据
              </TableCell>
            </TableRow>
          ) : (
            users.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium font-mono">
                  {item.username}
                </TableCell>
                <TableCell>{item.displayName}</TableCell>
                <TableCell className="text-muted-foreground">
                  {item.email ?? '—'}
                </TableCell>
                <TableCell>
                  <Badge variant={item.role === 'ADMIN' ? 'info' : 'secondary'}>
                    {item.role}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={item.isActive ? 'success' : 'error'}>
                    {item.isActive ? '启用' : '禁用'}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {new Date(item.createdAt).toLocaleString('zh-CN')}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </CardFrame>
  )
}
