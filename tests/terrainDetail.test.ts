import { readFileSync } from 'node:fs'
import * as T from 'three'
import { expect, it } from 'vitest'
import { fieldPlots } from '../src/world/fieldPlots'
import { halfDepth, halfWidth, sampleCount } from '../src/world/germany'
import { coverBytes, regionalCover } from '../src/world/regionalCover'
import { terrainLight } from '../src/world/terrainLight'

it('matches planted hedgerows to the crop shader across plot and world tile boundaries', () => {
  const data = new Uint8Array(readFileSync('public/germany/plots.bin'))
  expect(() => fieldPlots(data.subarray(2))).toThrow('Felddaten')
  const plots = fieldPlots(data)
  expect(plots.map.flipY).toBe(true)
  function sites(x: number, z: number) {
    const visible = new Set<string>()
    let invalid = 0
    plots.hedges(x, z, (px, pz) => {
      // Reconstruct the shader UV in a different coordinate frame.
      const east = px + halfWidth + 28 * Math.sin((halfDepth - pz) * 0.0021)
      const north = halfDepth - pz + 22 * Math.sin(east * 0.0027)
      const col = Math.floor((0.96 * east + 0.28 * north) / 10) & 511
      const row = 511 - (Math.floor((0.96 * north - 0.28 * east) / 10) & 511)
      if (!(data[2 * (512 * row + col) + 1] & 128)) invalid++
      if (Math.hypot(px - 79500, pz + 82000) < 1500) visible.add(px + ',' + pz)
    })
    expect(invalid).toBe(0)
    return visible
  }
  const left = sites(79000, -82000)
  expect(left.size).toBeGreaterThan(300)
  expect(sites(80000, -82000)).toEqual(left)
})

it('keeps the near canopy fixed through height and position changes and skips it at altitude or in XR', () => {
  const parent = new T.Group()
  const trees = regionalCover(
    parent,
    new Uint8Array(coverBytes),
    new Uint16Array(sampleCount).fill(60),
    (x) => (Math.abs(x) < 100 ? 0 : x > 0 ? 2 : 3),
  )
  const layer = parent.children[0].children.slice(-2) as T.InstancedMesh[]
  function near(x: number, h: number) {
    trees.update(x, 0, false, h)
    const points: number[] = []
    for (const mesh of layer) {
      const instances = mesh.instanceMatrix.array
      for (let i = 0; i < mesh.count; i++) {
        const px = instances[16 * i + 12] + trees.centre.x,
          pz = instances[16 * i + 14]
        if (Math.abs(px) < 100) throw Error('tree inside exclusion zone')
        if (Math.hypot(px - 500, pz) < 500) points.push(px, pz)
      }
    }
    return points
  }
  const west = near(499, 249)
  const east = near(501, 251)
  expect(west.length).toBeGreaterThan(3000)
  expect(east.length).toBe(west.length)
  // Instance matrices are float32 relative to different kilometre origins.
  const drift = west.reduce((max, v, i) => Math.max(max, Math.abs(v - east[i])), 0)
  expect(drift).toBeLessThan(0.0001)
  near(501, 3800)
  expect(layer.every((mesh) => !mesh.visible && mesh.count === 0)).toBe(true)
  trees.update(501, 0, true, 120)
  expect(layer.every((mesh) => !mesh.visible && mesh.count === 0)).toBe(true)
})

it.each([125, 500])(
  'measures NW ridge slope on the %i m grid without changing the flight surface',
  (step) => {
    const geometry = new T.PlaneGeometry(16 * step, 16 * step, 16, 16).rotateX(-Math.PI / 2)
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setY(i, 0)
    terrainLight(geometry)
    const light = geometry.getAttribute('terrainLight')
    const centre = 8 * 17 + 8
    expect(light.getX(centre)).toBe(0)
    expect(light.getY(centre)).toBe(0)
    for (let i = 0; i < p.count; i++) if (p.getX(i) === -4 * step) p.setY(i, step * 2)
    const before = p.array.slice()
    terrainLight(geometry)
    expect(light.getX(centre)).toBeCloseTo(0.5 / Math.hypot(1, 5 / 6))
    expect(light.getY(centre)).toBeGreaterThan(0)
    expect(light.getX(centre - 5)).toBe(0)
    expect(light.array.every(Number.isFinite)).toBe(true)
    expect(p.array).toEqual(before)
  },
)
