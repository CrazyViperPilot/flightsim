import * as T from 'three'

// Distances west in metres. The sun and moon share the same NW bearing.
// Measure in world space even where the 125 m grid joins the 500 m grid.
const near = [125, 250, 375, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6500, 8000]
const far = [500, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 12000]

// Map a fixed displacement to cell indices and fractions along one axis.
// The square terrain grid uses the same spacing on X and Z.
function shifted(axis: Float32Array, distance: number) {
  const cell = new Int32Array(axis.length)
  const fraction = new Float32Array(axis.length)
  let j = 0
  for (let i = 0; i < axis.length; i++) {
    const at = axis[i] - distance
    if (at < axis[0]) {
      cell[i] = -1
      continue
    }
    while (axis[j + 1] < at) j++
    cell[i] = j
    fraction[i] = (at - axis[j]) / (axis[j + 1] - axis[j])
  }
  return { cell, fraction }
}
export function terrainLight(geometry: T.PlaneGeometry) {
  const steps = terrainLightSteps(geometry)
  while (!steps.next().done);
}
// Pauses between distances, so a flight can spread the work over frames.
export function* terrainLightSteps(geometry: T.PlaneGeometry): Generator<void> {
  const size = geometry.parameters.widthSegments + 1
  const p = geometry.getAttribute('position')
  let light = geometry.getAttribute('terrainLight')
  if (!light) {
    light = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
    geometry.setAttribute('terrainLight', light)
  }
  const axis = Float32Array.from({ length: size }, (_, i) => p.getX(i))
  const centre = Math.floor(size / 2)
  const steps = axis[centre] - axis[centre - 1] < 500 ? near : far
  // Beyond the 16.7 km shadow fade plus the 2 km origin shift per axis,
  // keep only the local shelter term used by the snow distribution.
  let start = 0,
    end = size
  while (axis[start] < -19500) start++
  while (axis[end - 1] > 19500) end--
  const slopes = new Float32Array(p.count)
  const heights = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) heights[i] = p.getY(i)
  yield
  for (const distance of steps) {
    const west = shifted(axis, distance)
    const north = shifted(axis, (distance * 5) / 6)
    const span = Math.hypot(distance, (distance * 5) / 6)
    for (let z = start; z < end; z++) {
      const row = north.cell[z]
      if (row < 0) continue
      const b = north.fraction[z]
      for (let x = start; x < end; x++) {
        if (west.cell[x] < 0) continue
        const a = west.fraction[x]
        const i = z * size + x,
          j = row * size + west.cell[x]
        // Same SW-NE diagonal as the rendered faces and ground contact.
        // Most samples are exactly on a column. Only the transition to
        // the wider cells requires interpolation in both dimensions.
        const altitude =
          a === 1
            ? heights[j + 1] * (1 - b) + heights[j + size + 1] * b
            : a + b <= 1
              ? (1 - a - b) * heights[j] + a * heights[j + 1] + b * heights[j + size]
              : (a + b - 1) * heights[j + size + 1] +
                (1 - b) * heights[j + 1] +
                (1 - a) * heights[j + size]
        slopes[i] = Math.max(slopes[i], (altitude - heights[i]) / span)
      }
    }
    yield
  }
  for (let i = 0; i < p.count; i++) {
    const x = i % size,
      z = Math.floor(i / size)
    const height = p.getY(i)
    // Difference of opposing slopes, so even an unevenly sampled plane
    // receives no false occlusion at the change in resolution.
    const r = Math.min(x, z, size - 1 - x, size - 1 - z, 4)
    let shelter = 0
    if (r > 0) {
      const east = (p.getY(i + r) - height) / (axis[x + r] - axis[x])
      const west = (p.getY(i - r) - height) / (axis[x] - axis[x - r])
      const north = (p.getY(i - r * size) - height) / (axis[z] - axis[z - r])
      const south = (p.getY(i + r * size) - height) / (axis[z + r] - axis[z])
      shelter = T.MathUtils.clamp((east + west + north + south) * 1.05, -0.55, 1)
    }
    light.setXY(i, slopes[i], shelter)
    if (x === size - 1 && z % 48 === 47) yield
  }
  light.needsUpdate = true
}

// Copy the regular centre of the rendered height grid, +Z south. Two bytes
// encode metres (high, low) so bilinear filtering works on WebGL2 without
// a floating-point texture extension. The river shader only reads this tile.
export function reflectionHeights(radius: number) {
  const size = 2 * radius + 1
  const pixels = new Uint8Array(size * size * 2)
  const map = new T.DataTexture(pixels, size, size, T.RGFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  function update(geometry: T.PlaneGeometry) {
    const stride = geometry.parameters.widthSegments + 1
    const skip = (stride - size) / 2
    const position = geometry.getAttribute('position')
    for (let j = 0; j < size; j++) {
      const row = (skip + j) * stride + skip
      for (let i = 0; i < size; i++) {
        const h = Math.round(position.getY(row + i))
        const k = 2 * (j * size + i)
        pixels[k] = h >> 8
        pixels[k + 1] = h & 255
      }
    }
    map.needsUpdate = true
  }
  return { map, update }
}
