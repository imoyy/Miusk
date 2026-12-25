import { useMemo, useState } from 'react'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError, hasPermission, hasRole } from '@miusk/shared'
import type { UserProfileResponse, UserRole } from '@miusk/shared'
import AlertCircleIcon from '~icons/material-symbols/error-outline-rounded'
import EllipsisIcon from '~icons/material-symbols/more-horiz'
import KeyRoundIcon from '~icons/material-symbols/key-outline-rounded'
import PencilIcon from '~icons/material-symbols/edit-outline-rounded'
import PlusIcon from '~icons/material-symbols/add-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import Trash2Icon from '~icons/material-symbols/delete-outline-rounded'
import XIcon from '~icons/material-symbols/close-rounded'
import type { FormEvent } from 'react'
import { UsersIcon } from '@/components/icons'
import { PasswordInput } from '@/components/layout/password-input'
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
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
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
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import {
  formatClientError,
  formatDateTime,
  formatRoleLabel,
  getUserInitials,
} from '@/lib/format'
import { unwrapResult } from '@/lib/loader-result'
import { cn } from '@/lib/utils'
import {
  adminCreateUserFn,
  adminDeleteUserFn,
  adminResetPasswordFn,
  adminUpdateUserFn,
  listAdminUsersFn,
} from '@/server/auth.functions'

type RoleFilter = 'ALL' | UserRole
type StatusFilter = 'ALL' | 'ACTIVE' | 'DISABLED'

const ROLE_ITEMS: Array<{ label: string; value: UserRole }> = [
  { label: '成员', value: 'USER' },
  { label: '管理员', value: 'ADMIN' },
]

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
    return { users: unwrapResult(await listAdminUsersFn(), '/admin/users') }
  },
  component: AdminUsersPage,
})

function AdminUsersPage() {
  const { users } = Route.useLoaderData()
  const { user: currentUser } = Route.useRouteContext()
  const router = useRouter()

  const createUser = useServerFn(adminCreateUserFn)
  const updateUser = useServerFn(adminUpdateUserFn)
  const resetPassword = useServerFn(adminResetPasswordFn)
  const deleteUser = useServerFn(adminDeleteUserFn)

  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')

  const [createOpen, setCreateOpen] = useState(false)
  const [createUsername, setCreateUsername] = useState('')
  const [createDisplayName, setCreateDisplayName] = useState('')
  const [createEmail, setCreateEmail] = useState('')
  const [createPassword, setCreatePassword] = useState('')
  const [createRole, setCreateRole] = useState<UserRole>('USER')
  const [createActive, setCreateActive] = useState(true)
  const [createPending, setCreatePending] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const [editingUser, setEditingUser] = useState<UserProfileResponse | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editDisplayName, setEditDisplayName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editRole, setEditRole] = useState<UserRole>('USER')
  const [editActive, setEditActive] = useState(true)
  const [editPending, setEditPending] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const [resetTarget, setResetTarget] = useState<UserProfileResponse | null>(null)
  const [resetDialogOpen, setResetDialogOpen] = useState(false)
  const [resetNewPassword, setResetNewPassword] = useState('')
  const [resetPending, setResetPending] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<UserProfileResponse | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const hasFilters =
    searchQuery.trim().length > 0 ||
    roleFilter !== 'ALL' ||
    statusFilter !== 'ALL'

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return users.filter((item) => {
      if (roleFilter !== 'ALL' && item.role !== roleFilter) return false
      if (statusFilter === 'ACTIVE' && !item.isActive) return false
      if (statusFilter === 'DISABLED' && item.isActive) return false
      if (!query) return true
      return (
        item.username.toLowerCase().includes(query) ||
        item.displayName.toLowerCase().includes(query) ||
        (item.email?.toLowerCase().includes(query) ?? false)
      )
    })
  }, [users, searchQuery, roleFilter, statusFilter])

  const clearFilters = () => {
    setSearchQuery('')
    setRoleFilter('ALL')
    setStatusFilter('ALL')
  }

  const resetCreateForm = () => {
    setCreateUsername('')
    setCreateDisplayName('')
    setCreateEmail('')
    setCreatePassword('')
    setCreateRole('USER')
    setCreateActive(true)
    setCreateError(null)
  }

  const openEditDialog = (target: UserProfileResponse) => {
    setEditingUser(target)
    setEditDisplayName(target.displayName)
    setEditEmail(target.email ?? '')
    setEditRole(target.role)
    setEditActive(target.isActive)
    setEditError(null)
    setEditDialogOpen(true)
  }

  const openResetDialog = (target: UserProfileResponse) => {
    setResetTarget(target)
    setResetNewPassword('')
    setResetError(null)
    setResetDialogOpen(true)
  }

  const openDeleteDialog = (target: UserProfileResponse) => {
    setDeleteTarget(target)
    setDeleteError(null)
    setDeleteDialogOpen(true)
  }

  const isEditDirty =
    editingUser !== null &&
    (editDisplayName.trim() !== editingUser.displayName ||
      editEmail.trim() !== (editingUser.email ?? '') ||
      editRole !== editingUser.role ||
      editActive !== editingUser.isActive)

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setCreateError(null)
    setCreatePending(true)
    try {
      const result = await createUser({
        data: {
          username: createUsername,
          displayName: createDisplayName.trim() || undefined,
          email: createEmail.trim() || undefined,
          password: createPassword,
          role: createRole,
          isActive: createActive,
        },
      })
      if (!result.ok) {
        setCreateError(formatAuthError(result.error))
        return
      }
      setCreateOpen(false)
      resetCreateForm()
      toastManager.add({
        title: '账户已创建',
        description: `已创建账户 ${result.data.username}。`,
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setCreateError(formatClientError(error, '创建用户失败'))
    } finally {
      setCreatePending(false)
    }
  }

  const handleEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingUser || !isEditDirty) return
    setEditError(null)
    setEditPending(true)
    try {
      const result = await updateUser({
        data: {
          userId: editingUser.id,
          displayName: editDisplayName.trim(),
          email: editEmail.trim(),
          role: editRole,
          isActive: editActive,
        },
      })
      if (!result.ok) {
        setEditError(formatAuthError(result.error))
        return
      }
      setEditDialogOpen(false)
      toastManager.add({
        title: '账户已更新',
        description: `已保存 ${result.data.username} 的更改。`,
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setEditError(formatClientError(error, '更新用户失败'))
    } finally {
      setEditPending(false)
    }
  }

  const handleResetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!resetTarget) return
    setResetError(null)
    setResetPending(true)
    try {
      const result = await resetPassword({
        data: {
          userId: resetTarget.id,
          newPassword: resetNewPassword,
        },
      })
      if (!result.ok) {
        setResetError(formatAuthError(result.error))
        return
      }
      const targetName = resetTarget.username
      setResetDialogOpen(false)
      setResetNewPassword('')
      toastManager.add({
        title: '密码已重置',
        description: `已重置 ${targetName} 的密码，其全部设备已退出登录。`,
        type: 'success',
      })
    } catch (error) {
      setResetError(formatClientError(error, '重置密码失败'))
    } finally {
      setResetPending(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    setDeletePending(true)
    try {
      const result = await deleteUser({ data: { id: deleteTarget.id } })
      if (!result.ok) {
        setDeleteError(formatAuthError(result.error))
        return
      }
      const targetName = deleteTarget.username
      setDeleteDialogOpen(false)
      toastManager.add({
        title: '账户已删除',
        description: `已删除 ${targetName} 及其会话与 API Key。`,
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      setDeleteError(formatClientError(error, '删除用户失败'))
    } finally {
      setDeletePending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <InputGroup className="w-full sm:max-w-xs" variant="pill">
              <InputGroupInput
                aria-label="搜索用户"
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

            <ConnectedButtonGroup<RoleFilter>
              aria-label="按角色筛选"
              onValueChange={(value) => setRoleFilter(value)}
              size="sm"
              value={roleFilter}
            >
              <ConnectedButtonGroupItem value="ALL">全部</ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="ADMIN">管理员</ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="USER">成员</ConnectedButtonGroupItem>
            </ConnectedButtonGroup>

            <ConnectedButtonGroup<StatusFilter>
              aria-label="按状态筛选"
              onValueChange={(value) => setStatusFilter(value)}
              size="sm"
              value={statusFilter}
            >
              <ConnectedButtonGroupItem value="ALL">全部</ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="ACTIVE">已启用</ConnectedButtonGroupItem>
              <ConnectedButtonGroupItem value="DISABLED">已禁用</ConnectedButtonGroupItem>
            </ConnectedButtonGroup>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3">
            <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
              {hasFilters
                ? `匹配 ${filteredUsers.length} / ${users.length}`
                : `${users.length} 个账户`}
            </span>
            <Button
              onClick={() => {
                resetCreateForm()
                setCreateOpen(true)
              }}
              size="sm"
              type="button"
            >
              <PlusIcon aria-hidden="true" />
              创建用户
            </Button>
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="rounded-[20px] bg-card">
            <Empty className="py-12 md:py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">
                  {hasFilters ? '没有匹配的账户' : '暂无账户'}
                </EmptyTitle>
                <EmptyDescription>
                  {hasFilters
                    ? '请尝试调整搜索关键词或筛选条件。'
                    : '点击“创建用户”添加第一位成员。'}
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
                <TableHead>用户</TableHead>
                <TableHead className="hidden lg:table-cell">邮箱</TableHead>
                <TableHead className="hidden sm:table-cell">角色</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="hidden xl:table-cell">最近登录</TableHead>
                <TableHead className="text-end">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <TableRowAction onClick={() => openEditDialog(item)}>
                      <div className="flex items-center gap-2.5">
                        <Avatar className="[--avatar-size:--spacing(8)]">
                          <AvatarFallback className="bg-muted font-medium text-foreground text-xs">
                            {getUserInitials(item.displayName, item.username)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 max-w-28 flex-col leading-tight sm:max-w-40 xl:max-w-48">
                          <span
                            className="truncate font-medium text-sm"
                            title={item.displayName}
                          >
                            {item.displayName}
                          </span>
                          <span
                            className="truncate text-muted-foreground text-xs"
                            title={`@${item.username}`}
                          >
                            @{item.username}
                          </span>
                        </div>
                      </div>
                    </TableRowAction>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground text-sm lg:table-cell">
                    <span
                      className="block max-w-48 truncate leading-normal xl:max-w-64"
                      title={item.email ?? undefined}
                    >
                      {item.email ?? '—'}
                    </span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge
                      variant={item.role === 'ADMIN' ? 'info' : 'secondary'}
                    >
                      {formatRoleLabel(item.role)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-1.5 rounded-full',
                          item.isActive ? 'bg-success' : 'bg-destructive',
                        )}
                      />
                      <span
                        className={
                          item.isActive
                            ? 'text-foreground'
                            : 'text-muted-foreground'
                        }
                      >
                        {item.isActive ? '已启用' : '已禁用'}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground text-xs tabular-nums xl:table-cell">
                    {formatDateTime(item.lastLoginAt, '从未登录')}
                  </TableCell>
                  <TableCell className="text-end">
                    <TableRowControls>
                      <Menu>
                        <MenuTrigger
                          render={
                            <Button
                              aria-label={`操作 ${item.username}`}
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                            />
                          }
                        >
                          <EllipsisIcon aria-hidden="true" />
                        </MenuTrigger>
                        <MenuPopup align="end">
                          <MenuItem onClick={() => openEditDialog(item)}>
                            <PencilIcon aria-hidden="true" />
                            编辑资料与权限
                          </MenuItem>
                          <MenuItem onClick={() => openResetDialog(item)}>
                            <KeyRoundIcon aria-hidden="true" />
                            重置密码
                          </MenuItem>
                          <MenuSeparator />
                          <MenuItem
                            disabled={item.id === currentUser.id}
                            onClick={() => openDeleteDialog(item)}
                            variant="destructive"
                          >
                            <Trash2Icon aria-hidden="true" />
                            删除用户
                          </MenuItem>
                        </MenuPopup>
                      </Menu>
                    </TableRowControls>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* 创建用户弹窗 */}
      <Dialog
        onOpenChange={(open) => {
          setCreateOpen(open)
          if (!open) resetCreateForm()
        }}
        open={createOpen}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>创建用户</DialogTitle>
            <DialogDescription>
              即使关闭公开注册，管理员仍可在此直接创建新账户。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleCreate}>
            <DialogPanel className="flex flex-col gap-4">
              {createError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{createError}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="create-username">用户名</FieldLabel>
                <Input
                  id="create-username"
                  maxLength={32}
                  minLength={3}
                  name="username"
                  onChange={(event) => setCreateUsername(event.target.value)}
                  required
                  type="text"
                  value={createUsername}
                />
                <FieldDescription>
                  3–32 位，仅支持字母、数字、点、下划线和连字符。
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="create-display-name">
                  显示名称（选填）
                </FieldLabel>
                <Input
                  id="create-display-name"
                  maxLength={64}
                  name="displayName"
                  onChange={(event) => setCreateDisplayName(event.target.value)}
                  type="text"
                  value={createDisplayName}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="create-email">邮箱（选填）</FieldLabel>
                <Input
                  id="create-email"
                  maxLength={255}
                  name="email"
                  onChange={(event) => setCreateEmail(event.target.value)}
                  type="email"
                  value={createEmail}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="create-password">初始密码</FieldLabel>
                <PasswordInput
                  autoComplete="new-password"
                  id="create-password"
                  maxLength={72}
                  minLength={8}
                  name="password"
                  onChange={(event) => setCreatePassword(event.target.value)}
                  required
                  value={createPassword}
                />
                <FieldDescription>8–72 位字符。</FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="create-role">角色</FieldLabel>
                <Select
                  items={ROLE_ITEMS}
                  onValueChange={(value) => {
                    if (value === 'ADMIN' || value === 'USER')
                      setCreateRole(value)
                  }}
                  value={createRole}
                >
                  <SelectTrigger id="create-role">
                    <SelectValue placeholder="选择角色" />
                  </SelectTrigger>
                  <SelectPopup>
                    {ROLE_ITEMS.map((roleItem) => (
                      <SelectItem key={roleItem.value} value={roleItem.value}>
                        {roleItem.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </Field>

              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="create-active">立即启用账户</Label>
                  <span className="text-muted-foreground text-xs">
                    禁用状态下无法登录或连接音乐客户端。
                  </span>
                </div>
                <Switch
                  checked={createActive}
                  id="create-active"
                  onCheckedChange={setCreateActive}
                />
              </div>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button loading={createPending} type="submit">
                创建
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>

      {/* 编辑用户弹窗 */}
      <Dialog onOpenChange={setEditDialogOpen} open={editDialogOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>编辑用户：{editingUser?.username}</DialogTitle>
            <DialogDescription>
              调整角色或禁用账户将自动退出该用户的现有登录设备。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleEdit}>
            <DialogPanel className="flex flex-col gap-4">
              {editError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{editError}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="edit-display-name">显示名称</FieldLabel>
                <Input
                  id="edit-display-name"
                  maxLength={64}
                  name="displayName"
                  onChange={(event) => setEditDisplayName(event.target.value)}
                  required
                  type="text"
                  value={editDisplayName}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="edit-email">邮箱</FieldLabel>
                <Input
                  id="edit-email"
                  maxLength={255}
                  name="email"
                  onChange={(event) => setEditEmail(event.target.value)}
                  placeholder="留空则清除邮箱"
                  type="email"
                  value={editEmail}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="edit-role">角色</FieldLabel>
                <Select
                  items={ROLE_ITEMS}
                  onValueChange={(value) => {
                    if (value === 'ADMIN' || value === 'USER') setEditRole(value)
                  }}
                  value={editRole}
                >
                  <SelectTrigger id="edit-role">
                    <SelectValue placeholder="选择角色" />
                  </SelectTrigger>
                  <SelectPopup>
                    {ROLE_ITEMS.map((roleItem) => (
                      <SelectItem key={roleItem.value} value={roleItem.value}>
                        {roleItem.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </Field>

              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="edit-active">账户启用状态</Label>
                  <span className="text-muted-foreground text-xs">
                    最后一位启用的管理员无法被禁用或降权。
                  </span>
                </div>
                <Switch
                  checked={editActive}
                  id="edit-active"
                  onCheckedChange={setEditActive}
                />
              </div>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button
                disabled={!isEditDirty}
                loading={editPending}
                type="submit"
              >
                保存更改
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>

      {/* 重置密码弹窗 */}
      <Dialog onOpenChange={setResetDialogOpen} open={resetDialogOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>重置密码：{resetTarget?.username}</DialogTitle>
            <DialogDescription>
              重置后该用户的所有已登录设备将立即退出。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleResetPassword}>
            <DialogPanel className="flex flex-col gap-4">
              {resetError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertDescription>{resetError}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="reset-new-password">新密码</FieldLabel>
                <PasswordInput
                  autoComplete="new-password"
                  id="reset-new-password"
                  maxLength={72}
                  minLength={8}
                  name="newPassword"
                  onChange={(event) => setResetNewPassword(event.target.value)}
                  required
                  value={resetNewPassword}
                />
                <FieldDescription>8–72 位字符。</FieldDescription>
              </Field>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>
                取消
              </DialogClose>
              <Button loading={resetPending} type="submit">
                确认重置
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>

      {/* 删除用户确认弹窗 */}
      <AlertDialog onOpenChange={setDeleteDialogOpen} open={deleteDialogOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>
              确认删除用户 {deleteTarget?.username}？
            </AlertDialogTitle>
            <AlertDialogDescription>
              此操作将永久删除该账户以及其所有登录会话和 API Key，无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <div className="px-6 pb-2">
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
