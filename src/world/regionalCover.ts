import { lightDirection } from './lighting'
import * as T from 'three'
import type { PlantHedge } from './fieldPlots'
import { canopyRange, foliage, understory } from './foliage'
import { halfWidth, halfDepth, elevation } from './germany'
import { cityNames, sites } from './citySites'
import { house, villageMaterial, warehouse, storage } from './settlements'
import { hash, noise } from './height'

// A byte covers four adjacent 250 m cells, from west to east. The local
// pattern is procedural, only the coarse land-use class is georeferenced.
const cell = 250,
  columns = (2 * halfWidth) / cell,
  rows = (2 * halfDepth) / cell
export const coverBytes = (columns * rows) / 4
export function landClass(data: Uint8Array, x: number, z: number) {
  const col = Math.floor((x + halfWidth) / cell),
    row = Math.floor((z + halfDepth) / cell)
  if (col < 0 || row < 0 || col >= columns || row >= rows) return 0
  const i = row * columns + col
  return (data[i >> 2] >> ((i & 3) * 2)) & 3
}

export function regionalCover(
  parent: T.Object3D,
  data: Uint8Array,
  heights: Uint16Array,
  sample: (x: number, z: number) => number,
  extraShadows?: (stamp: (x: number, z: number, radius: number) => void) => void,
  level = { value: 0 },
  time = { value: 0 },
  hedges?: (x: number, z: number, plant: PlantHedge) => void,
) {
  if (data.length !== coverBytes) throw Error('Deutschland · Bodenbedeckung unvollständig')
  const root = new T.Group()
  parent.add(root)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const leafCrown = foliage(false, 1.12, 0),
    firCrown = foliage(true, 1.24, 0)
  const broadleaf = new T.InstancedMesh(leafCrown.geometry, leafCrown.material, 16000)
  const pine = new T.InstancedMesh(firCrown.geometry, firCrown.material, 16000)
  const centre = new T.Vector2()
  const facade = villageMaterial(level, centre, time)
  const buildings = new T.InstancedMesh(house(), facade, 36 * 36 * 20)
  const churches = new T.InstancedMesh(house(true), facade, 160)
  const halls = new T.InstancedMesh(warehouse(), material, 36 * 36 * 4)
  const tanks = new T.InstancedMesh(storage(), material, 36 * 36 * 4)
  const saplings = understory(leafCrown.material, false)
  const firs = understory(firCrown.material, true)
  const meshes = [broadleaf, pine, buildings, churches, halls, tanks, saplings, firs]
  root.add(...meshes)
  const pose = new T.Object3D(),
    color = new T.Color()
  const roofs = [0xa04930, 0xb4643d, 0x79432e, 0x595557, 0x84331e, 0x484c52]
  // Local canopy shadows share a single 8 km texture, north at low V.
  // Darken the actual slope instead of projecting a separate plane per tree.
  const dim = 1024,
    step = 8000 / dim
  const shade = new Uint8Array(dim * dim)
  const shadows = new T.DataTexture(shade, dim, dim, T.RedFormat)
  shadows.magFilter = T.LinearFilter
  shadows.minFilter = T.LinearMipmapLinearFilter
  shadows.generateMipmaps = true
  // A soft capsule from the root to the projected crown replaces the two
  // fixed circles. Keep contact shadows at night and bound the evening reach.
  let previousLight = -1
  const projection = new T.Vector2()
  function shadow(x: number, z: number, r: number, height = 0) {
    const u = (x - centre.x) / step + dim / 2 - 0.5
    const v = (z - centre.y) / step + dim / 2 - 0.5
    const dx = (projection.x * height) / step,
      dz = (projection.y * height) / step
    const radius = Math.max(0.82, r / step)
    const lengthSq = dx * dx + dz * dz
    const endU = u + dx,
      endV = v + dz
    const left = Math.ceil(Math.min(u, endU) - radius),
      right = Math.floor(Math.max(u, endU) + radius)
    const top = Math.ceil(Math.min(v, endV) - radius),
      bottom = Math.floor(Math.max(v, endV) + radius)
    if (left < 1 || top < 1 || right >= dim - 1 || bottom >= dim - 1) return
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((i - u) * dx + (j - v) * dz) / lengthSq))
        const qx = i - u - t * dx,
          qz = j - v - t * dz
        const darkness = 1 - (qx * qx + qz * qz) / (radius * radius)
        if (darkness > 0)
          shade[j * dim + i] = Math.max(shade[j * dim + i], darkness * (195 - 64 * t * t))
      }
  }
  let density = 1,
    heightBand = Infinity
  let cx = Infinity,
    cz = Infinity
  function plant(
    mesh: T.InstancedMesh,
    x: number,
    z: number,
    base: number,
    h: number,
    w: number,
    d: number,
    angle: number,
  ) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    pose.position.set(x - cx, base + h * 0.5 - 2, z - cz)
    pose.rotation.y = angle
    pose.scale.set(w, h + 4, d)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count, pose.matrix)
    mesh.setColorAt(mesh.count++, color)
  }
  function update(x: number, z: number, simple: boolean, altitude = 0) {
    const east = Math.round(x / 1000) * 1000,
      south = Math.round(z / 1000) * 1000
    root.position.set(east - x - parent.position.x, 0, south - z - parent.position.z)
    const rate = simple ? 0.35 : 1
    const band = simple ? 0 : Math.min(3500, Math.round(altitude / 500) * 500)
    if (
      east === cx &&
      south === cz &&
      rate === density &&
      band === heightBand &&
      previousLight === level.value
    )
      return
    if (previousLight !== level.value) {
      const sun = lightDirection(level.value === 0.48 ? 'sunset' : 'day')
      projection.set(-sun.x, -sun.z).multiplyScalar(level.value === 1 ? 0 : 1 / Math.max(0.194, sun.y))
      previousLight = level.value
    }
    heightBand = band
    density = rate
    cx = east
    cz = south
    const near = cityNames.filter((k) => Math.hypot(sites[k].x - cx, sites[k].z - cz) < 8000)
    centre.set(cx, cz)
    shade.fill(0)
    extraShadows?.(shadow)
    for (const mesh of meshes) mesh.count = 0
    // Keep the first trees of each seeded sequence as distance increases.
    // The full-resolution ground texture continues beyond the 3D crowns.
    for (let j = -18; j < 18; j++)
      for (let i = -18; i < 18; i++) {
        const wx = cx + (i + 0.5) * cell,
          wz = cz + (j + 0.5) * cell
        const dist = Math.hypot(wx - cx, wz - cz)
        if (dist > 4500 || near.some((k) => Math.hypot(sites[k].x - wx, sites[k].z - wz) < 2440))
          continue
        if (landClass(data, wx, wz) === 2) {
          // Keep the whole footprint away from roads, water and landmarks.
          for (let k = 0; k < 4; k++) {
            const px = wx + (k % 2 ? 62 : -62),
              pz = wz + (k < 2 ? 60 : -60)
            if (sample(px, pz) !== 5) continue
            const base = elevation(heights, px, pz)
            let clear = true
            for (const dx of [-50, 0, 50])
              for (const dz of [-50, 0, 50]) {
                if (
                  sample(px + dx, pz + dz) !== 5 ||
                  Math.abs(elevation(heights, px + dx, pz + dz) - base) > 5
                )
                  clear = false
              }
            if (!clear) continue
            const tint = hash(px, pz)
            if (tint < 0.14) continue
            const mesh = tint < 0.34 ? tanks : halls
            pose.position.set(px - cx, base, pz - cz)
            pose.rotation.y = (hash(wx, wz) - 0.5) * 0.24 + (hash(wx + 99, wz) < 0.33 ? Math.PI / 2 : 0)
            pose.scale.set(0.85 + 0.29 * tint, 0.75 + hash(px + 11, pz) * 0.62, 1)
            pose.updateMatrix()
            mesh.setMatrixAt(mesh.count, pose.matrix)
            mesh.setColorAt(mesh.count++, color.setRGB(0.62 + 0.38 * tint, 0.71 + 0.29 * tint, 0.85))
            shadow(px, pz, 42, 16)
          }
          // Four rows flanking two village streets, in the same 250 m
          // cells as the gardens in the terrain shader. Keep alternate
          // sites at a distance, always retaining the local steeple.
          const angle = (hash(wx, wz) - 0.5) * 0.4
          const parish = hash(wx + 147, wz) < 0.056
          for (let k = 0; k < 20; k++) {
            const steeple = parish && k === 7
            if (!steeple && (((dist > 2300 || simple) && k % 2 === 1) || (dist > 3350 && k % 4 !== 0)))
              continue
            const a = hash(wx + k, wz + 91),
              b = hash(wx, wz + k + 8)
            const gx = wx + ((k % 5) - 2) * 50 + (a - 0.5) * 11
            const gz = wz + (Math.floor(k / 5) - 1.5) * 62.5 + (b - 0.5) * 14
            // Match the broad curves of the street grid in countryside.glsl.
            const px = gx + 29 * Math.sin(gz * 0.0061)
            const pz = gz + 31 * Math.sin(px * 0.0054)
            if (sample(px, pz) !== 4 || sample(px + 12, pz) !== 4 || sample(px - 12, pz) !== 4) continue
            const base = elevation(heights, px, pz)
            if (base <= 0) continue
            if (!steeple && hash(wx + 57, wz + k) < 0.16) {
              if (dist < 2200) {
                color.setRGB(0.055, 0.185 + 0.1 * a, 0.048)
                for (const offset of [-9, 0, 9]) {
                  const tx = px + offset,
                    tz = pz + (offset === 0 ? 8 : -6)
                  if (sample(tx, tz) !== 4) continue
                  plant(broadleaf, tx, tz, elevation(heights, tx, tz), 12 + 6 * a, 9, 9, b * 5)
                  shadow(tx, tz, 10, 12 + 6 * a)
                }
              }
              continue
            }
            const mesh = steeple ? churches : buildings
            if (mesh.count >= mesh.instanceMatrix.count) continue
            pose.position.set(px - cx, base, pz - cz)
            pose.rotation.y =
              angle -
              0.167 * Math.cos(px * 0.0054) +
              (b > 0.78 ? Math.PI / 2 : 0) +
              (k % 2 ? Math.PI : 0)
            if (steeple) pose.scale.setScalar(1)
            else pose.scale.set(0.84 + 0.68 * b, 0.73 + 0.56 * a, 0.85 + 0.4 * b)
            pose.updateMatrix()
            mesh.setMatrixAt(mesh.count, pose.matrix)
            color.setHex(roofs[Math.floor(a * roofs.length)])
            mesh.setColorAt(mesh.count++, color)
            shadow(px, pz, steeple ? 20 : 13, steeple ? 12 : 8)
            if (steeple) shadow(px, pz, 7, 39)
            const tx = px + (a > 0.6 ? 17 : -17),
              tz = pz + (k % 2 ? 16 : -16)
            if (
              dist < 2200 &&
              a > 0.32 &&
              sample(tx, tz) === 4 &&
              broadleaf.count < broadleaf.instanceMatrix.count
            ) {
              color.setRGB(0.08, 0.15 + b * 0.11, 0.033)
              plant(broadleaf, tx, tz, elevation(heights, tx, tz), 10 + 5 * a, 6, 6, b * 5)
              shadow(tx, tz, 8, 10 + 5 * a)
            }
          }
        }
        // The extra stand has its own budget. Jitter inside 18 m cells so
        // trees remain well distributed even on long, unbroken hillsides.
        if (!simple && band < 3500 && dist < 2150) {
          for (let k = 0; k < 196; k++) {
            const a = hash(wx + k + 1281, wz + 201),
              b = hash(wx + 317, wz - k)
            const tx = wx + (((k % 14) + a) / 14 - 0.5) * cell
            const tz = wz + ((Math.floor(k / 14) + b) / 14 - 0.5) * cell
            // Reject only if invisible from every point in the current
            // 1000 x 500 x 1000 m volume. The shader handles the exact range.
            const dx = Math.max(0, Math.abs(tx - cx) - 500)
            const dz = Math.max(0, Math.abs(tz - cz) - 500)
            const d2 = dx * dx + dz * dz
            if (d2 > canopyRange ** 2) continue
            const kind = sample(tx, tz)
            if (kind !== 2 && kind !== 3) continue
            const base = elevation(heights, tx, tz)
            if (base <= 0 || base > 1760) continue
            const dy = Math.max(0, Math.abs(band - base) - 265)
            if (d2 + dy * dy > canopyRange ** 2) continue
            const tint = hash(wx + k + 71, wz - 9),
              size = hash(wx - 801, wz + k)
            const fir = kind === 3 ? tint > 0.07 : tint < 0.12
            const w = fir ? 7 + size * 5 : 8 + size * 6
            const h = fir ? 12 + size * 11 : 9 + size * 9
            if (fir) color.setRGB(0.023 + tint * 0.017, 0.069 + tint * 0.048, 0.033 + tint * 0.027)
            else color.setRGB(0.039 + size * 0.056, 0.105 + tint * 0.09, 0.027 + tint * 0.021)
            plant(fir ? firs : saplings, tx, tz, base, h, w, w * 0.96, a * 3.14)
          }
        }
        if (dist > 3600) continue
        const count = dist < 1000 ? 96 : dist < 2000 ? 36 : dist < 2750 ? 14 : 5
        for (let k = 0; k < count * density; k++) {
          const px = wx + (hash(wx + k, wz) - 0.5) * cell,
            pz = wz + (hash(wx, wz + k + 8) - 0.5) * cell
          const kind = sample(px, pz)
          if (kind === 0 || kind >= 4) continue
          const tint = hash(wx - k - 7, wz + 137)
          // Small groups of trees along meadow edges, leaving open grassland.
          if (kind === 1 && (tint < 0.78 || noise(px / 95, pz / 95) < 0.72)) continue
          const base = elevation(heights, px, pz)
          if (base <= 0 || base > 1760) continue
          const size = hash(wx + k + 485, wz + 381)
          const evergreen = kind === 3 ? tint > 0.08 : kind === 2 && tint < 0.17
          const width = evergreen ? 6 + size * 5 : 8 + size * 7
          const h = evergreen ? 16 + size * 15 : 10 + size * 12
          shadow(px, pz, width * 1.12, h * 0.83)
          if (evergreen) color.setRGB(0.026 + tint * 0.024, 0.088 + tint * 0.068, 0.044 + tint * 0.027)
          else color.setRGB(0.057 + size * 0.061, 0.144 + tint * 0.086, 0.037 + tint * 0.034)
          plant(evergreen ? pine : broadleaf, px, pz, base, h, width, width * 0.92, tint * 6.28)
        }
      }
    if (!simple)
      hedges?.(cx, cz, (px, pz) => {
        if (near.some((k) => Math.hypot(sites[k].x - px, sites[k].z - pz) < 2440)) return
        const base = elevation(heights, px, pz)
        if (base <= 0 || base > 950) return
        const n = hash(px, pz),
          tone = hash(pz, px + 421)
        const tall = n > 0.86
        const h = tall ? 8 + tone * 8 : 2.1 + n * 3.8,
          w = tall ? 5 + tone * 3 : 3 + n * 3
        color.setRGB(0.046 + tone * 0.061, 0.099 + n * 0.076, 0.024 + tone * 0.017)
        plant(broadleaf, px, pz, base, h, w, w * 0.91, tone * 6.28)
        shadow(px, pz, w * 1.26, h * 0.86)
      })
    shadows.needsUpdate = true
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize)
        attribute.needsUpdate = true
      }
      mesh.computeBoundingSphere()
    }
  }
  return { shadows, centre, update }
}
