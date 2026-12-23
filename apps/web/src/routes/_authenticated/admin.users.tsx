import { useState } from 'react'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError, hasPermission, hasRole } from '@miusk/shared'
import type { UserProfileResponse, UserRole } from '@miusk/shared'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  EllipsisIcon,
  KeyRoundIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import type { FormEvent } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
  CardFrame,
  CardFrameAction,
  CardFrameDescription,
  CardFrameHeader,
  CardFrameTitle,
} from '@/components/ui/card'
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
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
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
} from '@/components/ui/table'
import {
  adminCreateUserFn,
  adminDeleteUserFn,
  adminResetPasswordFn,
  adminUpdateUserFn,
  listAdminUsersFn,
} from '@/server/auth.functions'

const ROLE_ITEMS: Array<{ label: string; value: UserRole }> = [
  { label: '普通用户 (USER)', value: 'USER' },
  { label: '管理员 (ADMIN)', value: 'ADMIN' },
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
  const { user: currentUser } = Route.useRouteContext()
  const router = useRouter()

  const createUser = useServerFn(adminCreateUserFn)
  const updateUser = useServerFn(adminUpdateUserFn)
  const resetPassword = useServerFn(adminResetPasswordFn)
  const deleteUser = useServerFn(adminDeleteUserFn)

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error'
    title: string
    message: string
  } | null>(null)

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
  const [editDisplayName, setEditDisplayName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editRole, setEditRole] = useState<UserRole>('USER')
  const [editActive, setEditActive] = useState(true)
  const [editPending, setEditPending] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const [resetTarget, setResetTarget] = useState<UserProfileResponse | null>(null)
  const [resetNewPassword, setResetNewPassword] = useState('')
  const [resetPending, setResetPending] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<UserProfileResponse | null>(null)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const openEditDialog = (target: UserProfileResponse) => {
    setEditingUser(target)
    setEditDisplayName(target.displayName)
    setEditEmail(target.email ?? '')
    setEditRole(target.role)
    setEditActive(target.isActive)
    setEditError(null)
  }

  const openResetDialog = (target: UserProfileResponse) => {
    setResetTarget(target)
    setResetNewPassword('')
    setResetError(null)
  }

  const openDeleteDialog = (target: UserProfileResponse) => {
    setDeleteTarget(target)
    setDeleteError(null)
  }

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
      setCreateUsername('')
      setCreateDisplayName('')
      setCreateEmail('')
      setCreatePassword('')
      setCreateRole('USER')
      setCreateActive(true)
      setFeedback({
        variant: 'success',
        title: '创建成功',
        message: `已创建用户 ${result.data.username}。`,
      })
      await router.invalidate()
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : '创建用户失败')
    } finally {
      setCreatePending(false)
    }
  }

  const handleEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingUser) return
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
      setEditingUser(null)
      setFeedback({
        variant: 'success',
        title: '更新成功',
        message: `已更新用户 ${result.data.username} 的信息与状态。`,
      })
      await router.invalidate()
    } catch (error) {
      setEditError(error instanceof Error ? error.message : '更新用户失败')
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
      setResetTarget(null)
      setResetNewPassword('')
      setFeedback({
        variant: 'success',
        title: '密码已重置',
        message: `已重置 ${targetName} 的密码，并强制下线其全部登录设备。`,
      })
    } catch (error) {
      setResetError(error instanceof Error ? error.message : '重置密码失败')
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
      setDeleteTarget(null)
      setFeedback({
        variant: 'success',
        title: '删除成功',
        message: `已删除用户 ${targetName} 及其会话与 API Key。`,
      })
      await router.invalidate()
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : '删除用户失败')
    } finally {
      setDeletePending(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {feedback && (
        <Alert variant={feedback.variant}>
          {feedback.variant === 'success' ? (
            <CheckCircle2Icon aria-hidden="true" />
          ) : (
            <AlertCircleIcon aria-hidden="true" />
          )}
          <AlertTitle>{feedback.title}</AlertTitle>
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      <CardFrame>
        <CardFrameHeader>
          <CardFrameTitle>用户管理</CardFrameTitle>
          <CardFrameDescription>
            共 {users.length} 个账户（需 ADMIN 角色与 USERS_MANAGE 权限）。
          </CardFrameDescription>
          <CardFrameAction>
            <Button
              onClick={() => {
                setCreateError(null)
                setCreateOpen(true)
              }}
              size="sm"
              type="button"
            >
              <PlusIcon aria-hidden="true" />
              创建用户
            </Button>
          </CardFrameAction>
        </CardFrameHeader>

        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>用户名</TableHead>
              <TableHead>显示名称</TableHead>
              <TableHead>邮箱</TableHead>
              <TableHead>角色</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>最近登录</TableHead>
              <TableHead>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell
                  className="py-8 text-center text-muted-foreground"
                  colSpan={7}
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
                    {item.lastLoginAt
                      ? new Date(item.lastLoginAt).toLocaleString('zh-CN')
                      : '从未登录'}
                  </TableCell>
                  <TableCell>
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
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardFrame>

      {/* 创建用户弹窗 */}
      <Dialog onOpenChange={setCreateOpen} open={createOpen}>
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
                  <AlertTitle>创建失败</AlertTitle>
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
                <FieldLabel htmlFor="create-display-name">显示名称（选填）</FieldLabel>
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
                <Input
                  id="create-password"
                  maxLength={72}
                  minLength={8}
                  name="password"
                  onChange={(event) => setCreatePassword(event.target.value)}
                  required
                  type="password"
                  value={createPassword}
                />
              </Field>

              <Field>
                <FieldLabel>角色</FieldLabel>
                <Select
                  items={ROLE_ITEMS}
                  onValueChange={(value) => {
                    if (value === 'ADMIN' || value === 'USER') setCreateRole(value)
                  }}
                  value={createRole}
                >
                  <SelectTrigger>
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

              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="create-active">立即启用账户</Label>
                  <span className="text-muted-foreground text-xs">
                    禁用状态下无法登录或调用 OpenSubsonic 接口。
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
      <Dialog
        onOpenChange={(open) => {
          if (!open) setEditingUser(null)
        }}
        open={editingUser !== null}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>编辑用户：{editingUser?.username}</DialogTitle>
            <DialogDescription>
              调整角色或禁用账户将自动吊销该用户的现有登录会话。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleEdit}>
            <DialogPanel className="flex flex-col gap-4">
              {editError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertTitle>更新失败</AlertTitle>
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
                <FieldLabel>角色</FieldLabel>
                <Select
                  items={ROLE_ITEMS}
                  onValueChange={(value) => {
                    if (value === 'ADMIN' || value === 'USER') setEditRole(value)
                  }}
                  value={editRole}
                >
                  <SelectTrigger>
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

              <div className="flex items-center justify-between gap-4">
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
              <Button loading={editPending} type="submit">
                保存更改
              </Button>
            </DialogFooter>
          </Form>
        </DialogPopup>
      </Dialog>

      {/* 重置密码弹窗 */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) setResetTarget(null)
        }}
        open={resetTarget !== null}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>重置密码：{resetTarget?.username}</DialogTitle>
            <DialogDescription>
              重置后该用户的所有已登录会话与 JWT 将立即失效。
            </DialogDescription>
          </DialogHeader>
          <Form className="contents" onSubmit={handleResetPassword}>
            <DialogPanel className="flex flex-col gap-4">
              {resetError && (
                <Alert variant="error">
                  <AlertCircleIcon aria-hidden="true" />
                  <AlertTitle>重置失败</AlertTitle>
                  <AlertDescription>{resetError}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel htmlFor="reset-new-password">新密码</FieldLabel>
                <Input
                  autoComplete="new-password"
                  id="reset-new-password"
                  maxLength={72}
                  minLength={8}
                  name="newPassword"
                  onChange={(event) => setResetNewPassword(event.target.value)}
                  placeholder="至少 8 个字符"
                  required
                  type="password"
                  value={resetNewPassword}
                />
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
      <AlertDialog
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        open={deleteTarget !== null}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除用户 {deleteTarget?.username}？</AlertDialogTitle>
            <AlertDialogDescription>
              此操作将永久删除该账户以及其所有登录会话和 OpenSubsonic API Key，无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <div className="px-6 pb-2">
              <Alert variant="error">
                <AlertCircleIcon aria-hidden="true" />
                <AlertTitle>删除失败</AlertTitle>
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
