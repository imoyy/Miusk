import { Link, createFileRoute } from '@tanstack/react-router'
import { hasPermission } from '@miusk/shared'
import {
  KeyRoundIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardPanel,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'

export const Route = createFileRoute('/_authenticated/dashboard')({
  component: DashboardPage,
})

function DashboardPage() {
  const { user } = Route.useRouteContext()
  const canManageUsers = hasPermission(user, 'USERS_MANAGE')
  const createdDate = new Date(user.createdAt).toLocaleString('zh-CN')
  const lastLoginDate = user.lastLoginAt
    ? new Date(user.lastLoginAt).toLocaleString('zh-CN')
    : '首次登录'

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-2xl">
          欢迎回来，{user.displayName}
        </h1>
        <p className="text-muted-foreground text-sm">
          当前会话由短效 JWT + Refresh Token 轮换（HttpOnly Cookie）协同保护。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>账户与权限信息</CardTitle>
          <CardDescription>来自 Ktor `/api/v1/auth/me` 的实时身份信息。</CardDescription>
        </CardHeader>
        <CardPanel className="flex flex-col gap-4">
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">用户名</dt>
              <dd className="font-medium font-mono">{user.username}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">显示名称</dt>
              <dd className="font-medium">{user.displayName}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">邮箱</dt>
              <dd className="font-medium">{user.email ?? '未绑定'}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">角色 / 状态</dt>
              <dd className="flex items-center gap-2">
                <Badge variant={user.role === 'ADMIN' ? 'info' : 'secondary'}>
                  {user.role}
                </Badge>
                <Badge variant={user.isActive ? 'success' : 'error'}>
                  {user.isActive ? '已启用' : '已禁用'}
                </Badge>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">OpenSubsonic 应用密码</dt>
              <dd className="flex items-center gap-2">
                <KeyRoundIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
                <Badge variant={user.hasSubsonicPassword ? 'success' : 'secondary'}>
                  {user.hasSubsonicPassword ? '已配置' : '未配置'}
                </Badge>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">最近登录</dt>
              <dd className="font-medium">{lastLoginDate}</dd>
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-3">
              <dt className="text-muted-foreground">注册时间</dt>
              <dd className="font-medium">{createdDate}</dd>
            </div>
          </dl>

          <Separator />

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 font-medium text-sm">
              <ShieldCheckIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              <span>已授予权限</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {user.permissions.map((permission) => (
                <Badge key={permission} variant="outline">
                  {permission}
                </Badge>
              ))}
            </div>
          </div>
        </CardPanel>
        <CardFooter className="flex flex-wrap justify-end gap-2 border-t">
          <Button render={<Link to="/settings" />} variant="outline">
            <SettingsIcon aria-hidden="true" />
            安全与 Subsonic 凭据
          </Button>
          {canManageUsers && (
            <Button render={<Link to="/admin/users" />}>
              <UsersIcon aria-hidden="true" />
              进入用户管理
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  )
}
