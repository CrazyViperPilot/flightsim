import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { halfWidth, halfDepth, elevation } from './germany'
import { cityNames, sites } from './citySites'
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
) {
  if (data.length !== coverBytes) throw Error('Deutschland · Bodenbedeckung unvollständig')
  const root = new T.Group()
  parent.add(root)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const broadleaf = new T.InstancedMesh(crowns(false), material, 16000)
  const pine = new T.InstancedMesh(crowns(true), material, 16000)
  const buildings = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 36 * 36 * 6)
  const meshes = [broadleaf, pine, buildings]
  root.add(...meshes)
  const pose = new T.Object3D(),
    color = new T.Color()
  const roofs = [0xa47158, 0xb6aba0, 0x927c6a, 0xafa290, 0x906450]
  // Local canopy shadows share a single 8 km texture, north at low V.
  // Darken the actual slope instead of projecting a separate plane per tree.
  const dim = 1024,
    step = 8000 / dim
  const shade = new Uint8Array(dim * dim)
  const shadows = new T.DataTexture(shade, dim, dim, T.RedFormat)
  shadows.magFilter = T.LinearFilter
  shadows.minFilter = T.LinearMipmapLinearFilter
  shadows.generateMipmaps = true
  const centre = new T.Vector2()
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
          const angle = (Math.floor(hash(wx, wz) * 6) * Math.PI) / 12
          for (let k = 0; k < 6; k++) {
            const a = hash(wx + k, wz),
              b = hash(wx, wz + k + 8)
            const px = wx + ((k % 3) - 1) * 76 + (a - 0.5) * 18,
              pz = wz + (k < 3 ? -45 : 45) + (b - 0.5) * 25
            const base = elevation(heights, px, pz)
            if (base <= 0 || sample(px, pz) !== 4) continue
            color.setHex(roofs[Math.floor(a * roofs.length)])
            plant(buildings, px, pz, base, 7 + 17 * b, 25 + a * 23, 17 + b * 9, angle)
          }
        }
        if (dist > 3600) continue
        const count = dist < 1000 ? 96 : dist < 2000 ? 36 : dist < 2750 ? 14 : 5
        for (let k = 0; k < count * density; k++) {
          const px = wx + (hash(wx + k, wz) - 0.5) * cell,
            pz = wz + (hash(wx, wz + k + 8) - 0.5) * cell
          const kind = sample(px, pz)
          if (kind === 0 || kind === 4) continue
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
