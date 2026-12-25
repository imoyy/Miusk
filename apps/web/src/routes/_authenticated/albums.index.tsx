import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission } from '@miusk/shared'
import {
  ALBUMS_PAGE_SIZE,
  AlbumsPage,
} from '@/features/music/albums-page'
import type {
  AlbumSort,
  AlbumsSearchParams,
  BrowseScope,
  SortOrder,
} from '@/features/music/albums-page'
import { unwrapResult } from '@/lib/loader-result'
import {
  listGenresFn,
  queryAlbumsFn,
  searchCatalogFn,
} from '@/server/catalog.functions'

function sanitizeSort(raw: unknown): AlbumSort | undefined {
  if (
    raw === 'title' ||
    raw === 'artist' ||
    raw === 'year' ||
    raw === 'tracks' ||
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

export const Route = createFileRoute('/_authenticated/albums/')({
  validateSearch: (search: Record<string, unknown>): AlbumsSearchParams => {
    const rawPage = Number(search.page)
    return {
      q: typeof search.q === 'string' && search.q.trim() ? search.q : undefined,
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
    const queryText = deps.q?.trim()
    const sort = deps.sort ?? 'title'
    const order =
      deps.order ?? (sort === 'recent' || sort === 'year' ? 'desc' : 'asc')
    const page = deps.page ?? 1
    const offset = (page - 1) * ALBUMS_PAGE_SIZE

    const [genresRes, catalogRes] = await Promise.all([
      listGenresFn(),
      queryText
        ? searchCatalogFn({
            data: { q: queryText, type: 'ALBUM', limit: 60 },
          })
        : queryAlbumsFn({
            data: {
              genreId: deps.genreId,
              sort,
              order,
              limit: ALBUMS_PAGE_SIZE,
              offset,
            },
          }),
    ])

    const genres = unwrapResult(genresRes, '/albums')
    if (queryText) {
      const searchResult = unwrapResult(
        catalogRes as Awaited<ReturnType<typeof searchCatalogFn>>,
        '/albums',
      )
      return {
        albums: searchResult.albums,
        total: searchResult.albums.length,
        genres,
      }
    }

    const pageResult = unwrapResult(
      catalogRes as Awaited<ReturnType<typeof queryAlbumsFn>>,
      '/albums',
    )
    return {
      albums: pageResult.items,
      total: pageResult.total,
      genres,
    }
  },
  component: AlbumsRouteComponent,
})

function AlbumsRouteComponent() {
  const { albums, total, genres } = Route.useLoaderData()
  const search = Route.useSearch()
  return (
    <AlbumsPage
      albums={albums}
      genres={genres}
      search={search}
      total={total}
    />
  )
}
