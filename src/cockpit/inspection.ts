import * as T from 'three'
import { createCockpit } from './index'
import { neutral, type FlightState } from '../contracts'

export const stations = ['pilot', 'panel', 'analog', 'left', 'right', 'seat']
const views: Record<string, [number, number, number, number, number, number, number]> = {
  // Camera and focus in the same pilot-relative coordinates as the simulation.
  pilot: [0, 0, 0, 0, -0.203, -0.82, 71],
  panel: [0, -0.07, 0.03, 0, -0.42, -0.665, 62],
  analog: [0, -0.27, -0.27, 0, -0.606, -0.574, 54],
  left: [-0.445, 0.245, 0.22, -0.463, -0.474, 0.09, 83],
  right: [0.445, 0.245, 0.22, 0.463, -0.474, 0.09, 83],
  leftWide: [-0.328, 0.11, 0.19, -0.463, -0.474, 0.09, 70],
  rightWide: [0.328, 0.11, 0.19, 0.463, -0.474, 0.09, 70],
  seat: [-0.105, 0.33, -0.64, 0.015, -0.226, 0.09, 86],
}

const horizontalFit: Record<string, number> = { analog: 0.48, panel: 1.17, pilot: 0.78 }

export function inspectCockpit(scene: T.Scene, canvas: HTMLCanvasElement, invalidate: () => void) {
  const cabin = createCockpit()
  scene.add(cabin.root)
  cabin.root.updateMatrixWorld(true)
  const camera = new T.PerspectiveCamera(65, 1, 0.012, 6)
  const input = neutral()
  const state = sampleState()
  let force = true
  function pose(name: string, aspect: number) {
    feedback(undefined)
    const [x, y, z, tx, ty, tz, fov] =
      views[aspect >= 1.3 && (name === 'left' || name === 'right') ? name + 'Wide' : name]
    camera.aspect = aspect
    camera.rotation.order = 'YXZ'
    camera.position.set(x, y, z)
    camera.lookAt(tx, ty, tz)
    const fittedFov = T.MathUtils.radToDeg(2 * Math.atan((horizontalFit[name] ?? 0.58) / aspect))
    camera.fov = T.MathUtils.clamp(fittedFov, fov, 128)
    camera.updateProjectionMatrix()
    force = true
    invalidate()
  }
  const ray = new T.Raycaster()
  const readout = document.getElementById('readout')!
  function hit(e: PointerEvent) {
    // A pointer event can arrive before the first render after a view change.
    camera.updateMatrixWorld()
    ray.setFromCamera(
      new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
      camera,
    )
    return cabin.aim(ray)
  }
  function feedback(target: ReturnType<typeof cabin.aim>) {
    const label = target?.label
    canvas.style.cursor = target ? 'pointer' : ''
    cabin.hover(target?.object, target?.spot)
    if (!target || !label) {
      readout.textContent = ''
      return
    }
    const { switches, dials, range } = cabin.controls
    const { action } = target
    const dial = action.slice(0, -1)
    let value = ''
    if (Object.hasOwn(switches, action)) value = switches[action as keyof typeof switches] ? 'An' : 'Aus'
    if (Object.hasOwn(dials, dial))
      value = dial === 'range' ? range + ' NM' : 1 + dials[dial as keyof typeof dials] + ' / 5'
    readout.textContent = label + (value ? '  ·  ' + value : '')
  }
  canvas.addEventListener('pointerleave', () => feedback(undefined))
  let pointer: { x: number; y: number; id: number; drag: boolean } | undefined
  canvas.addEventListener('pointerdown', (e) => {
    if (!cabin.root.visible || pointer) return
    canvas.setPointerCapture(e.pointerId)
    pointer = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: false }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!cabin.root.visible) return
    if (!pointer) {
      feedback(hit(e))
      return
    }
    if (pointer.id !== e.pointerId) return
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y
    if (!pointer.drag && Math.hypot(dx, dy) < 5) return
    feedback(undefined)
    pointer.drag = true
    pointer.x = e.clientX
    pointer.y = e.clientY
    camera.rotation.y -= dx * 0.004
    camera.rotation.x = T.MathUtils.clamp(
      camera.rotation.x - dy * 0.004,
      -Math.PI * 0.499,
      Math.PI * 0.499,
    )
    invalidate()
  })
  canvas.addEventListener('pointercancel', () => (pointer = undefined))
  canvas.addEventListener('pointerup', (e) => {
    if (pointer?.id !== e.pointerId) return
    const click = !pointer.drag
    pointer = undefined
    if (!click || !cabin.root.visible) return
    const target = hit(e),
      cmd = target?.action
    if (!cmd) return
    if (cmd === 'gear' || cmd === 'airbrake')
      document.getElementById(cmd === 'gear' ? 'gear' : 'brakes')!.click()
    else if (cmd === 'brakes' || cmd === 'assist')
      input[cmd as 'brakes' | 'assist'] = !input[cmd as 'brakes' | 'assist']
    else cabin.select(cmd)
    feedback(target)
    canvas.dataset.control = cmd
    force = true
    invalidate()
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!cabin.root.visible) return
      e.preventDefault()
      camera.fov = T.MathUtils.clamp(camera.fov * Math.exp(e.deltaY * 0.001), 25, 111)
      camera.updateProjectionMatrix()
      invalidate()
    },
    { passive: false },
  )
  function update(
    time: number,
    gear: number,
    brake: number,
    test: boolean,
    gearDown: boolean,
    airbrake: boolean,
  ) {
    const phase = test ? time : 0
    state.time = time
    input.gear = gearDown
    input.airbrake = airbrake
    state.gearPosition = gear
    state.gear = gear >= 0.95
    state.brakePosition = brake
    state.airbrake = brake > 0.015
    state.roll = 0.41 * Math.sin(phase)
    state.pitch = 0.056 + 0.089 * Math.sin(phase * 1.3)
    state.heading = 0.24 + 0.23 * Math.sin(phase * 0.74)
    state.verticalSpeed = 14 * Math.sin(phase * 1.3)
    state.y = 1100 + (14 / 1.3) * (1 - Math.cos(phase * 1.3))
    state.speed = 160 + 34 * Math.sin(phase * 0.82)
    state.rpm = 0.78 + 0.17 * Math.sin(phase * 0.82)
    state.throttle = input.throttle = 0.38 + 0.31 * Math.sin(phase * 0.82)
    input.pitch = test ? 0.45 * Math.cos(phase * 1.3) : 0
    input.roll = 0.6 * Math.sin(phase)
    cabin.update(state, input, force || !test)
    force = false
    canvas.dataset.ded = cabin.controls.ded
    const { mfd, switches } = cabin.controls
    canvas.dataset.mfd = switches.rightMfd ? mfd.page('right') : 'off'
    canvas.dataset.leftMfd = switches.leftMfd ? mfd.page('left') : 'off'
    canvas.dataset.hud = String(cabin.controls.switches.hud)
    canvas.dataset.flood = String(cabin.controls.dials.flood)
    canvas.dataset.range = String(cabin.controls.range)
  }
  return { root: cabin.root, camera, pose, update, setNight: cabin.setNight, controls: cabin.controls }
}

export function sampleState(): FlightState {
  return {
    time: 0,
    x: 1250,
    y: 1100,
    z: 5450,
    heading: 0.24,
    pitch: 0.056,
    roll: 0,
    speed: 160,
    verticalSpeed: 0,
    aoa: 0.05,
    g: 1,
    fuel: 0.83,
    rpm: 0.78,
    gearPosition: 1,
    noseCompression: 0,
    leftCompression: 0,
    rightCompression: 0,
    noseSteer: 0,
    noseSpin: 0,
    leftSpin: 0,
    rightSpin: 0,
    aileron: 0,
    elevator: 0,
    rudder: 0,
    brakePosition: 0,
    gear: true,
    grounded: false,
    crashed: false,
    throttle: 0.38,
    airbrake: false,
  }
}
