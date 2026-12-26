import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type {
  AlbumDetailResponse,
  AlbumPageResponse,
  ArtistDetailResponse,
  ArtistPageResponse,
  GenreListResponse,
  GenreResponse,
  LyricsListResponse,
  SearchResponse,
  TrackDetailResponse,
  TrackMetadata,
  TrackPageResponse,
} from '@miusk/shared'
import { authenticatedKtorFetch, runAuthed } from './authed-ktor'
import type { ApiResult } from './authed-ktor'

const idSchema = z.object({
  id: z.string().min(1),
})

const queryAlbumsSchema = z
  .object({
    artistId: z.string().min(1).optional(),
    genreId: z.string().min(1).optional(),
    year: z.number().int().min(1).max(9999).optional(),
    sort: z.enum(['title', 'year', 'artist', 'recent', 'tracks', 'random']).optional(),
    order: z.enum(['asc', 'desc']).optional(),
    limit: z.number().int().min(1).max(500).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .optional()

const queryArtistsSchema = z
  .object({
    sort: z.enum(['name', 'tracks', 'albums', 'recent']).optional(),
    order: z.enum(['asc', 'desc']).optional(),
    limit: z.number().int().min(1).max(500).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .optional()

const queryTracksSchema = z
  .object({
    libraryId: z.string().min(1).optional(),
    albumId: z.string().min(1).optional(),
    artistId: z.string().min(1).optional(),
    genreId: z.string().min(1).optional(),
    q: z.string().optional(),
    includeMissing: z.boolean().optional(),
    sort: z
      .enum([
        'title',
        'artist',
        'year',
        'duration',
        'recent',
        'tracknumber',
        'bitrate',
        'random',
      ])
      .optional(),
    order: z.enum(['asc', 'desc']).optional(),
    limit: z.number().int().min(1).max(500).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .optional()

const searchCatalogSchema = z.object({
  q: z.string(),
  type: z.enum(['TRACK', 'ALBUM', 'ARTIST']).optional(),
  limit: z.number().int().min(1).max(100).optional(),
})

function appendParam(
  params: URLSearchParams,
  key: string,
  value: string | number | boolean | undefined,
): void {
  if (value === undefined || value === '') return
  params.set(key, String(value))
}

export const queryAlbumsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => queryAlbumsSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<AlbumPageResponse>> =>
    runAuthed(() => {
      const params = new URLSearchParams()
      if (data) {
        appendParam(params, 'artistId', data.artistId)
        appendParam(params, 'genreId', data.genreId)
        appendParam(params, 'year', data.year)
        appendParam(params, 'sort', data.sort)
        appendParam(params, 'order', data.order)
        appendParam(params, 'limit', data.limit)
        appendParam(params, 'offset', data.offset)
      }
      const query = params.toString()
      return authenticatedKtorFetch<AlbumPageResponse>(
        `/api/v1/albums${query ? `?${query}` : ''}`,
      )
    }),
  )

export const getAlbumDetailFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<AlbumDetailResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<AlbumDetailResponse>(
        `/api/v1/albums/${encodeURIComponent(data.id)}`,
      ),
    ),
  )

export const queryArtistsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => queryArtistsSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<ArtistPageResponse>> =>
    runAuthed(() => {
      const params = new URLSearchParams()
      if (data) {
        appendParam(params, 'sort', data.sort)
        appendParam(params, 'order', data.order)
        appendParam(params, 'limit', data.limit)
        appendParam(params, 'offset', data.offset)
      }
      const query = params.toString()
      return authenticatedKtorFetch<ArtistPageResponse>(
        `/api/v1/artists${query ? `?${query}` : ''}`,
      )
    }),
  )

export const getArtistDetailFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<ArtistDetailResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<ArtistDetailResponse>(
        `/api/v1/artists/${encodeURIComponent(data.id)}`,
      ),
    ),
  )

export const queryTracksFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => queryTracksSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<TrackPageResponse>> =>
    runAuthed(() => {
      const params = new URLSearchParams()
      if (data) {
        appendParam(params, 'libraryId', data.libraryId)
        appendParam(params, 'albumId', data.albumId)
        appendParam(params, 'artistId', data.artistId)
        appendParam(params, 'genreId', data.genreId)
        appendParam(params, 'q', data.q?.trim())
        if (data.includeMissing !== undefined) {
          params.set('includeMissing', String(data.includeMissing))
        }
        appendParam(params, 'sort', data.sort)
        appendParam(params, 'order', data.order)
        appendParam(params, 'limit', data.limit)
        appendParam(params, 'offset', data.offset)
      }
      const query = params.toString()
      return authenticatedKtorFetch<TrackPageResponse>(
        `/api/v1/tracks${query ? `?${query}` : ''}`,
      )
    }),
  )

export const getTrackDetailFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<TrackDetailResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<TrackDetailResponse>(
        `/api/v1/tracks/${encodeURIComponent(data.id)}`,
      ),
    ),
  )

export const getTrackLyricsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<LyricsListResponse>> =>
    runAuthed(() =>
      authenticatedKtorFetch<LyricsListResponse>(
        `/api/v1/tracks/${encodeURIComponent(data.id)}/lyrics`,
      ),
    ),
  )

export const listGenresFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiResult<GenreResponse[]>> =>
    runAuthed(async () => {
      const response = await authenticatedKtorFetch<GenreListResponse>('/api/v1/genres')
      return response.genres
    }),
)

export const searchCatalogFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => searchCatalogSchema.parse(input))
  .handler(async ({ data }): Promise<ApiResult<SearchResponse>> =>
    runAuthed(() => {
      const params = new URLSearchParams()
      params.set('q', data.q.trim())
      appendParam(params, 'type', data.type)
      appendParam(params, 'limit', data.limit)
      return authenticatedKtorFetch<SearchResponse>(`/api/v1/search?${params.toString()}`)
    }),
  )

const metadataPatchSchema = z.object({
  targetAlbumId: z.string().optional(),
  revision: z.number().int(),
  changes: z.record(z.string(), z.union([z.string(), z.number().int(), z.array(z.string())])),
  clear: z.array(z.string()),
  lock: z.array(z.string()),
  unlock: z.array(z.string()),
  restore: z.array(z.string()),
})

type MetadataBatch = Record<string, TrackMetadata>

export const loadTagBatchFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ ids: z.array(z.string()).min(1).max(500) }).parse(input),
  )
  .handler(async ({ data }): Promise<ApiResult<MetadataBatch>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MetadataBatch>('/api/v1/tracks/metadata/batch', {
        method: 'POST',
        body: data,
      }),
    ),
  )

export const saveTagBatchFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        patches: z.record(z.string(), metadataPatchSchema),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<ApiResult<MetadataBatch>> =>
    runAuthed(() =>
      authenticatedKtorFetch<MetadataBatch>('/api/v1/tracks/metadata/batch', {
        method: 'PATCH',
        body: data,
      }),
    ),
  )
