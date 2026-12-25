import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type {
  ArtistSplitConfig,
  CreateLibraryRequest,
  LibraryListResponse,
  LibraryResponse,
  LibraryStatsResponse,
  MessageResponse,
  ScanJobDetailResponse,
  ScanJobListResponse,
  ScanJobResponse,
  TrackPageResponse,
  TriggerScanRequest,
  UpdateLibraryRequest,
} from '@miusk/shared'
import { authenticatedKtorFetch, runAuthed } from './authed-ktor'
import type { ApiResult } from './authed-ktor'

const idSchema = z.object({
  id: z.string().min(1),
})

const createLibrarySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, '请输入曲库名称')
    .max(128, '曲库名称最多 128 个字符'),
  rootUri: z
    .string()
    .trim()
    .min(1, '请输入本地目录路径')
    .max(1024, '目录路径过长'),
  isReadonly: z.boolean(),
  isEnabled: z.boolean(),
})

const updateLibrarySchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, '曲库名称不能为空')
    .max(128, '曲库名称最多 128 个字符')
    .optional(),
  rootUri: z
    .string()
    .trim()
    .min(1, '目录路径不能为空')
    .max(1024, '目录路径过长')
    .optional(),
  isReadonly: z.boolean().optional(),
  isEnabled: z.boolean().optional(),
})

function isValidRelativeSubPath(value: string): boolean {
  if (value.startsWith('/') || value.startsWith('\\')) return false
  if (/^[a-zA-Z]:/.test(value)) return false
  const segments = value.split(/[\\/]+/)
  return !segments.some((segment) => segment === '..')
}

const triggerScanSchema = z
  .object({
    libraryId: z.string().min(1),
    scanType: z.enum(['INCREMENTAL', 'FULL', 'TARGET_PATH']),
    targetSubPath: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.scanType === 'TARGET_PATH') {
      const subPath = data.targetSubPath ?? ''
      if (!subPath) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetSubPath'],
          message: '请输入曲库内的相对子目录路径',
        })
      } else if (!isValidRelativeSubPath(subPath)) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetSubPath'],
          message: '子目录必须是曲库根目录内的相对路径，不能包含 .. 或盘符',
        })
      }
    }
  })

const listScanJobsSchema = z
  .object({
    libraryId: z.string().min(1).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  })
  .optional()

const scanJobDetailSchema = z.object({
  jobId: z.string().min(1),
})

const artistSplitConfigSchema = z.object({
  enabled: z.boolean(),
  separators: z.array(z.string().min(1).max(32)),
  whitelist: z.array(z.string().trim().min(1).max(128)),
  splitBracketedFeatures: z.boolean(),
})

const listRecentTracksSchema = z
  .object({
    limit: z.number().int().min(1).max(50).optional(),
  })
  .optional()

export const getLibraryStatsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<LibraryStatsResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<LibraryStatsResponse>('/api/v1/library/stats'),
    ),
)

export const listLibrariesFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<LibraryResponse[]>> =>
    runAuthed(async () => {
      const response = await authenticatedKtorFetch<LibraryListResponse>(
        '/api/v1/libraries',
      )
      return response.libraries
    }),
)

export const createLibraryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => createLibrarySchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<LibraryResponse>> =>
    runAuthed(() => {
      const payload: CreateLibraryRequest = {
        name: data.name,
        sourceType: 'LOCAL_FS',
        rootUri: data.rootUri,
        isReadonly: data.isReadonly,
        isEnabled: data.isEnabled,
      }
      return authenticatedKtorFetch<LibraryResponse>('/api/v1/libraries', {
        method: 'POST',
        body: payload,
      })
    }),
  )

export const updateLibraryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => updateLibrarySchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<LibraryResponse>> =>
    runAuthed(() => {
      const payload: UpdateLibraryRequest = {
        name: data.name,
        rootUri: data.rootUri,
        isReadonly: data.isReadonly,
        isEnabled: data.isEnabled,
      }
      return authenticatedKtorFetch<LibraryResponse>(
        `/api/v1/libraries/${encodeURIComponent(data.id)}`,
        {
          method: 'PATCH',
          body: payload,
        },
      )
    }),
  )

export const deleteLibraryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/libraries/${encodeURIComponent(data.id)}`,
        { method: 'DELETE' },
      ),
    ),
  )

export const triggerScanFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => triggerScanSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<ScanJobResponse>> =>
    runAuthed(() => {
      const payload: TriggerScanRequest = {
        scanType: data.scanType,
        targetSubPath:
          data.scanType === 'TARGET_PATH' ? data.targetSubPath || null : null,
      }
      return authenticatedKtorFetch<ScanJobResponse>(
        `/api/v1/libraries/${encodeURIComponent(data.libraryId)}/scan`,
        {
          method: 'POST',
          body: payload,
        },
      )
    }),
  )

export const cancelScanFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/libraries/${encodeURIComponent(data.id)}/scan/cancel`,
        { method: 'POST' },
      ),
    ),
  )

export const listScanJobsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => listScanJobsSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<ScanJobListResponse>> =>
    runAuthed(() => {
      const params = new URLSearchParams()
      if (data?.libraryId) params.set('libraryId', data.libraryId)
      if (data?.limit) params.set('limit', String(data.limit))
      const query = params.toString()
      return authenticatedKtorFetch<ScanJobListResponse>(
        `/api/v1/libraries/scans${query ? `?${query}` : ''}`,
      )
    }),
  )

export const getScanJobDetailFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => scanJobDetailSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<ScanJobDetailResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<ScanJobDetailResponse>(
        `/api/v1/libraries/scans/${encodeURIComponent(data.jobId)}?includeIssues=true&issuesLimit=200`,
      ),
    ),
  )

export const getArtistSplitConfigFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<ArtistSplitConfig>> =>
    runAuthed(() =>
      authenticatedKtorFetch<ArtistSplitConfig>(
        '/api/v1/libraries/settings/artist-split',
      ),
    ),
)

export const updateArtistSplitConfigFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => artistSplitConfigSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<ArtistSplitConfig>> =>
    runAuthed(() =>
      authenticatedKtorFetch<ArtistSplitConfig>(
        '/api/v1/libraries/settings/artist-split',
        {
          method: 'PUT',
          body: data,
        },
      ),
    ),
  )

export const rebuildSearchIndexFn = createServerFn({ method: 'POST' }).handler(
  async (): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>('/api/v1/library/search/rebuild', {
        method: 'POST',
      }),
    ),
)

export const listRecentTracksFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => listRecentTracksSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<TrackPageResponse>> =>
    runAuthed(() => {
      const limit = data?.limit ?? 8
      return authenticatedKtorFetch<TrackPageResponse>(
        `/api/v1/tracks?sort=recent&order=desc&limit=${limit}`,
      )
    }),
  )
