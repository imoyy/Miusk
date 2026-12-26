import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const chrome = process.env.CHROME_BIN ??
  ['chromium', 'google-chrome', 'helium'].map(name => Bun.which(name)).find(Boolean)

test.skipIf(!chrome)('player transitions and delayed lyrics binding in Chromium', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'miusk-player-'))
  try {
    await Bun.build({
      entrypoints: [join(import.meta.dir, 'player.fixture.jsx')],
      outdir: dir,
      define: { 'process.env.NODE_ENV': '"production"' },
      plugins: [{
        name: 'offline-player',
        setup(build) {
          build.onResolve({ filter: /^(@tanstack\/react-start|@\/components\/ui\/toast|@\/server\/collection.functions)$/ },
            ({ path }) => ({ path, namespace: 'stub' }))
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: `
              export const useServerFn = fn => fn
              export const scrobbleTrackFn = async () => {}
              export const toastManager = { add() {} }
            `,
            loader: 'js',
          }))
        },
      }],
    })
    const html = join(dir, 'index.html')
    await Bun.write(html, '<body><script src="player.fixture.js"></script></body>')
    const result = Bun.spawnSync([
      chrome!, '--headless', '--disable-background-networking',
      `--user-data-dir=${dir}/profile`, '--virtual-time-budget=3000',
      '--dump-dom', pathToFileURL(html).href,
    ], { timeout: 10000 })
    expect(result.stdout.toString()).toContain('data-result="passed"')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}, 15000)
