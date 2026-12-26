import { createFileRoute } from '@tanstack/react-router'
import { authenticatedRawFetch } from '@/server/authed-ktor'

export const Route = createFileRoute('/api/avatars/$id')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const response = await authenticatedRawFetch(
          `/api/v1/auth/avatars/${encodeURIComponent(params.id)}`,
          { signal: request.signal },
        )
        if (response.status !== 200) {
          await response.body?.cancel()
          return new Response(null, { status: response.status })
        }
        return new Response(response.body, {
          headers: {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'private, no-cache',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      },
    },
  },
})
