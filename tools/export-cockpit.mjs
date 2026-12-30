import { build } from 'vite'
import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, dedup } from '@gltf-transform/functions'
import { validateBytes } from 'gltf-validator'

const airport = process.argv.includes('--airport')
const bridge = process.argv.includes('--bridge')
const name = bridge ? 'Viper-Bridge.glb' : airport ? 'Viper-Airport.glb' : 'Viper-Cockpit.glb'
const bundle = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    lib: {
      entry: bridge
        ? 'tools/bridge-export.ts'
        : airport
          ? 'tools/airport-export.ts'
          : 'tools/cockpit-export.ts',
      name: 'InspectionGLB',
      formats: ['iife'],
    },
  },
})
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const page = await browser.newPage()
  await page.route('**/*', (route) => route.abort())
  await page.addScriptTag({ content: (Array.isArray(bundle) ? bundle[0] : bundle).output[0].code })
  const base64 = await page.evaluate(() => window.InspectionGLB.exportModel())
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const doc = await io.readBinary(new Uint8Array(Buffer.from(base64, 'base64')))
  await doc.transform(dedup(), weld())
  const bytes = await io.writeBinary(doc)
  const root = doc.getRoot()
  const names = root.listNodes().map((n) => n.getName())
  const required = bridge
    ? ['red-steel-truss-bridge']
    : airport
      ? [
          'Runway 18-36',
          'Taxiway',
          'Control tower',
          'Apron',
          ...Array.from({ length: 8 }, (_, i) => 'Hangar 0' + (i + 1)),
        ]
      : [
          'Seat and pedals',
          'Side consoles',
          'Switches and selectors',
          'Landing controls',
          'Throttle',
          'Side stick',
          'Airspeed needle',
          'Altimeter needle',
          'Airframe and instrument panel',
        ]
  for (const name of required) {
    if (!names.includes(name)) throw Error('Missing assembly ' + name)
  }
  const { min, max } = getBounds(root.listScenes()[0])
  if (bridge) {
    if (
      Math.abs(max[0] - min[0] - 356) > 0.6 ||
      Math.abs(max[2] - min[2] - 16) > 0.5 ||
      Math.abs(max[1] - 23.78) > 0.1
    )
      throw Error('Bridge dimensions')
  } else if (airport) {
    if (
      Math.abs(min[2] + 1500) > 0.01 ||
      Math.abs(max[2] - 1500) > 0.01 ||
      min[0] > -120 ||
      max[0] < 300 ||
      root.listTextures().length < 4
    )
      throw Error('Airport extents or textures')
  } else if (
    min[2] > -1 ||
    max[2] < 0.5 ||
    max[0] > 0.7 ||
    min[0] < -0.7 ||
    root.listTextures().length < 6
  )
    throw Error('Cockpit extents or textures')
  const { issues } = await validateBytes(bytes)
  if (issues.numErrors || issues.numWarnings)
    throw Error(JSON.stringify(issues.messages.filter((i) => i.severity < 2).slice(0, 5)))
  await mkdir('.cache', { recursive: true })
  await writeFile('.cache/' + name, bytes)
  console.log(name, bytes.length, 'bytes,', root.listTextures().length, 'textures, 0 errors, 0 warnings')
} finally {
  await browser.close()
}
