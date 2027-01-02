import { it, expect } from 'vitest'
import { Box3, Vector3 } from 'three'
import { Mission } from '../src/missions'
import { crossGate, valley, valleyHint, valleyIndex } from '../src/missions/valley'
import { createForest } from '../src/world/forest'
import { bakeRelief } from '../src/world/valleyRelief'
import { createBridge } from '../src/world/bridge'
import { bridge, roadEnd, roadHeight } from '../src/world/bridgeLayout'
import { trafficPose } from '../src/world/traffic'
import { detectObstacleCollision } from '../src/world/obstacles'
import type { FlightState } from '../src/contracts'

const state = (x: number, y: number, z: number) =>
  ({ x, y, z, heading: 0, roll: 0, pitch: 0, time: 0 }) as FlightState
it('scores the trajectory at the gate plane and ignores proximity and reverse passes', () => {
  const [x, y, z] = valley[2]
  const a = state(x - 10, y, z + 1),
    b = state(x + 30, y, z - 3)
  expect(crossGate(a, b, valley[2])).toEqual({ error: 0, t: 0.25, points: 100 })
  expect(crossGate(b, a, valley[2])).toBeUndefined()
  expect(crossGate(a, state(x, y, z + 0.1), valley[2])).toBeUndefined()
  expect(crossGate(state(x + 80, y, z + 5), state(x + 80, y, z - 5), valley[2])?.points).toBe(85)
  expect(valleyIndex(a.z)).toBe(2)
  expect(valleyIndex(b.z)).toBe(3)
  expect(valleyHint(a, 2, 20, true)).toContain('Brücke 3/6')
  expect(valleyHint(state(0, 500, 0), 0, 20, false)).toContain('Höhe reduzieren')
})
it('enforces the ceiling between rings, detects misses and scores precision', () => {
  const m = new Mission(3)
  expect(m.step(state(0, 521, 0), 20)?.score).toBe(0)
  const miss = new Mission(3)
  miss.step(state(220, 350, -1590), 20)
  expect(miss.step(state(220, 350, -1610), 20)?.title).toBe('Ring 1 verfehlt')
  const good = new Mission(3)
  good.step(state(0, 400, 0), 20)
  for (const [x, y, z] of valley) {
    const result = good.step(state(x + 80, y, z), 20)
    if (result) expect(result.score).toBe(85)
  }
  expect(good.done).toBe(true)
  expect(good.passes).toHaveLength(6)
})
it('batches the truss, piers and ramps using the same measurements as collisions', () => {
  const mesh = createBridge()
  const b = new Box3().setFromObject(mesh)
  expect(mesh.geometry.index!.count / 3).toBeLessThan(8500)
  expect(b.getSize(new Vector3()).x).toBeCloseTo(2 * roadEnd, 0)
  expect(b.max.y).toBeCloseTo(bridge.top + 0.78, 1)
  expect(b.getCenter(new Vector3()).z).toBeCloseTo(bridge.z)
  expect(roadHeight(0)).toEqual(bridge.deckY)
  expect(roadHeight(roadEnd)).toEqual(20)
})
it('intercepts a fast jet from either side and leaves room above the steel', () => {
  for (const sign of [-1, 1]) {
    for (const [dx, y] of [
      [0, 36],
      [109, 26],
      [55, 21],
      [161, 23],
    ]) {
      const a = state(bridge.x + dx, y, bridge.z + sign * 50)
      const b = state(bridge.x + dx, y, bridge.z - sign * 50)
      const hit = detectObstacleCollision(a, b)
      expect(hit?.id).toBe('bridge')
      expect(hit!.time).toBeGreaterThan(0)
      expect(hit!.time).toBeLessThan(1)
      expect(new Mission(3).step(b, 20, hit?.id)?.title).toContain('Talbrücke')
    }
    expect(
      detectObstacleCollision(
        state(bridge.x, 48, bridge.z + sign * 50),
        state(bridge.x, 48, bridge.z - sign * 50),
      ),
    ).toBeNull()
  }
})
it('samples both traffic lanes and ramp heights reproducibly during replay', () => {
  for (const i of [0, 1, 2, 3]) {
    const a = trafficPose(i, 0)
    expect(trafficPose(i, 0)).toEqual(a)
    expect(trafficPose(i, 1).x - a.x).toBeCloseTo(a.sign > 0 ? 13.5 : -11.8)
    expect(Math.abs(a.z - bridge.z)).toBeCloseTo(bridge.laneOffset)
    expect(a.y - roadHeight(a.x - bridge.x)).toBeCloseTo(0.15)
  }
})
it('keeps instanced trees off the bridge and runway with deterministic placement', () => {
  const relief = bakeRelief()
  const planted = () => {
    const forest = createForest(relief)
    const trees: number[][] = []
    for (const [x, z] of [
      [0, 0],
      [-480, -400],
      [bridge.x, bridge.z],
    ]) {
      forest.update(x, z, false, Infinity)
      forest.each((...tree) => trees.push(tree))
    }
    return { trees, meshes: forest.meshes }
  }
  const { trees, meshes } = planted()
  expect(trees.length).toBeGreaterThan(2000)
  for (const { geometry } of meshes)
    expect((geometry.index?.count ?? geometry.attributes.position.count) / 3).toBeLessThanOrEqual(20)
  expect(planted().trees).toEqual(trees)
  for (const [x, , z] of trees)
    if ((Math.abs(z - bridge.z) < 18 && Math.abs(x - bridge.x) < roadEnd) || (Math.abs(z) < 1500 && Math.abs(x) < 100))
      throw Error('Tree in corridor at ' + [x, z])
})
