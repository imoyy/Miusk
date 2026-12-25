import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'
import Icons from 'unplugin-icons/vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { miuskPwaPlugin } from './vite-pwa-plugin.ts'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  ssr: {
    noExternal: ['@material/material-color-utilities'],
  },
  plugins: [
    devtools(),
    tailwindcss(),
    Icons({ compiler: 'jsx', jsx: 'react' }),
    tanstackStart(),
    viteReact(),
    miuskPwaPlugin(),
  ],
})

export default config
