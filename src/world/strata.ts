import * as T from 'three'
import { hash } from './height'

// Seamless ridged relief. Red is rock height, green/blue are signed slopes
// packed about 0.5. Generated once, filtered with mipmaps at long range.
let shared: T.DataTexture | undefined
export function strata() {
  if (shared) return shared
  const n = 512,
    relief = new Float32Array(n * n)
  const smooth = (x: number) => x * x * (3 - 2 * x)
  function sample(x: number, y: number, period: number) {
    const u = x * period,
      v = y * period,
      i = Math.floor(u),
      j = Math.floor(v)
    const a = smooth(u - i),
      b = smooth(v - j),
      mask = period - 1
    return (
      (hash(i & mask, j & mask) * (1 - a) + hash((i + 1) & mask, j & mask) * a) * (1 - b) +
      (hash(i & mask, (j + 1) & mask) * (1 - a) + hash((i + 1) & mask, (j + 1) & mask) * a) * b
    )
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n
      const x = u + sample(u, v, 4) * 0.16 + sample(v, u, 16) * 0.035
      const y = v + sample(v, u, 8) * 0.104 + sample(u, v, 32) * 0.017
      let h = 0,
        weight = 0.43
      for (let k = 8; k <= 256; k *= 2) {
        const ridge = 1 - Math.abs(sample(x, y, k) * 2 - 1)
        h += ridge * ridge * weight
        weight *= 0.58
      }
      relief[j * n + i] = h
    }
  const bytes = new Uint8ClampedArray(n * n * 4)
  const at = (x: number, y: number) => relief[(y & (n - 1)) * n + (x & (n - 1))]
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const j = (y * n + x) * 4
      bytes[j] = at(x, y) * 255
      bytes[j + 1] = 128 + 480 * (at(x + 1, y) - at(x - 1, y))
      bytes[j + 2] = 128 + 480 * (at(x, y + 1) - at(x, y - 1))
      bytes[j + 3] = 255
    }
  const map = new T.DataTexture(new Uint8Array(bytes.buffer), n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  shared = map
  return map
}
