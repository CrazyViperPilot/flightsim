import * as T from 'three'
import { hash } from './height'
import { skyColors } from './lighting'

// A periodic wave field in east/north map space. Integer frequencies fit
// exactly around the tile. RG store the height gradient, B the elevation,
// A independent spray noise. The shader sets the wavelength in metres.
export function waveTexture() {
  const size = 256
  const pixels = new Uint8ClampedArray(size * size * 4)
  const field = new Float32Array(size * size * 3)
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin((i * 2 * Math.PI) / size))
  for (let i = 0; i < 56; i++) {
    // Spread the short waves across a wider range of headings.
    const band = i / 56
    const radius = 4 + band * band * 38
    const angle = (hash(i, 17) - 0.5) * (1.3 + band * 1.7)
    const x = Math.round(radius * Math.cos(angle))
    const y = Math.round(radius * Math.sin(angle))
    const phase = Math.floor(hash(i, 35) * size)
    const amplitude = 9 / Math.hypot(x, y)
    for (let row = 0, j = 0; row < size; row++) {
      let k = row * y + phase
      for (let col = 0; col < size; col++, k += x) {
        const slope = sine[(k + size / 4) & 255] * amplitude
        field[j++] += x * slope
        field[j++] += y * slope
        field[j++] += 8 * sine[k & 255] * amplitude
      }
    }
  }
  for (let i = 0; i < size * size; i++) {
    for (let c = 0; c < 3; c++) pixels[i * 4 + c] = 127.5 + field[i * 3 + c]
    pixels[i * 4 + 3] = 255 * hash(i, 82)
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// One texture and one clock for the country, city overlays and ship wakes.
export function waterUniforms(rasterMap: T.Texture) {
  const sky = skyColors('day')
  return {
    waveMap: { value: waveTexture() },
    rasterMap: { value: rasterMap },
    waterHorizon: { value: sky.lower },
    waterZenith: { value: sky.upper },
    flowTime: { value: 0 },
    nightLevel: { value: 0 },
    wetness: { value: 0 },
    overcast: { value: 0 },
    detailedWater: { value: 1 },
  }
}
export type WaterUniforms = ReturnType<typeof waterUniforms>
export const waterDeclarations = `
uniform sampler2D waveMap, skylineMap;
uniform float skylineStrength;
varying vec4 skylineUV;
uniform vec3 waterHorizon, waterZenith;
uniform float flowTime, nightLevel, wetness, overcast, detailedWater;
`
