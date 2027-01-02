import * as T from 'three'
import type { CockpitKit } from './kit'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Avionics } from './avionics'
import type { Highlight } from './highlight'
import { prefix, sides, type Side } from './pages'
import { perMetre, radius, rise } from './scope'
import { labelAt } from './screens'

// The two displays in metres from the design eye. 20 keys surround each of them,
// numbered clockwise from the upper left. A fingertip needs 60 mm here, which are
// 45 mm in a headset at 75 %. That leaves room for the keys with a label and for a
// rocker in each upper corner. All other keys and the lower rockers only decorate.

const middle = { left: -0.35, right: 0.35 }
const centre = -0.396
const back = -0.652
/** Front of the keys and of the glass. */
const capZ = back + 0.0155
const glassZ = -0.662
/** Between both, so that a field hides neither its key nor the label of a neighbour. */
const fieldZ = -0.649
const pitch = 0.06
/** Middle of the rockers in the corners. */
const corner = [0.153, 0.156] as const
type Rocker = `${'brt' | 'con'}${'+' | '-'}`
/** Brightness sits on the right of each screen, contrast on the left. */
const rockers: Rocker[] = ['brt+', 'brt-', 'con+', 'con-']
const touchable = [2, 3, 4, 7, 8, 9, 12, 13, 14, 15, 17, 18, 19]

/** Centre of a key from the middle of its screen. */
function keyAt(key: number): [number, number] {
  if (key <= 5) return [(key - 3) * pitch, 0.156]
  if (key <= 10) return [0.153, (8 - key) * pitch]
  if (key <= 15) return [(13 - key) * pitch, -0.156]
  return [-0.153, (key - 18) * pitch]
}
/** Front of a key or of one half of a rocker. */
export function bezelSpot(side: Side, key: number | Rocker) {
  let x: number, y: number
  if (typeof key === 'number') [x, y] = keyAt(key)
  else {
    x = key.startsWith('brt') ? corner[0] : -corner[0]
    y = corner[1] + (key.endsWith('+') ? 0.0075 : -0.0075)
  }
  return new T.Vector3(middle[side] + x, centre + y, capZ)
}
/** Middle of the label of a key on the glass. */
export function labelSpot(side: Side, key: number) {
  const [u, v] = labelAt(key)
  return new T.Vector3(middle[side] + u / perMetre, centre - v / perMetre, -0.665)
}

/**
 * Touch fields of both screens. A field covers the key and its label on the glass
 * and answers only while the key has one. The scopes are asked separately, so
 * that a pointer on an empty place of the map passes for no control at all.
 */
export function bezelPads(
  root: T.Object3D,
  buttons: T.Object3D[],
  { mfd }: Avionics,
  light: Highlight,
) {
  const touch = new T.MeshBasicMaterial({ visible: false })
  const plane = (w: number, h: number, x: number, y: number, z: number) =>
    new T.PlaneGeometry(w, h).translate(x, y, z)
  const pads: { side: Side; key: number | Rocker; pad: T.Mesh }[] = []
  function add(side: Side, key: number | Rocker, field: T.BufferGeometry, glow: T.BufferGeometry) {
    const pad = new T.Mesh(field, touch)
    pad.position.set(middle[side], centre, 0)
    Object.assign(pad.userData, { action: prefix[side] + key, screen: side, keypad: true })
    root.add(pad)
    buttons.push(pad)
    light.add(pad, glow)
    pads.push({ side, key, pad })
  }
  const scopes = new Map<Side, T.Mesh>()
  for (const side of sides) {
    for (const key of touchable) {
      const [x, y] = keyAt(key)
      const [u, v] = labelAt(key)
      const upright = Math.abs(x) > 0.15
      const label = [u / perMetre, -v / perMetre] as const
      add(
        side,
        key,
        mergeGeometries([
          // Away from the glass, where the labels and the scope need the room. The lower
          // row moves aside, because the label in the corner sits closer to the next key.
          plane(
            0.06,
            0.06,
            upright ? Math.sign(x) * 0.138 : y < 0 ? x + 0.008 : x,
            upright ? y : Math.sign(y) * 0.145,
            fieldZ,
          ),
          plane(0.04, upright ? 0.055 : 0.028, ...label, glassZ),
        ]),
        mergeGeometries([
          plane(upright ? 0.026 : 0.038, upright ? 0.038 : 0.027, x, y, capZ + 0.001),
          plane(0.041, 0.023, ...label, glassZ),
        ]),
      )
    }
    for (const key of rockers) {
      const x = key.startsWith('brt') ? 1 : -1,
        y = key.endsWith('+') ? 1 : -1
      add(
        side,
        key,
        plane(0.06, 0.06, x * 0.138, corner[1] + y * 0.03, capZ),
        plane(0.02, 0.0145, x * corner[0], corner[1] + y * 0.0075, capZ + 0.001),
      )
    }
    const scope = new T.Mesh(plane((2 * radius + 8) / perMetre, (2 * radius + 8) / perMetre, 0, 0, 0), touch)
    scope.position.set(middle[side], centre + rise / perMetre, glassZ)
    root.add(scope)
    light.add(scope, new T.RingGeometry(0.0095, 0.0125, 24))
    scopes.set(side, scope)
  }
  const local = new T.Vector3()
  let known = ''
  return {
    /** Turns the fields on and off and names them. Cheap unless a label has changed. */
    refresh() {
      const state = sides.map(mfd.signature).join('|')
      if (state === known) return
      known = state
      for (const side of sides) {
        const names = new Map(mfd.keys(side).map(({ key, name }) => [key, name]))
        for (const { side: own, key, pad } of pads) {
          if (own !== side) continue
          let name: string | undefined
          if (typeof key === 'number') name = names.get(key)
          else {
            const rocker = key.startsWith('brt') ? 'brt' : 'con',
              up = key.endsWith('+')
            if (mfd.adjustable(side, rocker, up ? 1 : -1))
              name =
                rocker === 'brt'
                  ? 'Bildschirm ' + (up ? 'heller' : 'dunkler')
                  : 'Kontrast ' + (up ? 'stärker' : 'schwächer')
          }
          pad.userData.label = name
          pad.layers.mask = name ? 1 : 0
        }
      }
    },
    /** The target on a map or on the radar that a ray points at. */
    target(ray: T.Raycaster) {
      for (const [side, scope] of scopes) {
        if (!mfd.shows(side, 'HSD') && !mfd.shows(side, 'FCR')) continue
        const [hit] = ray.intersectObject(scope, false)
        if (!hit) continue
        scope.worldToLocal(local.copy(hit.point))
        const target = mfd.pick(side, local.x * perMetre, -local.y * perMetre)
        if (!target) continue
        return {
          object: scope as T.Object3D,
          distance: hit.distance,
          action: prefix[side] + ':' + target.id,
          label: target.name,
          spot: [target.u / perMetre, -target.v / perMetre] as const,
        }
      }
    },
  }
}

// Half-width, half-height, corner radius and depth in metres. Sweep a
// rounded rectangle around the display. Each strip has its own normals
// so the highlight stays on the chamfer, even at shallow viewing angles.
type Contour = [number, number, number, number]
function contour([w, h, r, z]: Contour) {
  const ring: T.Vector3[] = []
  for (let i = 0; i < 4; i++) {
    const x = (i === 0 || i === 3 ? 1 : -1) * (w - r),
      y = (i < 2 ? 1 : -1) * (h - r)
    for (let j = 0; j <= 4; j++) {
      const a = ((i + j / 4) * Math.PI) / 2
      ring.push(new T.Vector3(x + r * Math.cos(a), y + r * Math.sin(a), z))
    }
  }
  return ring
}

function rim(outside: Contour, inside: Contour) {
  const outer = contour(outside),
    inner = contour(inside)
  const vertices: number[] = [],
    uv: number[] = []
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length
    for (const point of [outer[i], outer[j], inner[j], outer[i], inner[j], inner[i]]) {
      vertices.push(point.x, point.y, point.z)
      uv.push(point.x * 3, point.y * 3)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  return geo
}

export function displayFrames({ box, part, metal, black, charcoal }: CockpitKit, controls: Avionics) {
  // Emissive bars on the keys follow the night lighting of their screen.
  const markers = [0, 1].map(() => new T.MeshBasicMaterial())
  const profile: Contour[] = [
    [0.173, 0.175, 0.017, -0.665],
    [0.173, 0.175, 0.017, -0.657],
    [0.169, 0.171, 0.014, -0.652],
    [0.138, 0.141, 0.01, -0.652],
    [0.136, 0.139, 0.009, -0.649],
    [0.133, 0.136, 0.008, -0.649],
    [0.128, 0.131, 0.006, -0.658],
    [0.126, 0.129, 0.005, -0.665],
  ]
  const finishes = [black, metal, charcoal, black, metal, charcoal, black]
  const y = centre,
    z = back
  for (const [side, x] of [-0.35, 0.35].entries()) {
    for (const [i, m] of finishes.entries()) part(rim(profile[i], profile[i + 1]), x, y, 0, m)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const xx = x + sx * corner[0],
          yy = y + sy * corner[1]
        box(0.026, 0.035, 0.004, xx, yy, z + 0.001, black)
        box(0.021, 0.03, 0.011, xx, yy, z + 0.006, metal, 0.004)
        // Both halves lean back from the middle, marked with plus and minus.
        for (const k of [-1, 1]) box(0.017, 0.012, 0.004, xx, yy + k * 0.007, z + 0.012, charcoal, 0.002)
        box(0.008, 0.0015, 0.001, xx, yy + 0.0085, z + 0.0145, black)
        box(0.0015, 0.008, 0.001, xx, yy + 0.0085, z + 0.0145, black)
        box(0.008, 0.0015, 0.001, xx, yy - 0.0075, z + 0.0145, black)
      }
    for (let key = 1; key <= 20; key++) {
      const [dx, dy] = keyAt(key)
      const upright = Math.abs(dx) > 0.15
      const sized = (w: number, h: number, d: number, at: number, m: T.Material, r = 0) =>
        upright
          ? box(h, w, d, x + dx, y + dy, z + at, m, r)
          : box(w, h, d, x + dx, y + dy, z + at, m, r)
      sized(0.038, 0.027, 0.004, 0.001, black)
      sized(0.032, 0.021, 0.012, 0.006, metal, 0.004)
      sized(0.028, 0.017, 0.004, 0.012, charcoal, 0.002)
      sized(0.017, 0.0035, 0.001, 0.0145, markers[side])
    }
  }
  return () => {
    const sw = controls.switches
    for (const [i, powered] of [sw.leftMfd, sw.rightMfd].entries())
      markers[i].color.setHex(
        !powered ? 0x202828 : controls.night ? (sw.keys ? 0x80e6aa : 0x393e3d) : 0xdce5cf,
      )
  }
}
