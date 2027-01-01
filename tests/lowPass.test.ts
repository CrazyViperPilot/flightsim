import { expect, it } from 'vitest'
import * as T from 'three'
import { lowPass, strength, trainingSurface, type Surface } from '../src/world/lowPass'

const flight = (time: number) => ({
  time,
  x: 0,
  y: 8,
  z: -200 * time,
  speed: 200,
  throttle: 0.9,
  grounded: false,
  crashed: false,
})
const path = Array.from({ length: 81 }, (_, i) => flight(i / 20))
const field: Surface = { kind: 'field', color: 0x918054 }
const water: Surface = { kind: 'water' }
const flat = () => 0
function setup() {
  const scene = new T.Scene()
  const update = lowPass(scene, flat)
  const mesh = scene.children[0] as T.InstancedMesh
  function draw(time: number, surface: Surface, rain = 0, simple = false, records = path) {
    update(flight(time), records, () => surface, rain, simple)
    expect(mesh.visible).toBe(mesh.count > 0)
    return mesh.count
  }
  return { mesh, update, draw }
}

it('fades to zero at 40 m AGL, on the ground, at rest and after a crash', () => {
  const s = flight(1)
  expect(strength(s, 39)).toBeGreaterThan(0)
  expect(strength(s, 40)).toBe(0)
  expect(strength(s, 41)).toBe(0)
  for (const change of [{ speed: 0 }, { grounded: true }, { crashed: true }])
    expect(strength({ ...s, ...change }, 2)).toBe(0)
  expect(strength(s, 5)).toBeGreaterThan(strength(s, 28))
  expect(strength(s, 5)).toBeGreaterThan(strength({ ...s, speed: 90 }, 5))
  expect(strength(s, 5)).toBeGreaterThan(strength({ ...s, throttle: 0.2 }, 5))
  const { draw } = setup()
  expect(
    draw(
      4,
      water,
      0,
      false,
      path.map((s) => ({ ...s, y: 40 })),
    ),
  ).toBe(0)
})

it('identifies the sea, painted river, crops and unpainted ground in training', () => {
  const sample = trainingSurface((u, v) => (u < 0.5 ? [27, 78, 97, 255] : [145, 116, 64, 158]))
  expect(sample(11000, 0)?.kind).toBe('water')
  expect(sample(-100, -5000)?.kind).toBe('water')
  expect(sample(200, -5000)).toEqual({ kind: 'field', color: 0x917440 })
  expect(sample(0, 0)).toBeUndefined()
  expect(sample(0, -15000)).toBeUndefined()
})

it('raises dust only over dry fields and keeps spray in rain', () => {
  const { draw } = setup()
  expect(draw(4, undefined)).toBe(0)
  expect(draw(4, field)).toBeGreaterThan(0)
  for (const rain of [0.01, 0.5, 1]) {
    expect(draw(4, field, rain)).toBe(0)
    expect(draw(4, water, rain)).toBeGreaterThan(0)
  }
})

it('bounds a single batch even on a long flight and cuts both effects for XR and Performance', () => {
  const { draw, mesh } = setup()
  for (const surface of [field, water]) {
    const full = draw(4, surface)
    expect(full).toBeLessThanOrEqual(960)
    expect(full).toBeLessThanOrEqual(mesh.instanceMatrix.count)
    const reduced = draw(4, surface, 0, true)
    expect(reduced).toBeGreaterThan(0)
    expect(reduced).toBeLessThanOrEqual(full * 0.3)
  }
})

it('reconstructs the same trail after pause, rewind and a new flight, ignoring future records', () => {
  const { draw, mesh } = setup()
  function snapshot() {
    return [
      mesh.instanceMatrix.array.slice(0, mesh.count * 16),
      mesh.instanceColor!.array.slice(0, mesh.count * 3),
    ]
  }
  draw(2, field, 0, false, path.slice(0, 41))
  const first = snapshot()
  draw(2, field)
  expect(snapshot()).toEqual(first)
  draw(4, water)
  expect(draw(0, field, 0, false, [])).toBe(0)
  draw(2, field)
  expect(snapshot()).toEqual(first)
})

it('leaves old dust on the earlier leg of a turn, clear of the pilot', () => {
  const { mesh, update } = setup()
  const turn = path.map((s) => (s.time < 3 ? s : { ...s, x: (s.time - 3) * 200, z: -600 }))
  const now = turn.at(-1)!
  update(now, turn, () => field, 0, false)
  const points = Array.from({ length: mesh.count }, (_, i) =>
    new T.Vector3().fromArray(mesh.instanceMatrix.array, i * 16 + 12),
  )
  expect(points.some((p) => p.x < -160 && p.z > 130)).toBe(true)
  expect(points.some((p) => p.x > -120 && Math.abs(p.z) < 25)).toBe(true)
  expect(points.every((p) => p.length() > 12)).toBe(true)
})

it('lets spray settle sooner than dust and tints dust with its source field', () => {
  const { draw, mesh, update } = setup()
  draw(4, field)
  const original = mesh.instanceColor!.array.slice(0, 3)
  draw(4, { kind: 'field', color: 0x658449 })
  expect(mesh.instanceColor!.array.slice(0, 3)).not.toEqual(original)
  for (const surface of [water, field]) {
    update(flight(4), path, (_x, z) => (z > -400 ? surface : undefined), 0, false)
    expect(mesh.visible).toBe(surface === field)
  }
})

it('starts close behind the jet without waiting for a full trace or drawing under the seat', () => {
  const { draw, mesh } = setup()
  expect(draw(0.12, water, 0, false, path.slice(0, 4))).toBeGreaterThan(0)
  expect(mesh.instanceMatrix.array[14]).toBeGreaterThan(12)
})

it('moves the same dust downwind while the spray falls back to the surface', () => {
  const { update, mesh } = setup()
  function first(time: number, surface: Surface) {
    const s = flight(time)
    update(s, path, (_x, z) => (Math.abs(z + 200) < 1 ? surface : undefined), 0, false)
    expect(mesh.count).toBeGreaterThan(0)
    return new T.Vector3().fromArray(mesh.instanceMatrix.array, 12).add(s)
  }
  const drift = first(1.7, field).sub(first(1.4, field))
  expect(drift.y).toBeGreaterThan(0)
  expect(drift.z).toBeCloseTo(0.3 * 1.1, 3)
  expect(first(1.7, water).y).toBeLessThan(first(1.4, water).y)
})
