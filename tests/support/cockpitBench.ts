// Measures the cockpit displays on a Vite dev server, see docs/PARALLELPLAN.md,
// package Y. `npm run dev`, open tests/support/cockpitBench.html and call
// `cockpitBench.run()` in the console. Every texture upload of a flight is
// split into painting, rasterising and copying the canvas, and its mipmaps.
// gl.finish() after each step assigns the GPU work to that step.
import * as T from 'three'
import { createCockpit } from '../../src/cockpit'
import { sampleState } from '../../src/cockpit/inspection'
import { neutral, type FlightState } from '../../src/contracts'
import { terrainHeight } from '../../src/world/height'

const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true })
renderer.setSize(960, 600)
document.body.append(renderer.domElement)
const gl = renderer.getContext() as WebGL2RenderingContext
const scene = new T.Scene()
scene.background = new T.Color(0x8fb4d8)
const sun = new T.DirectionalLight(0xffefd7, 2.4)
sun.position.set(-0.6, 0.65, -0.5)
scene.add(sun, new T.HemisphereLight(0xe4f3ff, 0xaab3ad, 1.5))
const cockpit = createCockpit()
scene.add(cockpit.root)
const camera = new T.PerspectiveCamera(64, 1.6, 0.05, 40)
camera.rotation.order = 'YXZ'
const chart = new Image()
chart.src = '/germany/land.webp'

// Names of the displays by their canvas, as the two screens have the same size.
const names = new Map<unknown, string>()
cockpit.root.traverse((o) => {
  const { material } = o as T.Mesh<T.BufferGeometry, T.ShaderMaterial & T.MeshBasicMaterial>
  for (const value of [material?.map, ...Object.values(material?.uniforms ?? {}).map((u) => u.value)])
    if (value instanceof T.CanvasTexture) names.set(value.image, value.name)
})
type Upload = { name: string; size: string; raster: number; upload: number; mipmaps: number }
let uploads: Upload[] = [],
  clock = false
const pixel = new Uint8Array(4)
const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
function timed<K extends 'texSubImage2D' | 'generateMipmap'>(name: K) {
  const call = (gl[name] as (...args: unknown[]) => void).bind(gl)
  Object.assign(gl, {
    [name](...args: unknown[]) {
      const source = args.at(-1)
      const canvas = source instanceof HTMLCanvasElement ? source : undefined
      if (!clock || (name === 'texSubImage2D' && !canvas)) return call(...args)
      finish()
      const before = performance.now()
      // Canvas commands are only recorded. Reading a pixel carries them out.
      canvas?.getContext('2d')!.getImageData(0, 0, 1, 1)
      const start = performance.now()
      call(...args)
      finish()
      const ms = performance.now() - start
      if (canvas)
        uploads.push({
          name: names.get(canvas) ?? '',
          size: canvas.width + ' × ' + canvas.height,
          raster: start - before,
          upload: ms,
          mipmaps: 0,
        })
      else if (uploads.length) uploads.at(-1)!.mipmaps = ms
    },
  })
}
timed('texSubImage2D')
timed('generateMipmap')

/** A low pass with gentle turns, a pure function of time. */
export function flight(t: number) {
  const s = sampleState()
  return Object.assign(s, {
    time: 100 + t,
    gearPosition: 0,
    gear: false,
    speed: 240 + 12 * Math.sin(t * 0.4),
    roll: 0.7 * Math.sin(t * 0.7),
    pitch: 0.03 + 0.05 * Math.sin(t * 0.9),
    heading: 0.24 + 0.3 * Math.sin(t * 0.35),
    y: 190 + 60 * Math.sin(t * 0.5),
    verticalSpeed: 30 * Math.cos(t * 0.5),
    x: 1250 + 60 * t,
    z: 5450 - 230 * t,
    g: 1.4 + 0.8 * Math.sin(t * 0.7),
    rpm: 0.92 + 0.02 * Math.sin(t),
    fuel: 0.83 - t * 0.0004,
  })
}
/** Two aircraft ahead that circle each other, for the radar. */
const traffic = (s: FlightState) =>
  [0, Math.PI].map((phase, i) => ({
    id: 'craft-' + i,
    name: 'CRAFT ' + i,
    x: s.x + 3000 * Math.sin(s.heading) + 900 * Math.sin(s.time / 5 + phase),
    y: s.y + 120,
    z: s.z - 3000 * Math.cos(s.heading) + 900 * Math.cos(s.time / 5 + phase),
    speed: 180,
  }))
const quantile = (list: number[], q: number) =>
  list.length ? [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * q)] : 0
const round = (n: number) => Math.round(n * 100) / 100

/** `hz` frames per second of `seconds` simulated flight. `step` updates like the game. */
async function run({ seconds = 6, hz = 144, night = false, germany = true, view = true } = {}) {
  await chart.decode()
  cockpit.setNight(night)
  camera.position.set(0, 0.056, 0)
  camera.rotation.set(-0.16, 0, 0)
  const map = germany ? chart : undefined
  const input = { ...neutral(), throttle: 0.9 }
  renderer.render(scene, camera)
  const sizes = new Map<string, Upload[]>()
  const update: number[] = [],
    texture: number[] = [],
    total: number[] = [],
    perFrame: number[] = [],
    texels: number[] = []
  let last = -1
  clock = true
  // The first second settles the displays and is not counted.
  for (let i = -hz; i < seconds * hz; i++) {
    const s = flight(i / hz + 1)
    uploads = []
    const start = performance.now()
    if (everyFrame || Math.abs(s.time - last) >= 0.033) {
      cockpit.update(s, input, false, undefined, map, undefined, terrainHeight, () => traffic(s))
      last = s.time
    }
    const painted = performance.now()
    if (view) renderer.render(scene, camera)
    if (i % 24 === 0) await new Promise((done) => setTimeout(done))
    if (i < 0) continue
    const copied = uploads.reduce((sum, u) => sum + u.raster + u.upload + u.mipmaps, 0)
    update.push(painted - start)
    texture.push(copied)
    total.push(painted - start + copied)
    perFrame.push(uploads.length)
    texels.push(uploads.reduce((sum, u) => sum + u.size.split(' × ').reduce((n, v) => n * +v, 1), 0))
    for (const u of uploads) sizes.set(u.name, [...(sizes.get(u.name) ?? []), u])
  }
  clock = false
  const spread = (list: number[]) => ({
    median: round(quantile(list, 0.5)),
    p95: round(quantile(list, 0.95)),
    p99: round(quantile(list, 0.99)),
    max: round(quantile(list, 1)),
    perSecond: round(list.reduce((a, b) => a + b, 0) / seconds),
  })
  return {
    frames: total.length,
    paint: spread(update),
    upload: spread(texture),
    total: spread(total),
    mostUploads: Math.max(...perFrame),
    mostTexels: Math.max(...texels),
    texelsPerSecond: Math.round(texels.reduce((a, b) => a + b, 0) / seconds),
    calls: renderer.info.render.calls,
    textures: [...sizes].map(([name, list]) => ({
      name,
      size: list[0].size,
      perSecond: round(list.length / seconds),
      raster: round(
        quantile(
          list.map((u) => u.raster),
          0.5,
        ),
      ),
      upload: round(
        quantile(
          list.map((u) => u.upload),
          0.5,
        ),
      ),
      mipmaps: round(
        quantile(
          list.map((u) => u.mipmaps),
          0.5,
        ),
      ),
    })),
  }
}
/** The game called update at 30 Hz before package Y and on every frame since. */
let everyFrame = true

function picture(time: number, options: { night?: boolean; germany?: boolean; pose?: number[] } = {}) {
  const [x, y, z, pitch, yaw, fov] = options.pose ?? [0, 0.056, 0, -0.3, 0, 64]
  cockpit.setNight(!!options.night)
  camera.position.set(x, y, z)
  camera.rotation.set(pitch, yaw, 0)
  camera.fov = fov
  camera.updateProjectionMatrix()
  cockpit.update(flight(time), neutral(), true, undefined, options.germany ? chart : undefined)
  renderer.render(scene, camera)
}
Object.assign(window, {
  cockpitBench: {
    run,
    picture,
    cockpit,
    flight,
    chart,
    renderer,
    set everyFrame(on: boolean) {
      everyFrame = on
    },
  },
})
