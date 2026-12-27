import { describe, it, expect } from 'vitest'
import { terrainHeight, riverAxis, clearOfCorridor } from '../src/world/height.js'
describe('world terrain', () => {
  it('is deterministic with an entirely flat runway and approach', () => {
    expect(terrainHeight(0, 0)).toBe(20)
    expect(terrainHeight(349, 1749)).toBe(20)
    expect(terrainHeight(100, 6500)).toBe(20)
    expect(terrainHeight(500, 0)).toBe(terrainHeight(500, 0))
  })
  it('keeps trees off both banks and the valley road', () => {
    for (let z = -2100; z >= -13800; z -= 39) {
      const x = riverAxis(z)
      expect(terrainHeight(x, z)).toBeCloseTo(20)
      for (const offset of [-56, 0, 56, 156, 168]) expect(clearOfCorridor(x + offset, z)).toBe(false)
      expect(clearOfCorridor(x - 90, z)).toBe(true)
    }
  })
  it('has alpine ridges, a low flyable valley and east coast', () => {
    expect(terrainHeight(5500, -10000)).toBeGreaterThan(150)
    expect(terrainHeight(0, -10000)).toBeLessThan(terrainHeight(5500, -10000))
    expect(terrainHeight(9000, -10000)).toBeLessThan(terrainHeight(5500, -10000))
  })
})

import { isTourView, tourPose, tourViews } from '../src/world/tour'
import { lightDirection, outdoorLighting } from '../src/world/lighting'
import { DirectionalLight, Group, HemisphereLight, Mesh } from 'three'
import { villages } from '../src/world/landscape'

describe('airport inspection', () => {
  it('keeps the orbit centres above the stand and frames the jet in portrait', () => {
    expect(isTourView('pilot')).toBe(false)
    for (const id of tourViews) {
      const desktop = tourPose(id, 1.6),
        portrait = tourPose(id, 390 / 844)
      expect(isTourView(id)).toBe(true)
      expect(desktop.target.equals(portrait.target)).toBe(true)
      expect(desktop.eye.y).toBeGreaterThan(desktop.target.y)
      expect(desktop.eye.distanceTo(desktop.target)).toBeGreaterThan(desktop.min)
      expect(portrait.eye.distanceTo(portrait.target)).toBeGreaterThan(
        desktop.eye.distanceTo(desktop.target),
      )
      expect(portrait.eye.distanceTo(portrait.target)).toBeLessThan(portrait.max)
    }
  })
  it('uses the same light direction for the solar disc and the airframe', () => {
    const sun = new DirectionalLight(),
      ambient = new HemisphereLight()
    for (const mode of ['sunset', 'overcast', 'night', 'day'] as const) {
      outdoorLighting(sun, ambient, mode)
      expect(sun.position.clone().normalize().distanceTo(lightDirection(mode))).toBeLessThan(1e-8)
      expect(ambient.intensity).toBeGreaterThan(0)
    }
    expect(lightDirection('day').y).toBeGreaterThan(lightDirection('sunset').y)
  })
  it('batches houses and the bridge while keeping the runway clear', () => {
    const scene = new Group()
    villages(scene)
    expect(scene.children).toHaveLength(1)
    const geo = (scene.children[0] as Mesh).geometry
    const points = geo.attributes.position
    expect(geo.index!.count / 3).toBeLessThan(10000)
    let clear = true
    for (let i = 0; i < points.count; i++) {
      if (Math.abs(points.getX(i)) < 350 && Math.abs(points.getZ(i)) < 1600) clear = false
    }
    expect(clear).toBe(true)
  })
})
