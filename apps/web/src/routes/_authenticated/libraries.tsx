import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission } from '@miusk/shared'
import { LibrariesPage } from '@/features/library/libraries-page'
import type { LibrariesTab } from '@/features/library/libraries-page'
import { unwrapResult } from '@/lib/loader-result'
import {
  getArtistSplitConfigFn,
  listLibrariesFn,
  listScanJobsFn,
} from '@/server/library.functions'

function sanitizeTab(raw: unknown): LibrariesTab {
  if (raw === 'scans') return 'scans'
  if (raw === 'rules') return 'rules'
  return 'sources'
}

export const Route = createFileRoute('/_authenticated/libraries')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: LibrariesTab; jobId?: string } => ({
    tab: search.tab ? sanitizeTab(search.tab) : undefined,
    jobId:
      typeof search.jobId === 'string' && search.jobId
        ? search.jobId
        : undefined,
  }),
  beforeLoad: ({ context }) => {
    const allowed =
      hasPermission(context.user, 'LIBRARY_SCAN') ||
      hasPermission(context.user, 'SYSTEM_ADMIN')
    if (!allowed) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async ({ context }) => {
    const canScan = hasPermission(context.user, 'LIBRARY_SCAN')
    const canAdmin = hasPermission(context.user, 'SYSTEM_ADMIN')

    const [librariesRes, scanJobsRes, splitConfigRes] = await Promise.all([
      listLibrariesFn(),
      canScan ? listScanJobsFn({ data: { limit: 50 } }) : Promise.resolve(null),
      canScan ? getArtistSplitConfigFn() : Promise.resolve(null),
    ])

    const libraries = unwrapResult(librariesRes, '/libraries')
    const scanData = scanJobsRes ? unwrapResult(scanJobsRes, '/libraries') : null
    const artistSplitConfig = splitConfigRes
      ? unwrapResult(splitConfigRes, '/libraries')
      : null

    return {
      libraries,
      scanJobs: scanData?.jobs ?? [],
      initialActiveScans: scanData?.activeScans ?? [],
      artistSplitConfig,
      canScan,
      canAdmin,
    }
  },
  component: LibrariesRouteComponent,
})

function LibrariesRouteComponent() {
  const data = Route.useLoaderData()
  const { tab, jobId } = Route.useSearch()

  return (
    <LibrariesPage
      artistSplitConfig={data.artistSplitConfig}
      canAdmin={data.canAdmin}
      canScan={data.canScan}
      initialActiveScans={data.initialActiveScans}
      jobId={jobId}
      libraries={data.libraries}
      scanJobs={data.scanJobs}
      tab={tab}
    />
  )
}
