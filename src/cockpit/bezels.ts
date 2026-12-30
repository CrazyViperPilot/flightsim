import * as T from 'three'
import type { CockpitKit } from './kit'
import type { Avionics } from './avionics'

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
  // The emissive bars mark the three live buttons below each screen.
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
  const y = -0.396,
    z = -0.652
  for (const [side, x] of [-0.35, 0.35].entries()) {
    for (const [i, m] of finishes.entries()) part(rim(profile[i], profile[i + 1]), x, y, 0, m)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const xx = x + sx * 0.153,
          yy = y + sy * 0.155
        part(new T.CylinderGeometry(0.012, 0.013, 0.002, 16), xx, yy, z + 0.001, black, Math.PI / 2)
        part(new T.CylinderGeometry(0.0075, 0.009, 0.004, 12), xx, yy, z + 0.003, metal, Math.PI / 2)
        for (const a of [0, Math.PI / 2])
          box(0.011, 0.0017, 0.001, xx, yy, z + 0.005, black, 0, a + sx * sy * 0.67)
      }
    for (const sign of [-1, 1])
      for (let i = -2; i <= 2; i++) {
        const xx = x + i * 0.046,
          yy = y + sign * 0.156
        const active = sign < 0 && i % 2 === 0
        box(0.038, 0.027, 0.004, xx, yy, z + 0.001, black)
        box(0.032, 0.021, 0.012, xx, yy, z + 0.006, metal, 0.004)
        box(0.028, 0.017, 0.004, xx, yy, z + 0.012, charcoal, 0.002)
        if (active) {
          box(0.017, 0.0035, 0.001, xx, yy, z + 0.0145, markers[side])
        } else {
          for (const offset of [-0.003, 0.003])
            box(0.016, 0.0015, 0.001, xx, yy + offset, z + 0.0145, black)
        }
        const dx = x + sign * 0.153,
          dy = y + i * 0.046
        box(0.026, 0.038, 0.004, dx, dy, z + 0.001, black)
        box(0.021, 0.032, 0.012, dx, dy, z + 0.006, metal, 0.004)
        box(0.017, 0.028, 0.004, dx, dy, z + 0.012, charcoal, 0.002)
        for (const offset of [-0.003, 0.003])
          box(0.0015, 0.016, 0.001, dx + offset, dy, z + 0.0145, black)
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
