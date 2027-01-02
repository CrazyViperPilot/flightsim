import * as T from 'three'
import type { CockpitKit } from './kit'
import { keys, type Key } from './ufc'

// The keypad on the centre of the panel, in metres from the design eye. Its 24
// touch fields form a grid without gaps and measure 60.5 mm, so a fingertip in
// the headset still has 45.4 mm at 75 %. Where they reach past the keypad they
// cover the rim of the displays and of the pedestal, which have no controls there.

const pitch = 0.0605
export const front = -0.653
const column = (i: number) => (i - 2.5) * pitch
const row = (i: number) => -0.338 - (i - 1.5) * pitch

type Action = Key | 'com1'
type Cap = {
  action: Action
  /** Centre and size of the key itself. */
  x: number
  y: number
  w: number
  h: number
  /** Large lettering, and the name of the page below it. */
  text?: string
  page?: string
  arrow?: 'up' | 'down' | 'left' | 'right'
  /** Centre of the four-way switch whose quarter this key takes. */
  hub?: [number, number]
}
const top: [Action, string][] = [
  ['com1', 'COM 1'],
  ['icpCom2', 'COM 2'],
  ['icpIff', 'IFF'],
  ['icpList', 'LIST'],
  ['icpAA', 'A-A'],
  ['icpAG', 'A-G'],
]
const numbers: [Action, string, string?][] = [
  ['icp1', '1', 'T-ILS'],
  ['icp2', '2', 'ALOW'],
  ['icp3', '3'],
  ['icpRcl', 'RCL'],
  ['icp4', '4', 'STPT'],
  ['icp5', '5', 'CRUS'],
  ['icp6', '6', 'TIME'],
  ['icpEntr', 'ENTR'],
  ['icp7', '7', 'MARK'],
  ['icp8', '8', 'FIX'],
  ['icp9', '9', 'A-CAL'],
  ['icp0', '0', 'M-SEL'],
]
const hub: [number, number] = [column(0.5), row(2.5)]
export const caps: readonly Cap[] = [
  ...top.map(([action, text], i): Cap => ({
    action,
    text,
    x: column(i),
    y: row(0),
    w: 0.047,
    h: 0.041,
  })),
  ...numbers.map(([action, text, page], i): Cap => ({
    action,
    text,
    page,
    x: column(2 + (i % 4)),
    y: row(1 + Math.floor(i / 4)),
    w: 0.047,
    h: 0.046,
  })),
  { action: 'icpPrev', text: 'PREV', arrow: 'left', x: column(0), y: row(1), w: 0.056, h: 0.041 },
  { action: 'icpNext', text: 'NEXT', arrow: 'right', x: column(1), y: row(1), w: 0.056, h: 0.041 },
  { action: 'dcsUp', arrow: 'up', x: hub[0], y: hub[1] + 0.0425, w: 0.052, h: 0.027, hub },
  { action: 'dcsDown', arrow: 'down', x: hub[0], y: hub[1] - 0.0425, w: 0.052, h: 0.027, hub },
  {
    action: 'dcsRtn',
    text: 'RTN',
    arrow: 'left',
    x: hub[0] - 0.0405,
    y: hub[1],
    w: 0.033,
    h: 0.045,
    hub,
  },
  {
    action: 'dcsSeq',
    text: 'SEQ',
    arrow: 'right',
    x: hub[0] + 0.0405,
    y: hub[1],
    w: 0.033,
    h: 0.045,
    hub,
  },
]

// The lettering lies in the panel atlas, 2048 × 768 px for 1.07 × 0.401 m.
const px = (x: number) => 1024 + (x * 2048) / 1.07
const py = (y: number) => 384 - ((y + 0.415) * 768) / 0.401
const wide = (w: number) => (w * 2048) / 1.07
const high = (h: number) => (h * 768) / 0.401
/** Left, top, width and height of the keypad in atlas pixels. */
export const plate = [690, 8, 668, 448] as const

/** Draws the plate and all keys onto the atlas. */
export function paintKeypad(g: CanvasRenderingContext2D) {
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string | CanvasGradient,
    r: number,
  ) => {
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  }
  const text = (words: string, x: number, y: number, size: number, color = '#e1e2d5') => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = color
    g.font = 'bold ' + size + 'px monospace'
    g.fillText(words, x, y)
  }
  const arrow = (x: number, y: number, size: number, turn: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.fillStyle = '#e1e2d5'
    g.beginPath()
    g.moveTo(0, -size * 0.55)
    g.lineTo(size * 0.62, size * 0.45)
    g.lineTo(-size * 0.62, size * 0.45)
    g.fill()
    g.restore()
  }
  rect(...plate, '#10181a', 16)
  // Recess of the four-way switch.
  const [cx, cy] = [px(hub[0]), py(hub[1])]
  rect(cx - 112, cy - 112, 224, 224, '#070b0c', 62)
  rect(cx - 108, cy - 108, 216, 216, '#1a2326', 58)
  for (const cap of caps) {
    const w = wide(cap.w),
      h = high(cap.h),
      x = px(cap.x) - w / 2,
      y = py(cap.y) - h / 2
    rect(x - 3, y - 3, w + 6, h + 9, '#080e10', 5)
    rect(x, y, w, h, '#67757b', 5)
    const face = g.createLinearGradient(x, y, x, y + h)
    face.addColorStop(0, '#475354')
    face.addColorStop(0.24, '#2d3638')
    face.addColorStop(1, '#192023')
    rect(x, y + 4, w, h - 4, face, 5)
    const mx = x + w / 2,
      my = y + h / 2 + 2
    const turn = { up: 0, right: 0.5, down: 1, left: 1.5 }[cap.arrow ?? 'up'] * Math.PI
    if (cap.arrow && cap.text) {
      arrow(mx, my - 15, 25, turn)
      text(cap.text, mx, my + 17, 24)
    } else if (cap.arrow) arrow(mx, my, 32, turn)
    else if (cap.page) {
      text(cap.text!, mx, my - 13, 46)
      text(cap.page, mx, my + 25, 24, '#c9d6cb')
    } else text(cap.text!, mx, my, cap.text!.length === 1 ? 46 : cap.text!.length > 4 ? 27 : 32)
  }
}

/** Raised keys with the lettering of the atlas on them, touch fields and the highlight. */
export function addKeypad(
  { part, box, black, metal, charcoal }: CockpitKit,
  root: T.Object3D,
  buttons: T.Object3D[],
  atlas: T.Texture,
) {
  // A surface of its own on each raised key keeps the lettering legible from the side.
  const faces = new T.MeshBasicMaterial({ map: atlas })
  for (const { x, y, w, h } of caps) {
    box(w, h, 0.011, x, y, -0.66, charcoal, 0.003)
    const face = new T.PlaneGeometry(w - 0.0024, h - 0.0024)
    const { position, uv } = face.attributes
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, px(x + position.getX(i)) / 2048, 1 - py(y + position.getY(i)) / 768)
    part(face, x, y, -0.6541, faces)
  }
  // The rocker tips over a bar, the four-way switch is a ribbed hat.
  box(0.005, 0.043, 0.014, column(0.5), row(1), -0.6585, black, 0.002)
  const [cx, cy] = hub
  part(new T.CylinderGeometry(0.0175, 0.0205, 0.016, 20), cx, cy, -0.657, black, Math.PI / 2)
  part(new T.CylinderGeometry(0.0145, 0.0165, 0.005, 20), cx, cy, -0.647, metal, Math.PI / 2)
  for (let i = -2; i <= 2; i++)
    box(0.024 - Math.abs(i) * 0.003, 0.0016, 0.0017, cx, cy + i * 0.0045, -0.6443, black)

  const touch = new T.MeshBasicMaterial({ visible: false })
  const glow = new T.Mesh<T.BufferGeometry, T.Material>(
    new T.PlaneGeometry(0.047, 0.041),
    new T.MeshBasicMaterial({
      color: 0xa9f5cb,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  )
  glow.name = 'Key highlight'
  glow.position.z = front
  glow.visible = false
  root.add(glow)
  const shapes = new Map<T.Object3D, T.BufferGeometry>()
  for (const cap of caps) {
    let field: T.BufferGeometry = new T.PlaneGeometry(pitch, pitch)
    if (cap.hub) {
      // A quarter of the square around the switch, from its centre to two corners.
      const dx = cap.hub[0] - cap.x,
        dy = cap.hub[1] - cap.y
      const turn = { up: 0, left: 1, down: 2, right: 3 }[cap.arrow!] * (Math.PI / 2)
      const corner = (angle: number): [number, number, number] => [
        dx + pitch * Math.SQRT2 * Math.cos(angle),
        dy + pitch * Math.SQRT2 * Math.sin(angle),
        0,
      ]
      field = new T.BufferGeometry().setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [dx, dy, 0, ...corner(turn + Math.PI / 4), ...corner(turn + (3 * Math.PI) / 4)],
          3,
        ),
      )
    }
    const pad = new T.Mesh(field, touch)
    pad.position.set(cap.x, cap.y, front)
    pad.userData = {
      action: cap.action,
      label: cap.action === 'com1' ? 'COM 1 · Funken' : keys[cap.action],
      keypad: true,
    }
    root.add(pad)
    buttons.push(pad)
    shapes.set(pad, new T.PlaneGeometry(cap.w, cap.h))
  }
  /** Highlights the key behind a touch field, or none. */
  return (pad?: T.Object3D) => {
    const shape = pad && shapes.get(pad)
    glow.visible = !!shape
    if (!shape) return
    glow.geometry = shape
    glow.position.copy(pad.position)
  }
}
