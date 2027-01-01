// Served by a Vite dev server in tests/browser.spec.ts. Renders the real
// cockpit from one eye point at full size and again in the fitted size. A
// shader or transform that counts in fixed metres makes the pictures differ.
import * as T from 'three'
import { createCockpit } from '../../src/cockpit'
import { sampleState } from '../../src/cockpit/inspection'
import { neutral } from '../../src/contracts'
import { fitCockpit, type FitSettings } from '../../src/xr/fit'

const size = 640
const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true })
renderer.setSize(size, size)
document.body.append(renderer.domElement)
const scene = new T.Scene()
const sun = new T.DirectionalLight(0xffefd7, 2.4)
sun.position.set(-0.6, 0.65, -0.5)
scene.add(sun, new T.HemisphereLight(0xe4f3ff, 0xaab3ad, 1.5))
const cockpit = createCockpit()
scene.add(cockpit.root)
cockpit.setRain(1)
cockpit.update({ ...sampleState(), time: 3.7, speed: 120 }, neutral(), true)
const menu = new T.Group()
const camera = new T.PerspectiveCamera(96, 1, 0.005, 40)
camera.rotation.order = 'YXZ'

type View = {
  /** Eye on the unscaled cockpit, metres from the design eye. */
  eye: [number, number, number]
  pitch: number
  yaw: number
}
function picture(
  view: View,
  settings: Partial<FitSettings> | undefined,
  /** Settings whose seat position the picture takes, its own by default. */
  seat = settings,
) {
  fitCockpit(cockpit, menu, seat)
  fitCockpit({ root: cockpit.root, moveSeat: () => {} }, menu, settings)
  cockpit.root.updateMatrixWorld(true)
  camera.position.set(...view.eye)
  cockpit.root.localToWorld(camera.position)
  camera.rotation.set(view.pitch, view.yaw, 0)
  // The clip planes scale along, so both sizes cut the same parts.
  camera.near = 0.005 * cockpit.root.scale.x
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
  const pixels = new Uint8Array(size * size * 4)
  const gl = renderer.getContext()
  gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  return pixels
}

type Light = { night: boolean; sun: [number, number, number] }

/** Share of the pixels that differ visibly between full size and `settings`. */
function difference(view: View, settings: Partial<FitSettings>, { night, sun }: Light) {
  cockpit.setNight(night)
  cockpit.sun.set(...sun).normalize()
  cockpit.flash.set(0.3, 0.2, -0.9, night ? 0.7 : 0)
  cockpit.update({ ...sampleState(), time: 3.7, speed: 120 }, neutral(), true)
  // The seat moves with the pilot, so it sits in the same place in both.
  const full = picture(view, undefined, settings),
    fitted = picture(view, settings)
  let changed = 0
  for (let i = 0; i < full.length; i += 4)
    if ([0, 1, 2].some((c) => Math.abs(full[i + c] - fitted[i + c]) > 2)) changed++
  return changed / (size * size)
}

/** Lit HUD pixels of the fitted cockpit that the centred full-size one lacks. */
function strayHud(settings: Partial<FitSettings>, head: [number, number, number]) {
  cockpit.setNight(false)
  cockpit.update({ ...sampleState(), time: 3.7 }, neutral(), true)
  const hidden: T.Object3D[] = []
  cockpit.root.traverse((o) => {
    const hud = o instanceof T.Mesh && (o.material as T.ShaderMaterial).uniforms?.displayMap
    if (o instanceof T.Mesh && !hud && o.visible) hidden.push(o)
  })
  for (const o of hidden) o.visible = false
  const level = (pixels: Uint8Array, i: number) => pixels[i + 1]
  const centred = picture({ eye: [0, 0, 0], pitch: 0, yaw: 0 }, undefined)
  // The head leaves the design eye, the picture stays aimed straight ahead.
  const moved = picture({ eye: head, pitch: 0, yaw: 0 }, settings)
  for (const o of hidden) o.visible = true
  let lit = 0,
    stray = 0
  for (let y = 1; y < size - 1; y++)
    for (let x = 1; x < size - 1; x++) {
      const i = (y * size + x) * 4
      if (level(moved, i) < 100) continue
      lit++
      // Allow the one pixel by which a stroke may round differently.
      let found = false
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) found ||= level(centred, i + (v * size + u) * 4) > 50
      if (!found) stray++
    }
  return { lit, stray }
}

Object.assign(window, { cockpitFitTest: { difference, strayHud } })
