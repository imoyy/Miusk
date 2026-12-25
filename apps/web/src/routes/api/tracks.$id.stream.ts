import { createFileRoute } from '@tanstack/react-router'
import { authenticatedRawFetch } from '@/server/authed-ktor'

const FORWARDED_REQUEST_HEADERS = [
  'range',
  'if-none-match',
  'if-modified-since',
  'if-range',
] as const

const FORWARDED_RESPONSE_HEADERS = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'etag',
  'cache-control',
  'last-modified',
  'content-disposition',
] as const

async function handleAudioProxy(
  request: Request,
  trackId: string,
  method: 'GET' | 'HEAD',
): Promise<Response> {
  const headers: Record<string, string> = {}
  for (const key of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(key)
    if (value) headers[key] = value
  }

  const upstream = await authenticatedRawFetch(
    `/api/v1/tracks/${encodeURIComponent(trackId)}/stream`,
    { method, headers, signal: request.signal },
  )

  const responseHeaders = new Headers()
  for (const key of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(key)
    if (value) responseHeaders.set(key, value)
  }

  if (method === 'HEAD' || upstream.status === 304 || upstream.status === 416) {
    return new Response(null, {
      status: upstream.status,
      headers: responseHeaders,
    })
  }

  if (upstream.status === 200 || upstream.status === 206) {
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    })
  }

  return new Response(null, { status: upstream.status })
}

export const Route = createFileRoute('/api/tracks/$id/stream')({
  server: {
    handlers: {
      GET: ({ request, params }) => handleAudioProxy(request, params.id, 'GET'),
      HEAD: ({ request, params }) =>
        handleAudioProxy(request, params.id, 'HEAD'),
    },
  },
})
