import { Link, createFileRoute } from '@tanstack/react-router'
import { formatAuditEventType, hasPermission, hasRole } from '@miusk/shared'
import type { AuditLogResponse, UserProfileResponse } from '@miusk/shared'
import {
  ChevronRightIcon,
  ClipboardListIcon,
  KeyRoundIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from '@/components/ui/frame'
import { Separator } from '@/components/ui/separator'
import {
  formatDateTime,
  formatPermissionLabel,
  formatRoleLabel,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  getSubsonicStatusFn,
  listAdminUsersFn,
  listAuditLogsFn,
  listSessionsFn,
} from '@/server/auth.functions'

export const Route = createFileRoute('/_authenticated/dashboard')({
  loader: async ({ context }) => {
    const isAdminUser =
      hasRole(context.user, 'ADMIN') &&
      hasPermission(context.user, 'USERS_MANAGE')

    const [sessionsRes, subsonicRes, usersRes, auditRes] = await Promise.all([
      listSessionsFn(),
      getSubsonicStatusFn(),
      isAdminUser ? listAdminUsersFn() : Promise.resolve(null),
      isAdminUser ? listAuditLogsFn() : Promise.resolve(null),
    ])

    const users: UserProfileResponse[] =
      usersRes && usersRes.ok ? usersRes.users : []
    const recentLogs: AuditLogResponse[] =
      auditRes && auditRes.ok ? auditRes.data.slice(0, 5) : []

    return {
      isAdminUser,
      sessionCount: sessionsRes.ok ? sessionsRes.data.length : 0,
      subsonicStatus: subsonicRes.ok
        ? subsonicRes.data
        : {
            hasSubsonicPassword: context.user.hasSubsonicPassword,
            activeApiKeyCount: 0,
          },
      userCount: users.length,
      activeUserCount: users.filter((item) => item.isActive).length,
      recentLogs,
    }
  },
  component: DashboardPage,
})

function DashboardPage() {
  const { user } = Route.useRouteContext()
  const {
    isAdminUser,
    sessionCount,
    subsonicStatus,
    userCount,
    activeUserCount,
    recentLogs,
  } = Route.useLoaderData()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        description="账户状态、设备连接与服务动态概览"
        title={`欢迎回来，${user.displayName}`}
      />

      {/* 精简 KPI 指标条 */}
      <div
        className={cn(
          'grid grid-cols-1 gap-4 sm:grid-cols-2',
          isAdminUser ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
        )}
      >
        <Frame>
          <FramePanel className="flex h-full flex-col gap-3 p-5">
            <span className="text-muted-foreground text-xs font-medium">
              账户状态
            </span>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  user.isActive ? 'bg-success' : 'bg-destructive',
                )}
              />
              <span className="font-semibold text-2xl tracking-tight">
                {user.isActive ? '正常' : '已停用'}
              </span>
            </div>
            <span className="mt-auto text-muted-foreground text-xs">
              {formatRoleLabel(user.role)} · @{user.username}
            </span>
          </FramePanel>
        </Frame>

        <Frame>
          <FramePanel className="flex h-full flex-col gap-3 p-5">
            <span className="text-muted-foreground text-xs font-medium">
              活跃登录设备
            </span>
            <div className="font-semibold text-3xl tracking-tight tabular-nums">
              {sessionCount}
            </div>
            <Link
              className="mt-auto inline-flex w-fit items-center gap-1 text-muted-foreground text-xs transition-colors hover:text-foreground"
              search={{ tab: 'sessions' }}
              to="/settings"
            >
              管理设备
              <ChevronRightIcon aria-hidden="true" className="size-3.5" />
            </Link>
          </FramePanel>
        </Frame>

        <Frame>
          <FramePanel className="flex h-full flex-col gap-3 p-5">
            <span className="text-muted-foreground text-xs font-medium">
              有效 API Key
            </span>
            <div className="font-semibold text-3xl tracking-tight tabular-nums">
              {subsonicStatus.activeApiKeyCount}
            </div>
            <Link
              className="mt-auto inline-flex w-fit items-center gap-1 text-muted-foreground text-xs transition-colors hover:text-foreground"
              search={{ tab: 'subsonic' }}
              to="/settings"
            >
              应用密码{subsonicStatus.hasSubsonicPassword ? '已配置' : '未配置'}
              <ChevronRightIcon aria-hidden="true" className="size-3.5" />
            </Link>
          </FramePanel>
        </Frame>

        {isAdminUser && (
          <Frame>
            <FramePanel className="flex h-full flex-col gap-3 p-5">
              <span className="text-muted-foreground text-xs font-medium">
                服务账户
              </span>
              <div className="font-semibold text-3xl tracking-tight tabular-nums">
                {userCount}
              </div>
              <Link
                className="mt-auto inline-flex w-fit items-center gap-1 text-muted-foreground text-xs transition-colors hover:text-foreground"
                to="/admin/users"
              >
                <span className="tabular-nums">{activeUserCount}</span> 位已启用
                <ChevronRightIcon aria-hidden="true" className="size-3.5" />
              </Link>
            </FramePanel>
          </Frame>
        )}
      </div>

      {/* 主体 2:1 布局 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {isAdminUser && (
            <Frame>
              <FrameHeader className="flex-row items-center justify-between gap-4 py-3.5">
                <div className="flex flex-col gap-0.5">
                  <FrameTitle>最近安全动态</FrameTitle>
                  <FrameDescription className="text-xs">
                    展示最近 5 条认证与管理操作记录
                  </FrameDescription>
                </div>
                <Link
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-muted-foreground text-xs transition-colors hover:text-foreground"
                  to="/admin/audit"
                >
                  查看全部
                  <ChevronRightIcon aria-hidden="true" className="size-3.5" />
                </Link>
              </FrameHeader>
              <FramePanel className="p-0">
                {recentLogs.length === 0 ? (
                  <Empty className="py-10 md:py-10">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <ClipboardListIcon aria-hidden="true" />
                      </EmptyMedia>
                      <EmptyTitle className="text-base">暂无动态</EmptyTitle>
                      <EmptyDescription>
                        后续登录、凭据与账户变更将显示在这里。
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <ul className="divide-y divide-border">
                    {recentLogs.map((log) => (
                      <li
                        className="flex items-center justify-between gap-4 px-5 py-3.5"
                        key={log.id}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={cn(
                              'size-1.5 shrink-0 rounded-full',
                              log.success ? 'bg-success' : 'bg-destructive',
                            )}
                          />
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="truncate font-medium text-sm">
                              {formatAuditEventType(log.eventType)}
                            </span>
                            <span className="truncate text-muted-foreground text-xs">
                              {log.actorUsername ?? '系统'}
                              {log.targetUsername &&
                              log.targetUsername !== log.actorUsername
                                ? ` → ${log.targetUsername}`
                                : ''}
                            </span>
                          </div>
                        </div>
                        <span className="shrink-0 whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </FramePanel>
            </Frame>
          )}

          <Frame>
            <FrameHeader className="py-3.5">
              <FrameTitle>快捷入口</FrameTitle>
            </FrameHeader>
            <FramePanel className="p-0">
              <div className="divide-y divide-border">
                <Link
                  className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-accent/60"
                  search={{ tab: 'profile' }}
                  to="/settings"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
                      <UserIcon aria-hidden="true" className="size-4" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="font-medium text-sm">个人资料与密码</span>
                      <span className="truncate text-muted-foreground text-xs">
                        更新显示名称、联系邮箱与主登录密码
                      </span>
                    </div>
                  </div>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>

                <Link
                  className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-accent/60"
                  search={{ tab: 'subsonic' }}
                  to="/settings"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
                      <KeyRoundIcon aria-hidden="true" className="size-4" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="font-medium text-sm">
                        Subsonic 客户端凭据
                      </span>
                      <span className="truncate text-muted-foreground text-xs">
                        配置应用密码与 API Key 以连接第三方音乐播放器
                      </span>
                    </div>
                  </div>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>

                {isAdminUser && (
                  <Link
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-accent/60"
                    to="/admin/users"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
                        <UsersIcon aria-hidden="true" className="size-4" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="font-medium text-sm">用户与权限管理</span>
                        <span className="truncate text-muted-foreground text-xs">
                          创建成员账户、调整角色或重置密码
                        </span>
                      </div>
                    </div>
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </Link>
                )}
              </div>
            </FramePanel>
          </Frame>
        </div>

        <div className="flex flex-col gap-6">
          <Frame>
            <FrameHeader className="py-3.5">
              <FrameTitle>当前账户</FrameTitle>
            </FrameHeader>
            <FramePanel className="flex flex-col gap-4 p-5">
              <dl className="flex flex-col gap-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">用户名</dt>
                  <dd className="font-mono text-xs">{user.username}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">显示名称</dt>
                  <dd className="truncate font-medium">{user.displayName}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">邮箱</dt>
                  <dd className="truncate text-muted-foreground">
                    {user.email ?? '未绑定'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">最近登录</dt>
                  <dd className="text-xs tabular-nums">
                    {formatDateTime(user.lastLoginAt, '首次登录')}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">注册时间</dt>
                  <dd className="text-xs tabular-nums">
                    {formatDateTime(user.createdAt)}
                  </dd>
                </div>
              </dl>

              <Separator />

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
                  <ShieldCheckIcon aria-hidden="true" className="size-3.5" />
                  <span>可用权限（{user.permissions.length}）</span>
                </div>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  {user.permissions
                    .map((permission) => formatPermissionLabel(permission))
                    .join(' · ')}
                </p>
              </div>
            </FramePanel>
          </Frame>
        </div>
      </div>
    </div>
  )
}
