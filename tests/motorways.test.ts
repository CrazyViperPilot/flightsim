import * as T from 'three'
import { expect, it } from 'vitest'
import { sampleCount } from '../src/world/germany'
import { routeSections } from '../src/world/routeSections'
import { motorwayTraffic, vehicles } from '../src/world/motorways'
import { riverBridges } from '../src/world/riverBridges'
import { rainIntensity, rainfall } from '../src/world/rain'
import type { FlightState } from '../src/contracts'

const route = (length: number) => [
  {
    id: 27,
    line: [
      { x: -length, z: 0 },
      { x: length, z: 0 },
    ],
  },
]

it('keeps motorway traffic in the same lanes and positions after recentering', () => {
  function traffic(east: number, time: number) {
    const cars: { x: number; z: number; dx: number; seed: number }[] = []
    for (const section of routeSections(route(9000), east, 0, () => true)) {
      vehicles(section, time, (x, z, dx, _, seed) => {
        if (Math.abs(x) < 1500) cars.push({ x, z, dx, seed })
      })
    }
    return cars
  }
  const initial = traffic(0, 10)
  expect(initial).toEqual(traffic(4000, 10))
  expect(new Set(initial.map((c) => c.dx))).toEqual(new Set([-1, 1]))
  const next = traffic(4000, 11)
  for (const car of initial) {
    expect([3.8, 8.25]).toContain(car.z * car.dx)
    if (Math.abs(car.x) > 1460) continue
    const moved = next.find((c) => c.seed === car.seed && c.dx === car.dx)!
    expect(moved.z).toEqual(car.z)
    const metres = (moved.x - car.x) * car.dx
    expect(metres).toBeGreaterThanOrEqual(27)
    expect(metres).toBeLessThanOrEqual(33)
  }
})

it('only crosses water on a deck, with one stream of traffic and directional lights', () => {
  const heights = new Uint16Array(sampleCount).fill(60)
  const bridgeRoot = new T.Group()
  const bridges = riverBridges(bridgeRoot, heights)
  const root = new T.Group()
  const traffic = motorwayTraffic(root, heights, bridges.motorwayDeck, { value: 0 })
  const cars = root.children[1] as T.InstancedMesh
  const lights = root.children[2] as T.Points
  const water = () => false
  traffic.refresh(route(900), 0, 0, water)
  traffic.update(0, 0, 12, true, false)
  expect(cars.count).toBe(0)
  bridges.refresh([{ a: { x: -160, z: 0 }, b: { x: 160, z: 0 }, width: 34, length: 320 }], 0, 0)
  bridges.update(0, 0, 12, true)
  expect((bridgeRoot.children[1] as T.InstancedMesh).count).toBe(0)
  traffic.refresh(route(900), 0, 0, (x) => Math.abs(x) > 200)
  traffic.update(0, 0, 12, true, false)
  expect(lights.visible).toBe(true)
  expect(lights.geometry.drawRange.count).toBe(cars.count)
  const pose = new T.Matrix4()
  let onDeck = 0
  for (let i = 0; i < cars.count; i++) {
    cars.getMatrixAt(i, pose)
    const { x, y, z } = new T.Vector3().setFromMatrixPosition(pose)
    if (Math.abs(x) >= 140) continue
    onDeck++
    expect(y).toBeCloseTo(74.34)
    expect([3.8, 10.3]).toContain(Number(Math.abs(z).toFixed(2)))
  }
  expect(onDeck).toBeGreaterThan(0)
  traffic.update(0, 0, 12, false, false)
  expect(lights.visible).toBe(false)
})

it('fades rain with altitude, restores visibility above the clouds and limits XR load', () => {
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xaaaaaa, 0.00015)
  const camera = new T.PerspectiveCamera()
  const rain = rainfall(scene)
  const drops = scene.children[0] as T.LineSegments
  const state = {
    time: 12,
    x: 100,
    y: 1800,
    z: 100,
    heading: 0,
    speed: 210,
    verticalSpeed: 0,
  } as FlightState
  rain.configure(true)
  rain.update(state, camera, false, false)
  expect(drops.visible).toBe(true)
  expect(scene.fog.density).toBeCloseTo(0.00031, 7)
  const full = drops.geometry.drawRange.count
  rain.update(state, camera, true, false)
  expect(drops.geometry.drawRange.count).toBeLessThan(full)
  expect(rainIntensity(2275)).toBeCloseTo(0.5)
  state.y = 2750
  rain.update(state, camera, false, false)
  expect(drops.visible).toBe(false)
  expect(scene.fog.density).toBeCloseTo(0.00015, 7)
})
