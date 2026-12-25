import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission } from '@miusk/shared'
import { AlbumDetailPage } from '@/features/music/album-detail-page'
import { unwrapResult } from '@/lib/loader-result'
import { getAlbumDetailFn } from '@/server/catalog.functions'

export const Route = createFileRoute('/_authenticated/albums/$albumId')({
  beforeLoad: ({ context }) => {
    if (!hasPermission(context.user, 'LIBRARY_READ')) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async ({ params }) => {
    const res = await getAlbumDetailFn({ data: { id: params.albumId } })
    return unwrapResult(res, `/albums/${params.albumId}`)
  },
  head: ({ loaderData }) =>
    loaderData?.album?.title
      ? { meta: [{ title: `${loaderData.album.title} · Miusk` }] }
      : {},
  component: AlbumDetailRouteComponent,
})

function AlbumDetailRouteComponent() {
  const detail = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  return <AlbumDetailPage detail={detail} user={user} />
}
