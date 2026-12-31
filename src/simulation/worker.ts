import type { GermanyFlight } from '../world/germany'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { initialize, files, stepTime } from './model'
import { neutral, type ControlInput, type Spawn } from '../contracts'
type Msg =
  | { type: 'input'; value: ControlInput }
  | { type: 'reset'; spawn: Spawn; demo?: boolean; germany?: GermanyFlight }
  | { type: 'pause'; value: boolean }
  | { type: 'dispose' }
// The bundled worker lives in assets/. Resolve public files from the app base.
const base = new URL(import.meta.env.BASE_URL, self.location.origin)
const scope = self as unknown as DedicatedWorkerGlobalScope
let model: ReturnType<typeof initialize> | undefined,
  paused = true,
  c = neutral(),
  prev = performance.now(),
  acc = 0,
  generation = 0
const status = (message: string) => scope.postMessage({ type: 'status', message })
const send = () => scope.postMessage({ type: 'state', state: model!.read() })
let sdk: JSBSimSdk | undefined
async function start(spawn: Spawn, demo = false, germany?: GermanyFlight) {
  const cycle = ++generation
  paused = true
  model = undefined
  sdk?.destroy()
  sdk = undefined
  const data = await Promise.all(
    files.map(async (file) => {
      const r = await fetch(new URL('jsbsim/' + file + '?v=block50-flaperons', base))
      if (!r.ok) throw Error(file)
      return r.text()
    }),
  )
  const engine = await JSBSimSdk.create({
    moduleUrl: new URL('runtime/jsbsim_wasm.mjs', base),
    wasmUrl: new URL('runtime/jsbsim_wasm.wasm', base).href,
    log: { console: false },
  })
  if (cycle !== generation) {
    engine.destroy()
    return
  }
  sdk = engine
  model = initialize(sdk, data, spawn, demo, germany)
  prev = performance.now()
  acc = 0
  status('JSBSim · F-16C Block 50 · 120 Hz')
  send()
}
const fail = (err: unknown) => {
  paused = true
  status('Fehler: JSBSim · ' + String(err))
}
scope.onmessage = ({ data }: MessageEvent<Msg>) => {
  switch (data.type) {
    case 'input':
      c = data.value
      break
    case 'reset':
      void start(data.spawn, data.demo, data.germany).catch(fail)
      break
    case 'pause':
      paused = data.value
      prev = performance.now()
      acc = 0
      break
    default:
      sdk?.destroy()
      scope.close()
  }
}
setInterval(() => {
  if (!model || paused) return
  const now = performance.now()
  acc += Math.min(0.15, (now - prev) / 1000)
  prev = now
  if (acc < stepTime) return
  try {
    while (acc >= stepTime) {
      model.step(c)
      acc -= stepTime
    }
    if (model.read().crashed) paused = true
    send()
  } catch (e) {
    fail(e)
  }
}, 8)
