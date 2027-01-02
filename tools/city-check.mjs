// Run from the repository root. Also copy both tools/city-check files into
// a baseline checkout to measure it with identical camera and frame inputs.
import { chromium } from '@playwright/test'
import { join } from 'node:path'
import { createServer } from 'vite'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'

// Set CITY_BASELINE to the other checkout's .cache/city-check directory.
// Compare each scene separately so a saving cannot hide a local regression.
function check(file, rows) {
  const dir = process.env.CITY_BASELINE
  if (!dir) return
  const baseline = JSON.parse(readFileSync(join(dir, file + '.json'), 'utf8'))
  if (baseline.length !== rows.length) throw Error('Different number of samples')
  for (const [i, row] of rows.entries()) {
    const ref = baseline[i]
    if (['name', 'd', 'day', 'q'].some((k) => row[k] !== ref[k]))
      throw Error('Different camera or profile')
    const limit = file === 'xr' || row.q === 'Performance' ? 1.05 : 1.15
    for (const k of ['calls', 'triangles']) {
      if (!(row[k] > 0 && row[k] <= limit * ref[k]))
        throw Error([file, row.name, row.d, row.day, row.q, k, ref[k], row[k]].join(' '))
    }
  }
  console.log(file, rows.length, 'within budget')
}

const modes = process.argv.slice(2)
const selected = (mode) => !modes.length || modes.includes(mode)
const out = '.cache/city-check/'
mkdirSync(out, { recursive: true })
const server = await createServer({ base: '/', server: { host: '127.0.0.1', port: 4210, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 480, height: 320 } })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  if (selected('xr'))
    await page.addInitScript({
      content:
        readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
        'new IWER.XRDevice(IWER.metaQuest3).installRuntime({forceInstall:true});',
    })
  await page.goto(server.resolvedUrls.local[0] + 'tools/city-check.html')
  await page.waitForFunction(() => window.shot !== undefined, null, { timeout: 90000 })
  const save = (file, data) => writeFileSync(out + file + '.json', JSON.stringify(data, null, 2))
  const cities = ['Berlin', 'Hamburg', 'Frankfurt', 'Karlsruhe']
  if (selected('shots')) {
    const result = []
    for (const name of cities)
      for (const d of [10000, 4000, 1000])
        for (const day of ['day', 'night'])
          for (const q of ['Balanced', 'Performance', 'Ultra']) {
            const { img, ...row } = await page.evaluate((a) => window.shot(a), {
              name,
              d,
              day,
              q,
              save: q === 'Balanced',
            })
            if (img)
              writeFileSync(out + name + d + day + '.webp', Buffer.from(img.split(',')[1], 'base64'))
            console.log(name, d, day, q, row.calls, row.triangles, row.textures)
            result.push(row)
          }
    save('stats', result)
    check('stats', result)
  }
  if (selected('pass')) {
    const rows = []
    for (const d of [2450, 0])
      for (const day of ['day', 'night'])
        for (const q of ['Balanced', 'Performance', 'Ultra']) {
          const { img, ...row } = await page.evaluate((a) => window.shot(a), {
            name: 'Berlin',
            d,
            day,
            q,
            pass: true,
            save: q === 'Balanced',
          })
          if (img)
            writeFileSync(out + 'pass' + d + day + '.webp', Buffer.from(img.split(',')[1], 'base64'))
          rows.push(row)
        }
    save('pass', rows)
    check('pass', rows)
  }
  if (selected('fly'))
    for (const q of ['Performance', 'Balanced'])
      for (const d of [19680, 16180, 5940, 4530]) {
        const frames = await page.evaluate(([q, d]) => window.fly(q, d), [q, d])
        save(q + d, frames)
        console.log(
          q,
          d,
          ...['ms', 'cpu'].map((k) =>
            frames
              .map((f) => f[k])
              .sort((a, b) => a - b)
              .filter((_, i) => [31, 60, 63].includes(i)),
          ),
        )
      }
  if (selected('xr')) {
    const stereo = await page.evaluate((names) => window.stereo(names), cities)
    console.table(stereo)
    save('xr', stereo)
    check('xr', stereo)
    if (stereo.some((row) => row.calls === 0)) throw Error('Missing stereo draw')
  }
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser?.close()
  await server.close()
}
