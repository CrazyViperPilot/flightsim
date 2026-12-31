import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { glazing } from '../src/aircraft/glazing'
import canopyShader from '../src/cockpit/canopy.glsl?raw'
import { hudGlass } from '../src/cockpit/finish'
import { lightDirection, skyColors } from '../src/world/lighting'

// Runs a scalar helper straight from the GLSL source, so the values below are
// those of the shipped shader. Helpers may only use floats and these built-ins.
const builtins = {
  abs: Math.abs,
  log2: Math.log2,
  max: Math.max,
  min: Math.min,
  pow: Math.pow,
  sqrt: Math.sqrt,
  step: (edge: number, x: number) => Number(x >= edge),
  clamp: (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)),
  smoothstep: (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b),
}
function scalar(source: string, name: string) {
  const match = source.match(new RegExp(`float ${name}\\(([^)]*)\\)\\s*\\{([^}]*)\\}`))
  if (!match) throw new Error(`Missing shader function ${name}`)
  const args = match[1].split(',').map((arg) => arg.replace('float', '').trim())
  const body = match[2].replace(/\bfloat /g, 'let ')
  const run = new Function(...Object.keys(builtins), ...args, body)
  return (...values: number[]): number => run(...Object.values(builtins), ...values)
}

describe('inner canopy', () => {
  it('keeps the whole combiner free of reflections and fades them in without a step', () => {
    const clearance = scalar(canopyShader, 'hudClearance')
    const pane = hudGlass({ value: 1 }).geometry
    pane.computeBoundingBox()
    const { min, max } = pane.boundingBox!
    for (const x of [min.x, 0, max.x])
      for (const y of [min.y, 0, max.y]) expect(clearance(x, y)).toBeCloseTo(0, 6)
    expect(clearance(0.5, 0)).toBe(1)
    expect(clearance(-0.5, 0)).toBe(1)
    let largest = 0
    for (let x = 0; x < 0.6; x += 0.001)
      largest = Math.max(largest, Math.abs(clearance(x + 0.001, 0.1) - clearance(x, 0.1)))
    expect(largest).toBeLessThan(0.02)
  })

  it('recognises dusk from the sun direction shared with the exterior glass', () => {
    const dusk = scalar(canopyShader, 'duskAmount')
    const level = (sun: T.Vector3) => dusk(sun.y, sun.length())
    expect(level(lightDirection('sunset'))).toBe(1)
    expect(level(lightDirection('day'))).toBe(0)
    expect(level(lightDirection('night'))).toBe(0)
    // The game clears the vector under cloud and in rain.
    expect(level(new T.Vector3())).toBe(0)
  })

  it('fades the reflected glare shield over centimetres instead of drawing a ring', () => {
    const cover = scalar(canopyShader, 'cowlCover')
    expect(cover(-0.06)).toBe(1)
    expect(cover(0.06)).toBe(0)
    for (let d = -0.08; d < 0.08; d += 0.005)
      expect(Math.abs(cover(d + 0.005) - cover(d))).toBeLessThan(0.1)
  })

  it('lights beads at night only while the displays glow', () => {
    const gleam = scalar(canopyShader, 'beadGleam')
    expect(gleam(1, 0)).toBe(1)
    expect(gleam(0.09, 0)).toBeCloseTo(0.09)
    expect(gleam(0.09, 0.08)).toBeGreaterThan(0.3)
    expect(gleam(0.09, 5)).toBeLessThanOrEqual(1)
  })
})

describe('outer canopy', () => {
  it('stays clear face-on and turns reflective towards the rim', () => {
    const cover = scalar(glazing().material.fragmentShader, 'glassCover')
    expect(cover(0)).toBeLessThan(0.25)
    expect(cover(1)).toBeGreaterThan(0.85)
    expect(cover(1)).toBeLessThanOrEqual(1)
    for (let rim = 0; rim < 1; rim += 0.05) expect(cover(rim + 0.05)).toBeGreaterThan(cover(rim))
  })

  it('greys the reflected evening sky in rain and restores it afterwards', () => {
    const glass = glazing()
    const { skyline, skyTop, lightTint } = glass.material.uniforms
    const warmth = (c: T.Color) => (c.r - c.b) / c.r
    glass.setSky('sunset')
    const dry = [skyline, skyTop, lightTint].map((u) => u.value.clone())
    glass.setSky('sunset', true)
    expect(warmth(skyline.value)).toBeLessThan(warmth(dry[0]) * 0.5)
    expect(warmth(lightTint.value)).toBeLessThan(warmth(dry[2]) * 0.5)
    glass.setSky('sunset')
    expect([skyline, skyTop, lightTint].map((u) => u.value)).toEqual(dry)
    expect(skyline.value).toEqual(skyColors('sunset').lower)
  })

  it('leaves the night sky dark in rain', () => {
    const glass = glazing()
    glass.setSky('night', true)
    expect(glass.material.uniforms.skyline.value).toEqual(skyColors('night').lower)
  })
})
