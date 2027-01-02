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
  it('batches houses while keeping the runway clear', () => {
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

import { createForest } from '../src/world/forest'
import { bridge, roadEnd } from '../src/world/bridgeLayout'
import { bakeRelief } from '../src/world/valleyRelief'
import { drawnHeight, trainingTerrain } from '../src/world/trainingTerrain'
import { gateRadius, valley } from '../src/missions/valley'
import { MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry, type LOD } from 'three'

it('keeps the generated trees clear of the banks, road and both bridge ramps', () => {
  const forest = createForest(bakeRelief())
  let count = 0
  for (let z = -2000; z >= -14000; z -= 1500) {
    forest.update(riverAxis(z), z, false, Infinity)
    forest.each((x, _, z, height) => {
      count++
      if (!clearOfCorridor(x, z)) throw Error('Tree inside the valley corridor at ' + [x, z])
      const radius = 0.4 * height
      if (Math.abs(x - bridge.x) <= roadEnd + radius && Math.abs(z - bridge.z) <= bridge.halfWidth + radius)
        throw Error('Tree over the bridge or its ramps at ' + [x, z])
    })
  }
  expect(count).toBeGreaterThan(7000)
})

// Bin the indexed triangles by northing, then interpolate inside the faces actually drawn.
function surfaceAt(tiles: LOD[], level: number) {
  const rows = new Map<number, ((x: number, z: number) => number | undefined)[]>()
  for (const tile of tiles) {
    const geo: BufferGeometry = (tile.levels[level].object as Mesh).geometry
    const p = geo.attributes.position,
      indices = geo.index!.array
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2]
      const x0 = p.getX(a) + tile.position.x,
        z0 = p.getZ(a) + tile.position.z
      const x1 = p.getX(b) + tile.position.x,
        z1 = p.getZ(b) + tile.position.z
      const x2 = p.getX(c) + tile.position.x,
        z2 = p.getZ(c) + tile.position.z
      if (Math.min(x0, x1, x2) > 800 || Math.max(x0, x1, x2) < -800) continue
      const det = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0)
      function height(x: number, z: number) {
        const u = ((x - x0) * (z2 - z0) - (z - z0) * (x2 - x0)) / det
        const v = ((z - z0) * (x1 - x0) - (x - x0) * (z1 - z0)) / det
        if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
          return p.getY(a) + u * (p.getY(b) - p.getY(a)) + v * (p.getY(c) - p.getY(a))
      }
      for (
        let j = Math.floor(Math.min(z0, z1, z2) / 200);
        j <= Math.floor(Math.max(z0, z1, z2) / 200);
        j++
      ) {
        if (!rows.has(j)) rows.set(j, [])
        rows.get(j)!.push(height)
      }
    }
  }
  return (x: number, z: number) => {
    for (const f of rows.get(Math.floor(z / 200)) ?? []) {
      const y = f(x, z)
      if (y !== undefined) return y
    }
    throw Error('missing terrain at ' + [x, z])
  }
}

// Cancel opposite triangle edges. Remaining segments must match in both LODs
// and pair up with a neighbour unless they form the outer 64 km map boundary.
function perimeter(tile: LOD, level: number) {
  const geo: BufferGeometry = (tile.levels[level].object as Mesh).geometry
  const p = geo.attributes.position,
    indices = geo.index!.array
  const edges = new Set<number>()
  for (let i = 0; i < indices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indices[i + k],
        b = indices[i + ((k + 1) % 3)]
      if (!edges.delete(b * p.count + a)) edges.add(a * p.count + b)
    }
  }
  const point = (i: number) =>
    [tile.position.x + p.getX(i), p.getY(i), tile.position.z + p.getZ(i)].map((v) => Math.round(v * 100))
  const result: string[] = []
  for (const key of edges) {
    const a = point(Math.floor(key / p.count)),
      b = point(key % p.count)
    if ([0, 2].some((axis) => Math.abs(a[axis]) === 3200000 && a[axis] === b[axis])) continue
    result.push([a.join(','), b.join(',')].sort().join('/'))
  }
  return result.sort()
}

const profiles = [
  ['Performance', 5.3, 6.6, -29378.787109375, 18435.080078125],
  ['Balanced', 2.8, 5, -26567.50390625, 19780.541015625],
  ['Ultra', 1.3, 3.6, -646.38427734375, -29801.73828125],
] as const
for (const [q, centerLimit, sideLimit, ridgeX, ridgeZ] of profiles)
  it(
    'checks both terrain levels in ' + q,
    () => {
      const tiles = trainingTerrain(q, new MeshBasicMaterial())
      const near = surfaceAt(tiles, 0),
        far = surfaceAt(tiles, 1),
        stand = drawnHeight(q)
      for (const offset of [0, -gateRadius, gateRadius]) {
        let maxError = 0,
          maxChange = 0,
          maxStand = 0
        let x0 = 0,
          z0 = 0
        for (const [x1, , z1] of valley) {
          for (let z = z0; z >= z1; z -= 10) {
            const x = x0 + ((x1 - x0) * (z - z0)) / (z1 - z0) + offset
            const h = terrainHeight(x, z),
              a = near(x, z),
              b = far(x, z)
            maxError = Math.max(maxError, Math.abs(a - h), Math.abs(b - h))
            maxChange = Math.max(maxChange, Math.abs(a - b))
            maxStand = Math.max(maxStand, Math.abs(a - stand(x, z)))
          }
          x0 = x1
          z0 = z1
        }
        expect(maxError).toBeLessThan(offset === 0 ? centerLimit : sideLimit)
        // Trees stand on the triangles, not on the smooth height.
        expect(maxStand).toBeLessThan(0.02)
        expect(maxChange).toBeLessThan(0.01)
      }
      // Landing practice and precision landing share the same approach to runway 36.
      for (let z = 7000; z >= -1500; z -= 10) {
        if (near(0, z) !== terrainHeight(0, z) || far(0, z) !== terrainHeight(0, z))
          throw Error('Approach at z=' + z)
      }

      const unmatched = new Set<string>()
      for (const tile of tiles) {
        const edges = perimeter(tile, 0)
        expect(perimeter(tile, 1)).toEqual(edges)
        for (const edge of edges) if (!unmatched.delete(edge)) unmatched.add(edge)
        tile.updateMatrixWorld()
      }
      expect(unmatched.size).toBe(0)

      // Each position lost over 750 m of relief in the original coarse mesh.
      const ray = new Raycaster(new Vector3(ridgeX, 6000, ridgeZ), new Vector3(0, -1, 0))
      const ridge = (level: number) =>
        ray.intersectObjects(tiles.map((t) => t.levels[level].object))[0].point.y
      expect(Math.abs(ridge(0) - ridge(1))).toBeLessThan(0.1)
    },
    15000,
  )
