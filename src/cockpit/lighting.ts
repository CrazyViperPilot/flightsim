import * as T from 'three'
import type { Avionics } from './avionics'
import type { Side } from './pages'

// Screen brightness is applied in the sRGB canvas. Convert to linear light
// before using the same dimmer for the light bouncing onto the frame.
export const mfdBrightness = [0.24, 0.43, 0.66, 0.83, 1]

export function panelLighting() {
  const sources = { value: new T.Vector4() }
  const caution = { value: 0 }
  const gauges = { value: 0 }
  function refresh({ switches: sw, dials, night, mfd }: Avionics) {
    const light = (side: Side) => mfdBrightness[mfd.brightness(side)] ** 2.2
    sources.value.set(
      sw.leftMfd ? light('left') : 0,
      sw.rightMfd ? light('right') : 0,
      night && sw.keys && sw.panel ? 1 : 0,
      dials.flood / 4,
    )
    gauges.value = night && sw.gauges ? 1 : 0
  }
  return { sources, gauges, caution, refresh }
}
export type PanelLighting = ReturnType<typeof panelLighting>

// One repeating 128 mm tile in local part coordinates. Red contains thin
// scoring, green small chips, blue the finish grain. Filter together in mips.
export function wearTile() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = 937
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i + 2] = 256 * random()
    pixels[i + 3] = 255
  }
  // Distances are in texels (0.5 mm). Taper each score at both ends.
  // Wrap the footprint as well as the centre to avoid cuts at tile seams.
  const stamp = (x: number, y: number, radius: number, strength: number, channel: 0 | 1) => {
    for (let v = Math.ceil(y - radius); v <= y + radius; v++)
      for (let u = Math.ceil(x - radius); u <= x + radius; u++) {
        const index = ((v & (size - 1)) * size + (u & (size - 1))) * 4 + channel
        const value = strength * (1 - Math.hypot(u - x, v - y) / radius)
        pixels[index] = Math.max(pixels[index], value)
      }
  }
  for (let i = 0; i < 80; i++) {
    const x = size * random(),
      y = size * random()
    const angle = random() * Math.PI
    const dx = Math.cos(angle),
      dy = Math.sin(angle)
    const length = 5 + 24 * random() ** 3
    const width = 0.62 + 0.33 * random()
    const strength = 70 + 135 * random()
    for (let j = 0; j < length; j += 0.5) {
      const taper = Math.min(1, j / 2, (length - j) / 3)
      stamp(x + dx * j, y + dy * j, width, strength * taper, 0)
    }
  }
  // Small satellite nicks cluster around the main flake of missing paint.
  for (let i = 0; i < 170; i++) {
    const x = size * random(),
      y = size * random()
    const radius = 0.95 + 1.15 * random()
    stamp(x, y, radius, 130 + 125 * random(), 1)
    for (let j = 0; j < 3; j++) {
      const dx = (random() - 0.5) * 4 * radius
      const dy = (random() - 0.5) * 4 * radius
      stamp(x + dx, y + dy, radius * 0.62, 90 + 145 * random(), 1)
    }
  }
  const tile = new T.DataTexture(pixels, size, size)
  tile.wrapS = tile.wrapT = T.RepeatWrapping
  tile.magFilter = T.LinearFilter
  tile.minFilter = T.LinearMipmapLinearFilter
  tile.generateMipmaps = true
  tile.needsUpdate = true
  return tile
}
