import * as T from 'three'
import { expect, it } from 'vitest'
import { bridge, roadEnd } from '../src/world/bridgeLayout'
import { clearOfCorridor, riverAxis, terrainHeight } from '../src/world/height'
import { createForest, treeBudget, treeTriangles, type Forest } from '../src/world/forest'
import { lampFade, lampMaterial } from '../src/world/valleyLamps'
import { starCover } from '../src/world/stars'
import {
  openGround,
  plotAt,
  riverHalfWidth,
  riverOffset,
  surfacePaint,
  woodland,
} from '../src/world/valleyPlan'
import { bakeRelief, reliefArea } from '../src/world/valleyRelief'
import { rangeTargets } from '../src/missions/range'
import { trainingSurface } from '../src/world/lowPass'

const relief = bakeRelief()
const forest = () => createForest(relief)

it('leaves every terrain height as it was', () => {
  let sum = 0,
    mix = 0
  for (let z = -20000; z <= 9000; z += 257)
    for (let x = -15000; x <= 15000; x += 313) {
      const h = terrainHeight(x, z)
      sum += h
      mix = Math.imul(mix ^ Math.round(h * 100), 16777619) >>> 0
    }
  // Recorded on 6463b2c, before the valley got its new ground.
  expect(mix).toBe(3367126154)
  expect(sum).toBeCloseTo(10105308.325892683, 3)
})

it('keeps crops and hedges off the airfield, the targets, the river and the road', () => {
  for (let z = -2050; z < 1560; z += 31)
    for (let x = -610; x <= 400; x += 29)
      if (plotAt(x, z)) throw Error('Field on the airfield at ' + [x, z])
  for (const t of rangeTargets())
    if (t.x !== undefined)
      for (const d of [-60, 0, 60]) expect(plotAt(t.x + d, t.z! + d)).toBeUndefined()
  for (let z = -2150; z > -13800; z -= 23)
    for (const d of [-90, 0, 90, 146, 178]) expect(plotAt(riverAxis(z) + d, z)).toBeUndefined()
})

it('cuts irregular plots instead of a grid', () => {
  const starts = new Set<number>(),
    lengths: number[] = []
  for (const x of [330, 480, 650, 820, -330, -480, -650, -820]) {
    let previous = 0,
      last = plotAt(x, 1700)!.seed
    for (let z = 1700; z < 7600; z += 2) {
      const plot = plotAt(x, z)!
      if (plot.seed === last) continue
      if (previous) lengths.push(z - previous)
      starts.add(Math.round(z / 6))
      previous = z
      last = plot.seed
    }
  }
  // On a grid all strips would share their cuts and have one length.
  expect(starts.size).toBeGreaterThan(lengths.length * 0.7)
  const mean = lengths.reduce((a, b) => a + b) / lengths.length
  const spread = Math.sqrt(lengths.reduce((s, l) => s + (l - mean) ** 2, 0) / lengths.length)
  expect(mean).toBeGreaterThan(90)
  expect(mean).toBeLessThan(320)
  expect(spread / mean).toBeGreaterThan(0.25)
  const kinds = new Set<string>()
  for (let z = 1700; z < 7600; z += 37) kinds.add(plotAt(500, z)!.kind)
  expect([...kinds].sort()).toEqual(['hedge', 'track', 'verge'])
})

it('measures the distance to the plot boundary in metres', () => {
  // Walking across a plot, the distance may change by at most about a metre each metre.
  let previous = plotAt(430, 2000)!
  for (let z = 2001; z < 5000; z++) {
    const plot = plotAt(430, z)!
    expect(plot.edge).toBeGreaterThanOrEqual(0)
    if (plot.seed === previous.seed) expect(Math.abs(plot.edge - previous.edge)).toBeLessThan(1.35)
    else expect(plot.edge).toBeLessThan(3)
    previous = plot
  }
})

it('colours water and crops for spray and dust, and nothing else', () => {
  const pixel = (x: number, z: number) => surfacePaint(x, z, terrainHeight(x, z)) ?? [0, 0, 0, 0]
  const at = trainingSurface((u, v) => pixel(u * 2048 - 1024, 7680 - v * 21504))
  for (let z = -3000; z > -13500; z -= 190) {
    expect(riverHalfWidth(z)).toBeGreaterThan(18)
    expect(Math.abs(riverOffset(riverAxis(z), z))).toBeLessThan(0.01)
    if (Math.abs(z - bridge.z) > 7) expect(at(riverAxis(z), z)?.kind).toBe('water')
    expect(at(riverAxis(z) + 162, z)).toBeUndefined()
  }
  let fields = 0
  for (let z = 1700; z < 7500; z += 90)
    for (let x = -900; x < 900; x += 90) if (at(x, z)?.kind === 'field') fields++
  expect(fields).toBeGreaterThan(300)
})

it('bakes slopes and woodland deterministically around the whole training area', () => {
  const again = bakeRelief()
  expect(again.data).toEqual(relief.data)
  for (const [x, z] of [
    [0, 1350],
    [0, 7000],
    [-215, -3320],
    [0, -14000],
    [5000, -9000],
  ]) {
    expect(x).toBeGreaterThan(reliefArea.west)
    expect(x).toBeLessThan(reliefArea.west + reliefArea.width)
    expect(z).toBeGreaterThan(reliefArea.north)
    expect(z).toBeLessThan(reliefArea.north + reliefArea.depth)
  }
  // Flat ground has an upright normal and no wood on the runway.
  expect(relief.steep(0, 0)).toBe(0)
  expect(relief.wood(0, 0)).toBe(0)
  for (const [x, z] of [
    [1500, -6000],
    [-1900, -8000],
  ]) {
    const d = 32
    const slope = Math.hypot(
      (terrainHeight(x + d, z) - terrainHeight(x - d, z)) / 64,
      (terrainHeight(x, z + d) - terrainHeight(x, z - d)) / 64,
    )
    expect(relief.steep(x, z)).toBeCloseTo(1 - 1 / Math.hypot(1, slope), 0)
  }
})

it('closes the woods on the hillsides and thins them at the tree line and on cliffs', () => {
  let wooded = 0,
    total = 0
  for (let z = -13000; z < -2500; z += 90)
    for (let x = -2600; x < 2600; x += 90) {
      const h = terrainHeight(x, z),
        steep = relief.steep(x, z)
      if (h < 80 || h > 900 || steep > 0.3) continue
      total++
      if (relief.wood(x, z) > 0.6) wooded++
    }
  expect(wooded / total).toBeGreaterThan(0.45)
  expect(wooded / total).toBeLessThan(0.9)
  expect(woodland(1500, -6000, 1500, 0.1)).toBe(0)
  expect(woodland(1500, -6000, 500, 0.6)).toBe(0)
})

function settle(f: Forest, x: number, z: number, simple = false) {
  f.update(x, z, simple, Infinity)
  return f
}

it('keeps trees and hedges clear of runway, approach, targets, river, road and bridge', () => {
  const f = forest()
  const targets = rangeTargets().filter((t) => t.x !== undefined)
  let seen = 0
  for (const [x, z] of [
    [0, 6500],
    [0, 3000],
    [0, 0],
    [-100, -3300],
    [0, -5500],
    [200, -8500],
    [0, -12500],
  ]) {
    settle(f, x, z)
    f.each((tx, ty, tz, h) => {
      seen++
      if (Math.abs(tx) < 340 && tz > -1700 && tz < 7300) throw Error('Tree in the approach ' + [tx, tz])
      if (!clearOfCorridor(tx, tz)) throw Error('Tree in the corridor ' + [tx, tz])
      if (Math.abs(tz - bridge.z) < 20 && Math.abs(tx - bridge.x) < roadEnd + 8)
        throw Error('Tree over the bridge ' + [tx, tz])
      for (const t of targets)
        if (Math.hypot(tx - t.x!, tz - t.z!) < 60) throw Error('Tree at target ' + t.id)
      if (Math.abs(ty - terrainHeight(tx, tz)) > 2) throw Error('Tree off the ground ' + [tx, tz])
      if (h > 34) throw Error('Giant tree')
    })
  }
  expect(seen).toBeGreaterThan(20000)
  // Woods are rejected by area as well, not by luck of the draw.
  for (const t of targets) expect(openGround(t.x!, t.z!)).toBe(true)
})

it('plants the same trees from every direction and for the same seed', () => {
  const list = (f: Forest) => {
    const near: string[] = []
    f.each((x, y, z, h) => {
      if (Math.hypot(x - 600, z + 8000) < 500) near.push([x, y, z, h].map((v) => v.toFixed(2)).join())
    })
    return near.sort()
  }
  const a = settle(forest(), 600, -8000)
  const b = settle(settle(settle(forest(), 0, 0), 3000, -9000), 600, -8000)
  const c = settle(forest(), 600, -8000)
  expect(list(a).length).toBeGreaterThan(500)
  expect(list(b)).toEqual(list(a))
  expect(list(c)).toEqual(list(a))
})

// Every tree mesh is drawn as a whole. 7600 trees of 20 triangles came before,
// a third of them in Performance. Limits of the work package: 5 % and 20 % of
// the smallest measured scene, 97,000 and 238,000 triangles.
it.each([
  ['Performance', true, 50660 + 4800],
  ['Balanced', false, 152000 + 47000],
] as const)('stays within the triangle budget of %s over the whole valley', (_, simple, limit) => {
  const f = forest()
  let most = 0
  for (let z = -15500; z <= 7500; z += 1150)
    for (const x of [-3600, -1500, 0, 1500, 3600]) {
      settle(f, x, z, simple)
      const [near, far] = f.meshes.map((m) => m.geometry.instanceCount)
      const budget = simple ? treeBudget.simple : treeBudget.full
      // A full buffer would cut off trees and make them pop.
      expect(near).toBeLessThan(budget.near)
      expect(far).toBeLessThan(budget.far)
      most = Math.max(most, near * treeTriangles.near + far * treeTriangles.far)
    }
  expect(most).toBeLessThanOrEqual(limit)
  expect(f.meshes).toHaveLength(2)
  expect(f.meshes.map((m) => m.geometry.index!.count / 3)).toEqual([treeTriangles.near, treeTriangles.far])
})

it('never lets a tree appear or vanish at visible size in a fast low pass', () => {
  for (const simple of [true, false]) {
    const f = settle(forest(), 0, -3000, simple)
    const shown = () => {
      const now = new Map<string, number>()
      f.each((x, _y, z, _h, range) => now.set(x.toFixed(2) + '/' + z.toFixed(2), range))
      return now
    }
    let before = shown(),
      z = -3000
    // 300 m/s at 60 frames per second, half a millisecond of work in each.
    for (let frame = 0; frame < 900; frame++) {
      z -= 5
      if (!f.update(0, z, simple, 0.5)) continue
      const after = shown()
      for (const [a, b] of [
        [before, after],
        [after, before],
      ])
        for (const [key, range] of a)
          if (!b.has(key)) {
            const [x, tz] = key.split('/').map(Number)
            // At the full range the shader has shrunk the tree to nothing.
            if (Math.hypot(x, tz - z) < range) throw Error('Tree pops at ' + key)
          }
      before = after
    }
  }
}, 30000)

it('dims and shrinks the runway lamps with distance, every second one first', () => {
  let previous = lampFade(0)
  expect(previous).toEqual({ size: 1, alpha: 1 })
  for (let d = 250; d <= 9000; d += 250) {
    const lamp = lampFade(d)
    expect(lamp.size).toBeLessThanOrEqual(previous.size)
    expect(lamp.alpha).toBeLessThanOrEqual(previous.alpha)
    expect(lampFade(d, true).alpha).toBeLessThanOrEqual(lamp.alpha)
    previous = lamp
  }
  expect(lampFade(6000).size).toBeLessThan(0.6)
  expect(lampFade(6000).alpha).toBeLessThan(0.5)
  expect(lampFade(6000).alpha).toBeGreaterThan(0.1)
  expect(lampFade(6000, true).alpha).toBe(0)
  const shader = {
    uniforms: {},
    vertexShader: T.ShaderLib.points.vertexShader,
    fragmentShader: T.ShaderLib.points.fragmentShader,
  }
  lampMaterial(new T.Texture()).onBeforeCompile(shader as never, undefined as never)
  expect(shader.vertexShader).not.toContain('gl_PointSize = size;')
  expect(shader.fragmentShader).toContain('lampGlow')
})

it('hides stars behind the banks of clouds', () => {
  const cover = starCover()
  // Look at every bank from below. Its centre is hidden, the opposite sky is not.
  cover.update(0, 400, -7000, 12, 36, false)
  expect(cover.count).toBeGreaterThan(3)
  for (let i = 0; i < cover.count; i++) {
    const c = cover.centres[i]
    expect(cover.at(c.x, c.y, c.z)).toBe(0)
  }
  let clear = 0
  for (let i = 0; i < 400; i++) {
    const y = 0.1 + (0.9 * i) / 400,
      r = Math.sqrt(1 - y * y)
    if (cover.at(Math.cos(i) * r, y, Math.sin(i) * r) > 0.99) clear++
  }
  expect(clear).toBeGreaterThan(150)
  const first = cover.centres.slice(0, cover.count).map((c) => c.toArray())
  cover.update(0, 400, -7000, 90, 36, false)
  cover.update(0, 400, -7000, 12, 36, false)
  expect(cover.centres.slice(0, cover.count).map((c) => c.toArray())).toEqual(first)
})
