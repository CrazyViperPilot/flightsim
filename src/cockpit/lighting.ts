import * as T from 'three'
import type { Avionics } from './avionics'

// Screen brightness is applied in the sRGB canvas. Convert to linear light
// before using the same dimmer for the light bouncing onto the frame.
export const mfdBrightness = [0.24, 0.43, 0.66, 0.83, 1]

export function panelLighting() {
  const sources = { value: new T.Vector4() }
  const caution = { value: 0 }
  const gauges = { value: 0 }
  function refresh({ switches: sw, dials, night }: Avionics) {
    const mfd = mfdBrightness[dials.mfdLevel] ** 2.2
    sources.value.set(
      sw.leftMfd ? mfd : 0,
      sw.rightMfd ? mfd : 0,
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
  for (let i = 0; i < 680; i++) {
    const chip = i >= 105
    const x = size * random(),
      y = size * random()
    const angle = random() * Math.PI
    const length = chip ? 3 * random() : 4 + 39 * random() ** 3
    const width = chip ? 0.6 + 1.6 * random() : 0.45 + 0.45 * random()
    const strength = 65 + 190 * random()
    for (let j = 0; j < length; j += 0.75) {
      const xx = x + Math.cos(angle) * j,
        yy = y + Math.sin(angle) * j
      for (let v = Math.floor(yy - width); v <= yy + width; v++)
        for (let u = Math.floor(xx - width); u <= xx + width; u++) {
          const index = ((v & 255) * size + (u & 255)) * 4 + Number(chip)
          const value = strength * (1 - Math.hypot(u - xx, v - yy) / width)
          pixels[index] = Math.max(pixels[index], value)
        }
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
