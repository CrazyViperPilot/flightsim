import type { Air } from './aerial'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fallingWater, impactSpray } from './fallingWater'
import { hash, noise } from './height'
import type { model } from './model'

// Local +Z points downhill. The normalised ledges give horizontal position,
// fraction of the total drop and advance from the lip, in that order.
export function waterfall(
  parts: ReturnType<typeof model>,
  ground: (x: number, z: number) => number,
  h: number,
  time: { value: number },
  fir: (x: number, z: number, h: number, y: number) => void,
  air?: Air,
) {
  const { part } = parts
  const group = new T.Group()
  const tall = h > 150
  const ledges = tall
    ? [
        [0, 0, -0.17],
        [0.019, 0.48, -0.042],
        [0.054, 0.62, 0.053],
        [0.068, 1, 0.265],
      ]
    : [
        [0.05, 0, -0.17],
        [-0.086, 0.26, -0.012],
        [-0.116, 0.44, 0.177],
        [-0.067, 0.65, 0.3],
        [-0.18, 1, 0.6],
      ]
  const [endX, , endZ] = ledges[ledges.length - 1]
  const poolY = ground(endX * h, endZ * h) + 0.024 * h
  // Solve s = v0*t + g*t²/2 with an initial vertical speed of 2 m/s.
  const duration = (drop: number) => (Math.sqrt(4 + 19.62 * (h - poolY) * drop) - 2) / 9.81
  const at = (t: number) => {
    let seconds = 0
    for (let i = 1; i < ledges.length; i++) {
      const [x0, t0, z0] = ledges[i - 1],
        [x1, t1, z1] = ledges[i]
      const segment = duration(t1 - t0)
      if (t <= t1) {
        const dt = duration(t - t0)
        const f = dt / segment
        const point = new T.Vector3(
          h * T.MathUtils.lerp(x0, x1, f),
          h * (1 - t) + poolY * t,
          h * T.MathUtils.lerp(z0, z1, f),
        )
        return { point, seconds: seconds + dt, arc: f * (1 - f) }
      }
      seconds += segment
    }
    throw new RangeError('Outside waterfall profile')
  }

  // Cut the channel into tilted, fractured beds. Fan the bottom out onto
  // the terrain, leaving the plunge pool clear between the two banks.
  const columns = 112,
    rows = 80
  const cliff = new T.PlaneGeometry(1, 1, columns, rows)
  const p = cliff.attributes.position
  for (let j = 0; j <= rows; j++) {
    const t = (j - 14) / 60
    const { point, arc } = at(T.MathUtils.clamp(t, 0, 1))
    for (let i = 0; i <= columns; i++) {
      const k = i + j * (columns + 1)
      const u = (2 * i) / columns - 1
      const x = h * (u * 1.54 + (hash(k, 541) - 0.5) * 0.014)
      const gap = Math.abs(x - point.x) / h
      const flank = T.MathUtils.smoothstep(gap, 0.03, 0.27)
      const tilt = t + (x / h) * 0.23
      const ribs = noise(u * 13 + t * 2, t * 3) - 0.5
      const seams = noise(u * 7, tilt * 24) - 0.5
      const grit = hash(i, j) - 0.5
      const fissure = Math.abs(noise(u * 26 - t * 2, t * 6) - 0.46)
      const rough = 0.31 * ribs + 0.14 * seams + 0.036 * grit - fissure * 0.17
      const wing = T.MathUtils.smoothstep(Math.abs(u), 0.14, 1)
      const foot = T.MathUtils.smoothstep(t, 0.77, 1.1)
      const z =
        point.z +
        h *
          (flank * (0.112 + rough + 0.31 * wing + 0.08 * foot) -
            0.003 -
            arc * 0.061 +
            0.011 * grit +
            Math.min(0, t) * 5 +
            Math.max(0, t - 1) * 1.8)
      const y =
        point.y +
        h *
          (flank * (rough * 0.49 + 0.105 - 0.24 * wing - foot * 0.13) +
            0.014 * grit +
            Math.min(0, -t) * 0.004)
      const edge = Math.max(
        wing,
        T.MathUtils.smoothstep(-t, 0.035, 0.23),
        T.MathUtils.smoothstep(t, 0.964 - flank * 0.21, 1.08 - flank * 0.093),
      )
      p.setXYZ(k, x, T.MathUtils.lerp(y, ground(x, z) - h * 0.105, edge), z)
      cliff.attributes.uv.setX(k, 1 - T.MathUtils.smoothstep(gap, 0.035, 0.15))
    }
  }
  cliff.computeVertexNormals()
  part(cliff, tall ? 0x88877f : 0x706558)
  // Seed the firs directly on upward-facing vertices; no per-tree raycasts.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    if (Math.abs(x) < h * (tall ? 0.14 : 0.285) || cliff.attributes.normal.getY(i) < 0.52) continue
    if (hash(i, 325) > (tall ? 0.146 : 0.085) || y < ground(x, z)) continue
    fir(x, z, 5 + hash(i, 57) * 14, y)
  }

  // Blend the foot of the cliff into the valley, keeping an open line of
  // sight along the outflow. These trees use the valley floor as their base.
  for (let i = 0; i < (tall ? 480 : 145); i++) {
    const x = (hash(i, 377) - 0.5) * h * 2.7
    const z = h * (endZ - 0.23 + hash(i, 944) * 0.85)
    if (Math.abs(x / h - endX) < (tall ? 0.145 : 0.245)) continue
    fir(x, z, 6 + hash(i, 389) * 13, ground(x, z))
  }

  const impacts = ledges.slice(1).map(([, t]) => at(t).point)
  const pool = impacts[impacts.length - 1]
  const radius = h * (tall ? 0.129 : 0.17)
  const rim = (angle: number) =>
    1 + 0.17 * Math.sin(angle * 3) + 0.09 * Math.cos(angle * 5) + 0.047 * Math.sin(angle * 13)
  // One level water surface. The irregular gravel bank runs from below
  // water level through the shoreline and back under the sloping DEM.
  const basin = new T.CircleGeometry(1, 64)
  const bank = new T.RingGeometry(1, 2, 64, 4)
  for (const geo of [basin, bank]) {
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getY(i), pos.getX(i))
      const ring = Math.round(Math.hypot(pos.getX(i), pos.getY(i)) * 4) - 4
      const r =
        radius * rim(a) * (geo === basin ? (i === 0 ? 0 : 1) : [0.8, 0.93, 1.13, 1.56, 2.1][ring])
      const x = pool.x + Math.cos(a) * r,
        z = pool.z + 0.81 * Math.sin(a) * r
      const y =
        geo === basin
          ? pool.y
          : [
              pool.y - radius * 0.12,
              pool.y + radius * 0.035,
              pool.y + radius * (0.034 + 0.11 * noise(x * 0.28, z * 0.21)),
              ground(x, z),
              ground(x, z) - radius * 0.27,
            ][ring]
      pos.setXYZ(i, x, y, z)
      if (geo === basin) geo.attributes.uv.setXY(i, (x - pool.x) / radius, (z - pool.z) / radius)
      else geo.attributes.uv.setX(i, Math.max(0, 1 - ring * 0.4))
    }
    geo.computeVertexNormals()
  }
  part(bank, 0x897f70)
  const surface = new T.Mesh(basin, fallingWater(time, true, air))
  surface.name = 'Plunge pool'
  group.add(surface)
  for (let i = 0; i < 48; i++) {
    const a = hash(i, 7) * Math.PI * 2
    const r = radius * (0.037 + 0.23 * hash(i, 61) ** 2)
    const d = radius * rim(a) * (0.79 + 0.39 * hash(i, 23))
    const boulder = new T.DodecahedronGeometry(r)
    boulder.setIndex(Array.from({ length: boulder.attributes.position.count }, (_, k) => k))
    boulder.rotateY(i).scale(1, 0.54 + hash(i, 8) * 0.46, 0.86)
    boulder.translate(pool.x + Math.cos(a) * d, pool.y, pool.z + 0.81 * Math.sin(a) * d)
    for (let k = 0; k < boulder.attributes.uv.count; k++) boulder.attributes.uv.setX(k, 0.32)
    part(boulder, i % 2 ? 0x746e64 : 0x928e84)
  }

  // Split the flow around projections. Merge the ribbons into a single draw.
  const sheets = []
  for (let side = -2; side <= 2; side++) {
    const sheet = new T.PlaneGeometry(1, 1, 8, 200)
    const q = sheet.attributes.position
    for (let j = 0; j <= 200; j++) {
      const t = j / 200
      const { point, seconds, arc } = at(t)
      const spread = (tall ? 0.48 : 0.69) + t * 0.34 + 0.14 * noise(t * 9, side + 11)
      const width = h * (side === 0 ? 0.078 : 0.043) * spread * (0.52 + 0.91 * noise(t * 23, side))
      const offset = side * h * spread * (0.012 + 0.023 * noise(t * 6, side + 20))
      for (let i = 0; i <= 8; i++) {
        const k = i + j * 9,
          u = i / 8 - 0.5
        const ripple = noise(i * 0.74, t * 14 + side) - 0.5
        q.setXYZ(
          k,
          point.x + offset + width * (u + 0.34 * ripple),
          point.y,
          point.z + h * (0.006 + 0.012 * ripple + arc * (0.029 - 0.017 * Math.abs(side))),
        )
        sheet.attributes.uv.setXY(k, u + 0.5, seconds + side * 2.7)
      }
    }
    sheet.computeVertexNormals()
    sheets.push(sheet)
  }
  const flow = new T.Mesh(mergeGeometries(sheets)!, fallingWater(time, false, air))
  flow.name = 'Cascades'
  group.add(flow)
  group.add(impactSpray(impacts, h * 0.055, time, air))
  return group
}
