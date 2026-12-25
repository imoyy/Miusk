import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission } from '@miusk/shared'
import { PlaylistDetailPage } from '@/features/music/playlist-detail-page'
import { unwrapResult } from '@/lib/loader-result'
import { getPlaylistDetailFn } from '@/server/collection.functions'

export const Route = createFileRoute('/_authenticated/playlists/$playlistId')({
  beforeLoad: ({ context }) => {
    if (!hasPermission(context.user, 'LIBRARY_READ')) {
      throw redirect({ to: '/forbidden' })
    }
  },
  loader: async ({ params }) => {
    const res = await getPlaylistDetailFn({ data: { id: params.playlistId } })
    return unwrapResult(res, `/playlists/${params.playlistId}`)
  },
  head: ({ loaderData }) =>
    loaderData?.playlist?.name
      ? { meta: [{ title: `${loaderData.playlist.name} · Miusk` }] }
      : {},
  component: PlaylistDetailRouteComponent,
})

function PlaylistDetailRouteComponent() {
  const detail = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  return <PlaylistDetailPage detail={detail} user={user} />
}
