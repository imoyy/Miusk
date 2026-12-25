import { useCallback, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type {
  ArtistSplitConfig,
  LibraryResponse,
  ScanJobResponse,
  ScanProgressEvent,
} from '@miusk/shared'
import {
  ConnectedButtonGroup,
  ConnectedButtonGroupItem,
} from '@/components/ui/button-group'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import { cancelScanFn } from '@/server/library.functions'
import { ActiveScansPanel } from './active-scans-panel'
import { LibrarySourcesSection } from './library-sources-section'
import { ScanJobsSection } from './scan-jobs-section'
import { ScanRulesSection } from './scan-rules-section'
import { useScanEvents } from './use-scan-events'

export type LibrariesTab = 'sources' | 'scans' | 'rules'

interface LibrariesPageProps {
  libraries: LibraryResponse[]
  scanJobs: ScanJobResponse[]
  initialActiveScans: ScanProgressEvent[]
  artistSplitConfig: ArtistSplitConfig | null
  canScan: boolean
  canAdmin: boolean
  tab?: LibrariesTab
  jobId?: string
}

export function LibrariesPage({
  libraries,
  scanJobs,
  initialActiveScans,
  artistSplitConfig,
  canScan,
  canAdmin,
  tab,
  jobId,
}: LibrariesPageProps) {
  const router = useRouter()
  const doCancelScan = useServerFn(cancelScanFn)
  const [cancellingIds, setCancellingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )

  const activeTab: LibrariesTab =
    tab === 'scans' && canScan ? 'scans' : tab === 'rules' ? 'rules' : 'sources'

  const handleScanTerminal = useCallback(
    (event: ScanProgressEvent) => {
      const libName =
        libraries.find((lib) => lib.id === event.libraryId)?.name ?? '音乐库'
      if (event.status === 'FAILED') {
        toastManager.add({
          title: `${libName} 扫描失败`,
          description: event.message ?? '请在扫描记录中查看详情。',
          type: 'error',
        })
      } else if (event.status === 'CANCELLED') {
        toastManager.add({
          title: `已停止扫描「${libName}」`,
          description: `已处理 ${event.scannedFiles} 个文件。`,
          type: 'info',
        })
      } else {
        toastManager.add({
          title: `${libName} 扫描完成`,
          description: `新增 ${event.addedCount}，更新 ${event.updatedCount}${event.errorCount > 0 ? `，异常 ${event.errorCount}` : ''}。`,
          type: event.errorCount > 0 ? 'warning' : 'success',
        })
      }
      void router.invalidate()
    },
    [libraries, router],
  )

  const handleSnapshotSync = useCallback(() => {
    void router.invalidate()
  }, [router])

  const { activeScans, activeScanByLibrary } = useScanEvents({
    enabled: canScan,
    initialActiveScans,
    onScanTerminal: handleScanTerminal,
    onSnapshotSync: handleSnapshotSync,
  })

  const handleStopScan = async (libraryId: string) => {
    setCancellingIds((prev) => new Set(prev).add(libraryId))
    try {
      const result = await doCancelScan({ data: { id: libraryId } })
      if (!result.ok) {
        toastManager.add({
          title: '停止扫描失败',
          description: formatLibraryError(result.error),
          type: 'error',
        })
        return
      }
      toastManager.add({
        title: '已请求停止扫描',
        type: 'info',
      })
    } catch (error) {
      toastManager.add({
        title: '停止扫描失败',
        description: formatClientError(error, '停止扫描失败，请稍后重试'),
        type: 'error',
      })
    } finally {
      setCancellingIds((prev) => {
        const next = new Set(prev)
        next.delete(libraryId)
        return next
      })
    }
  }

  const handleTabChange = (nextTab: LibrariesTab) => {
    void router.navigate({
      to: '/libraries',
      search: { tab: nextTab },
      replace: true,
    })
  }

  const handleClearJobId = () => {
    void router.navigate({
      to: '/libraries',
      search: { tab: 'scans' },
      replace: true,
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <ConnectedButtonGroup<LibrariesTab>
        aria-label="曲库管理分类"
        onValueChange={handleTabChange}
        value={activeTab}
      >
        <ConnectedButtonGroupItem value="sources">
          曲库目录
        </ConnectedButtonGroupItem>
        {canScan && (
          <ConnectedButtonGroupItem value="scans">
            扫描记录
          </ConnectedButtonGroupItem>
        )}
        <ConnectedButtonGroupItem value="rules">
          {canScan ? '扫描规则与索引' : '索引维护'}
        </ConnectedButtonGroupItem>
      </ConnectedButtonGroup>

      {canScan && activeScans.length > 0 && (
        <ActiveScansPanel
          activeScans={activeScans}
          canScan={canScan}
          cancellingIds={cancellingIds}
          libraries={libraries}
          onStopScan={handleStopScan}
        />
      )}

      {activeTab === 'sources' && (
        <LibrarySourcesSection
          activeScanByLibrary={activeScanByLibrary}
          canAdmin={canAdmin}
          canScan={canScan}
          cancellingIds={cancellingIds}
          libraries={libraries}
          onStopScan={handleStopScan}
        />
      )}

      {activeTab === 'scans' && canScan && (
        <ScanJobsSection
          initialJobId={jobId}
          jobs={scanJobs}
          libraries={libraries}
          onClearJobId={handleClearJobId}
        />
      )}

      {activeTab === 'rules' && (
        <ScanRulesSection
          canAdmin={canAdmin}
          canScan={canScan}
          config={artistSplitConfig}
        />
      )}
    </div>
  )
}
