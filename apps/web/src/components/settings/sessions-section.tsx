import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type { SessionInfoResponse } from '@miusk/shared'
import { LaptopIcon } from 'lucide-react'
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toastManager } from '@/components/ui/toast'
import { formatClientError, formatDateTime, parseDeviceLabel } from '@/lib/format'
import {
  revokeOtherSessionsFn,
  revokeSessionFn,
} from '@/server/auth.functions'

interface SessionsSectionProps {
  sessions: SessionInfoResponse[]
}

export function SessionsSection({ sessions }: SessionsSectionProps) {
  const router = useRouter()
  const doRevokeSession = useServerFn(revokeSessionFn)
  const doRevokeOtherSessions = useServerFn(revokeOtherSessionsFn)

  const [pendingSessionId, setPendingSessionId] = useState<string | null>(null)
  const [confirmOthersOpen, setConfirmOthersOpen] = useState(false)
  const [revokeOthersPending, setRevokeOthersPending] = useState(false)

  const otherSessionCount = sessions.filter((item) => !item.isCurrent).length

  const handleRevokeSession = async (sessionId: string) => {
    setPendingSessionId(sessionId)
    try {
      const result = await doRevokeSession({ data: { id: sessionId } })
      if (!result.ok) {
        toastManager.add({
          title: '操作失败',
          description: formatAuthError(result.error),
          type: 'error',
        })
        return
      }
      toastManager.add({
        title: '已移除该设备会话',
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '操作失败',
        description: formatClientError(error, '移除设备会话失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setPendingSessionId(null)
    }
  }

  const handleRevokeOthers = async () => {
    setRevokeOthersPending(true)
    try {
      const result = await doRevokeOtherSessions()
      if (!result.ok) {
        toastManager.add({
          title: '操作失败',
          description: formatAuthError(result.error),
          type: 'error',
        })
        return
      }
      setConfirmOthersOpen(false)
      toastManager.add({
        title: `已登出其他 ${result.data.revokedCount} 台设备`,
        type: 'success',
      })
      await router.invalidate()
    } catch (error) {
      toastManager.add({
        title: '操作失败',
        description: formatClientError(error, '登出其他设备失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setRevokeOthersPending(false)
    }
  }

  return (
    <>
      <CardFrame>
        <CardFrameHeader>
          <CardFrameTitle>活跃登录设备</CardFrameTitle>
          <CardFrameDescription>
            共 <span className="tabular-nums">{sessions.length}</span> 台设备保持登录。
          </CardFrameDescription>
          <CardFrameAction>
            <Button
              disabled={otherSessionCount === 0}
              onClick={() => setConfirmOthersOpen(true)}
              size="sm"
              type="button"
              variant="outline"
            >
              登出其他设备
            </Button>
          </CardFrameAction>
        </CardFrameHeader>

        {sessions.length === 0 ? (
          <div className="border-t bg-card">
            <Empty className="py-12 md:py-14">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LaptopIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">暂无活跃设备</EmptyTitle>
                <EmptyDescription>
                  当前没有查询到已登录的设备会话。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        ) : (
          <Table variant="card">
            <TableHeader>
              <TableRow>
                <TableHead>设备</TableHead>
                <TableHead>IP 地址</TableHead>
                <TableHead>最近活跃</TableHead>
                <TableHead className="text-end">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((item) => {
                const device = parseDeviceLabel(item.userAgent)
                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex items-start gap-2.5">
                        <LaptopIcon
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm">
                              {device.title}
                            </span>
                            {item.isCurrent && (
                              <Badge variant="success">当前设备</Badge>
                            )}
                          </div>
                          {device.subtitle && (
                            <span
                              className="max-w-sm truncate text-muted-foreground text-xs"
                              title={device.subtitle}
                            >
                              {device.subtitle}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground text-xs">
                      {item.ipAddress ?? '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                      {formatDateTime(item.lastUsedAt)}
                    </TableCell>
                    <TableCell className="text-end">
                      {item.isCurrent ? (
                        <span className="text-muted-foreground text-xs">
                          使用中
                        </span>
                      ) : (
                        <Button
                          loading={pendingSessionId === item.id}
                          onClick={() => handleRevokeSession(item.id)}
                          size="xs"
                          type="button"
                          variant="destructive-outline"
                        >
                          下线
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </CardFrame>

      <AlertDialog
        onOpenChange={setConfirmOthersOpen}
        open={confirmOthersOpen}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>登出其他全部设备？</AlertDialogTitle>
            <AlertDialogDescription>
              将立即移除除当前设备外的 {otherSessionCount} 台已登录设备，这些设备需要重新输入密码登录。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" />}>
              取消
            </AlertDialogClose>
            <Button
              loading={revokeOthersPending}
              onClick={handleRevokeOthers}
              type="button"
              variant="destructive"
            >
              确认登出
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  )
}
