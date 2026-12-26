import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // `--mode lite` builds Switchboard Lite, which has no room and no office (see src/shared/edition.ts).
  const define = { __LITE__: JSON.stringify(mode === 'lite') }
  return {
    main: {
      define,
      build: { rollupOptions: { input: { index: resolve('src/main/index.ts') } } }
    },
    preload: {
      define,
      build: { rollupOptions: { input: { index: resolve('src/preload/index.ts') } } }
    },
    renderer: {
      root: resolve('src/renderer'),
      define,
      build: { rollupOptions: { input: { index: resolve('src/renderer/index.html'), splash: resolve('src/renderer/splash.html'), ...(mode === 'lite' ? {} : { video: resolve('src/renderer/video.html') }) } } },
      // The worker that colours code loads each language when it's needed.
      worker: { format: 'es' },
      plugins: [react()]
    }
  }
})
