import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { ControlInput, FlightState } from '../contracts'
import { type Avionics, gearLabel } from './avionics'
import { surface } from './displays'
import { hardware } from './hardware'
import type { CockpitKit } from './kit'

const switches = [
  ['gear', 'Fahrwerk', 'LDG GEAR'],
  ['airbrake', 'Luftbremse', 'SPD BRK'],
  ['assist', 'Flughilfe', 'ASSIST'],
  ['brakes', 'Radbremse', 'BRAKES'],
] as const

// Simulator shortcuts below the standby instruments, centred on the original
// four bays. Metres relative to the pilot eye, positive Z towards the pilot.
export function landingPanel(
  { part, box, metal, charcoal, black }: CockpitKit,
  root: T.Group,
  buttons: T.Object3D[],
  controls: Avionics,
) {
  const { moving, build } = hardware(root)
  const { g, tex } = surface(1536, 284)
  const plate = new T.MeshBasicMaterial({ map: tex })
  const touch = new T.MeshBasicMaterial({ visible: false })
  const cy = -0.649,
    z = -0.659
  const raised = [false, false, false, false]
  const axis = Math.PI / 2
  box(0.63, 0.128, 0.043, 0, -0.65, -0.682, charcoal, 0.012)
  part(new T.PlaneGeometry(0.6, 0.111), 0, cy, z, plate)
  const coat = g.createLinearGradient(0, 0, 0, 284)
  coat.addColorStop(0, '#41494b')
  coat.addColorStop(0.055, '#282f32')
  coat.addColorStop(0.76, '#181f22')
  coat.addColorStop(1, '#0c1012')
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  function legend(t: string, x: number, y: number, sz = 31) {
    g.font = 'bold ' + sz + 'px monospace'
    g.fillStyle = '#efeeda'
    g.fillText(t, x, y)
  }
  for (const [i, [action, label, caption]] of switches.entries()) {
    const cx = (i - 1.5) * 0.15,
      x = cx - 0.015,
      y = cy - 0.009
    g.save()
    g.translate(i * 384, 0)
    g.fillStyle = coat
    g.fillRect(0, 0, 384, 284)
    g.fillStyle = '#05090b'
    g.fillRect(0, 0, 7, 284)
    g.fillRect(45, 65, 294, 6)
    g.fillStyle = '#b9bcae'
    g.fillRect(45, 65, 294, 2)
    legend(caption, 192, 36, 36)
    legend(i ? 'ON' : 'UP', 55, 111)
    legend(i ? 'OFF' : 'DN', 55, 237)
    const shade = g.createRadialGradient(156, 176, 25, 156, 182, 100)
    shade.addColorStop(0, '#030507')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = shade
    g.fillRect(65, 75, 198, 200)
    g.restore()
    for (const sign of [-1, 1]) {
      const dx = cx + sign * 0.063
      part(new T.CylinderGeometry(0.005, 0.006, 0.003, 12), dx, cy + 0.042, z + 0.002, metal, axis)
      box(0.007, 0.0015, 0.001, dx, cy + 0.042, z + 0.0037, black, 0, sign * 0.67)
    }
    const pad = new T.Mesh(new T.BoxGeometry(0.137, 0.099, 0.063), touch)
    pad.position.set(cx, cy - 0.005, z + 0.031)
    pad.userData = { action, label }
    buttons.push(pad)
    root.add(pad)
    const pivot = () =>
      new T.Matrix4().makeRotationX(raised[i] ? -0.52 : 0.52).setPosition(x, y, z + 0.008)
    if (i === 0) {
      box(0.044, 0.075, 0.009, x, y, z + 0.004, black, 0.004)
      for (const d of [-1, 1]) {
        box(0.006, 0.078, 0.016, x + d * 0.021, y, z + 0.008, metal, 0.002)
        box(0.004, 0.072, 0.003, x + d * 0.021, y, z + 0.016, charcoal)
      }
      moving(
        new RoundedBoxGeometry(0.014, 0.011, 0.041, 1, 0.002).translate(0, 0, 0.019),
        0xadb5b1,
        pivot,
      )
      // Ribbed wheel grip on an axle across the slot.
      for (const [radius, width, color] of [
        [0.016, 0.046, 0xe4ddc6],
        [0.012, 0.051, 0x444c4f],
        [0.006, 0.053, 0xaab3b4],
      ]) {
        moving(
          new T.CylinderGeometry(radius, radius, width, 24).rotateZ(axis).translate(0, 0, 0.041),
          color,
          pivot,
        )
      }
      for (const dx of [-0.017, -0.012, 0.012, 0.017])
        moving(
          new T.CylinderGeometry(0.0164, 0.0164, 0.0016, 24).rotateZ(axis).translate(dx, 0, 0.041),
          0x595c5c,
          pivot,
        )
    } else {
      part(new T.CylinderGeometry(0.019, 0.021, 0.005, 6), x, y, z + 0.003, metal, axis)
      part(new T.CylinderGeometry(0.014, 0.016, 0.009, 16), x, y, z + 0.008, black, axis)
      part(new T.TorusGeometry(0.012, 0.002, 5, 20), x, y, z + 0.012, metal)
      moving(
        new T.CylinderGeometry(0.004, 0.007, 0.035, 12).rotateX(axis).translate(0, 0, 0.0175),
        0xb9c2c3,
        pivot,
      )
      moving(
        new RoundedBoxGeometry(0.023, 0.011, 0.027, 1, 0.004).translate(0, 0, 0.037),
        i === 3 ? 0xbc371e : 0x788589,
        pivot,
      )
      for (const dz of [0.03, 0.035, 0.04, 0.045])
        moving(new T.BoxGeometry(0.021, 0.0116, 0.0017).translate(0, 0, dz), 0x2a3033, pivot)
    }
  }
  const updateLevers = build('Landing controls')
  // An independent lamp atlas keeps the legends dimmable without dimming the
  // telltales. The flight model supplies one travel signal for all three legs.
  const lamps = surface(384, 64, 'Landing lamps')
  const lens = new T.MeshBasicMaterial({ map: lamps.tex })
  const positions = [
    [-0.18, -0.648],
    [-0.193, -0.675],
    [-0.167, -0.675],
    [-0.03, -0.657],
    [0.12, -0.657],
    [0.27, -0.657],
  ]
  for (const [i, [x, y]] of positions.entries()) {
    const r = i < 3 ? 0.009 : 0.013
    part(new T.CylinderGeometry(r + 0.004, r + 0.005, 0.006, 16), x, y, z + 0.004, black, axis)
    part(new T.TorusGeometry(r + 0.001, 0.0016, 5, 16), x, y, z + 0.007, metal)
    const face = new T.CircleGeometry(r, 20)
    const uv = face.attributes.uv
    for (let n = 0; n < uv.count; n++) uv.setX(n, (i + uv.getX(n)) / positions.length)
    part(face, x, y, z + 0.0072, lens)
  }
  let lastGear: string | undefined
  let lastTest = false,
    lastBrake = false,
    lastNight: boolean | undefined
  let lastAssist = false,
    lastBrakes = false
  return (s: FlightState, c: ControlInput) => {
    const test = controls.switches.lampTest
    const gear = gearLabel(s.gearPosition)
    const brakeDeployed = s.brakePosition > 0.015
    if (
      gear !== lastGear ||
      lastTest !== test ||
      lastBrake !== brakeDeployed ||
      lastAssist !== c.assist ||
      lastBrakes !== c.brakes
    ) {
      lastGear = gear
      lastTest = test
      lastBrake = brakeDeployed
      lastAssist = c.assist
      lastBrakes = c.brakes
      const ctx = lamps.g
      const down = gear === 'GEAR DN'
      const active = [down, down, down, brakeDeployed, c.assist, c.brakes]
      for (const [i, on] of active.entries()) {
        const x = i * 64
        const transit = i < 3 && gear === 'TRANSIT' && !test
        const hue = transit ? '#ff3e12' : i === 3 || i === 5 ? '#ffaf26' : '#36ff8a'
        const lit = on || test || transit
        const glass = ctx.createRadialGradient(x + 26, 22, 6, x + 32, 32, 34)
        glass.addColorStop(0, lit ? '#fffbd9' : '#475457')
        glass.addColorStop(0.48, lit ? hue : '#1c2a29')
        glass.addColorStop(1, lit ? '#312712' : '#070a0c')
        ctx.fillStyle = glass
        ctx.fillRect(x, 0, 64, 64)
      }
      lamps.tex.needsUpdate = true
    }
    plate.color.setHex(controls.night ? (controls.switches.panel ? 0xffba78 : 0x42424a) : 0xffffff)
    if (
      lastNight === controls.night &&
      raised[0] === !c.gear &&
      raised[1] === c.airbrake &&
      raised[2] === c.assist &&
      raised[3] === c.brakes
    )
      return
    lastNight = controls.night
    raised[0] = !c.gear
    raised[1] = c.airbrake
    raised[2] = c.assist
    raised[3] = c.brakes
    updateLevers(controls.night)
  }
}
