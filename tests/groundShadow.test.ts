import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import * as T from 'three'
import { groundShadow, shadowMask } from '../src/aircraft/groundShadow'
import type { FlightState } from '../src/contracts'
import type { Day } from '../src/missions'
import { airports, fieldHeight } from '../src/world/airports'
import { decodeHeight, elevation } from '../src/world/germany'
import { lightDirection } from '../src/world/lighting'

type Ground = (x: number, z: number) => number
type At = Partial<Pick<FlightState, 'x' | 'y' | 'z' | 'heading' | 'pitch' | 'roll'>>

const scene = new T.Scene(),
  shadow = groundShadow(scene)
const mesh = scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
// Places the jet and returns the shadow vertices in world metres.
function cast(ground: Ground, at: At, mode: Day = 'day', wet = false, steepest?: number) {
  const s = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, ...at } as FlightState
  shadow.configure(mode, wet)
  shadow.update(s, ground, steepest)
  const p = mesh.geometry.getAttribute('position')
  const points = Array.from({ length: p.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(p, i).add(new T.Vector3(s.x, s.y, s.z)),
  )
  return { visible: mesh.visible, opacity: mesh.visible ? mesh.material.opacity : 0, points }
}
const middle = (points: T.Vector3[]) => points[(points.length - 1) / 2]
// Largest distance of a vertex from the ground, without the small lift.
const gap = (points: T.Vector3[], ground: Ground) =>
  Math.max(...points.map((p) => Math.abs(p.y - ground(p.x, p.z) - 0.11)))

it('draws a symmetric jet that softens from channel to channel and never touches the border', () => {
  const size = 128,
    mask = shadowMask(size)
  const at = (x: number, z: number, level: number) => mask[4 * (z * size + x) + level]
  let border = 0,
    skew = 0
  for (let level = 0; level < 4; level++)
    for (let i = 0; i < size; i++) {
      border = Math.max(border, at(i, 0, level), at(i, size - 1, level), at(0, i, level))
      for (let x = 0; x < size / 2; x++)
        skew = Math.max(skew, Math.abs(at(x, i, level) - at(size - 1 - x, i, level)))
    }
  expect(border).toBeLessThan(3)
  expect(skew).toBeLessThan(3)
  // Centre of the fuselage at the wing root.
  const peak = [0, 1, 2, 3].map((level) => at(size / 2, size / 2 + 4, level))
  expect(peak[0]).toBeGreaterThan(245)
  expect(peak[3]).toBeLessThan(peak[1])
  expect(peak[3]).toBeGreaterThan(60)
})

it('follows the sun direction over level ground far above the old limit of 42 m', () => {
  for (const mode of ['day', 'sunset'] as const) {
    const sun = lightDirection(mode),
      h = mode === 'day' ? 190 : 60
    const { visible, opacity, points } = cast(() => 100, { x: 500, y: 100 + h, z: -900 }, mode)
    expect(visible).toBe(true)
    expect(opacity).toBeGreaterThan(0.2)
    expect(gap(points, () => 100)).toBeLessThan(0.001)
    const centre = middle(points)
    expect(centre.x).toBeCloseTo(500 - (sun.x / sun.y) * h, 0)
    expect(centre.z).toBeCloseTo(-900 - (sun.z / sun.y) * h, 0)
  }
})

it('fades with height instead of switching off', () => {
  let before = cast(() => 0, { y: 3 }).opacity
  for (let y = 6; y < 800; y += 3) {
    const { opacity } = cast(() => 0, { y })
    expect(opacity).toBeLessThanOrEqual(before + 1e-9)
    expect(before - opacity).toBeLessThan(0.02)
    before = opacity
  }
  expect(before).toBe(0)
})

it('lies on a slope and keeps the outline along the light', () => {
  const ground: Ground = (x, z) => 50 + 0.3 * x - 0.12 * z
  const { points } = cast(ground, { y: 190, roll: 0.5, heading: 1.1, pitch: 0.08 })
  expect(gap(points, ground)).toBeLessThan(0.001)
  // The line from the jet to the centre of its shadow points at the sun.
  const ray = new T.Vector3(0, 190, 0).sub(middle(points)).normalize()
  expect(ray.dot(lightDirection('day'))).toBeGreaterThan(0.9999)
})

it('needs sunlight at the jet', () => {
  // A ridge 2 km towards the low sun in the north-west.
  const ridge: Ground = (x, z) => 900 * Math.exp(-(((x * 0.77 + z * 0.64 + 2000) / 500) ** 2))
  expect(cast(() => 0, { y: 60 }, 'sunset').visible).toBe(true)
  expect(cast(ridge, { y: 60 }, 'sunset').visible).toBe(false)
  expect(cast(() => 0, { y: 60 }, 'night').visible).toBe(false)
})

it('keeps only the contact shadow under clouds and in rain', () => {
  for (const [mode, wet] of [
    ['overcast', false],
    ['day', true],
    ['sunset', true],
  ] as const) {
    expect(cast(() => 20, { y: 22.2 }, mode, wet).opacity).toBeGreaterThan(0.1)
    expect(cast(() => 20, { y: 22.2 }, mode, wet).opacity).toBeLessThan(0.2)
    expect(cast(() => 20, { y: 80 }, mode, wet).visible).toBe(false)
  }
})

it('can leave out steep ground whose rendered height is only approximate', () => {
  const slope: Ground = (x) => 0.3 * x
  expect(cast(slope, { y: 90 }).visible).toBe(true)
  expect(cast(slope, { y: 90 }, 'day', false, 0.15).visible).toBe(false)
  expect(cast(() => 20, { y: 90 }, 'day', false, 0.15).visible).toBe(true)
})

it('covers the relief of Germany and the level ground of an airport', () => {
  const file = readFileSync('public/germany/height.bin')
  const heights = decodeHeight(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
  )
  const ground: Ground = (x, z) => elevation(heights, x, z)
  const { strips, height } = airports.EDDM
  const [x, z] = strips[0].start
  expect(fieldHeight({ x, y: height + 2, z })).toBe(height)
  const parked = cast(ground, { x, y: height + 2, z })
  expect(parked.visible).toBe(true)
  for (const p of parked.points) expect(p.y).toBeCloseTo(height + 0.11, 2)
  // Low pass across the foothills south of Munich.
  let shown = 0
  for (let d = 0; d < 60000; d += 500) {
    const at = { x, y: ground(x, z + d) + 150, z: z + d, heading: Math.PI }
    const { visible, points } = cast(ground, at)
    if (!visible) continue
    shown++
    expect(gap(points, ground)).toBeLessThan(0.001)
  }
  expect(shown).toBeGreaterThan(90)
})
