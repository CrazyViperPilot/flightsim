import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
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

// Crown geometry is in unit radius / unit height. Baked shading darkens
// the underside, so overlapping trees read as one canopy from altitude.
function crowns(conifer: boolean) {
  const trunk = new T.CylinderGeometry(0.034, 0.06, 0.47, 4, 1, true)
    .translate(0, -0.32, 0)
    .toNonIndexed()
  const top = conifer
    ? [
        new T.ConeGeometry(1, 0.62, 5, 1, true).translate(0, -0.02, 0).toNonIndexed(),
        new T.ConeGeometry(0.74, 0.59, 5, 1, true).translate(0, 0.205, 0).rotateY(0.6).toNonIndexed(),
      ]
    : [new T.IcosahedronGeometry(1, 0).scale(1, 0.421, 0.92).translate(0, 0.12, 0)]
  const shape = mergeGeometries([trunk, ...top])
  const p = shape.attributes.position
  const shade = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i++) {
    const v = 0.79 + 0.8 * p.getY(i)
    if (i < trunk.attributes.position.count) shade.setXYZ(i, 0.73, 0.23, 0.17)
    else shade.setXYZ(i, v, v, v)
  }
  shape.setAttribute('color', shade)
  return shape
}

export function regionalCover(
  parent: T.Object3D,
  data: Uint8Array,
  heights: Uint16Array,
  sample: (x: number, z: number) => number,
  extraShadows?: (stamp: (x: number, z: number, radius: number) => void) => void,
  level = { value: 0 },
) {
  if (data.length !== coverBytes) throw Error('Deutschland · Bodenbedeckung unvollständig')
  const root = new T.Group()
  parent.add(root)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const broadleaf = new T.InstancedMesh(crowns(false), material, 16000)
  const pine = new T.InstancedMesh(crowns(true), material, 16000)
  const centre = new T.Vector2()
  const facade = villageMaterial(level, centre)
  const buildings = new T.InstancedMesh(house(), facade, 36 * 36 * 20)
  const churches = new T.InstancedMesh(house(true), facade, 160)
  const halls = new T.InstancedMesh(warehouse(), material, 36 * 36 * 4)
  const tanks = new T.InstancedMesh(storage(), material, 36 * 36 * 4)
  const meshes = [broadleaf, pine, buildings, churches, halls, tanks]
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
  function shadow(x: number, z: number, r: number) {
    const u = (x - centre.x) / step + dim / 2 - 0.5,
      v = (z - centre.y) / step + dim / 2 - 0.5
    const radius = r / step
    if (u < radius || v < radius || u + radius >= dim - 1 || v + radius >= dim - 1) return
    for (let j = Math.ceil(v - radius); j <= v + radius; j++)
      for (let i = Math.ceil(u - radius); i <= u + radius; i++) {
        const darkness = 1 - ((u - i) ** 2 + (v - j) ** 2) / (radius * radius)
        if (darkness > 0) shade[j * dim + i] = Math.max(shade[j * dim + i], darkness * 195)
      }
  }
  let density = 1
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
  function update(x: number, z: number, simple: boolean) {
    const east = Math.round(x / 1000) * 1000,
      south = Math.round(z / 1000) * 1000
    root.position.set(east - x - parent.position.x, 0, south - z - parent.position.z)
    const rate = simple ? 0.35 : 1
    if (east === cx && south === cz && rate === density) return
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
            shadow(px + 9, pz + 9, 48)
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
                  shadow(tx + 5, tz + 4, 11)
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
            shadow(px + 4, pz + 4, steeple ? 24 : 16)
            if (steeple) for (let q = 12; q < 44; q += 6) shadow(px + 0.91 * q, pz + 0.76 * q, 8)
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
              shadow(tx + 4, tz + 3, 9)
            }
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
          shadow(px + h * 0.34, pz + h * 0.27, width * 1.35)
          if (evergreen) color.setRGB(0.026 + tint * 0.024, 0.088 + tint * 0.068, 0.044 + tint * 0.027)
          else color.setRGB(0.052 + size * 0.095, 0.13 + tint * 0.118, 0.028 + tint * 0.035)
          plant(evergreen ? pine : broadleaf, px, pz, base, h, width, width * 0.92, tint * 6.28)
        }
      }
    shadows.needsUpdate = true
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }
  return { shadows, centre, update }
}
