import {
  HeadContent,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'

import { FullPageError, NotFoundPage } from '@/components/layout/route-fallbacks'
import { PwaRegistration } from '@/components/layout/pwa-registration'
import { ToastProvider } from '@/components/ui/toast'
import { TooltipProvider } from '@/components/ui/tooltip'
import { THEME_INIT_SCRIPT, ThemeProvider } from '@/lib/theme'
import { MotionProvider } from '../integrations/motion/provider'
import TanStackQueryDevtools from '../integrations/tanstack-query/devtools'

import appCss from '../styles.css?url'

import type { QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'

interface MyRouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  head: ({ matches }) => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      {
        name: 'theme-color',
        content: '#f5f5f5',
        media: '(prefers-color-scheme: light)',
      },
      {
        name: 'theme-color',
        content: '#161616',
        media: '(prefers-color-scheme: dark)',
      },
      {
        title: matches.some(
          (match) => match._notFound || match.status === 'notFound',
        )
          ? '页面不存在 · Miusk'
          : 'Miusk',
      },
    ],
    links: [
      {
        rel: 'icon',
        href: '/favicon.ico',
        sizes: '32x32',
      },
      {
        rel: 'apple-touch-icon',
        href: '/apple-touch-icon.png',
      },
      {
        rel: 'manifest',
        href: '/manifest.webmanifest',
      },
      {
        rel: 'stylesheet',
        href: appCss,
      },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
  errorComponent: FullPageError,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="relative min-h-dvh bg-background text-foreground antialiased">
        <div className="isolate min-h-dvh">
          <ThemeProvider>
            <MotionProvider>
              <TooltipProvider>
                <ToastProvider position="bottom-right">
                  <PwaRegistration />
                  {children}
                </ToastProvider>
              </TooltipProvider>
            </MotionProvider>
          </ThemeProvider>
        </div>
        {import.meta.env.DEV && (
          <TanStackDevtools
            config={{
              position: 'bottom-right',
            }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
              TanStackQueryDevtools,
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  )
}
