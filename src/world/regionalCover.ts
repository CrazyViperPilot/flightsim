import { areas, densityAt, urbanLots, clearLot, inApproach, type Building, type Area } from './urbanPlan'
import type { Air } from './aerial'
import { strawBales } from './bales'
import { closeBranches } from './branches'
import { gardens, streetLamp } from './gardens'
import { lightDirection } from './lighting'
import * as T from 'three'
import type { PlantHedge, BaleSite } from './fieldPlots'
import { canopyRange, foliage, understory } from './foliage'
import { halfWidth, halfDepth, elevation } from './germany'
import { house, villageMaterial, warehouse, storage, streetLights } from './settlements'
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

// Main-thread time in ms that one update may spend on preparing the next
// kilometre tile. The game sets a finite value. With the default, updates are
// complete when they return, which keeps tests and exports deterministic.
export const coverBudget = { ms: Infinity }
// Start preparing a neighbouring tile this far (m) from the current centre.
const lead = 350

// Thin both stands on exposed slopes. Sample the same height field used for
// contact, in world metres, so the tree line survives shifts of the tile origin.
export function treeScale(heights: Uint16Array, x: number, z: number, base: number) {
  if (base <= 0 || base >= 1760) return 0
  if (base < 480) return 1
  const dx = elevation(heights, x + 32, z) - base
  const dz = elevation(heights, x, z + 32) - base
  const grade = Math.sqrt(dx * dx + dz * dz) / 32
  const edge = Math.max(
    T.MathUtils.smoothstep(base, 1360, 1760),
    T.MathUtils.smoothstep(grade, 0.53, 1.08),
  )
  if (edge <= 0) return 1
  if (hash(x + 751, z - 72) < edge) return 0
  return 1 - 0.55 * edge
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
  bales?: (x: number, z: number, plant: BaleSite) => void,
  air?: Air,
  residential = sample,
) {
  if (data.length !== coverBytes) throw Error('Deutschland · Bodenbedeckung unvollständig')
  const root = new T.Group()
  parent.add(root)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const leafCrown = foliage(false, 1.12, 0, air),
    firCrown = foliage(true, 1.24, 0, air)
  const broadleaf = new T.InstancedMesh(leafCrown.geometry, leafCrown.material, 16000)
  const pine = new T.InstancedMesh(firCrown.geometry, firCrown.material, 16000)
  const centre = new T.Vector2()
  const urbanAreas = Array.from({ length: 4 }, () => new T.Vector3())
  const facade = villageMaterial(level, centre, time, air)
  const buildings = new T.InstancedMesh(house(), facade, 36 * 36 * 20)
  const churches = new T.InstancedMesh(house(true), facade, 160)
  const halls = new T.InstancedMesh(warehouse(), material, 36 * 36 * 4)
  const tanks = new T.InstancedMesh(storage(), material, 36 * 36 * 4)
  const saplings = understory(leafCrown.material, false)
  const firs = understory(firCrown.material, true)
  const lamps = streetLights(level)
  const main = [broadleaf, pine, buildings, churches, halls, tanks, lamps]
  const meshes = [...main, saplings, firs]
  // Build the next tile off screen and swap the arrays when it is complete.
  // The same instances are written whether or not the work spans frames.
  const blank = new T.BufferGeometry()
  const drafts = meshes.map((mesh) => new T.InstancedMesh(blank, undefined, mesh.instanceMatrix.count))
  const draftCentre = new T.Vector2()
  const oakBranches = closeBranches(false, [broadleaf, saplings], time)
  const firBranches = closeBranches(true, [pine, firs], time)
  const projection = new T.Vector2()
  const harvest = strawBales(heights, projection)
  root.add(...main, harvest.mesh, oakBranches.mesh, firBranches.mesh, saplings, firs)
  const pose = new T.Object3D(),
    color = new T.Color()
  const roofs = [0xa04930, 0xb4643d, 0x79432e, 0x595557, 0x84331e, 0x484c52]
  // Local canopy shadows share a single 8 km texture, north at low V.
  // Darken the actual slope instead of projecting a separate plane per tree.
  const dim = 1024,
    step = 8000 / dim
  let shade = new Uint8Array(dim * dim),
    spare = new Uint8Array(dim * dim)
  const shadows = new T.DataTexture(spare, dim, dim, T.RedFormat)
  shadows.magFilter = T.LinearFilter
  shadows.minFilter = T.LinearMipmapLinearFilter
  shadows.generateMipmaps = true
  // A soft capsule from the root to the projected crown replaces the two
  // fixed circles. Keep contact shadows at night and bound the evening reach.
  let previousLight = -1
  const yards = gardens(projection)
  function shadow(x: number, z: number, r: number, height = 0) {
    const u = (x - draftCentre.x) / step + dim / 2 - 0.5
    const v = (z - draftCentre.y) / step + dim / 2 - 0.5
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
    builtRate = -1,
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
    pose.position.set(x - draftCentre.x, base + h * 0.5 - 2, z - draftCentre.y)
    pose.rotation.y = angle
    pose.scale.set(w, h + 4, d)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count, pose.matrix)
    mesh.setColorAt(mesh.count++, color)
  }
  // Probe opposite sides of the trunk, never moving it into a clearing.
  // Vary the reach in world metres so the outer crowns step down in groups
  // without drawing another straight line parallel to the mapped boundary.
  function wooded(x: number, z: number) {
    const kind = sample(x, z)
    return kind === 2 || kind === 3
  }
  function standScale(x: number, z: number, base: number, kind: number) {
    const scale = treeScale(heights, x, z, base)
    if (!scale || kind === 1) return scale
    const dx = 80 * hash(x + 97, z) - 40
    const dz = 80 * hash(x, z - 53) - 40
    if (wooded(x + dx, z + dz) && wooded(x - dx, z - dz)) return scale
    return Math.min(scale, 0.34 + 0.52 * noise(x / 47, z / 47))
  }
  function* build(cx: number, cz: number, simple: boolean, rate: number, band: number) {
    const [broadleaf, pine, buildings, churches, halls, tanks, lamps, saplings, firs] = drafts
    const near = areas.filter((a) => a.landmark && Math.hypot(a.x - cx, a.z - cz) < 8000)
    const towns = areas.filter((a) => Math.hypot(a.x - cx, a.z - cz) < a.radius + 4500)
    draftCentre.set(cx, cz)
    yards.begin(!simple && band < 3500)
    shade.fill(0)
    extraShadows?.(shadow)
    for (const mesh of drafts) mesh.count = 0
    yield
    function place(lot: Building, town: Area, far: boolean) {
      if (buildings.count >= buildings.instanceMatrix.count || !clearLot(lot, residential)) return
      const { x, z, height: h, width: w, depth: d } = lot
      const base = elevation(heights, x, z)
      if (
        base <= 0 ||
        Math.abs(elevation(heights, x + w / 2, z) - base) > 5 ||
        Math.abs(elevation(heights, x - w / 2, z) - base) > 5
      )
        return
      pose.position.set(x - cx, base, z - cz)
      pose.rotation.y = -lot.angle
      pose.scale.set(w / 18, h / 7, d / 12)
      pose.updateMatrix()
      buildings.setMatrixAt(buildings.count, pose.matrix)
      color.setHex(lot.roof)
      color.r *= -1
      if (hash(x, z) < town.brick) color.g *= -1
      buildings.setColorAt(buildings.count++, color)
      if (!far)
        for (const offset of [-0.32, 0, 0.32])
          shadow(x + w * offset * Math.cos(lot.angle), z + w * offset * Math.sin(lot.angle), d * 0.84, h)
    }
    function parkTrees(x: number, z: number) {
      if ((x - cx) ** 2 + (z - cz) ** 2 > 2100 ** 2 || inApproach(x, z, 60)) return
      for (let i = 0; i < (simple ? 3 : 7); i++) {
        const px = x + (hash(x + i, z) - 0.5) * 78,
          pz = z + (hash(z + i, x) - 0.5) * 78
        if (sample(px, pz) !== 4) continue
        const base = elevation(heights, px, pz)
        const tint = hash(px, pz),
          h = 10 + 8 * tint
        color.setRGB(0.05 + 0.03 * tint, 0.114 + 0.098 * tint, 0.037)
        plant(broadleaf, px, pz, base, h, 9, 9, tint * 5)
        shadow(px, pz, 11, h)
        yards.tree(px - cx, pz - cz, 7, h)
      }
    }
    // Keep the first trees of each seeded sequence as distance increases.
    // The full-resolution ground texture continues beyond the 3D crowns.
    for (let j = -18; j < 18; j++)
      for (let i = -18; i < 18; i++) {
        const wx = cx + (i + 0.5) * cell,
          wz = cz + (j + 0.5) * cell
        const dist = Math.hypot(wx - cx, wz - cz)
        if (dist > 4500) continue
        const kind = landClass(data, wx, wz)
        // Cells straddling the belt have room for a partial frontage.
        // Only urban lots test individual footprints against the ring.
        const core = near.find((a) => Math.hypot(a.x - wx, a.z - wz) < 2440)
        if (core) {
          if (kind === 2 && Math.hypot(core.x - wx, core.z - wz) >= 2150) {
            for (const lot of urbanLots(wx, wz, densityAt(core, wx, wz), core, simple))
              place(lot, core, false)
            yield
          }
          continue
        }
        yield
        if (kind === 2) {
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
          let density = 0,
            town
          for (const a of towns) {
            const value = densityAt(a, wx, wz)
            if (value > density) {
              town = a
              density = value
            }
          }
          const developed = town && density > 0.18 + 0.22 * hash(wx + 83, wz)
          // The lamp offset can cross a land-class boundary. Check the
          // final coordinates as well as the residential cell.
          if (!simple && dist < 1900 && band < 3500) {
            for (let n = 0; n < 10; n++) {
              const row = Math.floor(wz / 250) * 2 + Math.floor(n / 5)
              const lamp = streetLamp(
                Math.floor(wx / 250) * 5 + (n % 5),
                row,
                developed && row % 6 === 0 ? 10.3 : 4.65,
              )
              if (developed) {
                const v = lamp.z - 31 * Math.sin(lamp.x * 0.0054),
                  u = lamp.x - 29 * Math.sin(v * 0.0061)
                if (Math.abs(u - 125 * Math.round(u / 125)) < 11 || inApproach(lamp.x, lamp.z)) continue
              }
              if (sample(lamp.x, lamp.z) !== 4 || lamps.count >= lamps.instanceMatrix.count) continue
              const height = elevation(heights, lamp.x, lamp.z)
              if (Math.abs(height - band) > 1400) continue
              pose.position.set(lamp.x - cx, height, lamp.z - cz)
              pose.scale.setScalar(1)
              pose.rotation.y = lamp.side < 0 ? Math.PI : 0
              pose.updateMatrix()
              lamps.setMatrixAt(lamps.count, pose.matrix)
              lamps.setColorAt(lamps.count++, color.setHex(0xffffff))
            }
          }
          if (developed && town) {
            for (const lot of urbanLots(wx, wz, density, town, simple, parkTrees)) {
              place(lot, town, false)
            }
          } else {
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
              if (sample(px, pz) !== 4 || sample(px + 12, pz) !== 4 || sample(px - 12, pz) !== 4)
                continue
              const base = elevation(heights, px, pz)
              if (base <= 0) continue
              if (!steeple && hash(wx + 57, wz + k) < 0.16) {
                if (dist < 2200) {
                  color.setRGB(0.048 + 0.049 * b, 0.13 + 0.067 * a, 0.036 + 0.01 * b)
                  for (const offset of [-9, 0, 9]) {
                    const tx = px + offset,
                      tz = pz + (offset === 0 ? 8 : -6)
                    if (sample(tx, tz) !== 4) continue
                    plant(broadleaf, tx, tz, elevation(heights, tx, tz), 12 + 6 * a, 9, 9, b * 5)
                    shadow(tx, tz, 10, 12 + 6 * a)
                    yards.tree(tx - cx, tz - cz, 8, 12 + 6 * a)
                  }
                }
                continue
              }
              const mesh = steeple ? churches : buildings
              if (mesh.count >= mesh.instanceMatrix.count) continue
              pose.position.set(px - cx, base, pz - cz)
              // Alternate north- and south-facing rows. Local +Z points
              // out of the doorway, towards the closest curved street.
              const south = Math.floor(k / 5) % 2 === 1
              pose.rotation.y = angle - 0.167 * Math.cos(px * 0.0054) + (south ? 0 : Math.PI)
              if (steeple) pose.scale.setScalar(1)
              else pose.scale.set(0.84 + 0.68 * b, 0.73 + 0.56 * a, 0.85 + 0.4 * b)
              pose.updateMatrix()
              mesh.setMatrixAt(mesh.count, pose.matrix)
              color.setHex(roofs[Math.floor(a * roofs.length)])
              mesh.setColorAt(mesh.count++, color)
              const lane = Math.round(gz / 125) * 125
              const entry = gx + 29 * Math.sin(lane * 0.0061)
              yards.house(pose, steeple, entry - cx, lane + 31 * Math.sin(entry * 0.0054) - cz)
              shadow(px, pz, steeple ? 20 : 13, steeple ? 12 : 8)
              if (steeple) shadow(px, pz, 7, 39)
              // Keep the gate open beside the driveway. Resolve offsets
              // in the street grid before applying both bends and land masks.
              if (!simple && !steeple && dist < 2150 && Math.abs(base - band) < 1600 && b > 0.21) {
                const strip = lane + (south ? -1 : 1) * (7.8 + 1.6 * a)
                const tone = hash(wx - k, wz + 859)
                for (let n = -4; n <= 4; n++) {
                  if (Math.abs(n) < 2 || (n < 0 && tone < 0.32)) continue
                  const bx = gx + n * 3.74
                  if (Math.abs(bx - Math.round(bx / 250) * 250) < 8) continue
                  const tx = bx + 29 * Math.sin(strip * 0.0061)
                  const tz = strip + 31 * Math.sin(tx * 0.0054)
                  if (sample(tx, tz) !== 4) continue
                  const h = 1.5 + tone + hash(wx + k, wz + n) * 0.5
                  color.setRGB(0.037 + 0.041 * a, 0.103 + 0.055 * tone, 0.018 + 0.022 * b)
                  yards.tree(tx - cx, tz - cz, 2, h)
                  plant(
                    saplings,
                    tx,
                    tz,
                    elevation(heights, tx, tz),
                    h,
                    3.15,
                    1.78,
                    -0.167 * Math.cos(tx * 0.0054),
                  )
                }
              }
              if (dist < 2200 && a > 0.23) {
                const treeSide = hash(wx - k, wz + 48) > 0.5 ? 1 : -1
                const tx = gx + treeSide * (14 + 3 * b) + 29 * Math.sin(gz * 0.0061)
                const tz = gz + (south ? -1 : 1) * (11 + 7 * a) + 31 * Math.sin(tx * 0.0054)
                if (sample(tx, tz) !== 4 || broadleaf.count >= broadleaf.instanceMatrix.count) continue
                color.setRGB(0.07, 0.125 + b * 0.095, 0.033)
                plant(broadleaf, tx, tz, elevation(heights, tx, tz), 8 + 7 * a, 5 + b, 5 + b, b * 5)
                yards.tree(tx - cx, tz - cz, 5 + b, 8 + 7 * a)
                shadow(tx, tz, 8, 8 + 7 * a)
              }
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
            const dy = Math.max(0, Math.abs(band - base) - 265)
            if (d2 + dy * dy > canopyRange ** 2) continue
            const scale = standScale(tx, tz, base, kind)
            if (!scale) continue
            const tint = hash(wx + k + 71, wz - 9),
              size = hash(wx - 801, wz + k)
            const fir = kind === 3 ? tint > 0.07 : tint < 0.12
            const w = scale * (fir ? 7 + size * 5 : 8 + size * 6)
            const h = scale * (fir ? 12 + size * 11 : 9 + size * 9)
            if (fir) color.setRGB(0.023 + tint * 0.017, 0.069 + tint * 0.048, 0.033 + tint * 0.027)
            else color.setRGB(0.039 + size * 0.056, 0.105 + tint * 0.09, 0.027 + tint * 0.021)
            if (d2 + dy * dy < 950 ** 2) yards.tree(tx - cx, tz - cz, w * 0.66, h * 0.72)
            plant(fir ? firs : saplings, tx, tz, base, h, w, w * 0.96, a * 3.14)
          }
        }
        if (dist > 3600) continue
        const count = dist < 1000 ? 96 : dist < 2000 ? 36 : dist < 2750 ? 14 : 5
        for (let k = 0; k < count * rate; k++) {
          const px = wx + (hash(wx + k, wz) - 0.5) * cell,
            pz = wz + (hash(wx, wz + k + 8) - 0.5) * cell
          const kind = sample(px, pz)
          if (kind === 0 || kind >= 4) continue
          const tint = hash(wx - k - 7, wz + 137)
          // Small groups of trees along meadow edges, leaving open grassland.
          if (kind === 1 && (tint < 0.78 || noise(px / 95, pz / 95) < 0.72)) continue
          const base = elevation(heights, px, pz)
          const scale = standScale(px, pz, base, kind)
          if (!scale) continue
          const size = hash(wx + k + 485, wz + 381)
          const evergreen = kind === 3 ? tint > 0.08 : kind === 2 && tint < 0.17
          const width = scale * (evergreen ? 6 + size * 5 : 8 + size * 7)
          const h = scale * (evergreen ? 16 + size * 15 : 10 + size * 12)
          shadow(px, pz, width * 1.12, h * 0.83)
          if (evergreen) color.setRGB(0.026 + tint * 0.024, 0.088 + tint * 0.068, 0.044 + tint * 0.027)
          else color.setRGB(0.057 + size * 0.061, 0.144 + tint * 0.086, 0.037 + tint * 0.034)
          plant(evergreen ? pine : broadleaf, px, pz, base, h, width, width * 0.92, tint * 6.28)
        }
      }
    yield
    // Outside the 4.5 km placement tile, carry just the tall office
    // buildings. The near and far selection use the very same lots.
    const localCount = buildings.count
    for (const town of areas) {
      if (town.landmark || Math.hypot(town.x - cx, town.z - cz) > 14200) continue
      const x0 = Math.floor(town.x / cell) * cell + 125,
        z0 = Math.floor(town.z / cell) * cell + 125
      for (let j = -11; j <= 11; j++) {
        yield
        for (let i = -11; i <= 11; i++) {
          if (buildings.count >= localCount + 128) break
          const wx = x0 + cell * i,
            wz = z0 + cell * j
          const distance = Math.hypot(wx - cx, wz - cz)
          if (distance <= 4500 || distance > 11500 || landClass(data, wx, wz) !== 2) continue
          const density = densityAt(town, wx, wz)
          if (density <= 0.54) continue
          for (const lot of urbanLots(wx, wz, density, town, true)) {
            if (buildings.count >= localCount + 128) break
            if (lot.height >= 38) place(lot, town, true)
          }
        }
      }
    }
    if (!simple)
      hedges?.(cx, cz, (px, pz) => {
        if (near.some((a) => Math.hypot(a.x - px, a.z - pz) < 2440)) return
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
        yards.tree(px - cx, pz - cz, w * 0.86, h)
      })
  }
  type Job = { x: number; z: number; band: number; steps: Generator<void>; done: boolean }
  let job: Job | undefined
  function advance(task: Job, ms: number) {
    const end = ms === Infinity ? Infinity : performance.now() + ms
    while (!task.done) {
      task.done = !!task.steps.next().done
      if (end !== Infinity && performance.now() >= end) break
    }
    return task.done
  }
  // Everything addressed relative to the tile centre changes in one frame.
  function commit(task: Job, simple: boolean) {
    cx = task.x
    cz = task.z
    heightBand = task.band
    job = undefined
    centre.set(cx, cz)
    const close = areas.filter((a) => Math.hypot(a.x - cx, a.z - cz) < a.radius + 11200)
    urbanAreas.forEach((v, i) => {
      const a = close[i]
      if (a) v.set(a.x, a.z, 1 / a.radius)
      else v.set(0, 0, 1)
    })
    yards.commit()
    harvest.update(cx, cz, !simple && heightBand <= 1500 ? bales : undefined)
    shadows.image.data = shade
    ;[shade, spare] = [spare, shade]
    shadows.needsUpdate = true
    meshes.forEach((mesh, i) => {
      const draft = drafts[i]
      mesh.count = draft.count
      mesh.visible = mesh.count > 0
      if (!mesh.visible) return
      mesh.instanceColor ??= new T.InstancedBufferAttribute(
        new Float32Array(mesh.instanceMatrix.count * 3),
        3,
      )
      for (const [attribute, next] of [
        [mesh.instanceMatrix, draft.instanceMatrix],
        [mesh.instanceColor, draft.instanceColor!],
      ]) {
        ;[attribute.array, next.array] = [next.array, attribute.array]
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize)
        attribute.needsUpdate = true
      }
      mesh.computeBoundingSphere()
    })
  }
  function update(x: number, z: number, simple: boolean, altitude = 0) {
    const east = Math.round(x / 1000) * 1000,
      south = Math.round(z / 1000) * 1000
    const rate = simple ? 0.35 : 1
    const band = simple ? 0 : Math.min(3500, Math.round(altitude / 500) * 500)
    const relight = previousLight !== level.value
    if (relight) {
      const sun = lightDirection(level.value === 0.48 ? 'sunset' : 'day')
      projection.set(-sun.x, -sun.z).multiplyScalar(level.value === 1 ? 0 : 1 / Math.max(0.194, sun.y))
      previousLight = level.value
    }
    // Starts, settings and long jumps need the new tile before the next frame.
    const immediate =
      coverBudget.ms === Infinity ||
      relight ||
      rate !== density ||
      Math.abs(band - heightBand) > 500 ||
      Math.max(Math.abs(x - cx), Math.abs(z - cz)) > 800
    density = rate
    const current = east === cx && south === cz && band === heightBand && !relight
    let tx = east,
      tz = south
    if (current && !immediate) {
      const dx = x - cx,
        dz = z - cz
      if (Math.abs(dx) >= Math.abs(dz)) tx += Math.abs(dx) > lead ? Math.sign(dx) * 1000 : 0
      else tz += Math.abs(dz) > lead ? Math.sign(dz) * 1000 : 0
    }
    let rebuilt = false
    if (immediate ? !current || relight || rate !== builtRate : tx !== cx || tz !== cz || !current) {
      if (relight || rate !== builtRate || job?.x !== tx || job.z !== tz || job.band !== band)
        job = { x: tx, z: tz, band, steps: build(tx, tz, simple, rate, band), done: false }
      builtRate = rate
      const ready = advance(job, immediate ? Infinity : coverBudget.ms)
      if (ready && tx === east && tz === south) {
        commit(job, simple)
        rebuilt = true
      }
    }
    root.position.set(cx - x - parent.position.x, 0, cz - z - parent.position.z)
    oakBranches.update(x - cx, z - cz, altitude, simple, rebuilt)
    firBranches.update(x - cx, z - cz, altitude, simple, rebuilt)
  }
  return { shadows, centre, urbanAreas, update, gardens: yards }
}
