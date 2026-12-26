import path from 'node:path'
import { injectManifest } from '@serwist/build'
import { build as viteBuild } from 'vite'
import type { Plugin } from 'vite'

export function miuskPwaPlugin(): Plugin {
  let rootDir = process.cwd()
  let isProduction = false
  let built = false

  return {
    name: 'miusk-pwa',
    apply: 'build',
    configResolved(config) {
      rootDir = config.root
      isProduction = config.isProduction
    },
    async closeBundle() {
      if (!isProduction || built) return
      const envName = (this as { environment?: { name?: string } }).environment?.name
      if (envName && envName !== 'client') return
      built = true

      const clientDist = path.resolve(rootDir, 'dist/client')
      const swSrc = path.resolve(rootDir, 'src/sw.ts')
      const swOut = path.resolve(clientDist, 'sw.js')

      await viteBuild({
        configFile: false,
        logLevel: 'warn',
        // Library mode otherwise leaves Serwist's Node environment checks in sw.js.
        define: { 'process.env.NODE_ENV': JSON.stringify('production') },
        build: {
          outDir: clientDist,
          emptyOutDir: false,
          lib: {
            entry: swSrc,
            name: 'MiuskSW',
            formats: ['iife'],
            fileName: () => 'sw.js',
          },
          rollupOptions: {
            output: {
              inlineDynamicImports: true,
            },
          },
        },
      })

      await injectManifest({
        swSrc: swOut,
        swDest: swOut,
        globDirectory: clientDist,
        globPatterns: [
          'offline.html',
          'manifest.webmanifest',
          'favicon.svg',
          'favicon.ico',
          'apple-touch-icon.png',
          'icon-*.png',
          'assets/*.{js,css}',
        ],
        injectionPoint: 'self.__SW_MANIFEST',
      })
    },
  }
}
