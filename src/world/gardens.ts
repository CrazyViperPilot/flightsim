import * as T from 'three'

// One local decal for all village streets. Metres from the same kilometre
// origin as regionalCover, +Z south. R = shade, G = paving. At most 500 m
// separate the aircraft and tile centres on either axis. Fade before 900 m.
export const gardenSpan = 3000
const size = 1500,
  step = gardenSpan / size
export function gardens(projection: T.Vector2) {
  let pixels = new Uint8Array(size * size * 2)
  let spare: Uint8Array<ArrayBuffer> | undefined
  let drafting = false
  const map = new T.DataTexture(pixels, size, size, T.RGFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearFilter
  const active = { value: 0 }
  // Draw the next tile into a second buffer while the current one is visible.
  function begin(enabled: boolean) {
    drafting = enabled
    if (!enabled) return
    if (pixels === map.image.data) {
      const next = spare ?? new Uint8Array(pixels.length)
      spare = pixels
      pixels = next
    }
    pixels.fill(0)
  }
  function commit() {
    active.value = Number(drafting)
    if (!drafting) return
    map.image.data = pixels
    map.needsUpdate = true
  }
  // Clear the visible map in place and keep drawing into it.
  function reset(enabled: boolean) {
    drafting = enabled
    if (enabled) pixels.fill(0)
    commit()
  }

  // A rectangle swept along the projected light ray. Its three pairs of
  // supporting lines describe the silhouette even when the sun is low.
  function stamp(
    x: number,
    z: number,
    angle: number,
    w: number,
    d: number,
    height: number,
    paving = false,
  ) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const dx = 0.5 * height * projection.x,
      dz = 0.5 * height * projection.y
    const u = x + dx,
      v = z + dz
    const extentX = Math.abs(c) * w + Math.abs(s) * d + Math.abs(dx) + step
    const extentZ = Math.abs(c) * d + Math.abs(s) * w + Math.abs(dz) + step
    const left = Math.max(0, Math.floor((u - extentX) / step) + size / 2)
    const right = Math.min(size, Math.ceil((u + extentX) / step) + size / 2)
    const top = Math.max(0, Math.floor((v - extentZ) / step) + size / 2)
    const bottom = Math.min(size, Math.ceil((v + extentZ) / step) + size / 2)
    const sx = c * dx - s * dz,
      sz = s * dx + c * dz
    const length = Math.hypot(sx, sz)
    const nx = length ? -sz / length : 0,
      nz = length ? sx / length : 0
    const span = Math.abs(nx) * w + Math.abs(nz) * d
    for (let j = top; j < bottom; j++) {
      const b = (j + 0.5 - size / 2) * step - v
      for (let i = left; i < right; i++) {
        const a = (i + 0.5 - size / 2) * step - u
        const localX = a * c - b * s,
          localZ = a * s + b * c
        const distance = Math.max(
          Math.abs(localX) - w - Math.abs(sx),
          Math.abs(localZ) - d - Math.abs(sz),
          length ? Math.abs(nx * localX + nz * localZ) - span : -Infinity,
        )
        const k = (j * size + i) * 2 + Number(paving)
        const value = Math.min(1, 0.5 - distance / step) * (paving ? 255 : 224)
        if (value > pixels[k]) pixels[k] = value
      }
    }
  }

  function house(pose: T.Object3D, church: boolean, roadX: number, roadZ: number) {
    const { x, z } = pose.position
    if (!drafting || Math.max(Math.abs(x), Math.abs(z)) > gardenSpan / 2 + 80) return
    const angle = pose.rotation.y,
      scale = pose.scale
    if (church) {
      stamp(x, z, angle, 14, 7.6, 14)
      stamp(x - 11 * Math.cos(angle), z + 11 * Math.sin(angle), angle, 4.6, 4.6, 30)
      return
    }
    stamp(x, z, angle, 9.5 * scale.x, 6.6 * scale.z, 8.7 * scale.y)
    // Door centre in house() is (1, 0, 6.05) before scaling.
    const sx = Math.sin(angle),
      cz = Math.cos(angle)
    const doorX = x + cz * scale.x + sx * 6 * scale.z
    const doorZ = z - sx * scale.x + cz * 6 * scale.z
    const dx = roadX - doorX,
      dz = roadZ - doorZ
    stamp(
      doorX + dx * 0.5,
      doorZ + dz * 0.5,
      Math.atan2(dx, dz),
      1.85,
      Math.hypot(dx, dz) * 0.5 + 1,
      0,
      true,
    )
    stamp(doorX + sx * 2, doorZ + cz * 2, angle, 3.8, 3, 0, true)
  }
  // Fine contact shadows for gardens, hedgerows and nearby woodland.
  function tree(x: number, z: number, radius: number, height: number) {
    if (!drafting || Math.max(Math.abs(x), Math.abs(z)) > gardenSpan / 2 + 80) return
    const dx = projection.x * height * 0.4,
      dz = projection.y * height * 0.4
    const reach = radius + step
    const left = Math.max(0, Math.floor((x + dx - Math.abs(dx) - reach) / step) + size / 2)
    const right = Math.min(size, Math.ceil((x + dx + Math.abs(dx) + reach) / step) + size / 2)
    const top = Math.max(0, Math.floor((z + dz - Math.abs(dz) - reach) / step) + size / 2)
    const bottom = Math.min(size, Math.ceil((z + dz + Math.abs(dz) + reach) / step) + size / 2)
    for (let j = top; j < bottom; j++)
      for (let i = left; i < right; i++) {
        const a = (i + 0.5 - size / 2) * step - x,
          b = (j + 0.5 - size / 2) * step - z
        const t = Math.max(0, Math.min(2, (a * dx + b * dz) / (dx * dx + dz * dz || 1)))
        const d2 = (a - t * dx) ** 2 + (b - t * dz) ** 2
        const k = (j * size + i) * 2
        const shade = 194 * Math.min(1, 1.52 - (1.6 * d2) / (radius + 0.7) ** 2)
        if (shade > pixels[k]) pixels[k] = shade
      }
  }
  return { map, begin, commit, reset, house, tree, active }
}

// One pole per 50 m frontage, alternate pavements. The inverse warp and
// lamp centres in countryside.glsl must match even across negative cells.
export function streetLamp(column: number, row: number, kerb = 4.65) {
  const side = (column + row) & 1 ? -1 : 1
  const gridZ = row * 125 + side * kerb
  const x = column * 50 + 10 + 29 * Math.sin(gridZ * 0.0061)
  const z = gridZ + 31 * Math.sin(x * 0.0054)
  return { x, z, side }
}
