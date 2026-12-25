import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission } from '@miusk/shared'
import { ArtistDetailPage } from '@/features/music/artist-detail-page'
import { unwrapResult } from '@/lib/loader-result'
import { getArtistDetailFn } from '@/server/catalog.functions'

export const Route = createFileRoute('/_authenticated/artists/$artistId')({
  beforeLoad: ({ context }) => {
    if (!hasPermission(context.user, 'LIBRARY_READ')) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async ({ params }) => {
    const res = await getArtistDetailFn({ data: { id: params.artistId } })
    return unwrapResult(res, `/artists/${params.artistId}`)
  },
  head: ({ loaderData }) =>
    loaderData?.artist?.name
      ? { meta: [{ title: `${loaderData.artist.name} · Miusk` }] }
      : {},
  component: ArtistDetailRouteComponent,
})

function ArtistDetailRouteComponent() {
  const detail = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  return <ArtistDetailPage detail={detail} user={user} />
}
