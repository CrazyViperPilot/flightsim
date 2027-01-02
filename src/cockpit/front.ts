import * as T from 'three'
import type { Avionics } from './avionics'
import { dialCover } from './dialGlass'
import { ink, instrumentFaces, text, type Cell } from './dials'
import * as scale from './gauges'
import type { CockpitKit } from './kit'
import { leftPanel } from './landingPanel'
import { mounted, mounts, places, sizes, type Mount, type Spot } from './layout'
import type { Scene } from './refresh'
import { readings, type Reading } from './signals'

type Context = CanvasRenderingContext2D
/** A parked aircraft. Only names the readings. */
const still = { s: {} as Scene['s'], c: {} as Scene['c'] }
const turn = Math.PI * 2
const facing = Math.PI / 2

function tick(g: Context, angle: number, radius: number, length: number, size: number, color = ink) {
  g.save()
  g.rotate(angle)
  g.fillStyle = color
  g.fillRect(-size / 2, -radius, size, length)
  g.restore()
}
/** A dark face with the origin moved to its centre. */
function enamelled(g: Context, size: number) {
  const r = size / 2
  const face = g.createRadialGradient(r, r * 0.7, r * 0.06, r, r, r)
  face.addColorStop(0, '#20262a')
  face.addColorStop(0.72, '#12171a')
  face.addColorStop(1, '#050709')
  g.fillStyle = face
  g.fillRect(0, 0, size, size)
  g.translate(r, r)
}

/** The one picture and mesh of all instruments and lettering, still to be filled. */
export function panelFaces(controls: Avionics) {
  const order = Object.keys(readings(still, controls)) as Reading[]
  return { order, ...instrumentFaces(order) }
}
export type PanelFaces = ReturnType<typeof panelFaces>

/**
 * The pedestal, both auxiliary consoles and the lights around the head-up
 * display. Completes `faces`, so all other lettering comes before. `frame` is the light grey paint around the black panels. Static metal joins the batches of the cockpit, everything painted or
 * moving on the instruments is one mesh, see dials.ts.
 */
export function frontPanels(
  kit: CockpitKit,
  root: T.Group,
  buttons: T.Object3D[],
  controls: Avionics,
  faces: PanelFaces,
  frame: T.Material,
  glass: T.Material,
) {
  const { order, cell, add } = faces
  const { black, metal, charcoal } = kit
  const on = {
    pedestal: mounted(kit, mounts.pedestal),
    left: mounted(kit, mounts.left),
    right: mounted(kit, mounts.right),
  }
  const at = (mount: Mount, [x, y]: Spot, z = 0) =>
    mounts[mount].clone().multiply(new T.Matrix4().makeTranslation(x, y, z))
  const sheet = (w: number, h: number) => new T.PlaneGeometry(w, h)

  // Plain colours for hands, index marks and the aircraft symbol.
  const swatch = (color: string): Cell => {
    const { x, y } = cell(12, 12, (g, w, h) => {
      g.fillStyle = color
      g.fillRect(0, 0, w, h)
    })
    // One point, whatever the UVs of the part.
    return { x: x + 6, y: y + 6, w: 0, h: 0 }
  }

  // The tall fields come first, so the rows of the atlas fill up evenly.
  const climbStep = 56,
    alphaStep = 15
  const half = 148
  const climbTape = cell(100, 12 * climbStep + 2 * half, (g, w, h) => {
    g.fillStyle = '#101517'
    g.fillRect(0, 0, w, h)
    for (let v = -12; v <= 12; v++) {
      const y = half + (6 - v / 2) * climbStep
      g.fillStyle = ink
      g.fillRect(0, y - 2, v % 2 ? 22 : 36, 4)
      if (v % 2 === 0) text(g, String(Math.abs(v / 2)), 64, y + 2, 44)
    }
    g.fillStyle = '#ffcb53'
    g.fillRect(0, half + 6 * climbStep - 3, 100, 6)
  })
  const alphaTape = cell(100, 37 * alphaStep + 2 * half, (g, w, h) => {
    g.fillStyle = '#101517'
    g.fillRect(0, 0, w, h)
    const row = (v: number) => half + (32 - v) * alphaStep
    // The bands of the approach light: fast, on speed and slow.
    for (const [from, to, color] of [
      [11, 14, '#2f8d4c'],
      [14, 17, '#c08a21'],
      [17, 50, '#a8311f'],
    ] as const) {
      g.fillStyle = color
      g.fillRect(84, row(to), 16, (to - from) * alphaStep)
    }
    for (let v = -12; v <= 40; v++) {
      g.fillStyle = ink
      g.fillRect(0, row(v) - 1.5, v % 5 ? 14 : 28, 3)
      if (v % 5 === 0) text(g, String(v), 54, row(v) + 2, 36)
    }
  })
  const digits = cell(36, 12 * 48, (g, w, h) => {
    g.fillStyle = '#07090a'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 11; i++) text(g, String(i % 10), w / 2, i * 48 + 26, 44)
    text(g, '–', w / 2, scale.dash * 48 + 24, 40)
  })
  const ball = cell(640, 320, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h / 2)
    sky.addColorStop(0, '#16456f')
    sky.addColorStop(1, '#5ea2c8')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h / 2)
    const earth = g.createLinearGradient(0, h / 2, 0, h)
    earth.addColorStop(0, '#9a6239')
    earth.addColorStop(1, '#43230f')
    g.fillStyle = earth
    g.fillRect(0, h / 2, w, h / 2)
    g.fillStyle = ink
    g.fillRect(0, h / 2 - 2, w, 4)
    // A quarter of the picture is the side that faces the pilot.
    for (const middle of [0.25, 0.75])
      for (let angle = -80; angle <= 80; angle += 10) {
        if (!angle) continue
        const y = h / 2 - (angle / 180) * h
        // Keep the lines as long and the digits as wide towards the poles.
        const wide = 1 / Math.max(0.3, Math.cos((angle * Math.PI) / 180))
        const reach = (angle % 30 ? 17 : 27) * wide
        g.fillRect(w * middle - reach, y - 1.2, 2 * reach, 2.4)
        if (angle % 30) continue
        for (const side of [-1, 1]) {
          g.save()
          g.translate(w * middle + side * (reach + 13 * wide), y)
          g.scale(wide, 1)
          text(g, String(Math.abs(angle)), 0, 1, 17)
          g.restore()
        }
      }
  })

  const big = 288,
    small = 200
  const airspeed = cell(big, big, (g, size) => {
    enamelled(g, size)
    for (let n = 0; n <= 40; n++) {
      const angle = scale.speedAngle(n * 20)
      const major = n % 5 === 0
      tick(g, angle, 136, major ? 24 : 13, major ? 5 : 2.6)
      if (major) text(g, String(n / 5), 95 * Math.sin(angle), -95 * Math.cos(angle), 35)
    }
    text(g, 'TAS', 0, -58, 21)
    text(g, 'KNOTS ×100', 0, -37, 13, '#c9ccbd')
    text(g, 'MACH', 0, 23, 15, '#c9ccbd')
    g.fillStyle = '#07090a'
    g.fillRect(-45, 32, 90, 32)
    g.fillStyle = ink
    g.fillRect(-14.5, 55, 5, 5)
  })
  const altimeter = cell(big, big, (g, size) => {
    enamelled(g, size)
    for (let n = 0; n < 50; n++) {
      const angle = scale.altitudeAngle(n * 20)
      const major = n % 5 === 0
      tick(g, angle, 136, major ? 24 : 13, major ? 5 : 2.6)
      if (major) text(g, String(n / 5), 95 * Math.sin(angle), -95 * Math.cos(angle), 35)
    }
    text(g, 'ALT', 0, -58, 21)
    text(g, 'FEET ×100', 0, -37, 13, '#c9ccbd')
    g.fillStyle = '#07090a'
    g.fillRect(-62, 23, 124, 36)
    for (const x of [26, 49]) text(g, '0', x, 42, 33)
  })
  const card = cell(big, big, (g, size) => {
    enamelled(g, size)
    for (let n = 0; n < 72; n++) {
      const angle = (n / 72) * turn
      tick(g, angle, 142, n % 2 ? 10 : 18, n % 2 ? 2.4 : 4)
      if (n % 6) continue
      const label = n % 18 ? String(n / 2) : 'NESW'[n / 18]
      g.save()
      g.rotate(angle)
      text(g, label, 0, -104, n % 18 ? 30 : 36, n % 18 ? ink : '#ffcb53')
      g.restore()
    }
    g.strokeStyle = '#596164'
    g.lineWidth = 2
    g.beginPath()
    g.arc(0, 0, 78, 0, turn)
    g.stroke()
  })
  const bank = cell(big, big, (g, size) => {
    enamelled(g, size)
    for (const deg of [-90, -60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60, 90]) {
      const major = deg % 30 === 0
      tick(g, (deg * turn) / 360, major ? 138 : 128, major ? 24 : 14, major ? 5 : 3)
    }
  })
  /** A small round gauge with its name below the hub. */
  const gauge = (
    title: string,
    unit: string,
    angle: (v: number) => number,
    [from, to, step, labelled]: [number, number, number, number],
    divide: number,
    bands: [number, number, string][] = [],
  ) =>
    cell(small, small, (g, size) => {
      enamelled(g, size)
      for (const [low, high, color] of bands) {
        g.strokeStyle = color
        g.lineWidth = 7
        g.beginPath()
        g.arc(0, 0, 93, angle(low) - facing, angle(high) - facing)
        g.stroke()
      }
      for (let v = from; v <= to; v += step) {
        const a = angle(v)
        const major = (v - from) % labelled === 0
        tick(g, a, 92, major ? 17 : 10, major ? 4 : 2.2)
        if (major) text(g, String(v / divide), 62 * Math.sin(a), -62 * Math.cos(a), 25)
      }
      text(g, title, 0, 42, 20)
      text(g, unit, 0, 66, 14, '#c9ccbd')
    })
  const green = '#37a45a',
    danger = '#d23c20'
  const engine = {
    oil: gauge('OIL', 'PSI', scale.oilAngle, [0, 100, 10, 20], 1, [[12, 80, green]]),
    nozzle: gauge('NOZ', '% OPEN', scale.nozzleAngle, [0, 100, 10, 20], 1),
    rpm: gauge('RPM', '%', scale.rpmAngle, [0, 110, 5, 20], 1, [
      [50, 103, green],
      [103, 110, danger],
    ]),
    temperature: gauge('FTIT', '°C ×100', scale.temperatureAngle, [200, 1200, 50, 200], 100, [
      [350, 1000, green],
      [1000, 1200, danger],
    ]),
  }
  const fuelFace = cell(small, small, (g, size) => {
    enamelled(g, size)
    g.strokeStyle = danger
    g.lineWidth = 7
    g.beginPath()
    g.arc(0, 0, 93, scale.fuelAngle(0) - facing, scale.fuelAngle(0.15 * scale.capacity) - facing)
    g.stroke()
    for (let v = 0; v <= 3800; v += 200) {
      const a = scale.fuelAngle(v)
      tick(g, a, 92, v % 1000 ? 10 : 17, v % 1000 ? 2.2 : 4)
      if (v % 1000 === 0) text(g, String(v / 1000), 62 * Math.sin(a), -62 * Math.cos(a), 27)
    }
    text(g, 'FUEL', 0, -30, 18)
    g.fillStyle = '#07090a'
    g.fillRect(-45, 28, 90, 27)
    for (const x of [18, 34]) text(g, '0', x, 42, 24)
    text(g, 'LBS ×1000', 0, 72, 14, '#c9ccbd')
  })
  const clockFace = cell(small, small, (g, size) => {
    enamelled(g, size)
    for (let n = 0; n < 60; n++) tick(g, (n / 60) * turn, 92, n % 5 ? 8 : 16, n % 5 ? 2 : 4)
    for (let n = 1; n <= 12; n++)
      text(g, String(n), 63 * Math.sin((n / 12) * turn), -63 * Math.cos((n / 12) * turn), 24)
    text(g, 'ELAPSED', 0, 32, 13, '#c9ccbd')
  })
  const radar = cell(small, small, (g, size) => {
    enamelled(g, size)
    g.strokeStyle = '#3f6c52'
    g.lineWidth = 2
    for (const r of [26, 56, 84]) {
      g.beginPath()
      g.arc(0, 0, r, 0, turn)
      g.stroke()
    }
    for (let n = 0; n < 12; n++) tick(g, (n / 12) * turn, 84, 11, 2, '#3f6c52')
    for (let n = 0; n < 4; n++) tick(g, (n / 4) * turn, 8, 8, 2, '#3f6c52')
  })

  /** A legend that is dark in the first field and lit in the following ones. */
  const legend = (words: string, w: number, h: number, lit: string, size = 25) => {
    const sheet = cell(2 * w, h, (g) => {
      for (const i of [0, 1]) {
        g.save()
        g.translate(i * w, 0)
        g.beginPath()
        g.rect(0, 0, w, h)
        g.clip()
        const face = g.createRadialGradient(w / 2, h * 0.45, 4, w / 2, h / 2, w * 0.62)
        face.addColorStop(0, i ? lit : '#2b2e2c')
        face.addColorStop(1, i ? '#3a1905' : '#121515')
        g.fillStyle = face
        g.fillRect(0, 0, w, h)
        g.strokeStyle = '#050607'
        g.lineWidth = 4
        g.strokeRect(0, 0, w, h)
        const lines = words.split('\n')
        for (const [n, line] of lines.entries())
          text(
            g,
            line,
            w / 2,
            h / 2 + 1 + (n - (lines.length - 1) / 2) * size * 1.02,
            size,
            i ? '#fff8dc' : '#77776a',
          )
        g.restore()
      }
    })
    return { ...sheet, w }
  }
  const amber = '#d4700c',
    redLight = '#d8290f'
  const cautions = [
    ['FUEL\nLOW', 'fuelLamp'],
    ['GEAR\nTRANSIT', 'transitLamp'],
    ['SPEED\nBRAKE', 'airbrakeLamp'],
    ['WHEEL\nBRAKE', 'brakesLamp'],
    ['HUD\nOFF', 'hudOffLamp'],
    ['DISPLAY\nOFF', 'mfdOffLamp'],
    ['NAV LT\nOFF', 'lightsOffLamp'],
    ['ASSIST\nOFF', 'assistOffLamp'],
  ] as const
  const cautionCells = cautions.map(([words]) => legend(words, 104, 64, amber, 23))
  const warnings = [
    ['ENGINE', 'engineLamp'],
    ['OIL\nPRESS', 'oilLamp'],
    ['LDG\nCONFIG', 'configLamp'],
    ['HIGH\nAOA', 'alphaLamp'],
    ['OVER\nG', 'overloadLamp'],
  ] as const
  const warningCells = warnings.map(([words]) => legend(words, 112, 58, redLight, 24))
  const steering = ['RDY', 'NWS', 'DISC'].map((words) => legend(words, 88, 60, '#1f9c4f', 30))
  const window = cell(118, 26, (g, w, h) => {
    g.fillStyle = '#1a1f21'
    g.fillRect(0, 0, w, h)
    text(g, 'MILES', 31, 14, 17)
    text(g, 'HDG', 89, 14, 17)
  })
  const ivory = swatch('#fff6d8'),
    amberInk = swatch('#ffcb53'),
    magenta = swatch('#ff5fa8'),
    dark = swatch('#050708')

  // --- Hardware shared by the instruments ---

  /** Turned ring around a round opening. `inner` is the clear radius. */
  function ring(k: CockpitKit, [x, y]: Spot, inner: number, outer: number, depth = 0.011) {
    const turned = (points: [number, number][], m: T.Material) =>
      k.part(
        new T.LatheGeometry(
          points.map(([r, z]) => new T.Vector2(r, z)),
          36,
        ),
        x,
        y,
        0,
        m,
        facing,
      )
    // Rotated about X, the axis of the lathe points at the pilot.
    turned(
      [
        [outer, 0],
        [outer, depth - 0.003],
        [outer - 0.003, depth],
      ],
      black,
    )
    turned(
      [
        [outer - 0.003, depth],
        [inner + 0.0016, depth],
      ],
      charcoal,
    )
    turned(
      [
        [inner + 0.0016, depth],
        [inner, depth - 0.0018],
      ],
      metal,
    )
    turned(
      [
        [inner, depth - 0.0018],
        [inner, 0.001],
      ],
      black,
    )
  }
  function screw(k: CockpitKit, x: number, y: number, z: number, r = 0.0038) {
    k.part(new T.CylinderGeometry(r * 0.82, r, 0.0024, 8), x, y, z, metal, facing)
    k.box(r * 1.3, 0.0009, 0.0006, x, y, z + 0.0014, black, 0, 40 * (x + y))
  }
  function flange(k: CockpitKit, [x, y]: Spot, w: number, h: number, corner = 0.006) {
    k.box(w, h, 0.006, x, y, 0.001, black, 0.0024)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) screw(k, x + sx * (w / 2 - corner), y + sy * (h / 2 - corner), 0.0048)
  }
  /** Flat hand from `tail` behind the hub to `tip`. */
  function hand(tip: number, tail: number, size: number) {
    const shape = new T.Shape()
    shape.moveTo(-size, -tail)
    shape.lineTo(-size * 0.7, tip * 0.8)
    shape.lineTo(0, tip)
    shape.lineTo(size * 0.7, tip * 0.8)
    shape.lineTo(size, -tail)
    return new T.ShapeGeometry(shape)
  }
  function hub(k: CockpitKit, [x, y]: Spot, r: number) {
    k.part(new T.CylinderGeometry(r * 0.7, r, 0.003, 12), x, y, 0.0078, black, facing)
    k.part(new T.CircleGeometry(r * 0.35, 8), x, y, 0.0094, metal)
  }
  function round(
    mount: Mount,
    spot: Spot,
    face: Cell,
    hands: [Reading, number, number, number, Cell?][],
    clear: number,
    outer: number,
  ) {
    const k = on[mount]
    ring(k, spot, clear, outer)
    add(new T.CircleGeometry(clear, 36), at(mount, spot, 0.0042), face, { hand: hands[0][0] })
    for (const [i, [turns, tip, tail, size, color]] of hands.entries())
      add(hand(tip, tail, size), at(mount, spot, 0.0062 + i * 0.0006), color ?? ivory, { turn: turns })
    hub(k, spot, clear * 0.1)
    k.part(dialCover(clear, 32, 3), spot[0], spot[1], 0.0086, glass)
  }
  /** Counter wheels with their centre at `spot`, digits `w` wide. */
  function counter(mount: Mount, [x, y]: Spot, z: number, w: number, h: number, wheels: Reading[]) {
    for (const [i, wheel] of wheels.entries())
      add(
        sheet(w * 0.94, h),
        at(mount, [x + (i - (wheels.length - 1) / 2) * w, y], z),
        { ...digits, h: 48 },
        {
          slide: [wheel, 0, 48],
        },
      )
  }

  // --- Pedestal between the knees ---
  const pedestal = on.pedestal
  const [wide, high] = sizes.pedestal
  pedestal.box(wide, high, 0.13, 0, 0, -0.067, frame, 0.007)
  // Joint around the removable panel, and its fasteners.
  for (const s of [-1, 1]) {
    pedestal.box(0.0016, high - 0.014, 0.001, s * (wide / 2 - 0.0075), 0, -0.0017, black)
    pedestal.box(wide - 0.014, 0.0016, 0.001, 0, s * (high / 2 - 0.004), -0.0017, black)
    for (const y of [0.068, -0.056]) screw(pedestal, s * (wide / 2 - 0.0155), y, 0, 0.0042)
  }
  const { airspeed: ias, altimeter: alt, alpha, attitude, climb, course } = places.pedestal
  for (const spot of [ias, alt]) flange(pedestal, spot, 0.114, 0.112)
  round('pedestal', ias, airspeed, [['speed', 0.041, 0.0065, 0.0021]], 0.047, 0.0535)
  round('pedestal', alt, altimeter, [['altitude', 0.041, 0.0065, 0.0021]], 0.047, 0.0535)
  // Metres per pixel on the large faces.
  const px = 0.094 / big
  // The decimal point is painted between the first two wheels.
  counter('pedestal', [ias[0] - 27 * px, ias[1] - 48 * px], 0.0046, 23 * px, 30 * px, ['mach3'])
  counter('pedestal', [ias[0] + 15 * px, ias[1] - 48 * px], 0.0046, 23 * px, 30 * px, ['mach2', 'mach1'])
  counter('pedestal', [alt[0] - 25 * px, alt[1] - 41 * px], 0.0046, 23 * px, 34 * px, [
    'altitude5',
    'altitude4',
    'altitude3',
  ])

  /** Upright window over a moving tape, with the value at its centre. */
  function tape(spot: Spot, field: Cell, zero: number, step: number, reading: Reading) {
    const [x, y] = spot
    const w = 0.0275,
      h = 0.082
    flange(pedestal, spot, 0.05, 0.116, 0.0055)
    for (const s of [-1, 1]) {
      pedestal.box(0.0035, h + 0.007, 0.007, x + s * (w / 2 + 0.0017), y, 0.006, charcoal, 0.0012)
      pedestal.box(w + 0.007, 0.0035, 0.007, x, y + s * (h / 2 + 0.0017), 0.006, charcoal, 0.0012)
    }
    const rows = (field.w * h) / w
    add(
      sheet(w, h),
      at('pedestal', spot, 0.0046),
      { ...field, y: field.y + zero - rows / 2, h: rows },
      {
        slide: [reading, 0, -step],
      },
    )
    // Fixed index across the window.
    add(sheet(w, 0.0016), at('pedestal', spot, 0.0076), amberInk)
    const arrow = new T.CircleGeometry(0.005, 3)
    add(arrow, at('pedestal', [x - w / 2 + 0.002, y], 0.0078), amberInk)
  }
  tape(alpha, alphaTape, half + 32 * alphaStep, alphaStep, 'alpha')
  tape(climb, climbTape, half + 6 * climbStep, climbStep, 'climb')

  flange(pedestal, attitude, 0.118, 0.118)
  ring(pedestal, attitude, 0.0475, 0.0565, 0.014)
  add(new T.RingGeometry(0.0375, 0.0475, 40, 1), at('pedestal', attitude, 0.0118), bank)
  add(new T.SphereGeometry(0.045, 36, 22), at('pedestal', attitude, -0.0135), ball, { ball: true })
  const pointer = new T.CircleGeometry(0.0042, 3, facing).translate(0, 0.0372, 0)
  add(pointer, at('pedestal', attitude, 0.0124), amberInk, { turn: 'roll' })
  // The aircraft symbol stands in front of the ball.
  const symbol = at('pedestal', attitude, 0.0332)
  for (const [w, h, x, y] of [
    [0.0155, 0.0024, -0.0205, 0],
    [0.0155, 0.0024, 0.0205, 0],
    [0.0024, 0.0055, -0.0139, -0.0022],
    [0.0024, 0.0055, 0.0139, -0.0022],
    [0.0032, 0.0032, 0, 0],
  ]) {
    add(sheet(w + 0.0012, h + 0.0012).translate(x, y, -0.0004), symbol, dark)
    add(sheet(w, h).translate(x, y, 0), symbol, amberInk)
  }
  pedestal.part(dialCover(0.0475, 32, 3).scale(1, 1, 1.5), attitude[0], attitude[1], 0.034, glass)

  const [cx, cy] = course
  flange(pedestal, course, 0.182, 0.116)
  ring(pedestal, course, 0.0475, 0.0555)
  add(new T.CircleGeometry(0.0475, 40), at('pedestal', course, 0.0042), card, { turn: 'card' })
  // Bearing pointer: a broad head at the rim and its tail on the other side.
  const arrow = new T.Shape(
    [
      [0, 0.0295],
      [-0.0056, 0.0165],
      [-0.0016, 0.0165],
      [-0.0016, 0.007],
      [0.0016, 0.007],
      [0.0016, 0.0165],
      [0.0056, 0.0165],
    ].map(([x, y]) => new T.Vector2(x, y)),
  )
  add(new T.ShapeGeometry(arrow), at('pedestal', course, 0.0058), magenta, { turn: 'bearing' })
  add(sheet(0.0032, 0.017).translate(0, -0.0165, 0), at('pedestal', course, 0.0058), magenta, {
    turn: 'bearing',
  })
  const fixed = at('pedestal', course, 0.007)
  for (const [w, h, y] of [
    [0.0022, 0.0125, 0],
    [0.0125, 0.0022, 0.0005],
    [0.006, 0.0018, -0.0052],
    [0.0022, 0.0085, 0.0427],
  ])
    add(sheet(w, h).translate(0, y, 0), fixed, ivory)
  pedestal.part(dialCover(0.0475, 32, 3), cx, cy, 0.0086, glass)
  for (const [s, wheels, part] of [
    [-1, ['miles3', 'miles2', 'miles1'], 0],
    [1, ['heading3', 'heading2', 'heading1'], 59],
  ] as const) {
    const x = cx + s * 0.0725,
      y = cy + 0.033
    pedestal.box(0.0265, 0.0145, 0.0032, x, y, 0.0052, charcoal, 0.001)
    counter('pedestal', [x, y], 0.0071, 0.0078, 0.0112, [...wheels])
    add(sheet(0.0235, 0.0104), at('pedestal', [x, y - 0.0135], 0.0044), {
      ...window,
      x: window.x + part,
      w: 59,
    })
  }

  // --- Right auxiliary console ---
  const right = on.right
  const shell = (k: CockpitKit, mount: 'left' | 'right') => {
    const [w, h] = sizes[mount]
    k.box(w + 0.011, h + 0.018, 0.1, 0, 0, -0.053, frame, 0.007)
    for (const sx of [-1, 1])
      for (const y of [0.062, -0.062]) screw(k, sx * (w / 2 + 0.0026), y, -0.0025, 0.0023)
  }
  shell(right, 'right')
  right.box(sizes.right[0], sizes.right[1], 0.005, 0, 0, -0.0015, black, 0.002)
  const { oil, nozzle, rpm, temperature, fuel, clock } = places.right
  for (const [spot, face, reading] of [
    [oil, engine.oil, 'oil'],
    [nozzle, engine.nozzle, 'nozzle'],
    [rpm, engine.rpm, 'rpm'],
    [temperature, engine.temperature, 'temperature'],
    [fuel, fuelFace, 'fuel'],
  ] as const)
    round('right', spot, face, [[reading, 0.0245, 0.007, 0.0015]], 0.0285, 0.0323)
  round(
    'right',
    clock,
    clockFace,
    [
      ['hour', 0.014, 0.004, 0.0015],
      ['minute', 0.022, 0.004, 0.0012],
      ['second', 0.0245, 0.007, 0.0005, amberInk],
    ],
    0.0285,
    0.0323,
  )
  const fine = 0.057 / small
  counter('right', [fuel[0] - 19 * fine, fuel[1] - 41.5 * fine], 0.0046, 16 * fine, 25 * fine, [
    'fuel5',
    'fuel4',
    'fuel3',
  ])
  for (const spot of [oil, rpm, fuel])
    for (const dy of [-0.034, 0.034]) screw(right, 0, spot[1] + dy, 0.0018, 0.003)
  const [, field] = places.right.cautions
  right.box(0.146, 0.0385, 0.006, 0, field, 0.0022, charcoal, 0.002)
  for (const [i, [, lamp]] of cautions.entries())
    add(
      sheet(0.0335, 0.0168),
      at('right', [((i % 4) - 1.5) * 0.0355, field + (i < 4 ? 0.0092 : -0.0092)], 0.0056),
      cautionCells[i],
      { lamp },
    )

  // --- Left auxiliary console ---
  shell(on.left, 'left')
  const updateLevers = leftPanel(on, root, buttons, controls, faces, { ring, screw })

  // --- Around the head-up display ---
  const pilot = (x: number, y: number, z: number, angle = 0) =>
    new T.Matrix4().makeRotationZ(angle).setPosition(x, y, z)
  // Warning lights under the right brow, as the strip itself slightly tilted.
  for (const [i, [, lamp]] of warnings.entries()) {
    const x = 0.266 + i * 0.0465,
      y = -0.2075 - (x - 0.397) * 0.1
    kit.box(0.0445, 0.0248, 0.006, x, y, -0.6515, black, 0.002, -0.1)
    add(sheet(0.0405, 0.0208), pilot(x, y, -0.648, -0.1), warningCells[i], { lamp })
  }
  // Nose wheel steering, opposite the indexer for the angle of attack.
  const nose: Spot = [0.266, -0.0475]
  kit.box(0.039, 0.067, 0.062, nose[0], nose[1], -0.759, black, 0.007)
  for (const [i, face] of steering.entries())
    add(sheet(0.031, 0.0195), pilot(nose[0], nose[1] + (1 - i) * 0.0205, -0.727), face, {
      lamp: i === 1 ? 'steeringLamp' : undefined,
    })
  // Threat display. The simulator has no radars, so it stays dark.
  const scope: Spot = [-0.5455, -0.15]
  kit.part(new T.CylinderGeometry(0.0325, 0.0345, 0.085, 28), scope[0], scope[1], -0.7925, black, facing)
  const lens = new T.LatheGeometry(
    [
      [0.0325, 0],
      [0.03, 0.005],
      [0.0262, 0.005],
      [0.0255, 0.001],
    ].map(([r, z]) => new T.Vector2(r, z)),
    32,
  )
  kit.part(lens, scope[0], scope[1], -0.75, charcoal, facing)
  add(new T.CircleGeometry(0.0258, 28), pilot(scope[0], scope[1], -0.7488), radar)
  for (const a of [0.8, 2.4, 3.9, 5.5])
    kit.part(
      new T.CylinderGeometry(0.0018, 0.002, 0.0016, 6),
      scope[0] + 0.0284 * Math.cos(a),
      scope[1] + 0.0284 * Math.sin(a),
      -0.7448,
      metal,
      facing,
    )

  const { mesh, values, ball: sphere, tint, flatten } = faces.build('Flight instruments')
  root.add(mesh)
  const basis = new T.Matrix4().extractRotation(mounts.pedestal)
  const back = basis.clone().transpose()
  const rotation = new T.Matrix4(),
    euler = new T.Euler(0, 0, 0, 'ZXY')
  return {
    flatten,
    update(scene: Scene) {
      const { s, c } = scene
      const now = readings(scene, controls)
      for (let i = 0; i < order.length; i++) values[i] = now[order[i]]
      // Nose up moves the horizon down, a bank to the right turns it to the left.
      rotation
        .makeRotationFromEuler(euler.set(s.pitch, 0, s.roll))
        .premultiply(basis)
        .multiply(back)
      sphere.setFromMatrix4(rotation)
      const { switches, night } = controls
      tint[0].setHex(!switches.gauges ? 0x65696b : night ? 0xffbe7d : 0xffffff)
      tint[1].setHex(night ? (switches.panel ? 0xffba78 : 0x42424a) : 0xffffff)
      updateLevers(c)
    },
  }
}
