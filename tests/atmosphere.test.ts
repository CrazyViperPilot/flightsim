import { expect, it } from 'vitest'
import * as T from 'three'
import { glazing } from '../src/aircraft/glazing'
import { lightDirection, skyColors } from '../src/world/lighting'
import { canopyWeather } from '../src/world/rain'
import { reflectionHeights } from '../src/world/terrainLight'
import { coverBytes, regionalCover } from '../src/world/regionalCover'
import { sampleCount } from '../src/world/germany'

it('matches exterior glass to the lighting, including a return from studio to rain', () => {
  const glass = glazing()
  const u = glass.material.uniforms
  for (const mode of ['sunset', 'overcast', 'night', 'day'] as const) {
    glass.setSky(mode)
    expect(u.sunAxis.value).toEqual(lightDirection(mode))
    expect(u.skyline.value).toEqual(skyColors(mode).lower)
    expect(u.skyTop.value).toEqual(skyColors(mode).upper)
    expect(u.overcast.value).toBe(Number(mode === 'overcast'))
    expect(u.night.value).toBe(Number(mode === 'night'))
  }
  glass.setSky('day', false, true)
  expect(u.studio.value).toBe(1)
  glass.setSky('day', true, false)
  expect(u.studio.value).toBe(0)
  expect(u.overcast.value).toBe(1)
})

it('reconstructs rain on the canopy from replay time, altitude and airspeed', () => {
  const weather = new T.Vector3()
  const frame = { y: 2275, speed: 171, time: 8 }
  const a = canopyWeather(weather, true, frame).clone()
  expect(a.x).toBeCloseTo(0.5)
  expect(a.y).toBe(1)
  expect(canopyWeather(weather, true, { y: 3000, speed: 0, time: 45 }).x).toBe(0)
  expect(weather.y).toBe(0)
  expect(canopyWeather(weather, true, frame)).toEqual(a)
  expect(canopyWeather(weather, false, frame)).toEqual(new T.Vector3())
})

it('packs the inner grid in metres from north to south, preserving height across byte boundaries', () => {
  const geo = new T.PlaneGeometry(2000, 2000, 4, 4).rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  for (let i = 0; i < 25; i++) p.setY(i, 249 + i)
  const tile = reflectionHeights(1)
  tile.update(geo)
  const data = tile.map.image.data!
  expect(data.length).toBe(18)
  const read = (i: number) => data[2 * i] * 256 + data[2 * i + 1]
  expect([read(0), read(1), read(4), read(8)]).toEqual([255, 256, 261, 267])
  p.setY(12, 2962)
  tile.update(geo)
  expect(read(4)).toBe(2962)
})

it('lengthens regional shadows at dusk without moving the trees or changing tiles', () => {
  const group = new T.Group()
  const light = { value: 0 }
  const layer = regionalCover(
    group,
    new Uint8Array(coverBytes),
    new Uint16Array(sampleCount).fill(60),
    (x, z) => (Math.abs(x) < 100 && Math.abs(z) < 100 ? 2 : 0),
    undefined,
    light,
  )
  const snapshot = (level: number) => {
    light.value = level
    layer.update(0, 0, false)
    const data = layer.shadows.image.data!
    return Buffer.from(data as Uint8Array)
  }
  const span = (data: Buffer) => data.reduce((n, value) => n + Number(value > 25), 0)
  const day = snapshot(0)
  const tree = group.children[0].children[0] as T.InstancedMesh
  const matrices = tree.instanceMatrix.array.slice(0, tree.count * 16)
  const dusk = snapshot(0.48)
  expect(span(dusk)).toBeGreaterThan(span(day))
  expect(tree.instanceMatrix.array.slice(0, tree.count * 16)).toEqual(matrices)
  expect(span(snapshot(1))).toBeLessThan(span(day))
  expect(snapshot(0).equals(day)).toBe(true)
})
