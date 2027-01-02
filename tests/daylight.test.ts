import { describe, expect, it } from 'vitest'
import * as T from 'three'
import sharp from 'sharp'
import type { Day } from '../src/missions'
import { lens } from '../src/render/finish'
import { shadeGround } from '../src/world/clouds'
import { channelWidth } from '../src/world/lightning'
import { lightDirection, outdoorLighting, skyColors } from '../src/world/lighting'
import cloudShader from '../src/world/cloudVolume.glsl?raw'
import skyShader from '../src/world/sky.glsl?raw'

const sun = new T.DirectionalLight(),
  ambient = new T.HemisphereLight()
const channels = ['r', 'g', 'b'] as const

/** Assigned expression of a shader variable, for each colour channel on its own. */
function expression(source: string, name: string, parameters: string[]) {
  const found = source.match(new RegExp(name + '=([^;]+);'))
  if (!found) throw Error('No ' + name)
  return new Function(...parameters, 'return ' + found[1]) as (...v: number[]) => number
}
/** Light on level ground, red, green and blue. `cloud` is the cover of the shadow texture. */
function ground(mode: Day, gloom = 0, cloud = 0) {
  outdoorLighting(sun, ambient, mode, gloom)
  const loss = expression(shadeGround, 'byDay', ['sunlight', 'skylight'])
  const height = lightDirection(mode).y
  return channels.map((c) => {
    const sunlight = sun.color[c] * sun.intensity * height,
      skylight = ambient.color[c] * ambient.intensity
    return (sunlight + skylight) * (1 - cloud + cloud * loss(sunlight, skylight))
  })
}
const brightness = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

describe('dry day', () => {
  it('lights the ground more than rain does, even below a cloud', () => {
    const rain = brightness(ground('overcast'))
    expect(brightness(ground('day'))).toBeGreaterThan(rain * 1.5)
    expect(brightness(ground('day', 0, 1))).toBeGreaterThan(rain * 1.1)
  })
  it('takes sunlight from the shadow of a cloud and leaves the light of the sky', () => {
    const open = ground('day'),
      shaded = ground('day', 0, 1)
    channels.forEach((c, i) => {
      const skylight = ambient.color[c] * ambient.intensity
      expect(shaded[i]).toBeGreaterThanOrEqual(skylight)
      expect(shaded[i]).toBeLessThan(open[i] * 0.8)
    })
    // Cooler than the sunlit ground next to it.
    expect(shaded[2] / shaded[0]).toBeGreaterThan((open[2] / open[0]) * 1.04)
  })
  it('has a blue sky, unlike an overcast one', () => {
    const { upper, lower } = skyColors('day')
    expect(upper.b).toBeGreaterThan(0.3)
    expect(upper.b).toBeGreaterThan(upper.r * 5)
    expect(lower.b).toBeGreaterThan(lower.r * 1.35)
    const grey = skyColors('overcast').upper
    expect(upper.b - upper.r).toBeGreaterThan(2 * (grey.b - grey.r))
  })
  it('draws cirrus in patches with clear sky between them', async () => {
    const patch = expression(skyShader, 'float patches', ['curl', 'smoothstep'])
    const ramp = (from: number, to: number, x: number) => T.MathUtils.smoothstep(x, from, to)
    const { data, info } = await sharp('src/world/cirrus.webp')
      .resize(192, 192)
      .raw()
      .toBuffer({ resolveWithObject: true })
    let covered = 0,
      clear = 0
    for (let i = 0; i < data.length; i += info.channels) {
      const share = (patch as (...v: unknown[]) => number)(data[i] / 255, ramp)
      covered += Number(share > 0.5)
      clear += Number(share === 0)
    }
    const texels = info.width * info.height
    expect(covered / texels).toBeGreaterThan(0.08)
    expect(covered / texels).toBeLessThan(0.35)
    expect(clear / texels).toBeGreaterThan(0.4)
  })
  it('darkens the corners far less by day and as before at dusk and night', () => {
    // Share of the light lost in the corners. The former value was 0.2 times the grade.
    expect(lens('day').vignette).toBeLessThanOrEqual(0.1)
    expect(lens('overcast').vignette).toBeLessThanOrEqual(0.1)
    expect(lens('sunset').vignette).toBeCloseTo(0.2)
    expect(lens('night').vignette).toBeCloseTo(0.09)
  })
})

describe('thunderstorm by day', () => {
  it('leaves the ground darker than steady rain and far darker than a dry day', () => {
    const storm = brightness(ground('day', 1))
    expect(storm).toBeLessThan(brightness(ground('overcast')) * 0.75)
    expect(storm).toBeLessThan(brightness(ground('day')) * 0.45)
  })
  it('turns the light on the ground cooler', () => {
    const [r, , b] = ground('day', 1)
    for (const other of [ground('day'), ground('overcast')]) expect(b / r).toBeGreaterThan(1.12 * (other[2] / other[0]))
  })
  it('darkens the sky below the front', () => {
    const storm = skyColors('day', 1),
      rain = skyColors('overcast')
    expect(brightness(storm.upper.toArray())).toBeLessThan(0.6 * brightness(rain.upper.toArray()))
    expect(brightness(storm.lower.toArray())).toBeLessThan(0.75 * brightness(rain.lower.toArray()))
  })
  it('hangs darker rain clouds over the land by day, as before at dusk and night', () => {
    const level = expression(cloudShader, 'float level', ['dusk', 'night', 'layer', 'mix', 'max']) as (
      ...v: unknown[]
    ) => number
    const at = (dusk: number, night: number, w: number) => level(dusk, night, { w }, T.MathUtils.lerp, Math.max)
    expect(at(0, 0, 0)).toBe(1)
    expect(at(0, 0, 1)).toBeLessThan(0.5)
    expect(at(1, 0, 1)).toBeCloseTo(0.58)
    expect(at(0, 1, 1)).toBeCloseTo(0.045 * 0.58)
  })
  it('shows a wide channel with a soft glow at any distance', () => {
    // Half width in pixels at 1080 lines and a 64° field of view.
    const pixels = (metres: number, size: number) => (size / metres) * (540 / Math.tan((32 * Math.PI) / 180))
    for (const metres of [800, 4500, 12000, 20000]) {
      const { core, glow } = channelWidth(metres)
      // Before, the bright core was 0.45 pixels wide to either side.
      expect(pixels(metres, core)).toBeGreaterThan(1.4)
      expect(glow).toBeGreaterThan(4 * core)
      // Still a line, not a beam across the sky.
      expect(pixels(metres, glow)).toBeLessThan(80)
    }
  })
})

it('keeps the light of dusk and night', () => {
  const light = (mode: Day) => {
    outdoorLighting(sun, ambient, mode)
    const { upper, lower } = skyColors(mode)
    return [sun.intensity, ambient.intensity, sun.color, ambient.color, upper, lower].map((v) =>
      typeof v === 'number' ? v : v.getHex(),
    )
  }
  expect(light('sunset')).toEqual([2.45, 1.12, 0xffab5b, 0xe1e4ff, 0x393e6d, 0xffbe83])
  expect(light('night')).toEqual([0.56, 0.42, 0x9abaff, 0x8eacf2, 0x070b20, 0x26324d])
})
