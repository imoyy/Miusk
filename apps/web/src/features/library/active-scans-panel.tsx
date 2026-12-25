import { formatScanPhase } from '@miusk/shared'
import type { LibraryResponse, ScanProgressEvent } from '@miusk/shared'
import StopIcon from '~icons/material-symbols/stop-rounded'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { SegmentedList } from '@/components/ui/segmented-list'

interface ActiveScansPanelProps {
  activeScans: ScanProgressEvent[]
  libraries: LibraryResponse[]
  canScan: boolean
  cancellingIds: ReadonlySet<string>
  onStopScan: (libraryId: string) => void
}

export function ActiveScansPanel({
  activeScans,
  libraries,
  canScan,
  cancellingIds,
  onStopScan,
}: ActiveScansPanelProps) {
  if (activeScans.length === 0) return null

  const nameById = new Map(libraries.map((lib) => [lib.id, lib.name]))

  return (
    <section aria-label="正在进行的扫描" className="flex flex-col gap-2">
      <SegmentedList>
        {activeScans.map((scan) => {
          const libName = nameById.get(scan.libraryId) ?? '音乐库'
          const hasTotal = scan.totalFiles > 0
          const percent = hasTotal
            ? Math.min(100, Math.round((scan.scannedFiles / scan.totalFiles) * 100))
            : null
          const isCancelling = cancellingIds.has(scan.libraryId)

          return (
            <li data-slot="segmented-list-item" key={scan.jobId}>
              <div className="flex flex-col gap-3 rounded-[4px] bg-card px-4 py-4 text-card-foreground in-[li:first-child]:rounded-t-[20px] in-[li:last-child]:rounded-b-[20px]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 animate-pulse rounded-full bg-primary"
                    />
                    <span className="truncate font-medium text-sm">
                      {libName}
                    </span>
                    <Badge size="sm" variant="selected">
                      {formatScanPhase(scan.phase)}
                    </Badge>
                    {percent !== null && (
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {percent}%
                      </span>
                    )}
                  </div>

                  {canScan && (
                    <Button
                      loading={isCancelling}
                      onClick={() => onStopScan(scan.libraryId)}
                      size="sm"
                      type="button"
                      variant="destructive-outline"
                    >
                      <StopIcon aria-hidden="true" />
                      停止扫描
                    </Button>
                  )}
                </div>

                <Progress
                  aria-label={`${libName} 扫描进度`}
                  value={percent}
                />

                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-muted-foreground text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                    <span>
                      已处理 {scan.scannedFiles}
                      {hasTotal ? ` / ${scan.totalFiles}` : ''}
                    </span>
                    <span>新增 {scan.addedCount}</span>
                    <span>更新 {scan.updatedCount}</span>
                    {scan.missingCount > 0 && (
                      <span>缺失 {scan.missingCount}</span>
                    )}
                    {scan.errorCount > 0 && (
                      <span className="text-destructive-foreground">
                        异常 {scan.errorCount}
                      </span>
                    )}
                  </div>

                  {(scan.currentPath || scan.message) && (
                    <span
                      className="max-w-full truncate font-mono sm:max-w-md"
                      title={scan.currentPath ?? scan.message ?? undefined}
                    >
                      {scan.currentPath ?? scan.message}
                    </span>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </SegmentedList>
    </section>
  )
}
