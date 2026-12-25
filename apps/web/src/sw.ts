/// <reference lib="webworker" />
import {
  CacheFirst,
  CacheableResponsePlugin,
  ExpirationPlugin,
  NetworkOnly,
  Serwist,
} from 'serwist'
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

const STATIC_CACHE_NAME = 'miusk-static-v1'
const ARTWORKS_CACHE_NAME = 'miusk-artworks-v1'
const PRIVATE_CACHES = [ARTWORKS_CACHE_NAME]
const OFFLINE_FALLBACK_URL = '/offline.html'

const BYPASS_PATHS = ['/api/scans/events', '/api/tracks/', '/_serverFn/']

interface StaticRouteRule {
  condition: { urlPattern: string | URLPattern }
  source: 'network'
}

type InstallEventWithStaticRouting = ExtendableEvent & {
  addRoutes?: (rules: StaticRouteRule | StaticRouteRule[]) => Promise<void>
}

// Chrome 123+ Static Routing API: bypass SW thread entirely for SSE, RPC, and Range audio streams.
self.addEventListener('install', (event) => {
  const routingEvent = event as InstallEventWithStaticRouting
  if (typeof routingEvent.addRoutes !== 'function') return

  routingEvent.waitUntil(
    routingEvent
      .addRoutes([
        { condition: { urlPattern: '/api/scans/events' }, source: 'network' },
        { condition: { urlPattern: '/api/tracks/*' }, source: 'network' },
        { condition: { urlPattern: '/_serverFn/*' }, source: 'network' },
      ])
      .catch(() => {
        // Ignore if pattern syntax is rejected by a browser engine.
      }),
  )
})

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  precacheOptions: {
    cleanupOutdatedCaches: true,
  },
  runtimeCaching: [
    // Never cache authenticated SSR HTML navigations; fall back to offline.html when unreachable.
    {
      matcher: ({ request }) => request.mode === 'navigate',
      handler: new NetworkOnly(),
    },
    // Always pass through SSE, audio Range streams, and Server Functions.
    {
      matcher: ({ url }) =>
        BYPASS_PATHS.some((prefix) => url.pathname.startsWith(prefix)),
      handler: new NetworkOnly(),
    },
    // Runtime cache for hashed assets & font subsets excluded from precache.
    {
      matcher: ({ request, url }) =>
        request.method === 'GET' &&
        url.origin === self.location.origin &&
        (url.pathname.startsWith('/assets/') || url.pathname.endsWith('.woff2')),
      handler: new CacheFirst({
        cacheName: STATIC_CACHE_NAME,
        plugins: [
          new CacheableResponsePlugin({ statuses: [200] }),
          new ExpirationPlugin({
            maxEntries: 120,
            maxAgeSeconds: 30 * 24 * 60 * 60,
          }),
        ],
      }),
    },
    // Authenticated artwork cache (cleared explicitly on logout / user switch).
    {
      matcher: ({ request, url }) =>
        request.method === 'GET' &&
        url.origin === self.location.origin &&
        url.pathname.startsWith('/api/artworks/'),
      handler: new CacheFirst({
        cacheName: ARTWORKS_CACHE_NAME,
        plugins: [
          new CacheableResponsePlugin({ statuses: [200] }),
          new ExpirationPlugin({
            maxEntries: 300,
            maxAgeSeconds: 14 * 24 * 60 * 60,
          }),
        ],
      }),
    },
  ],
  fallbacks: {
    entries: [
      {
        url: OFFLINE_FALLBACK_URL,
        matcher: ({ request }) => request.destination === 'document',
      },
    ],
  },
})

serwist.addEventListeners()

self.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | null
  if (!data || typeof data.type !== 'string') return

  if (data.type === 'SKIP_WAITING') {
    void self.skipWaiting()
    return
  }

  if (data.type === 'CLEAR_PRIVATE_CACHES') {
    event.waitUntil(
      Promise.all(PRIVATE_CACHES.map((name) => caches.delete(name))).then(
        () => undefined,
      ),
    )
  }
})
