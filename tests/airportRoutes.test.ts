import * as T from 'three'
import { addAirTraffic, groundTraffic } from '../src/world/airportTraffic'
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  airportCodes,
  airports,
  apronPlan,
  axis,
  apronOffset,
  stripDistance,
} from '../src/world/airports'
import { circuit, serviceRoad } from '../src/world/airportRoutes'
import { elevation } from '../src/world/germany'

const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)

it('keeps the airport shuttle and trailers clear of the taxi lane and buildings through every bend', () => {
  for (const code of airportCodes) {
    const plan = apronPlan(code)
    const road = serviceRoad(plan)
    let clearance = Infinity,
      step = 0
    for (let d = 0; d < road.length; d++) {
      const p = road.at(d),
        q = road.at(d + 1)
      step = Math.max(step, Math.abs(1 - Math.hypot(p.x - q.x, p.z - q.z)))
      clearance = Math.min(
        clearance,
        p.z - apronOffset - 15,
        plan.half - Math.abs(p.x - plan.centre),
        Math.max(Math.abs(p.x - plan.centre) - plan.half + 10, 235 - p.z, p.z - 360),
      )
    }
    expect(clearance, code).toBeGreaterThan(3)
    expect(step).toBeLessThan(0.001)
    expect(road.at(-3)).toEqual(road.at(road.length - 3))
  }
})

it('flies continuous circuits clear of the terrain and never lands on the player runway', () => {
  let landings = 0
  for (const code of airportCodes) {
    const route = circuit(code),
      field = airports[code]
    const { strip } = route
    const { dx, dz, length } = axis(strip)
    let separation = Infinity,
      step = 0,
      clearance = Infinity,
      low = Infinity
    for (let i = 0; i < route.duration * 5; i++) {
      const p = route.at(i / 5),
        q = route.at(i / 5 + 0.2)
      const x = strip.start[0] + (p.x * dx - p.z * dz) / length,
        z = strip.start[1] + (p.x * dz + p.z * dx) / length
      step = Math.max(step, Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - 14.4))
      const agl = field.height + p.y - elevation(heights, x, z)
      clearance = Math.min(clearance, agl)
      low = Math.min(low, p.y)
      if (agl < 50) separation = Math.min(separation, stripDistance({ x, z }, field.strips[0]))
    }
    expect(step, code).toBeLessThan(0.001)
    expect.soft(clearance, code).toBeGreaterThan(2.54)
    expect.soft(separation, code).toBeGreaterThan(150)
    if (low < 10) {
      landings++
      expect(strip).not.toBe(field.strips[0])
      expect(route.at(15).gear).toBe(1)
      expect(route.at(15).z).toBeCloseTo(0)
    }
    expect(route.at(route.duration).x).toBeCloseTo(route.at(0).x)
  }
  expect(landings).toBe(6)
})

it('follows the jet through a turn and repeats the same scene after seeking back', () => {
  const group = new T.Group()
  group.position.set(2100, 450, -1920)
  group.rotation.y = 0.72
  const camera = new T.PerspectiveCamera(20, 1, 16, 60000)
  const [main, secondary] = airports.EDDM.strips
  expect(addAirTraffic(group, 'EDDM', main)).toBeUndefined()
  const traffic = addAirTraffic(group, 'EDDM', secondary)!
  const apron = new T.Group()
  const drive = groundTraffic(apron, 'EDDM')
  function frame(t: number) {
    traffic.update(t, true)
    drive(t, true)
    traffic.follow(camera, 1.6)
    camera.updateMatrixWorld()
    const jet = group.children[0]
    const point = jet.getWorldPosition(new T.Vector3()).project(camera)
    expect(point.x).toBeCloseTo(0)
    expect(point.y).toBeCloseTo(0)
    expect(Math.abs(point.z)).toBeLessThan(1)
    return {
      aircraft: jet.matrix.toArray(),
      vehicles: apron.children.map((child) => (child as T.InstancedMesh).instanceMatrix.array.slice()),
    }
  }
  const first = frame(13)
  const turn = frame(105)
  expect(turn.aircraft).not.toEqual(first.aircraft)
  expect(turn.vehicles).not.toEqual(first.vehicles)
  expect(frame(13)).toEqual(first)
})
