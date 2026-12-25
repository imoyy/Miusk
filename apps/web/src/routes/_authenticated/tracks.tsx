import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission } from '@miusk/shared'
import type { BrowseScope, SortOrder } from '@/features/music/albums-page'
import {
  TRACKS_PAGE_SIZE,
  TracksPage,
} from '@/features/music/tracks-page'
import type { TrackSort, TracksSearchParams } from '@/features/music/tracks-page'
import { unwrapResult } from '@/lib/loader-result'
import { listGenresFn, queryTracksFn } from '@/server/catalog.functions'
import { listLibrariesFn } from '@/server/library.functions'

function sanitizeSort(raw: unknown): TrackSort | undefined {
  if (
    raw === 'title' ||
    raw === 'artist' ||
    raw === 'year' ||
    raw === 'duration' ||
    raw === 'bitrate' ||
    raw === 'recent'
  ) {
    return raw
  }
  return undefined
}

function sanitizeOrder(raw: unknown): SortOrder | undefined {
  return raw === 'asc' || raw === 'desc' ? raw : undefined
}

function sanitizeScope(raw: unknown): BrowseScope | undefined {
  return raw === 'all' || raw === 'favorites' ? raw : undefined
}

export const Route = createFileRoute('/_authenticated/tracks')({
  validateSearch: (search: Record<string, unknown>): TracksSearchParams => {
    const rawPage = Number(search.page)
    return {
      q: typeof search.q === 'string' && search.q.trim() ? search.q : undefined,
      libraryId:
        typeof search.libraryId === 'string' && search.libraryId
          ? search.libraryId
          : undefined,
      genreId:
        typeof search.genreId === 'string' && search.genreId
          ? search.genreId
          : undefined,
      sort: sanitizeSort(search.sort),
      order: sanitizeOrder(search.order),
      scope: sanitizeScope(search.scope),
      page: Number.isInteger(rawPage) && rawPage > 1 ? rawPage : undefined,
    }
  },
  loaderDeps: ({ search }) => search,
  beforeLoad: ({ context }) => {
    if (!hasPermission(context.user, 'LIBRARY_READ')) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async ({ deps }) => {
    const sort = deps.sort ?? 'title'
    const order =
      deps.order ??
      (sort === 'recent' || sort === 'year' || sort === 'bitrate'
        ? 'desc'
        : 'asc')
    const page = deps.page ?? 1
    const offset = (page - 1) * TRACKS_PAGE_SIZE

    const [tracksRes, librariesRes, genresRes] = await Promise.all([
      queryTracksFn({
        data: {
          q: deps.q?.trim() || undefined,
          libraryId: deps.libraryId,
          genreId: deps.genreId,
          sort,
          order,
          limit: TRACKS_PAGE_SIZE,
          offset,
        },
      }),
      listLibrariesFn(),
      listGenresFn(),
    ])

    const trackPage = unwrapResult(tracksRes, '/tracks')
    const libraries = unwrapResult(librariesRes, '/tracks')
    const genres = unwrapResult(genresRes, '/tracks')
    return {
      tracks: trackPage.items,
      total: trackPage.total,
      libraries,
      genres,
    }
  },
  component: TracksRouteComponent,
})

function TracksRouteComponent() {
  const { tracks, total, libraries, genres } = Route.useLoaderData()
  const search = Route.useSearch()
  const { user } = Route.useRouteContext()
  return (
    <TracksPage
      genres={genres}
      libraries={libraries}
      search={search}
      total={total}
      tracks={tracks}
      user={user}
    />
  )
}
