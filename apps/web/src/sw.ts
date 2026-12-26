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
const OFFLINE_FALLBACK_URL = '/offline.html'

// 旧版按 URL 存储了需要鉴权的封面，升级时移除遗留缓存。
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.delete('miusk-artworks-v1'))
})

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
        { condition: { urlPattern: '/api/*' }, source: 'network' },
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
      matcher: ({ request, url }) =>
        request.mode === 'navigate' &&
        !url.pathname.startsWith('/api/') &&
        !url.pathname.startsWith('/_serverFn/'),
      handler: new NetworkOnly(),
    },
    // Runtime cache for hashed assets & font subsets excluded from precache.
    {
      matcher: ({ request, url }) =>
        request.method === 'GET' &&
        url.origin === self.location.origin &&
        url.pathname.startsWith('/assets/'),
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
