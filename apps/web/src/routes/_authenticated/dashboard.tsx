import { Link, createFileRoute } from '@tanstack/react-router'
import { formatAuditEventType, hasPermission, hasRole } from '@miusk/shared'
import type { AuditLogResponse, UserProfileResponse } from '@miusk/shared'
import ChevronRightIcon from '~icons/material-symbols/chevron-right-rounded'
import ClipboardListIcon from '~icons/material-symbols/fact-check-outline-rounded'
import KeyRoundIcon from '~icons/material-symbols/key-outline-rounded'
import ShieldCheckIcon from '~icons/material-symbols/verified-user-outline-rounded'
import UserIcon from '~icons/material-symbols/person-outline-rounded'
import UsersIcon from '~icons/material-symbols/group-outline-rounded'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  SegmentedList,
  SegmentedListActionItem,
} from '@/components/ui/segmented-list'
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
      {/* 指标卡片铺满内容区 */}
      <div
        className={cn(
          'grid grid-cols-1 gap-4 sm:grid-cols-2',
          isAdminUser ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
        )}
      >
        <div className="flex h-full flex-col gap-3 rounded-[20px] bg-card p-5">
          <span className="font-medium text-muted-foreground text-xs">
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
            {formatRoleLabel(user.role)}
          </span>
        </div>

        <div className="flex h-full flex-col gap-3 rounded-[20px] bg-card p-5">
          <span className="font-medium text-muted-foreground text-xs">
            活跃登录设备
          </span>
          <div className="font-semibold text-3xl tracking-tight tabular-nums">
            {sessionCount}
          </div>
          <Link
            className="mt-auto inline-flex w-fit items-center gap-1 text-muted-foreground text-xs transition-colors hover:text-foreground"
            search={{ tab: 'account' }}
            to="/settings"
          >
            管理设备
            <ChevronRightIcon aria-hidden="true" className="size-3.5" />
          </Link>
        </div>

        <div className="flex h-full flex-col gap-3 rounded-[20px] bg-card p-5">
          <span className="font-medium text-muted-foreground text-xs">
            有效 API Key
          </span>
          <div className="font-semibold text-3xl tracking-tight tabular-nums">
            {subsonicStatus.activeApiKeyCount}
          </div>
          <Link
            className="mt-auto inline-flex w-fit items-center gap-1 text-muted-foreground text-xs transition-colors hover:text-foreground"
            search={{ tab: 'client' }}
            to="/settings"
          >
            应用密码{subsonicStatus.hasSubsonicPassword ? '已配置' : '未配置'}
            <ChevronRightIcon aria-hidden="true" className="size-3.5" />
          </Link>
        </div>

        {isAdminUser && (
          <div className="flex h-full flex-col gap-3 rounded-[20px] bg-card p-5">
            <span className="font-medium text-muted-foreground text-xs">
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
          </div>
        )}
      </div>

      {/* 主体 2:1 布局 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {isAdminUser && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-medium text-primary text-base">
                  最近安全动态
                </h2>
                <Link
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-muted-foreground text-xs transition-colors hover:text-foreground"
                  to="/admin/audit"
                >
                  查看全部
                  <ChevronRightIcon aria-hidden="true" className="size-3.5" />
                </Link>
              </div>

              {recentLogs.length === 0 ? (
                <div className="rounded-[20px] bg-card">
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
                </div>
              ) : (
                <SegmentedList>
                  {recentLogs.map((log) => (
                    <SegmentedListActionItem
                      description={
                        <>
                          {log.actorUsername ?? '系统'}
                          {log.targetUsername &&
                          log.targetUsername !== log.actorUsername
                            ? ` → ${log.targetUsername}`
                            : ''}
                        </>
                      }
                      icon={
                        <span
                          aria-hidden="true"
                          className={cn(
                            'size-2 rounded-full',
                            log.success ? 'bg-success' : 'bg-destructive',
                          )}
                        />
                      }
                      key={log.id}
                      render={<Link to="/admin/audit" />}
                      title={formatAuditEventType(log.eventType)}
                      trailing={
                        <span className="whitespace-nowrap text-xs tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </span>
                      }
                    />
                  ))}
                </SegmentedList>
              )}
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="font-medium text-primary text-base">快捷入口</h2>
            <SegmentedList>
              <SegmentedListActionItem
                description="显示名称、联系邮箱、密码与登录设备"
                icon={<UserIcon />}
                render={<Link search={{ tab: 'account' }} to="/settings" />}
                title="个人资料与安全"
                trailing={
                  <ChevronRightIcon aria-hidden="true" className="size-4" />
                }
              />
              <SegmentedListActionItem
                description="应用密码与 API Key"
                icon={<KeyRoundIcon />}
                render={<Link search={{ tab: 'client' }} to="/settings" />}
                title="客户端凭据"
                trailing={
                  <ChevronRightIcon aria-hidden="true" className="size-4" />
                }
              />
              {isAdminUser && (
                <SegmentedListActionItem
                  description="创建成员账户、调整角色或重置密码"
                  icon={<UsersIcon />}
                  render={<Link to="/admin/users" />}
                  title="用户与权限管理"
                  trailing={
                    <ChevronRightIcon aria-hidden="true" className="size-4" />
                  }
                />
              )}
            </SegmentedList>
          </section>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="font-medium text-primary text-base">当前账户</h2>
          <div className="flex flex-col gap-4 rounded-[20px] bg-card p-5">
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">用户名</dt>
                <dd className="font-mono text-xs">{user.username}</dd>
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
          </div>
        </section>
      </div>
    </div>
  )
}
