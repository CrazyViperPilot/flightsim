import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { ControlInput } from '../contracts'
import type { Avionics } from './avionics'
import { text, worn, type instrumentFaces } from './dials'
import { hardware } from './hardware'
import type { CockpitKit } from './kit'
import { mounts, places, type Mount, type Spot } from './layout'
import type { Reading } from './signals'

const axis = Math.PI / 2
/** Metres covered by the plates, and their resolution. */
const upper = { y: 0.0585, w: 0.146, h: 0.115 },
  lower = { y: -0.0575, w: 0.146, h: 0.115 },
  knob = { w: 0.084, h: 0.116 }
const density = 2400

const switches = [
  ['airbrake', 'Luftbremse', 'SPD BRK', 'OPEN', 'SHUT', 'airbrakeLamp', 0x7d8b8f],
  ['assist', 'Flughilfe', 'ASSIST', 'ON', 'OFF', 'assistLamp', 0x7d8b8f],
  ['brakes', 'Radbremse', 'BRAKES', 'ON', 'OFF', 'brakesLamp', 0xbc371e],
  ['landing', 'Landelicht', 'LDG LIGHT', 'ON', 'OFF', 'landingLamp', 0x7d8b8f],
] as const

// Lever, and its lamp between the two legends, beside the centre of a bay. The
// strip light of the side wall covers the outer edge of the panel.
const lever = -0.01,
  side = 0.0195

type Hardware = {
  ring(k: CockpitKit, spot: Spot, inner: number, outer: number, depth?: number): void
  screw(k: CockpitKit, x: number, y: number, z: number, r?: number): void
}

/**
 * Gear, speed brake, flight aid, wheel brake and landing light on the left
 * auxiliary console, and the fuel test selector on the pedestal. All levers
 * share one draw. Coordinates are those of the faces in layout.ts.
 */
export function leftPanel(
  { left: kit, pedestal }: Record<'left' | 'pedestal', CockpitKit>,
  root: T.Group,
  buttons: T.Object3D[],
  controls: Avionics,
  { cell, add }: ReturnType<typeof instrumentFaces>,
  { ring, screw }: Hardware,
) {
  const { part, box, metal, charcoal, black } = kit
  const { moving, build } = hardware(root)
  const touch = new T.MeshBasicMaterial({ visible: false })
  const at = ([x, y]: Spot, z = 0, mount: Mount = 'left') =>
    mounts[mount].clone().multiply(new T.Matrix4().makeTranslation(x, y, z))
  function pad(action: string, label: string, spot: Spot, [w, h, d]: number[], mount?: Mount) {
    const o = new T.Mesh(new T.BoxGeometry(w, h, d), touch)
    at(spot, d / 2, mount).decompose(o.position, o.quaternion, o.scale)
    o.userData = { action, label }
    buttons.push(o)
    root.add(o)
  }
  /** Plate in metres relative to its centre, painted at a fixed resolution. */
  function plate(
    spot: Spot,
    w: number,
    h: number,
    seed: number,
    paint: (g: CanvasRenderingContext2D, at: (x: number, y: number) => [number, number]) => void,
    mount: Mount = 'left',
  ) {
    const field = cell(Math.round(w * density), Math.round(h * density), (g, px, py) => {
      worn(g, px, py, seed)
      paint(g, (x, y) => [(x - spot[0]) * density + px / 2, (spot[1] - y) * density + py / 2])
    })
    add(new T.PlaneGeometry(w, h), at(spot, 0.0022, mount), field, { plate: true })
  }
  const well = (g: CanvasRenderingContext2D, [x, y]: [number, number], r: number) => {
    const shade = g.createRadialGradient(x, y, r * 0.4, x, y + r * 0.1, r)
    shade.addColorStop(0, '#020304')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = shade
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }

  const { gear, gearLamps } = places.left
  plate([0, upper.y], upper.w, upper.h, 61, (g, to) => {
    text(g, 'LANDING GEAR', ...to(0, 0.108), 22)
    well(g, to(...gear), 105)
    text(g, 'UP', ...to(gear[0] + 0.0325, gear[1] + 0.034), 19)
    text(g, 'DN', ...to(gear[0] + 0.0325, gear[1] - 0.034), 19)
    text(g, 'WHEELS', ...to(gearLamps[0], gearLamps[1] + 0.0305), 18)
    well(g, to(gearLamps[0], gearLamps[1] - 0.002), 78)
    text(g, 'DOWN', ...to(gearLamps[0], gearLamps[1] - 0.032), 18)
  })
  plate([0, lower.y], lower.w, lower.h, 877, (g, to) => {
    for (const [action, , caption, up, down] of switches) {
      const [x, y] = places.left[action]
      text(g, caption, ...to(x + 0.002, y + 0.0215), 19)
      well(g, to(x + lever, y - 0.004), 48)
      text(g, up, ...to(x + side, y + 0.0095), 15)
      text(g, down, ...to(x + side, y - 0.0185), 15)
    }
    g.fillStyle = '#04070a'
    g.fillRect(...to(-0.0006, lower.y + lower.h / 2), 3, lower.h * density)
    g.fillRect(...to(-lower.w / 2, -0.054), lower.w * density, 3)
  })
  // Edge of both plates, so they stand proud of the grey frame.
  for (const { y, w, h } of [upper, lower]) {
    box(w, h, 0.005, 0, y, -0.0004, black, 0.002)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        screw(kit, sx * (w / 2 - 0.0062), y + sy * (h / 2 - 0.0062), 0.0032, 0.0033)
  }

  const raised = {
    gear: false,
    airbrake: false,
    assist: false,
    brakes: false,
    landing: false,
    fuelTest: false,
  }
  type Lever = keyof typeof raised
  const swing = (name: Lever, spot: Spot, z: number) => () =>
    at(spot, z).multiply(new T.Matrix4().makeRotationX(raised[name] ? -0.52 : 0.52))

  // Ribbed wheel on an axle across the slot.
  {
    const [x, y] = gear
    box(0.044, 0.079, 0.008, x, y, 0.004, black, 0.004)
    for (const d of [-1, 1]) {
      box(0.006, 0.082, 0.014, x + d * 0.021, y, 0.008, metal, 0.002)
      box(0.004, 0.076, 0.003, x + d * 0.021, y, 0.0153, charcoal)
    }
    const pivot = swing('gear', gear, 0.008)
    moving(new RoundedBoxGeometry(0.014, 0.011, 0.043, 1, 0.002).translate(0, 0, 0.02), 0xadb5b1, pivot)
    for (const [radius, width, color] of [
      [0.0165, 0.046, 0xe8e2cd],
      [0.012, 0.051, 0x444c4f],
      [0.006, 0.053, 0xaab3b4],
    ])
      moving(
        new T.CylinderGeometry(radius, radius, width, 24).rotateZ(axis).translate(0, 0, 0.043),
        color,
        pivot,
      )
    for (const dx of [-0.017, -0.012, 0.012, 0.017])
      moving(
        new T.CylinderGeometry(0.0169, 0.0169, 0.0016, 24).rotateZ(axis).translate(dx, 0, 0.043),
        0x595c5c,
        pivot,
      )
    pad('gear', 'Fahrwerk', [0, upper.y - 0.001], [0.144, 0.106, 0.062])
  }

  /** Round lens, dark first, then the colours it can take. */
  const lens = (colors: string[]) => {
    const size = 56
    const field = cell(size * (colors.length + 1), size, (g) => {
      for (const [i, color] of ['', ...colors].entries()) {
        const x = i * size + size / 2
        const face = g.createRadialGradient(x - 5, size * 0.38, 3, x, size / 2, size * 0.56)
        face.addColorStop(0, color ? '#fffbe2' : '#4b5a58')
        face.addColorStop(0.5, color || '#1b2a27')
        face.addColorStop(1, color ? '#2c3013' : '#070a0b')
        g.fillStyle = face
        g.fillRect(i * size, 0, size, size)
      }
    })
    return { ...field, w: size }
  }
  const lamp = (spot: Spot, r: number, field: ReturnType<typeof lens>, reading: Reading) => {
    ring(kit, spot, r, r + 0.0042, 0.0075)
    add(new T.CircleGeometry(r, 18), at(spot, 0.0062), field, { lamp: reading })
  }
  const green = '#2fff86',
    wheels = lens([green, '#ff3a12'])
  for (const [dx, dy] of [
    [0, 0.0125],
    [-0.0135, -0.0125],
    [0.0135, -0.0125],
  ])
    lamp([gearLamps[0] + dx, gearLamps[1] + dy], 0.0085, wheels, 'gearLamp')

  const steady = lens([green]),
    attention = lens(['#ffaf26'])
  for (const [action, label, , , , reading, color] of switches) {
    const spot = places.left[action]
    const [x, y] = spot
    const pivot = swing(action, [x + lever, y - 0.004], 0.007)
    part(new T.CylinderGeometry(0.0115, 0.0125, 0.004, 6), x + lever, y - 0.004, 0.0035, metal, axis)
    part(new T.CylinderGeometry(0.008, 0.0095, 0.006, 14), x + lever, y - 0.004, 0.0075, black, axis)
    moving(
      new T.CylinderGeometry(0.0028, 0.0045, 0.026, 10).rotateX(axis).translate(0, 0, 0.013),
      0xb9c2c3,
      pivot,
    )
    moving(new RoundedBoxGeometry(0.0155, 0.009, 0.019, 1, 0.003).translate(0, 0, 0.027), color, pivot)
    for (const dz of [0.022, 0.0265, 0.031])
      moving(new T.BoxGeometry(0.0142, 0.0095, 0.0014).translate(0, 0, dz), 0x2a3033, pivot)
    const calm = action === 'assist' || action === 'landing'
    lamp([x + side, y - 0.0045], 0.0052, calm ? steady : attention, reading)
    pad(action, label, [x, y + 0.002], [0.07, 0.049, 0.046])
  }

  // Fuel panel on the pedestal. The gauge itself sits on the right console.
  {
    const spot = places.pedestal.fuelTest
    const [x, y] = spot
    plate(
      spot,
      knob.w,
      knob.h,
      4711,
      (g, to) => {
        text(g, 'FUEL QTY', ...to(x, y + 0.046), 22)
        text(g, 'NORM', ...to(x - 0.022, y + 0.0265), 18)
        text(g, 'TEST', ...to(x + 0.022, y + 0.0265), 18)
        g.strokeStyle = '#dad9c8'
        g.lineWidth = 3
        for (const s of [-1, 1]) {
          g.beginPath()
          g.moveTo(...to(x + s * 0.0125, y + 0.0095))
          g.lineTo(...to(x + s * 0.018, y + 0.0185))
          g.stroke()
        }
        well(g, to(x, y - 0.006), 74)
        text(g, 'GAUGE CHECK', ...to(x, y - 0.0445), 17, '#c9ccbd')
      },
      'pedestal',
    )
    pedestal.box(knob.w, knob.h, 0.005, x, y, -0.0004, black, 0.002)
    pedestal.part(new T.CylinderGeometry(0.0185, 0.0195, 0.004, 24), x, y - 0.006, 0.004, metal, axis)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) screw(pedestal, x + sx * 0.0358, y + sy * 0.0518, 0.0032, 0.0033)
    const pivot = () =>
      at([x, y - 0.006], 0.006, 'pedestal').multiply(
        new T.Matrix4().makeRotationZ(raised.fuelTest ? -0.62 : 0.62),
      )
    moving(
      new T.CylinderGeometry(0.0155, 0.0165, 0.007, 20).rotateX(axis).translate(0, 0, 0.0035),
      0x23292b,
      pivot,
    )
    moving(
      new RoundedBoxGeometry(0.0085, 0.033, 0.009, 1, 0.003).translate(0, 0, 0.0105),
      0x31383a,
      pivot,
    )
    moving(new T.BoxGeometry(0.002, 0.0135, 0.0006).translate(0, 0.009, 0.0152), 0xf3efdc, pivot)
    pad('fuelTest', 'Tankanzeige prüfen', [x, y - 0.002], [0.08, 0.084, 0.034], 'pedestal')
  }

  const refresh = build('Landing controls')
  let shown = ''
  return (c: ControlInput) => {
    const { landing, fuelTest } = controls.switches
    Object.assign(raised, {
      gear: !c.gear,
      airbrake: c.airbrake,
      assist: c.assist,
      brakes: c.brakes,
      landing,
      fuelTest,
    })
    const state = Object.values(raised).map(Number).join('') + controls.night
    if (state === shown) return
    shown = state
    refresh(controls.night)
  }
}
