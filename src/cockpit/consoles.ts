import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Avionics, Dial, Toggle } from './avionics'
import { ranges } from './pages'
import { ink, text, worn } from './dials'
import type { PanelFaces } from './front'
import { hardware } from './hardware'
import type { CockpitKit } from './kit'

// The side consoles in metres from the design eye, X to the right, -Z to the
// nose. Distances `x` count outwards from the centre line on both sides, so the
// inner edge of a panel is its smaller one. What the pilot can use sits in a
// framed bay with a cream lever. Everything else is a fixed part of the
// airframe without a pad, because the simulator has no such system.

/** Height of the painted faces. */
const top = -0.4722
/** Three columns of bays from the seat to the side wall, and their pitch. */
const pitch = 0.0606
const columns = [0.3713, 0.3713 + pitch, 0.3713 + 2 * pitch]
/** Room for the title at the nose end of a panel, and below its last row. */
const head = 0.014,
  foot = 0.002
const touchSize = 0.0602
/**
 * The pads lie at the foot of the levers. Seen at an angle, both the tip of a lever
 * and the lettering at its foot then point at their own pad.
 */
const touchHeight = -0.464
/** Lettering stands on the near side of a control, where no lever leans over it. */
const captionAt = 0.02
const dim = '#8f9893'

type Bay =
  | { toggle: Toggle; label: string; caption: string; on?: string; off?: string }
  | { dial: Dial; label: string; caption: string }
  | { push: 'lampTest' | 'restore'; label: string; caption: string; above: string }
  | { fitting: Fitting[0]; caption: string }
type Side = -1 | 1
/** Usable panel: first column, nose end and rows of bays. A dial fills two columns. */
type Station = { side: Side; column: number; from: number; title: string; rows: Bay[][] }

const stations: Station[] = [
  {
    side: -1,
    column: 0,
    from: -0.062,
    title: 'EXT LIGHTING',
    rows: [
      [
        { toggle: 'position', label: 'Positionslichter', caption: 'NAV LIGHT' },
        { toggle: 'landing', label: 'Landescheinwerfer', caption: 'LDG LIGHT' },
      ],
    ],
  },
  {
    side: -1,
    column: 0,
    from: 0.0176,
    title: 'DISPLAYS',
    rows: [[{ dial: 'mfdLevel', label: 'Displayhelligkeit', caption: 'MFD BRT' }]],
  },
  {
    side: -1,
    column: 2,
    from: -0.062,
    title: 'TEST',
    rows: [[{ push: 'lampTest', label: 'Lampentest', caption: 'LAMP TEST', above: 'ON / OFF' }]],
  },
  {
    side: -1,
    column: 2,
    from: 0.0176,
    title: 'SETTINGS',
    rows: [[{ push: 'restore', label: 'Anzeigen zurücksetzen', caption: 'RESET', above: 'ALL' }]],
  },
  {
    side: -1,
    column: 0,
    from: 0.0972,
    title: 'HSD',
    rows: [
      [
        { dial: 'range', label: 'Kartenreichweite', caption: 'RANGE' },
        { toggle: 'orientation', label: 'Norden oben', caption: 'MAP UP', on: 'NORTH', off: 'HDG' },
      ],
      [
        { toggle: 'runway', label: 'Landebahn auf der Karte', caption: 'RUNWAY' },
        { toggle: 'grid', label: 'Geländekarte und Raster', caption: 'MAP' },
        { toggle: 'filter', label: 'Grünfilter', caption: 'GREEN' },
      ],
    ],
  },
  {
    side: 1,
    column: 0,
    from: -0.432,
    title: 'HUD',
    rows: [
      [
        { dial: 'hudLevel', label: 'HUD-Helligkeit', caption: 'HUD BRT' },
        { toggle: 'load', label: 'Lastvielfaches', caption: 'G LOAD' },
      ],
      [
        { toggle: 'tapes', label: 'HUD-Skalen', caption: 'SCALES' },
        { toggle: 'ladder', label: 'Nickleiter', caption: 'PITCH' },
        { toggle: 'compass', label: 'HUD-Kurs', caption: 'HEADING' },
      ],
    ],
  },
  {
    side: 1,
    column: 0,
    from: -0.077,
    title: 'AVIONICS POWER',
    rows: [
      [
        { toggle: 'hud', label: 'HUD', caption: 'HUD' },
        { toggle: 'leftMfd', label: 'Linkes Display', caption: 'LEFT MFD' },
        { toggle: 'rightMfd', label: 'Rechtes Display', caption: 'RIGHT MFD' },
      ],
    ],
  },
  {
    side: 1,
    column: 0,
    from: 0.0026,
    title: 'INT LIGHTING',
    rows: [
      [
        { dial: 'flood', label: 'Innenlicht', caption: 'FLOOD' },
        { toggle: 'panel', label: 'Konsolenbeleuchtung', caption: 'CONSOLES' },
      ],
      [
        { toggle: 'gauges', label: 'Instrumentenlicht', caption: 'INSTR' },
        { toggle: 'keys', label: 'Tastenbeleuchtung', caption: 'KEYPAD' },
        { fitting: 'knob', caption: 'UTILITY' },
      ],
    ],
  },
]

/** Fixed hardware at `x`, `z` from the middle of its panel. */
type Fitting = [
  kind: 'toggle' | 'knob' | 'guard' | 'button' | 'wheel' | 'socket',
  x: number,
  z: number,
  caption: string,
]
/** Decoration: inner and outer edge, nose and tail end. */
type Dummy = {
  side: Side
  x: [number, number]
  z: [number, number]
  title: string
  parts: Fitting[]
}
const inner = 0.341,
  outer = 0.523,
  middle = 0.432
const dummies: Dummy[] = [
  // Beside the throttle.
  {
    side: -1,
    x: [0.412, outer],
    z: [-0.432, -0.297],
    title: 'UHF RADIO',
    parts: [
      ['knob', -0.03, -0.022, 'PRESET'],
      ['knob', 0.03, -0.022, 'VOLUME'],
      ['toggle', -0.034, 0.03, 'TONE'],
      ['knob', 0, 0.034, 'MODE'],
      ['toggle', 0.034, 0.03, 'SQUELCH'],
    ],
  },
  {
    side: -1,
    x: [0.412, outer],
    z: [-0.294, -0.209],
    title: 'ENGINE START',
    parts: [
      ['toggle', -0.034, 0.008, 'JET FUEL'],
      ['guard', 0, 0.008, 'ENG CONT'],
      ['toggle', 0.034, 0.008, 'MAX PWR'],
    ],
  },
  {
    side: -1,
    x: [0.412, outer],
    z: [-0.206, -0.137],
    title: 'ELECTRIC',
    parts: [
      ['toggle', -0.034, 0.01, 'MAIN'],
      ['toggle', 0, 0.01, 'STANDBY'],
      ['button', 0.034, 0.01, 'BATTERY'],
    ],
  },
  {
    side: -1,
    x: [0.412, outer],
    z: [-0.134, -0.065],
    title: 'EPU',
    parts: [
      ['guard', -0.027, 0.01, 'EMER PWR'],
      ['guard', 0.027, 0.01, 'GROUND'],
    ],
  },
  // Behind the usable panels on the left.
  {
    side: -1,
    x: [inner, middle - 0.0015],
    z: [0.2374, 0.325],
    title: 'FUEL',
    parts: [
      ['guard', -0.024, -0.0045, 'MASTER'],
      ['knob', 0.02, -0.006, 'FEED'],
      ['toggle', -0.022, 0.0295, 'INERT'],
      ['toggle', 0.022, 0.0295, 'REFUEL'],
    ],
  },
  {
    side: -1,
    x: [middle + 0.0015, outer],
    z: [0.2374, 0.325],
    title: 'IFF',
    parts: [
      ['knob', -0.022, -0.006, 'MASTER'],
      ['knob', 0.022, -0.006, 'CODE'],
      ['toggle', -0.028, 0.0295, 'REPLY'],
      ['toggle', 0, 0.0295, 'MODE'],
      ['toggle', 0.028, 0.0295, 'AUDIO'],
    ],
  },
  {
    side: -1,
    x: [inner, middle - 0.0015],
    z: [0.328, 0.416],
    title: 'FLT CONTROL',
    parts: [
      ['toggle', -0.027, -0.008, 'BACKUP'],
      ['toggle', 0.002, -0.008, 'FLAPS'],
      ['button', 0.028, -0.008, 'TEST'],
      ['toggle', -0.02, 0.0295, 'SLATS'],
      ['toggle', 0.02, 0.0295, 'TERRAIN'],
    ],
  },
  {
    side: -1,
    x: [middle + 0.0015, outer],
    z: [0.328, 0.416],
    title: 'TRIM',
    parts: [
      ['wheel', -0.024, -0.006, 'ROLL'],
      ['wheel', 0.024, -0.006, 'PITCH'],
      ['knob', -0.018, 0.0295, 'YAW'],
      ['toggle', 0.024, 0.0295, 'AUTO'],
    ],
  },
  {
    side: -1,
    x: [inner, outer],
    z: [0.419, 0.508],
    title: 'AUDIO',
    parts: [
      ['knob', -0.065, -0.008, 'COM 1'],
      ['knob', -0.022, -0.008, 'COM 2'],
      ['knob', 0.022, -0.008, 'THREAT'],
      ['knob', 0.065, -0.008, 'MISSILE'],
      ['knob', -0.045, 0.0295, 'INTERCOM'],
      ['toggle', 0, 0.0295, 'HOT MIC'],
      ['knob', 0.045, 0.0295, 'TACAN'],
    ],
  },
  // Beside and behind the stick.
  {
    side: 1,
    x: [0.418, outer],
    z: [-0.2918, -0.172],
    title: 'SENSOR POWER',
    parts: [
      ['toggle', -0.027, -0.014, 'L PYLON'],
      ['toggle', 0.027, -0.014, 'R PYLON'],
      ['toggle', -0.027, 0.039, 'RADAR'],
      ['toggle', 0.027, 0.039, 'RADAR ALT'],
    ],
  },
  {
    side: 1,
    x: [0.418, outer],
    z: [-0.169, -0.08],
    title: 'ANTI ICE',
    parts: [
      ['toggle', -0.027, 0.01, 'ENGINE'],
      ['knob', 0.024, 0.01, 'PROBES'],
    ],
  },
  {
    side: 1,
    x: [inner, middle - 0.0015],
    z: [0.1458, 0.236],
    title: 'AIR COND',
    parts: [
      ['knob', -0.022, -0.008, 'TEMP'],
      ['knob', 0.022, -0.008, 'SOURCE'],
      ['toggle', -0.022, 0.0295, 'DEFOG'],
      ['toggle', 0.022, 0.0295, 'VENT'],
    ],
  },
  {
    side: 1,
    x: [middle + 0.0015, outer],
    z: [0.1458, 0.236],
    title: 'ANTENNA',
    parts: [
      ['toggle', -0.022, -0.008, 'IFF'],
      ['toggle', 0.022, -0.008, 'UHF'],
      ['knob', -0.02, 0.0295, 'DATA LINK'],
      ['button', 0.024, 0.0295, 'NAV'],
    ],
  },
  {
    side: 1,
    x: [inner, outer],
    z: [0.239, 0.338],
    title: 'OXYGEN',
    parts: [
      ['guard', -0.066, -0.01, 'EMERGENCY'],
      ['toggle', -0.028, -0.01, 'DILUTER'],
      ['toggle', 0.008, -0.01, 'SUPPLY'],
      ['knob', -0.05, 0.034, 'PRESSURE'],
      ['button', -0.01, 0.034, 'FLOW'],
      ['socket', 0.057, 0.01, 'MASK HOSE'],
    ],
  },
  {
    side: 1,
    x: [inner, middle - 0.0015],
    z: [0.341, 0.416],
    title: 'VOICE',
    parts: [
      ['toggle', -0.02, 0.01, 'MESSAGE'],
      ['knob', 0.02, 0.01, 'CIPHER'],
    ],
  },
  {
    side: 1,
    x: [middle + 0.0015, outer],
    z: [0.341, 0.416],
    title: 'DATA',
    parts: [
      ['guard', -0.018, 0.01, 'ZEROIZE'],
      ['button', 0.022, 0.01, 'LINK'],
    ],
  },
]

/** Cylinder that stands on a face: no bottom, few triangles. */
function stub(lower: number, upper: number, height: number, sides: number) {
  return mergeGeometries([
    new T.CylinderGeometry(upper, lower, height, sides, 1, true).translate(0, height / 2, 0),
    new T.CircleGeometry(upper, sides).rotateX(-Math.PI / 2).translate(0, height, 0),
  ])
}

/**
 * Both side consoles. Fixed parts join the batches of the cockpit, the lettering
 * the one picture of the instruments and all levers share one draw. Returns the
 * function that brings the levers up to date after a change of a setting.
 */
export function addConsoles(
  { part, box, black, metal, charcoal, pale, red }: CockpitKit,
  rim: T.Material,
  root: T.Group,
  buttons: T.Object3D[],
  controls: Avionics,
  { cell, add }: PanelFaces,
) {
  const touch = new T.MeshBasicMaterial({ visible: false })
  const { moving, build } = hardware(root)
  let seed = 2503

  type Context = CanvasRenderingContext2D
  type Brush = {
    g: Context
    /** Lettering at a place of the cockpit, with the size of its type in metres. */
    write(words: string, x: number, z: number, size: number, color?: string): void
    /** Pixels of a place, and per metre. */
    to(x: number, z: number): [number, number]
    density: number
  }
  /** Black panel between two corners, in signed cockpit coordinates. */
  function plate(
    [x0, x1]: number[],
    [z0, z1]: number[],
    title: string,
    density: number,
    paint: (brush: Brush) => void,
  ) {
    const w = x1 - x0,
      d = z1 - z0,
      x = (x0 + x1) / 2,
      z = (z0 + z1) / 2
    box(w, 0.006, d, x, top - 0.0032, z, black, 0.0012)
    const field = cell(Math.round(w * density), Math.round(d * density), (g, px, py) => {
      worn(g, px, py, seed++)
      const to: Brush['to'] = (u, v) => [(u - x0) * density, (v - z0) * density]
      const write: Brush['write'] = (words, u, v, size, color) =>
        text(g, words, ...to(u, v), Math.round(size * density), color)
      paint({ g, write, to, density })
      write(title, x, z0 + 0.0078, 0.0088, ink)
    })
    add(
      new T.PlaneGeometry(w, d),
      new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, top, z),
      field,
      { plate: true },
    )
    for (const sx of [x0 + 0.0052, x1 - 0.0052])
      for (const sz of [z0 + 0.0052, z1 - 0.0052]) {
        part(stub(0.0034, 0.003, 0.0016, 6), sx, top, sz, metal)
        box(0.0044, 0.0004, 0.0008, sx, top + 0.0016, sz, black)
      }
  }
  const well = ({ g, to, density }: Brush, x: number, z: number, radius: number) => {
    const [u, v] = to(x, z),
      r = radius * density
    const shade = g.createRadialGradient(u, v, r * 0.4, u, v, r)
    shade.addColorStop(0, '#020304')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = shade
    g.fillRect(u - r, v - r, 2 * r, 2 * r)
  }

  function pad(action: string, label: string, x: number, z: number) {
    const b = new T.Mesh(new T.BoxGeometry(touchSize, 0.004, touchSize), touch)
    b.position.set(x, touchHeight, z)
    b.userData = { action, label }
    root.add(b)
    buttons.push(b)
  }
  let turns = 0
  const fittings: Record<Fitting[0], (x: number, z: number, turn: number) => void> = {
    toggle(x, z, turn) {
      part(stub(0.0085, 0.0078, 0.004, 6), x, top, z, metal)
      part(stub(0.0034, 0.0024, 0.019, 5).rotateX(turn > 0 ? 0.42 : -0.42), x, top + 0.003, z, metal)
    },
    knob(x, z, turn) {
      part(stub(0.0125, 0.012, 0.003, 12), x, top, z, charcoal)
      part(stub(0.0095, 0.008, 0.013, 9), x, top, z, metal)
      part(
        new T.BoxGeometry(0.0014, 0.0006, 0.007).translate(0, 0, -0.004).rotateY(turn * 0.72),
        x,
        top + 0.0133,
        z,
        pale,
      )
    },
    guard(x, z) {
      box(0.021, 0.003, 0.028, x, top + 0.0015, z - 0.003, black)
      // Folded lid: a slanted front, two cheeks and the hinge at the nose end.
      const lid = new T.BoxGeometry(0.0135, 0.0115, 0.021)
      const { position } = lid.attributes
      for (let i = 0; i < position.count; i++)
        if (position.getY(i) > 0 && position.getZ(i) > 0) position.setZ(i, 0.004)
      lid.computeVertexNormals()
      part(lid, x, top + 0.0085, z - 0.0025, red)
      box(0.0172, 0.0055, 0.0045, x, top + 0.0055, z - 0.0145, metal)
    },
    button(x, z) {
      part(stub(0.0095, 0.009, 0.003, 10), x, top, z, metal)
      part(stub(0.0062, 0.0058, 0.007, 8), x, top, z, charcoal)
    },
    wheel(x, z) {
      box(0.017, 0.002, 0.03, x, top + 0.001, z, black)
      part(
        new T.CylinderGeometry(0.0125, 0.0125, 0.009, 14).rotateZ(Math.PI / 2),
        x,
        top - 0.001,
        z,
        metal,
      )
    },
    socket(x, z) {
      part(stub(0.0235, 0.0225, 0.005, 20), x, top, z, metal)
      part(new T.CylinderGeometry(0.0165, 0.018, 0.014, 18, 1, true), x, top + 0.011, z, charcoal)
      part(new T.TorusGeometry(0.0165, 0.0022, 5, 18), x, top + 0.018, z, metal, Math.PI / 2)
      part(new T.CircleGeometry(0.016, 18), x, top + 0.0075, z, black, -Math.PI / 2)
    },
  }
  /** A part for show. Its plain grey lettering has no frame around it. */
  function decoration(kind: Fitting[0], x: number, z: number, caption: string, brush: Brush) {
    const { g, to, density } = brush
    well(brush, x, z, kind === 'socket' ? 0.034 : 0.016)
    brush.write(caption, x, z + (kind === 'socket' ? 0.031 : 0.0185), 0.0064, dim)
    if (kind === 'knob') {
      g.strokeStyle = dim
      g.lineWidth = 0.0007 * density
      for (let i = -3; i <= 3; i++) {
        const s = Math.sin(i * 0.72),
          c = Math.cos(i * 0.72)
        g.beginPath()
        g.moveTo(...to(x + 0.0134 * s, z - 0.0134 * c))
        g.lineTo(...to(x + 0.0155 * s, z - 0.0155 * c))
        g.stroke()
      }
    }
    fittings[kind](x, z, ((turns++ * 3) % 7) - 3)
  }

  const cream = 0xe8e2cd
  /** A usable control in its bay, seen from above with the nose up. */
  function usable(bay: Bay, x: number, z: number, wide: number, brush: Brush) {
    const { g, to, write, density } = brush
    if ('fitting' in bay) {
      decoration(bay.fitting, x, z - 0.004, bay.caption, brush)
      return
    }
    // The frame tells a control that works from the decoration, also at night.
    g.fillStyle = '#272f31'
    g.strokeStyle = '#cfc9ad'
    g.lineWidth = 0.0009 * density
    g.beginPath()
    g.roundRect(
      ...to(x - wide / 2 + 0.0022, z - pitch / 2 + 0.0022),
      (wide - 0.0044) * density,
      (pitch - 0.0044) * density,
      0.005 * density,
    )
    g.fill()
    g.stroke()
    if ('toggle' in bay) {
      const { toggle, label, caption, on = 'ON', off = 'OFF' } = bay
      const px = x - 0.009,
        pz = z - 0.0055
      write(caption, x, z + captionAt, 0.0076)
      write(on, x + 0.0145, pz - 0.011, 0.0062)
      write(off, x + 0.0145, pz + 0.011, 0.0062)
      well(brush, px, pz, 0.019)
      part(stub(0.0125, 0.0115, 0.004, 6), px, top, pz, metal)
      part(stub(0.0095, 0.008, 0.008, 12), px, top, pz, black)
      const pivot = () =>
        new T.Matrix4()
          .makeRotationX(controls.switches[toggle] ? -0.5 : 0.5)
          .setPosition(px, top + 0.006, pz)
      moving(
        new T.CylinderGeometry(0.0028, 0.0042, 0.02, 8, 1, true).translate(0, 0.01, 0),
        0xb9c2c3,
        pivot,
      )
      moving(
        new RoundedBoxGeometry(0.0125, 0.012, 0.0085, 1, 0.0025).translate(0, 0.0235, 0),
        cream,
        pivot,
      )
      moving(new T.BoxGeometry(0.0128, 0.0016, 0.0088).translate(0, 0.0215, 0), 0x2a3033, pivot)
      pad(toggle, label, x, z)
    } else if ('dial' in bay) {
      const { dial, label, caption } = bay
      const pz = z - 0.0015
      write(caption, x, z + captionAt + 0.0008, 0.0076)
      write('−', x - 0.046, pz + 0.004, 0.013)
      write('+', x + 0.046, pz + 0.004, 0.013)
      well(brush, x, pz, 0.029)
      for (let step = 0; step < 5; step++) {
        const a = (step - 2) * 1.14
        const s = Math.sin(a),
          c = Math.cos(a)
        g.strokeStyle = ink
        g.lineWidth = 0.001 * density
        g.beginPath()
        g.moveTo(...to(x + 0.0188 * s, pz - 0.0188 * c))
        g.lineTo(...to(x + 0.0215 * s, pz - 0.0215 * c))
        g.stroke()
        write(
          String(dial === 'range' ? ranges[step] : step + 1),
          x + 0.0272 * s,
          pz - 0.0262 * c,
          0.0066,
        )
      }
      part(stub(0.0178, 0.0172, 0.004, 20), x, top, pz, metal)
      part(stub(0.0155, 0.0135, 0.015, 16), x, top, pz, black)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        part(
          new T.BoxGeometry(0.0022, 0.012, 0.0024).rotateY(a),
          x + 0.0147 * Math.sin(a),
          top + 0.009,
          pz + 0.0147 * Math.cos(a),
          charcoal,
        )
      }
      const turn = () =>
        new T.Matrix4().makeRotationY((2 - controls.dials[dial]) * 1.14).setPosition(x, top + 0.015, pz)
      moving(
        new RoundedBoxGeometry(0.0085, 0.009, 0.027, 1, 0.0025).translate(0, 0.003, 0),
        0x4c575c,
        turn,
      )
      moving(new T.BoxGeometry(0.0032, 0.0008, 0.013).translate(0, 0.0078, -0.0065), cream, turn)
      for (const sign of [-1, 1]) {
        const symbol = sign < 0 ? '-' : '+'
        pad(dial + symbol, label + ' ' + symbol, x + (sign * pitch) / 2, z)
      }
    } else {
      const { push, label, caption, above } = bay
      write(caption, x, z + captionAt, 0.0076)
      write(above, x, z - 0.0205, 0.0062)
      well(brush, x, z + 0.001, 0.022)
      box(0.031, 0.006, 0.024, x, top + 0.003, z + 0.001, metal)
      box(0.027, 0.0068, 0.02, x, top + 0.0034, z + 0.001, black)
      const sunk = () =>
        new T.Matrix4().makeTranslation(
          x,
          top + (push === 'lampTest' && controls.switches.lampTest ? 0.006 : 0.0095),
          z + 0.001,
        )
      moving(
        new RoundedBoxGeometry(0.024, 0.009, 0.017, 1, 0.0025),
        push === 'restore' ? 0xbc371e : cream,
        sunk,
      )
      pad(push, label, x, z)
    }
  }

  for (const { side, column, from, title, rows } of stations) {
    const count = Math.max(...rows.map((row) => row.reduce((n, bay) => n + ('dial' in bay ? 2 : 1), 0)))
    const edges = [columns[column] - pitch / 2, columns[column + count - 1] + pitch / 2]
    const to = from + head + rows.length * pitch + foot
    plate(side < 0 ? [-edges[1], -edges[0]] : edges, [from, to], title, 2000, (brush) => {
      for (const [i, row] of rows.entries()) {
        const z = from + head + (i + 0.5) * pitch
        // Bays are listed from left to right, as the pilot reads them.
        let x = side < 0 ? -edges[1] : edges[0]
        for (const bay of row) {
          const wide = 'dial' in bay ? 2 * pitch : pitch
          usable(bay, x + wide / 2, z, wide, brush)
          x += wide
        }
      }
    })
  }

  for (const { side, x, z, title, parts } of dummies) {
    const cx = (side * (x[0] + x[1])) / 2,
      cz = (z[0] + z[1]) / 2
    plate(side < 0 ? [-x[1], -x[0]] : x, z, title, 1600, (brush) => {
      for (const [kind, dx, dz, caption] of parts)
        decoration(kind, cx + dx, cz + dz - 0.0085, caption, brush)
    })
  }

  // Light grey shelves under the panels. Ahead on the left the track of the
  // throttle takes the inner part, and on the right the boot of the stick.
  const shelf = (side: Side, x0: number, x1: number, z0: number, z1: number) =>
    box(x1 - x0, 0.021, z1 - z0, (side * (x0 + x1)) / 2, top - 0.0148, (z0 + z1) / 2, rim)
  shelf(-1, 0.4095, 0.525, -0.435, -0.0645)
  shelf(-1, 0.3395, 0.525, -0.0645, 0.511)
  shelf(1, 0.3395, 0.525, -0.435, -0.2918)
  shelf(1, 0.4175, 0.525, -0.2918, -0.0785)
  shelf(1, 0.3395, 0.525, -0.0785, 0.511)
  // Lid of the map case at the end of the right shelf.
  box(0.182, 0.006, 0.089, 0.432, top - 0.003, 0.4635, charcoal, 0.0012)
  box(0.052, 0.003, 0.016, 0.432, top + 0.0015, 0.462, black, 0.001)
  box(0.04, 0.006, 0.005, 0.432, top + 0.0055, 0.462, metal, 0.0015)
  for (const x of [0.372, 0.492]) box(0.024, 0.0045, 0.008, x, top + 0.002, 0.505, metal)

  for (const side of [-1, 1]) {
    // Clamped cable bundle below the sill. Keep clear of the moving levers and
    // of the view to the auxiliary consoles ahead.
    for (let j = 0; j < 3; j++) {
      const points = []
      for (let i = 0; i < 13; i++) {
        points.push(
          new T.Vector3(
            side * (0.502 + 0.004 * Math.cos(i * 0.72)),
            -0.344 - 0.012 * j - 0.009 * (i % 2),
            -0.362 + i * 0.0736,
          ),
        )
      }
      const path = new T.CatmullRomCurve3(points)
      part(new T.TubeGeometry(path, 48, 0.0055, 8, false), 0, 0, 0, j === 1 ? charcoal : black)
      for (let i = 0; i <= 6; i++) {
        const point = path.getPoint(i / 6)
        const ferrule = new T.CylinderGeometry(0.0068, 0.0068, i === 0 || i === 6 ? 0.026 : 0.011, 10)
        part(ferrule, point.x, point.y, point.z, metal, Math.PI / 2)
      }
    }
    for (let i = 0; i <= 6; i++) {
      const z = -0.362 + i * 0.1472
      box(0.024, 0.068, 0.009, side * 0.513, -0.355, z, metal, 0.003)
      for (const y of [-0.383, -0.327])
        part(
          new T.CylinderGeometry(0.004, 0.004, 0.004, 6),
          side * 0.499,
          y,
          z,
          black,
          0,
          0,
          Math.PI / 2,
        )
    }
  }
  const update = build('Switches and selectors')
  return () => update(controls.night)
}
