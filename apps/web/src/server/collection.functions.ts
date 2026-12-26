import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type {
  CreatePlaylistRequest,
  FavoritesResponse,
  MessageResponse,
  PlayedAlbumPageResponse,
  PlayedTrackPageResponse,
  PlaylistDetailResponse,
  PlaylistListResponse,
  PlaylistResponse,
  ScrobbleRequest,
  UpdatePlaylistRequest,
} from '@miusk/shared'
import { authenticatedKtorFetch, runAuthed } from './authed-ktor'
import type { ApiResult } from './authed-ktor'

const idSchema = z.object({
  id: z.string().min(1),
})

const favoriteTargetSchema = z.object({
  entityType: z.enum(['TRACK', 'ALBUM', 'ARTIST']),
  entityId: z.string().min(1),
})

const scrobbleSchema = z.object({
  trackId: z.string().min(1),
  playedAtMs: z.number().int().optional(),
  submission: z.boolean().optional(),
})

const playStatsQuerySchema = z
  .object({
    limit: z.number().int().min(1).max(100).optional(),
    offset: z.number().int().min(0).optional(),
    libraryId: z.string().min(1).optional(),
  })
  .optional()

function buildPlayStatsPath(
  basePath: string,
  data?: { limit?: number; offset?: number; libraryId?: string },
): string {
  const params = new URLSearchParams()
  if (data?.limit !== undefined) params.set('limit', String(data.limit))
  if (data?.offset !== undefined) params.set('offset', String(data.offset))
  if (data?.libraryId) params.set('libraryId', data.libraryId)
  const query = params.toString()
  return query ? `${basePath}?${query}` : basePath
}

const createPlaylistSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, '请输入歌单名称')
    .max(255, '歌单名称最多 255 个字符'),
  comment: z.string().trim().max(1000, '简介最多 1000 个字符').optional(),
  isPublic: z.boolean().optional(),
  trackIds: z.array(z.string().min(1)).optional(),
})

const updatePlaylistSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, '歌单名称不能为空')
    .max(255, '歌单名称最多 255 个字符')
    .optional(),
  comment: z.string().trim().max(1000, '简介最多 1000 个字符').optional(),
  isPublic: z.boolean().optional(),
  addTrackIds: z.array(z.string().min(1)).optional(),
  removePositions: z.array(z.number().int().min(0)).optional(),
})

export const getFavoritesFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<FavoritesResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<FavoritesResponse>('/api/v1/favorites'),
    ),
)

export const starEntityFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => favoriteTargetSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/favorites/${encodeURIComponent(data.entityType)}/${encodeURIComponent(data.entityId)}`,
        { method: 'POST' },
      ),
    ),
  )

export const unstarEntityFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => favoriteTargetSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/favorites/${encodeURIComponent(data.entityType)}/${encodeURIComponent(data.entityId)}`,
        { method: 'DELETE' },
      ),
    ),
  )

export const scrobbleTrackFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => scrobbleSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() => {
      const payload: ScrobbleRequest = {
        trackId: data.trackId,
        playedAtMs: data.playedAtMs ?? Date.now(),
        submission: data.submission ?? true,
      }
      return authenticatedKtorFetch<MessageResponse>('/api/v1/scrobble', {
        method: 'POST',
        body: payload,
      })
    }),
  )

export const listRecentPlayedTracksFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => playStatsQuerySchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<PlayedTrackPageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<PlayedTrackPageResponse>(
        buildPlayStatsPath('/api/v1/plays/recent/tracks', data),
      ),
    ),
  )

export const listRecentPlayedAlbumsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => playStatsQuerySchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<PlayedAlbumPageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<PlayedAlbumPageResponse>(
        buildPlayStatsPath('/api/v1/plays/recent/albums', data),
      ),
    ),
  )

export const listFrequentPlayedTracksFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => playStatsQuerySchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<PlayedTrackPageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<PlayedTrackPageResponse>(
        buildPlayStatsPath('/api/v1/plays/frequent/tracks', data),
      ),
    ),
  )

export const listFrequentPlayedAlbumsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => playStatsQuerySchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<PlayedAlbumPageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<PlayedAlbumPageResponse>(
        buildPlayStatsPath('/api/v1/plays/frequent/albums', data),
      ),
    ),
  )

export const listPlaylistsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<PlaylistResponse[]>> =>
    runAuthed(async () => {
      const response =
        await authenticatedKtorFetch<PlaylistListResponse>('/api/v1/playlists')
      return response.playlists
    }),
)

export const createPlaylistFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => createPlaylistSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<PlaylistDetailResponse>> =>
    runAuthed(() => {
      const payload: CreatePlaylistRequest = {
        name: data.name,
        comment: data.comment || null,
        isPublic: data.isPublic ?? false,
        trackIds: data.trackIds ?? [],
      }
      return authenticatedKtorFetch<PlaylistDetailResponse>('/api/v1/playlists', {
        method: 'POST',
        body: payload,
      })
    }),
  )

export const getPlaylistDetailFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<PlaylistDetailResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<PlaylistDetailResponse>(
        `/api/v1/playlists/${encodeURIComponent(data.id)}`,
      ),
    ),
  )

export const updatePlaylistFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => updatePlaylistSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<PlaylistDetailResponse>> =>
    runAuthed(() => {
      const payload: UpdatePlaylistRequest = {
        name: data.name,
        comment: data.comment,
        isPublic: data.isPublic,
        addTrackIds: data.addTrackIds,
        removePositions: data.removePositions,
      }
      return authenticatedKtorFetch<PlaylistDetailResponse>(
        `/api/v1/playlists/${encodeURIComponent(data.id)}`,
        {
          method: 'PATCH',
          body: payload,
        },
      )
    }),
  )

export const deletePlaylistFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<MessageResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MessageResponse>(
        `/api/v1/playlists/${encodeURIComponent(data.id)}`,
        { method: 'DELETE' },
      ),
    ),
  )
