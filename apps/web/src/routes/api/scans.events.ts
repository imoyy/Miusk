import { createFileRoute } from '@tanstack/react-router'
import { authenticatedRawFetch } from '@/server/authed-ktor'

export const Route = createFileRoute('/api/scans/events')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const libraryId = url.searchParams.get('libraryId')?.trim()
        const targetPath = libraryId
          ? `/api/v1/libraries/scans/events?libraryId=${encodeURIComponent(libraryId)}`
          : '/api/v1/libraries/scans/events'

        const upstream = await authenticatedRawFetch(targetPath, {
          headers: { Accept: 'text/event-stream' },
          signal: request.signal,
        })

        if (!upstream.ok) {
          return new Response(null, { status: upstream.status })
        }

        return new Response(upstream.body, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          },
        })
      },
    },
  },
})
