import { flightXML } from '../src/simulation/compat.mjs'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk, TrimMode } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'

const sdk = await JSBSimSdk.create({
  moduleUrl: wasmModuleUrl,
  wasmUrl: wasmBinaryUrl,
  log: { console: false },
})
sdk.on('stderr', (x) => {
  if (/failed|error|Could not/i.test(x.message)) process.stderr.write(`[JSBSim] ${x.message}\n`)
})

for (const [file, dest] of [
  ['f16.xml', 'aircraft/f16/f16.xml'],
  ['F100-PW-229.xml', 'engine/F100-PW-229.xml'],
  ['direct.xml', 'engine/direct.xml'],
  ['Systems/hook.xml', 'aircraft/f16/Systems/hook.xml'],
  ['Systems/pushback.xml', 'aircraft/f16/Systems/pushback.xml'],
])
  sdk.writeDataFile(
    dest,
    flightXML(await readFile(new URL(`../public/jsbsim/${file}`, import.meta.url), 'utf8')),
  )
sdk.configurePaths({
  rootDir: '/runtime',
  aircraftPath: 'aircraft',
  enginePath: 'engine',
  systemsPath: 'aircraft',
})
sdk.setDebugLevel(0)
sdk.setDt(1 / 120)
const loaded = sdk.loadModel('f16')
console.log('loadModel(f16)=', loaded)
if (!loaded) process.exit(1)
for (const [p, v] of Object.entries({
  'ic/h-sl-ft': 10000,
  'ic/vt-kts': 250,
  'ic/psi-true-deg': 0,
  'ic/lat-gc-deg': 37,
  'ic/long-gc-deg': -122,
  'ic/terrain-elevation-ft': 0,
  'fcs/throttle-cmd-norm': 0.7,
  'fcs/aileron-cmd-norm': 0,
  'fcs/elevator-cmd-norm': 0,
  'fcs/rudder-cmd-norm': 0,
}))
  sdk.setPropertyValue(p, v)
try {
  sdk.runIc()
} catch (e) {
  console.error('runIc failed:', String(e))
  sdk.destroy()
  process.exit(1)
}
try {
  sdk.setTrimMode(TrimMode.tLongitudinal)
  sdk.doTrim(TrimMode.tLongitudinal)
  console.log('trim complete')
} catch (e) {
  throw Error('trim failed: ' + String(e))
}
sdk.setPropertyValue('propulsion/set-running', -1)
const keys = [
  'position/h-sl-ft',
  'velocities/vt-fps',
  'attitude/theta-deg',
  'attitude/phi-deg',
  'aero/alpha-deg',
  'accelerations/Nz',
  'fcs/elevator-cmd-norm',
  'fcs/throttle-cmd-norm',
]
const sample = () => Object.fromEntries(keys.map((k) => [k, Number(sdk.getPropertyValue(k).toFixed(4))]))
console.log('initial', sample())
for (let i = 0; i < 1200; i++) sdk.run()
const sampleForCheck = sample()
console.log('after 10 s', sampleForCheck)
sdk.destroy()
const result = sampleForCheck
if (
  Math.abs(result['position/h-sl-ft'] - 10008.1821) > 0.25 ||
  Math.abs(result['velocities/vt-fps'] - 423.2808) > 0.05
)
  throw Error('Native reference outside tolerance')
