// Comparison pictures of the cockpit on a Vite dev server, see
// docs/PARALLELPLAN.md, packages CP1 and CP2. Open tests/support/cockpitViews.html and
// call `cockpitViews.show('pilot')` in the console. Every picture uses the same
// aircraft state, so two revisions can be laid side by side.
import * as T from 'three'
import { createCockpit } from '../../src/cockpit'
import { closeUpPose } from '../../src/cockpit/closeUp'
import { flightPlan } from '../../src/cockpit/waypoints'
import { sampleState } from '../../src/cockpit/inspection'
import type { Craft } from '../../src/cockpit/radar'
import type { WeaponHudState } from '../../src/weapons/types'
import { neutral, type ControlInput, type FlightState } from '../../src/contracts'
import { fitCockpit } from '../../src/xr/fit'

const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true })
renderer.info.autoReset = false
document.body.append(renderer.domElement)
const scene = new T.Scene()
const day = new T.Color(0x8fb4d8),
  dark = new T.Color(0x05080e)
const sun = new T.DirectionalLight(0xffefd7, 2.4)
sun.position.set(-0.6, 0.65, -0.5)
const sky = new T.HemisphereLight(0xe4f3ff, 0xaab3ad, 1.5)
scene.add(sun, sky)
const cockpit = createCockpit()
scene.add(cockpit.root)

/** Eye and focus in metres from the design eye, vertical field of view. */
const views: Record<string, [number, number, number, number, number, number, number]> = {
  // As in flight: 56 mm above the design eye, 9° down. See game.ts.
  flight: [0, 0.056, 0, 0, 0.056 - Math.tan(0.16), -1, 64],
  pilot: [0, 0, 0, 0, -0.203, -0.82, 71],
  down: [0, 0.056, 0, 0, -0.52, -0.66, 64],
  panel: [0, -0.264, -0.07, 0, -0.365, -0.665, 60],
  centre: [0, -0.3, -0.2, 0, -0.58, -0.62, 62],
  left: [0, 0.056, 0, -0.42, -0.45, -0.62, 50],
  right: [0, 0.056, 0, 0.42, -0.45, -0.62, 50],
  // The head turned down to each side console, and the camera of the hangar.
  consoleLeft: [0, 0.056, 0, -0.43, -0.47, -0.06, 66],
  consoleRight: [0, 0.056, 0, 0.43, -0.47, -0.06, 66],
  hangarLeft: [-0.328, 0.11, 0.19, -0.463, -0.474, 0.09, 70],
  hangarRight: [0.328, 0.11, 0.19, 0.463, -0.474, 0.09, 70],
}
type Setup = {
  night?: boolean
  state?: Partial<FlightState>
  input?: Partial<ControlInput>
  size?: [number, number]
  /** Cockpit scale of the headset. Shows both eyes side by side. */
  vr?: number
  actions?: string[]
  /** Starts this mission afresh, so that `actions` can press keys of the keypad. */
  mission?: number
  /** Shows the chart of Germany. Wait for `cockpitViews.chart.decode()` first. */
  germany?: boolean
  weapon?: Partial<WeaponHudState>
  /** Other aircraft for the radar. */
  traffic?: Craft[]
  /** Action of the key that is highlighted. */
  hover?: string
}
const chart = new Image()
chart.src = '/germany/land.webp'
let taps: string[] = []
function show(
  name: string,
  {
    night = false,
    state,
    input,
    size = [960, 600],
    vr,
    actions = [],
    mission,
    hover,
    germany,
    weapon,
    traffic = [],
  }: Setup = {},
) {
  renderer.setSize(...size)
  cockpit.setNight(night)
  const flight = { ...sampleState(), time: 3.7, ...state },
    controls = { ...neutral(), ...input }
  const weaponHud =
    weapon && ({ markers: [], targetsTotal: 0, label: 'GUN', ...weapon } as unknown as WeaponHudState)
  cockpit.controls.ufc.weapons = !!weapon
  const update = () =>
    cockpit.update(
      flight,
      controls,
      true,
      undefined,
      germany ? chart : undefined,
      weaponHud,
      () => 0,
      () => traffic,
    )
  if (mission === undefined) for (const a of taps) cockpit.select(a)
  else {
    cockpit.reset(flightPlan(mission))
    cockpit.setNight(night)
    update()
  }
  for (const a of actions) {
    cockpit.select(a)
    update()
  }
  taps = mission === undefined ? actions : []
  cockpit.hover(cockpit.buttons.find((b) => b.userData.action === hover))
  scene.background = night ? dark : day
  sun.intensity = night ? 0.05 : 2.4
  sky.intensity = night ? 0.12 : 1.5
  update()
  fitCockpit(cockpit, new T.Group(), vr ? { cockpitScale: vr } : undefined)
  cockpit.root.updateMatrixWorld(true)
  const aspect = size[0] / size[1] / (vr ? 2 : 1)
  const target = name === 'closeLeft' ? 'left' : name === 'closeRight' ? 'right' : undefined
  const { position: near, fov: nearFov } = closeUpPose(aspect, size[1], target)
  const [x, y, z, tx, ty, tz, fov] = name.startsWith('close')
    ? [near.x, near.y, near.z, near.x, near.y, near.z - 1, nearFov]
    : views[name]
  const camera = new T.PerspectiveCamera(fov, aspect, 0.02, 40)
  const eyes = vr ? [-0.032, 0.032] : [0]
  renderer.info.reset()
  renderer.setScissorTest(!!vr)
  for (const [i, dx] of eyes.entries()) {
    if (vr) {
      renderer.setViewport((i * size[0]) / 2, 0, size[0] / 2, size[1])
      renderer.setScissor((i * size[0]) / 2, 0, size[0] / 2, size[1])
    }
    camera.position.set(x, y, z).multiplyScalar(vr ?? 1)
    camera.lookAt(...([tx, ty, tz].map((v) => v * (vr ?? 1)) as [number, number, number]))
    camera.translateX(dx)
    renderer.render(scene, camera)
  }
  const { calls, triangles } = renderer.info.render
  return { calls, triangles, textures: renderer.info.memory.textures }
}
Object.assign(window, { cockpitViews: { show, chart, cockpit, scene, renderer, T } })
