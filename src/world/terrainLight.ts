import * as T from 'three'

// The sun and moon share the same NW bearing in lighting.ts. Sample the
// existing mesh along that bearing on tile updates, never per frame. Store
// horizon slope and local shelter, independent of the selected time of day.
const samples = [1, 2, 4, 8, 16, 24]
export function terrainLight(geometry: T.PlaneGeometry) {
  const size = geometry.parameters.widthSegments + 1
  const p = geometry.getAttribute('position')
  let light = geometry.getAttribute('terrainLight')
  if (!light) {
    light = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
    geometry.setAttribute('terrainLight', light)
  }
  for (let i = 0; i < p.count; i++) {
    const x = i % size,
      z = Math.floor(i / size)
    const height = p.getY(i)
    let horizon = 0
    for (const k of samples) {
      if (k > x || k > z) break
      const north = (k * 5) / 6
      const j = i - k - Math.floor(north) * size
      const f = north - Math.floor(north)
      const rise = p.getY(j) * (1 - f) + p.getY(j - size) * f - height
      if (rise <= 0) continue
      const dx = p.getX(i) - p.getX(j)
      const dz = p.getZ(i) - (p.getZ(j) * (1 - f) + p.getZ(j - size) * f)
      horizon = Math.max(horizon, rise / Math.sqrt(dx * dx + dz * dz))
    }
    // Concave valleys receive less skylight than exposed ridges. Use
    // actual metre spacing on both the 125 m and the 500 m grids.
    const r = Math.min(x, z, size - 1 - x, size - 1 - z, 4)
    let shelter = 0
    if (r > 0) {
      const width = p.getX(i + r) - p.getX(i - r)
      const length = p.getZ(i + r * size) - p.getZ(i - r * size)
      const east = (p.getY(i + r) + p.getY(i - r) - 2 * height) / width
      const south = (p.getY(i + r * size) + p.getY(i - r * size) - 2 * height) / length
      shelter = T.MathUtils.clamp((east + south) * 2.1, -0.55, 1)
    }
    light.setXY(i, horizon, shelter)
  }
  light.needsUpdate = true
}
