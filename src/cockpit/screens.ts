import type { ControlInput, FlightState } from '../contracts'
import { locationHint } from '../world/germany'
import { gearLabel, runwaySymbol, type Avionics } from './avionics'
import { titles } from './checklists'
import { mapLayer } from './movingMap'
import type { Page, Side, Softkey } from './pages'
import { steps, type Scene } from './refresh'
import { mile, radius, rise } from './scope'

// The pages of both screens. Every page draws around the middle of the screen in
// the 474 × 484 px of the glass, X to the right and Y down. `frame` holds what
// only keys and switches change, `paint` the rest. `content` tells whether a new
// picture would look different, to a quarter of a pixel or the last digit.

type Context = CanvasRenderingContext2D
export const green = '#85ff9c'
const white = '#e5ffec',
  cyan = '#75e6fa',
  amber = '#ffca64',
  dim = '#3c7a5f'
const degrees = 180 / Math.PI
const feet = 0.3048,
  knot = 0.514444

export function text(g: Context, s: string, x: number, y: number, size: number, color = '#e1e2d5') {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.font = 'bold ' + size + 'px monospace'
  g.fillText(s, x, y)
}
export function line(g: Context, x: number, y: number, x2: number, y2: number) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x2, y2)
  g.stroke()
}
export function oval(g: Context, x: number, y: number, r: number, fill?: string) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  } else g.stroke()
}
export function heading(s: FlightState) {
  return ((Math.round(s.heading * degrees) + 360) % 360).toString().padStart(3, '0')
}
/** Course in degrees and distance of a steerpoint. */
export const wayTo = ({ bearing, miles }: { bearing: number; miles: number }) =>
  String((Math.round(bearing * degrees) + 360) % 360).padStart(3, '0') + '° ' + miles.toFixed(1) + 'NM'
function rect(g: Context, x: number, y: number, w: number, h: number, fill: string, r = 1) {
  g.fillStyle = fill
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}

/** Distance between two keys in pixels. */
const pitch = 115
/** Middle of the label of a key. */
export function labelAt(key: number): [x: number, y: number] {
  if (key <= 5) return [(key - 3) * pitch, -218]
  if (key <= 10) return [196, (key - 8) * pitch]
  if (key <= 15) return [Math.max(-196, (13 - key) * pitch), 218]
  return [-196, (18 - key) * pitch]
}
export function paintLabel(g: Context, { key, text: words, lit }: Softkey) {
  const [x, y] = labelAt(key)
  rect(g, x - 38, y - 21, 76, 42, lit ? green : '#18382d', 4)
  text(g, words, x, y + 1, 25, lit ? '#082719' : green)
}

type Painter = {
  frame?(g: Context, scene: Scene, side: Side): void
  paint(g: Context, scene: Scene, side: Side): void
  content(scene: Scene, side: Side): string
}

export function screenPages(controls: Avionics): { menu: Painter } & Record<Page, Painter> {
  const { mfd, ufc, switches: sw } = controls
  const map = mapLayer()
  const rose = compass()
  const scope = (g: Context, draw: () => void) => {
    g.save()
    g.translate(0, -rise)
    draw()
    g.restore()
  }
  const auto = (germany: unknown, steer: unknown) => sw.runway && !germany && !steer

  const hsd: Painter = {
    frame(g) {
      text(g, 'HSD', -185, -214, 28, white)
      text(g, controls.range + ' NM', 180, -214, 26, cyan)
      g.strokeStyle = '#509a79'
      scope(g, () => oval(g, 0, 0, radius + 1))
    },
    paint(g, { s, gate, germany, nav }, side) {
      const view = mfd.view
      const [x, y] = view.own
      text(g, heading(s) + '°', 0, -214, 28, green)
      scope(g, () => {
        map(g, s, {
          map: view,
          range: controls.range,
          chart: sw.grid,
          runway: sw.runway,
          contrast: mfd.contrast(side),
          gate,
          germany,
          points: ufc.points,
          places: ufc.places,
        })
        g.save()
        g.beginPath()
        g.arc(0, 0, radius, 0, Math.PI * 2)
        g.clip()
        g.lineWidth = 2
        g.strokeStyle = '#509a79'
        g.setLineDash([6, 8])
        oval(g, x, y, radius / 2)
        if (x || y) oval(g, x, y, radius * 1.5)
        g.setLineDash([])
        g.translate(x, y)
        g.rotate(view.turn)
        g.drawImage(rose, -rose.width / 2, -rose.height / 2)
        g.restore()
        // Way to the steerpoint, the next ring or the runway, held on the rim.
        const goal =
          nav?.steer ??
          (gate ? { x: gate[0], z: gate[2] } : auto(germany, nav?.steer) && { x: 0, z: 0 })
        if (goal) {
          const { at, outside } = view.hold(view.project(goal.x, goal.z))
          g.lineWidth = 3
          g.strokeStyle = nav?.steer ? white : gate ? '#62e5ff' : amber
          if (!nav?.steer && !gate) g.setLineDash([6, 6])
          line(g, x, y, ...at)
          g.setLineDash([])
          if (nav?.steer) {
            oval(g, ...at, 11, '#061d28')
            oval(g, ...at, 11)
            if (!outside) oval(g, ...at, 4, white)
          } else if (outside) oval(g, ...at, 9)
        }
        g.translate(x, y)
        if (controls.northUp) g.rotate(s.heading)
        g.strokeStyle = white
        g.lineWidth = 5
        line(g, 0, 16, 0, -20)
        line(g, -19, -2, 19, -2)
        line(g, -7, 11, 7, 11)
      })
      if (nav?.steer) text(g, nav.steer.name.slice(0, 13) + '  ' + wayTo(nav.steer), 0, 172, 21, white)
      else if (germany) text(g, locationHint(s), 0, 172, 20, amber)
      else if (sw.runway) {
        const runway = runwaySymbol(s, controls.range)
        const words = 'RWY 36   ' + runway.distance.toFixed(1) + ' NM'
        text(g, words + (runway.offScale ? '  OUT' : ''), 0, 172, 24, amber)
      }
    },
    content({ s, gate, germany, nav }) {
      const metres = (mile * controls.range) / radius / 4
      return [
        heading(s),
        steps(s.heading, 1 / 600),
        !!germany,
        gate?.join(),
        steps(s.x, metres),
        steps(s.z, metres),
        ufc.places,
        nav?.steer && nav.steer.number + wayTo(nav.steer),
        germany ? locationHint(s) : sw.runway && runwaySymbol(s, controls.range).distance.toFixed(1),
      ].join()
    },
  }

  const stores = planform()
  const sms: Painter = {
    frame(g) {
      text(g, 'SMS', -185, -214, 28, white)
      g.drawImage(stores, -stores.width / 2, -206)
    },
    paint(g, { weaponHud }) {
      if (!weaponHud || !ufc.weapons) {
        text(g, 'NO WEAPONS', 0, 168, 32, amber)
        return
      }
      const { selected, gunAmmo, missileAmmo } = weaponHud
      const tone = (id: string, left: number) => (!left ? amber : selected === id ? white : green)
      text(g, 'GUN', -62, -152, 24, tone('gun', gunAmmo))
      text(g, String(gunAmmo), -62, -124, 24, tone('gun', gunAmmo))
      // The left rail fires first, see weapons/index.ts.
      for (const [side, loaded] of [
        [-1, missileAmmo > 1],
        [1, missileAmmo > 0],
      ] as const) {
        if (!loaded) continue
        missile(g, side * 131, 12, selected === 'aim9x')
        text(g, 'AIM-9X', side * 112, 82, 22, tone('aim9x', 1))
      }
      const active = selected === 'gun' ? 'GUN  ' + gunAmmo : 'AIM-9X  ' + missileAmmo
      const empty = !(selected === 'gun' ? gunAmmo : missileAmmo)
      rect(g, -130, 147, 260, 42, empty ? amber : green, 4)
      text(g, active + ' LEFT', 0, 169, 27, '#082719')
    },
    content: ({ weaponHud: hud }) =>
      hud && ufc.weapons ? [hud.selected, hud.gunAmmo, hud.missileAmmo].join() : '',
  }

  const fcr: Painter = {
    frame(g) {
      text(g, 'FCR', -185, -214, 28, white)
      text(g, mfd.radarRange + ' NM', 180, -214, 26, cyan)
      scope(g, () => {
        g.strokeStyle = dim
        g.lineWidth = 2
        g.setLineDash([4, 10])
        for (const k of [-0.5, 0, 0.5]) {
          line(g, -radius, k * radius, radius, k * radius)
          line(g, k * radius, -radius, k * radius, radius)
        }
        g.setLineDash([])
        g.strokeStyle = '#509a79'
        g.lineWidth = 3
        g.strokeRect(-radius, -radius, 2 * radius, 2 * radius)
        // The aircraft looks up from the lower edge.
        g.strokeStyle = white
        line(g, 0, radius - 2, 0, radius - 18)
        line(g, -12, radius - 8, 12, radius - 8)
      })
    },
    paint(g) {
      const { contacts, selected } = mfd
      text(g, selected ? selected.name : '±' + mfd.azimuth + '°', 0, -214, 25, selected ? white : cyan)
      scope(g, () => {
        for (const contact of contacts) {
          const { u, y, id } = contact
          const v = Math.min(contact.v, radius - 12)
          const ink = id === selected?.id ? white : green
          rect(g, u - 7, v - 7, 14, 14, ink)
          if (ink === white) {
            g.strokeStyle = white
            g.lineWidth = 3
            g.strokeRect(u - 14, v - 14, 28, 28)
          }
          // Height in thousands of feet.
          const below = v < radius - 40
          text(g, (y / feet / 1000).toFixed(1), u, v + (below ? 27 : -27), 20, ink)
        }
      })
      if (selected) {
        text(g, (selected.distance / mile).toFixed(1) + ' NM', -140, 172, 24, white)
        text(g, Math.round(selected.y / feet) + ' FT', 4, 172, 24, white)
        text(g, Math.round(selected.speed / knot) + ' KT', 150, 172, 24, white)
      } else {
        const count = contacts.length
        text(g, count ? count + (count > 1 ? ' CONTACTS' : ' CONTACT') : 'NO CONTACT', 0, 172, 24, cyan)
      }
    },
    content: () =>
      mfd.contacts
        .map(({ id, u, v, y, distance, speed }) =>
          [id, steps(u, 0.25), steps(v, 0.25), steps(y, feet), steps(distance, 185), steps(speed, knot)].join(),
        )
        .join(';'),
  }

  const engine: Painter = {
    frame(g) {
      text(g, 'ENG', -185, -214, 28, white)
      for (const [i, name] of ['N2', 'FUEL', 'THR'].entries()) {
        text(g, name, -160, -158 + i * 85, 26, cyan)
      }
    },
    paint(g, { s, c }) {
      for (const [i, val] of [s.rpm, s.fuel, s.throttle].entries()) {
        const y = -158 + i * 85
        const ink = i === 1 && val < 0.15 ? amber : green
        text(g, Math.round(val * 100) + ' %', 150, y, 28, ink)
        for (let j = 0; j < 25; j++)
          rect(g, -195 + j * 16, y + 22, 12, 19, j < Math.round(val * 25) ? ink : '#274e44')
      }
      text(g, 'AOA ' + (s.aoa * degrees).toFixed(1) + '°    ' + s.g.toFixed(1) + ' G', 0, 106, 26, green)
      text(g, gearLabel(s.gearPosition) + '    ' + (c.assist ? 'ASSIST' : 'MANUAL'), 0, 158, 25, white)
    },
    content: ({ s, c }) =>
      [
        ...[s.rpm, s.fuel, s.throttle].flatMap((v) => [Math.round(v * 100), Math.round(v * 25)]),
        s.fuel < 0.15,
        (s.aoa * degrees).toFixed(1),
        s.g.toFixed(1),
        gearLabel(s.gearPosition),
        c.assist,
      ].join(),
  }

  const attitude: Painter = {
    frame: (g) => text(g, 'ADI', -185, -214, 28, white),
    paint(g, { s }) {
      text(g, heading(s) + '°', 0, -214, 28, green)
      g.save()
      g.translate(0, -21)
      oval(g, 0, 0, radius, '#0e4363')
      g.clip()
      g.rotate(-s.roll)
      g.translate(0, s.pitch * 286.48)
      g.fillStyle = '#704531'
      g.fillRect(-160, 0, 320, 660)
      g.strokeStyle = white
      for (let deg = -90; deg <= 90; deg += 5) {
        const y = -deg * 5
        const width = deg === 0 ? 165 : deg % 10 ? 24 : 60
        line(g, -width, y, width, y)
        if (deg && deg % 10 === 0) text(g, String(deg), 90, y, 21, white)
      }
      g.restore()
      g.strokeStyle = amber
      g.lineWidth = 7
      for (const sign of [-1, 1]) {
        line(g, 25 * sign, -21, 85 * sign, -21)
        line(g, 25 * sign, -21, 25 * sign, -6)
      }
      oval(g, 0, -21, 5, amber)
      const speed = Math.round(s.speed * 1.94384) + ' KT    '
      text(g, speed + Math.round(s.y * 3.28084) + ' FT', 0, 166, 25, white)
    },
    content: ({ s }) =>
      [
        heading(s),
        steps(s.roll, 1 / 600),
        steps(s.pitch, 1 / 1146),
        Math.round(s.speed * 1.94384),
        Math.round(s.y * 3.28084),
      ].join(),
  }

  const values = (s: FlightState, c: ControlInput) => [
    gearLabel(s.gearPosition).replace('GEAR ', ''),
    Math.round(s.brakePosition * 100) + ' %',
    c.brakes ? 'ON' : 'OFF',
    c.assist ? 'ON' : 'OFF',
    Math.round(s.noseSteer * degrees) + '°',
    s.g.toFixed(2) + ' G',
  ]
  const systems: Painter = {
    frame(g) {
      text(g, 'SYS', -185, -214, 28, white)
      for (const [i, name] of ['GEAR', 'SPD BRK', 'BRAKES', 'ASSIST', 'NWS', 'LOAD'].entries())
        text(g, name, -126, -153 + 58 * i, 25, cyan)
    },
    paint(g, { s, c }) {
      for (const [i, value] of values(s, c).entries())
        text(g, value, 121, -153 + 58 * i, 26, value === 'TRANSIT' ? amber : green)
    },
    content: ({ s, c }) => values(s, c).join(),
  }

  const checks: Painter = {
    frame(g) {
      text(g, 'CHKL', -178, -214, 28, white)
      text(g, titles[mfd.list], 40, -214, 28, cyan)
    },
    paint(g, scene) {
      const items = mfd.checks(scene)
      for (const [i, { text: words, done }] of items.entries()) {
        const y = -156 + 56 * i
        g.lineWidth = 3
        g.strokeStyle = done ? green : amber
        g.strokeRect(-136, y - 14, 28, 28)
        if (done) {
          g.lineWidth = 6
          g.beginPath()
          g.moveTo(-132, y)
          g.lineTo(-123, y + 9)
          g.lineTo(-106, y - 15)
          g.stroke()
        }
        text(g, words.padEnd(14), 32, y + 1, 29, done ? green : amber)
      }
      const left = items.filter(({ done }) => !done).length
      text(g, left ? left + ' OPEN' : 'COMPLETE', 0, 172, 26, left ? amber : white)
    },
    content: (scene) =>
      mfd
        .checks(scene)
        .map(({ done }) => Number(done))
        .join(''),
  }

  const menu: Painter = {
    frame(g, _, side) {
      text(g, 'MENU', 0, -60, 34, white)
      text(g, 'SELECT PAGE', 0, -8, 25, cyan)
      text(g, 'NOW ' + mfd.page(side), 0, 40, 25, cyan)
    },
    paint() {},
    content: () => '',
  }
  return { menu, HSD: hsd, SMS: sms, FCR: fcr, ENG: engine, ADI: attitude, SYS: systems, CHKL: checks }
}

function sheet(size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  g.translate(size / 2, size / 2)
  return { canvas, g }
}
/** Ticks and letters of the compass, north up. Turned as a whole. */
function compass() {
  const { canvas, g } = sheet(2 * radius + 4)
  g.strokeStyle = '#509a79'
  g.lineWidth = 2
  oval(g, 0, 0, radius)
  g.lineWidth = 3
  for (let i = 0; i < 36; i++) {
    g.strokeStyle = green
    line(g, 0, -radius, 0, i % 3 ? -144 : -137)
    if (i % 3 === 0) text(g, i % 9 ? String(i) : 'NESW'[i / 9], 0, -121, 21, i % 9 ? green : cyan)
    g.rotate(Math.PI / 18)
  }
  return canvas
}
/** The aircraft from above with its two empty wingtip rails, nose up. */
function planform() {
  const { canvas, g } = sheet(340)
  const half = [
    [0, -152],
    [9, -128],
    [13, -92],
    [20, -66],
    [32, -14],
    [122, 30],
    [122, 54],
    [30, 62],
    [26, 92],
    [74, 120],
    [74, 138],
    [28, 140],
    [18, 148],
    [0, 148],
  ]
  g.beginPath()
  for (const [x, y] of half) g.lineTo(x, y)
  for (const [x, y] of [...half].reverse()) g.lineTo(-x, y)
  g.closePath()
  g.fillStyle = '#12352b'
  g.fill()
  g.strokeStyle = '#509a79'
  g.lineWidth = 3
  g.stroke()
  // Canopy and the rails.
  g.beginPath()
  g.ellipse(0, -84, 7, 25, 0, 0, Math.PI * 2)
  g.stroke()
  for (const side of [-1, 1]) line(g, side * 131, 4, side * 131, 62)
  return canvas
}
function missile(g: Context, x: number, y: number, active: boolean) {
  const ink = active ? white : green
  rect(g, x - 4, y - 40, 8, 88, ink, 4)
  g.fillStyle = ink
  for (const [at, span] of [
    [-22, 9],
    [34, 13],
  ]) {
    g.beginPath()
    g.moveTo(x, y + at - 10)
    g.lineTo(x + span, y + at + 8)
    g.lineTo(x - span, y + at + 8)
    g.fill()
  }
}
