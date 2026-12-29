import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { readChangelog } from './src/shared/changelog'

/**
 * Files Lite needs nothing or only a name of. Their lists are worked out while they load, so the build would keep
 * them even where nobody uses them; none of these files does anything else by being loaded.
 */
const ONLY_LISTS = /[\\/]src[\\/](?:shared[\\/]|main[\\/](?:(?:outreach|board|video)[\\/]|(?:office\w*|network|netProxy|ports)\.ts))/

export default defineConfig(({ mode }) => {
  // `--mode lite` builds Switchboard Lite, which has no office (see src/shared/edition.ts).
  // `lab` and `lite-lab` are for tests only: these builds heed stand-ins (see src/main/lab.ts).
  const lite = mode === 'lite' || mode === 'lite-lab'
  const define = { __LITE__: JSON.stringify(lite), __LAB__: JSON.stringify(mode === 'lab' || mode === 'lite-lab') }
  const treeshake = lite ? { moduleSideEffects: (id: string) => !ONLY_LISTS.test(id) } : undefined
  return {
    main: {
      define,
      build: { rollupOptions: { treeshake, input: { index: resolve('src/main/index.ts') } } }
    },
    preload: {
      define,
      build: { rollupOptions: { input: { index: resolve('src/preload/index.ts') } } }
    },
    renderer: {
      root: resolve('src/renderer'),
      define,
      build: { rollupOptions: { treeshake, input: { index: resolve('src/renderer/index.html'), splash: resolve('src/renderer/splash.html'), ...(lite ? {} : { video: resolve('src/renderer/video.html') }) } } },
      // The worker that colours code loads each language when it's needed.
      worker: { format: 'es' },
      plugins: [
        react(),
        // The parts of the changelog that say "(not in Lite)" aren't in its build either.
        lite && {
          name: 'lite-changelog',
          enforce: 'pre' as const,
          load: (id: string) => (id.endsWith('CHANGELOG.md?raw') ? `export default ${JSON.stringify(readChangelog(readFileSync(id.slice(0, -4), 'utf8'), true).map((v) => `## ${v.version}\n${v.text}\n`).join('\n'))}` : null)
        },
        // While developing, vite puts a script into the page and talks to it. What gets built needs neither.
        {
          name: 'dev-policy',
          apply: 'serve' as const,
          transformIndexHtml: (html: string) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'").replace("connect-src 'self'", "connect-src 'self' ws: http://localhost:*")
        }
      ]
    }
  }
})
