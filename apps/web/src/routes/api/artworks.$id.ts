import { createFileRoute } from '@tanstack/react-router'
import { authenticatedRawFetch } from '@/server/authed-ktor'

const FORWARDED_ARTWORK_HEADERS = [
  'content-type',
  'etag',
  'cache-control',
  'x-content-type-options',
  'content-security-policy',
  'content-disposition',
] as const

export const Route = createFileRoute('/api/artworks/$id')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const headers: Record<string, string> = {}
        const ifNoneMatch = request.headers.get('if-none-match')
        if (ifNoneMatch) {
          headers['If-None-Match'] = ifNoneMatch
        }

        const upstream = await authenticatedRawFetch(
          `/api/v1/artworks/${encodeURIComponent(params.id)}`,
          { headers, signal: request.signal },
        )

        if (upstream.status === 304) {
          const responseHeaders = new Headers()
          for (const key of ['etag', 'cache-control'] as const) {
            const value = upstream.headers.get(key)
            if (value) responseHeaders.set(key, value)
          }
          return new Response(null, { status: 304, headers: responseHeaders })
        }

        if (!upstream.ok) {
          return new Response(null, { status: upstream.status })
        }

        const responseHeaders = new Headers()
        for (const key of FORWARDED_ARTWORK_HEADERS) {
          const value = upstream.headers.get(key)
          if (value) responseHeaders.set(key, value)
        }
        return new Response(upstream.body, {
          status: 200,
          headers: responseHeaders,
        })
      },
    },
  },
})
