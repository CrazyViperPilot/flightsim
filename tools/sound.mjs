// Renders four listening samples to .cache/sound/*.wav. JSBSim flies each scene
// in Node.js, then Chromium plays it through the mixer of the game offline,
// at 60 updates per second. Prints the levels and the seams of all loops.
// Usage: node tools/sound.mjs [scene …]
import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'

const server = await createServer({ server: { port: 4192, strictPort: true }, logLevel: 'error' })
await server.listen()
const load = (path) => server.ssrLoadModule(path)
const [{ initialize, files, spawns }, { terrainHeight }, { burner }, { neutral }] = await Promise.all(
  [
    '/src/simulation/model.ts',
    '/src/world/height.ts',
    '/src/aircraft/exhaust.ts',
    '/src/contracts.ts',
  ].map(load),
)
const data = await Promise.all(files.map((f) => readFile('public/jsbsim/' + f, 'utf8')))
const clamp = (v) => Math.max(-1, Math.min(1, v))

// seconds, spawn, controls and the view: outside from `outside` seconds on.
const scenes = {
  leerlauf: {
    spawn: 'runway',
    from: 2,
    seconds: 12,
    outside: 8,
    fly: (s, c) => ((c.throttle = 0), (c.brakes = true)),
  },
  vollschub: {
    spawn: 'runway',
    seconds: 24,
    outside: 16,
    fly(s, c) {
      c.throttle = s.time < 2 ? 0 : Math.min(1, (s.time - 2) / 2)
      c.brakes = s.time < 2.5
      if (s.speed > 77) c.pitch = clamp((16 - s.verticalSpeed) * 0.06)
      if (s.y > 30) c.gear = false
    },
  },
  kurve: {
    spawn: 'air',
    from: 1,
    seconds: 22,
    outside: 15,
    fly(s, c) {
      c.assist = false
      c.throttle = 0.84
      c.roll = clamp(((s.time > 3 && s.time < 15 ? 1.38 : 0) - s.roll) * 1.5)
      c.pitch = s.time > 4.5 && s.time < 14.5 ? Math.min(1, (s.time - 4.5) / 1.5) : 0
      c.airbrake = s.time > 17.5 && s.time < 20.5
    },
  },
  landung: {
    spawn: 'approach',
    from: 54,
    seconds: 34,
    outside: 99,
    fly(s, c) {
      if (!s.grounded) return
      c.throttle = 0
      c.brakes = s.speed < 78
    },
  },
}
async function fly({ spawn, from = 0, seconds, fly }) {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  const model = initialize(sdk, data, spawn)
  const c = {
    ...neutral(),
    gear: spawn === 'runway' || spawn === 'approach',
    throttle: spawns[spawn][3],
  }
  const states = []
  for (let i = 0; i < (from + seconds) * 120; i++) {
    const s = model.read()
    if (s.crashed) throw Error('Crash at ' + s.time)
    fly(s, c)
    if (s.time >= from && i % 2 === 0)
      states.push({
        ...s,
        flame: burner(s.throttle, s.rpm),
        below: Math.max(0, terrainHeight(s.x, s.z)),
      })
    model.step(c)
  }
  sdk.destroy()
  return states
}

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
await mkdir('.cache/sound', { recursive: true })
const wanted = process.argv.slice(2)
for (const [name, scene] of Object.entries(scenes)) {
  if (wanted.length && !wanted.includes(name)) continue
  const states = await fly(scene)
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.goto('http://localhost:4192/licenses/NOTICE.txt')
  const pcm = await page.evaluate(
    async ({ states, outside, from, seconds }) => {
      const { FlightAudio } = await import('/src/audio/index.ts')
      const context = new OfflineAudioContext(2, seconds * 48000, 48000)
      const suspend = context.suspend.bind(context),
        resume = context.resume.bind(context)
      context.resume = context.suspend = async () => {}
      window.AudioContext = function () {
        return context
      }
      const audio = new FlightAudio()
      audio.volume(1)
      audio.start()
      audio.pause(false)
      // The spoken warning arrives over the network before the flight begins.
      await new Promise((done) => setTimeout(done, 400))
      const around = { external: false, look: 0, burner: 0, rain: 0, ground: () => states[0].below }
      states.forEach((s, i) => {
        const at = Math.round((i / 60) * 48000) / 48000
        const play = () => {
          around.external = i / 60 + from >= outside
          around.look = around.external ? -0.58 : 0
          around.burner = s.flame
          around.ground = () => s.below
          audio.update(s, around)
        }
        if (!i) play()
        else if (at < seconds) void suspend(at).then(() => (play(), resume()))
      })
      const mixed = await context.startRendering()
      const out = new Int16Array(mixed.length * 2)
      for (let side = 0; side < 2; side++)
        mixed.getChannelData(side).forEach((v, i) => (out[2 * i + side] = Math.round(v * 32767)))
      let text = ''
      const bytes = new Uint8Array(out.buffer)
      for (let i = 0; i < bytes.length; i += 32768)
        text += String.fromCharCode(...bytes.subarray(i, i + 32768))
      return btoa(text)
    },
    { states, outside: scene.outside, from: scene.from ?? 0, seconds: scene.seconds },
  )
  await page.close()
  const samples = Buffer.from(pcm, 'base64')
  const head = Buffer.alloc(44)
  head.write('RIFF')
  head.writeUInt32LE(36 + samples.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(2, 22)
  head.writeUInt32LE(48000, 24)
  head.writeUInt32LE(192000, 28)
  head.writeUInt16LE(4, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(samples.length, 40)
  await writeFile(`.cache/sound/${name}.wav`, Buffer.concat([head, samples]))
  let peak = 0,
    sum = 0
  for (let i = 0; i < samples.length; i += 2) {
    const v = samples.readInt16LE(i) / 32768
    peak = Math.max(peak, Math.abs(v))
    sum += v * v
  }
  const db = (v) => (20 * Math.log10(v)).toFixed(1) + ' dBFS'
  console.log(
    name.padEnd(10),
    scene.seconds + ' s',
    'peak',
    db(peak),
    'rms',
    db(Math.sqrt(sum / (samples.length / 2))),
  )
}
await browser.close()
await server.close()
