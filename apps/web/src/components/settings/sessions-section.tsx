import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatAuthError } from '@miusk/shared'
import type { SessionInfoResponse } from '@miusk/shared'
import LaptopIcon from '~icons/material-symbols/laptop-mac-outline-rounded'
import MusicIcon from '~icons/material-symbols/music-note-rounded'
import SmartphoneIcon from '~icons/material-symbols/smartphone-outline'
import { PageSection } from '@/components/layout/page-section'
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  SegmentedList,
  SegmentedListItem,
} from '@/components/ui/segmented-list'
import { toastManager } from '@/components/ui/toast'
import { useUndoableAction } from '@/hooks/use-undoable-action'
import {
  formatClientError,
  formatDateTime,
  parseDeviceLabel,
} from '@/lib/format'
import {
  revokeOtherSessionsFn,
  revokeSessionFn,
} from '@/server/auth.functions'

interface SessionsSectionProps {
  sessions: SessionInfoResponse[]
}

function getDeviceIcon(deviceTitle: string) {
  if (/客户端/.test(deviceTitle)) {
    return <MusicIcon />
  }
  if (/iOS|Android/.test(deviceTitle)) {
    return <SmartphoneIcon />
  }
  return <LaptopIcon />
}

export function SessionsSection({ sessions }: SessionsSectionProps) {
  const router = useRouter()
  const doRevokeSession = useServerFn(revokeSessionFn)
  const doRevokeOtherSessions = useServerFn(revokeOtherSessionsFn)
  const { hiddenIds, schedule, cancelAll } = useUndoableAction()

  const [confirmOthersOpen, setConfirmOthersOpen] = useState(false)
  const [revokeOthersPending, setRevokeOthersPending] = useState(false)

  const visibleSessions = sessions.filter((item) => !hiddenIds.has(item.id))
  const visibleOtherCount = visibleSessions.filter(
    (item) => !item.isCurrent,
  ).length

  const handleRevokeSession = (item: SessionInfoResponse) => {
    const device = parseDeviceLabel(item.userAgent)
    let errorMessage: string | null = null

    schedule({
      id: item.id,
      title: `已下线「${device.title}」`,
      onCommit: async () => {
        const result = await doRevokeSession({ data: { id: item.id } })
        if (!result.ok) {
          errorMessage = formatAuthError(result.error)
          return false
        }
        await router.invalidate()
        return true
      },
      onError: (error) => {
        toastManager.add({
          title: '下线失败',
          description:
            errorMessage ??
            formatClientError(error, '移除设备会话失败，请稍后重试'),
          type: 'error',
        })
      },
    })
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
      // 请求成功后再清理挂起的单设备撤销，避免列表项短暂闪回。
      cancelAll()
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
      <PageSection
        description={`共 ${visibleSessions.length} 台设备保持登录`}
        title="登录设备"
      >
        <div className="flex flex-col gap-3">
          {visibleSessions.length === 0 ? (
            <div className="rounded-[20px] bg-card">
              <Empty className="py-10 md:py-12">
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
            <SegmentedList>
              {visibleSessions.map((item) => {
                const device = parseDeviceLabel(item.userAgent)
                return (
                  <SegmentedListItem
                    description={
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {item.ipAddress && (
                          <span className="font-mono text-xs">
                            {item.ipAddress}
                          </span>
                        )}
                        <span className="tabular-nums">
                          {formatDateTime(item.lastUsedAt)}
                        </span>
                      </span>
                    }
                    icon={getDeviceIcon(device.title)}
                    key={item.id}
                    title={device.title}
                    trailing={
                      item.isCurrent ? (
                        <Badge variant="success">当前设备</Badge>
                      ) : (
                        <Button
                          onClick={() => handleRevokeSession(item)}
                          size="sm"
                          type="button"
                          variant="destructive-outline"
                        >
                          下线
                        </Button>
                      )
                    }
                  />
                )
              })}
            </SegmentedList>
          )}

          {visibleOtherCount > 0 && (
            <div className="flex justify-end">
              <Button
                onClick={() => setConfirmOthersOpen(true)}
                size="sm"
                type="button"
                variant="destructive-outline"
              >
                登出其他设备
              </Button>
            </div>
          )}
        </div>
      </PageSection>

      <AlertDialog
        onOpenChange={setConfirmOthersOpen}
        open={confirmOthersOpen}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>登出其他全部设备？</AlertDialogTitle>
            <AlertDialogDescription>
              将立即移除除当前设备外的 {visibleOtherCount}{' '}
              台已登录设备，这些设备需要重新输入密码登录。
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
