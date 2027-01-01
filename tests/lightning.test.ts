import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { thunderTone } from '../src/audio'
import { canopy } from '../src/cockpit/finish'
import { cloudVolume } from '../src/world/cloudVolume'
import { skyDome } from '../src/world/sky'
import { outdoorLighting } from '../src/world/lighting'
import {
  boltPath,
  flashAt,
  flashLight,
  lightning,
  onset,
  strikesNear,
  thunderclaps,
  type Strike,
} from '../src/world/lightning'
import { frontPeriod, weatherAt } from '../src/world/weatherFront'
import type { Day } from '../src/missions'

const slots = 1500
// The middle of a front at time zero, found the way a pilot would.
function insideFront(x = 0) {
  for (let z = -frontPeriod; z < frontPeriod; z += 400) {
    if (weatherAt(x, z, 0).rain < 1) continue
    let end = z
    while (weatherAt(x, end, 0).rain === 1) end += 100
    return { x, z: (z + end) / 2 }
  }
  throw Error('No front')
}
const storm = insideFront()
const copy = (list: readonly Strike[]) => list.map((s) => ({ ...s }))
const key = (s: Strike) => [s.time, s.x, s.z].join(' ')
const flight = (time: number) => ({ x: storm.x + 40 * time, y: 900, z: storm.z - 205 * time, time })

describe('lightning', () => {
  it('repeats the same strikes for the same time, in any order of playback', () => {
    const forwards = Array.from({ length: slots }, (_, i) => copy(strikesNear(i, storm.x, storm.z)))
    for (let i = slots - 1; i >= 0; i--) expect(strikesNear(i, storm.x, storm.z)).toEqual(forwards[i])
    expect(forwards.flat().length).toBeGreaterThan(200)
    expect(new Set(forwards.flat().map(key)).size).toBe(forwards.flat().length)
  })

  it('shows two aircraft in the same area the same strikes', () => {
    let shared = 0
    for (let i = 0; i < 400; i++) {
      const here = new Set(strikesNear(i, storm.x, storm.z).map(key))
      for (const s of strikesNear(i, storm.x + 9000, storm.z + 4000))
        if (Math.hypot(s.x - storm.x, s.z - storm.z) < 15000) {
          expect(here.has(key(s))).toBe(true)
          shared++
        }
    }
    expect(shared).toBeGreaterThan(40)
  })

  it('strikes only in the heavy rain of a front', () => {
    let count = 0
    for (let x = -300000; x <= 300000; x += 30000)
      for (let z = -400000; z <= 400000; z += 20000)
        for (let i = 2000; i < 2012; i++)
          for (const s of strikesNear(i, x, z)) {
            expect(weatherAt(s.x, s.z, s.time).rain).toBeGreaterThan(0.9)
            count++
          }
    expect(count).toBeGreaterThan(1000)
  })

  it('stays dark far away from a front', () => {
    // Halfway between two fronts.
    const clear = { x: storm.x, z: storm.z + frontPeriod / 2 / 0.866 }
    for (let t = 0; t < 400; t += 0.05) expect(flashAt(clear.x, 900, clear.z, t).glow).toBe(0)
  })

  it('flashes several times a minute inside a front, and some strikes show a channel', () => {
    let near = 0,
      channels = 0
    for (let i = 0; i < slots; i++)
      for (const s of strikesNear(i, storm.x + 6.4 * onset(i), storm.z + 1.1 * onset(i)))
        if (Math.hypot(s.x - storm.x - 6.4 * s.time, s.z - storm.z - 1.1 * s.time) < 12000) {
          near++
          channels += Number(s.channel)
        }
    const perMinute = near / (onset(slots) / 60)
    expect(perMinute).toBeGreaterThan(6)
    expect(perMinute).toBeLessThan(20)
    expect(channels / near).toBeGreaterThan(0.25)
    expect(channels / near).toBeLessThan(0.6)
  })

  it('changes brightness at most twice within any second', () => {
    // Each rise and each fall counts once, whatever its size.
    const step = 1 / 240
    const changes: number[] = []
    let previous = 0,
      direction = 0,
      peak = 0
    for (let i = 0; i < 600 / step; i++) {
      const t = i * step
      // Circle below the front, which drifts on with the wind.
      const glow = flashAt(
        storm.x + 6.4 * t + 3000 * Math.sin(t / 15),
        900,
        storm.z + 1.1 * t + 3000 * Math.cos(t / 15),
        t,
      ).glow
      const now = Math.sign(glow - previous)
      if (now !== direction && now !== 0) changes.push(t)
      direction = now
      previous = glow
      peak = Math.max(peak, glow)
    }
    expect(peak).toBeGreaterThan(0.5)
    expect(peak).toBeLessThanOrEqual(1)
    expect(changes.length).toBeGreaterThan(100)
    for (let i = 2; i < changes.length; i++) expect(changes[i] - changes[i - 2]).toBeGreaterThan(1)
  })

  it('never lights the scene beyond a clear day', () => {
    const sun = new T.DirectionalLight(),
      ambient = new T.HemisphereLight()
    outdoorLighting(sun, ambient, 'day')
    const noon = sun.intensity + ambient.intensity
    for (const mode of ['day', 'sunset', 'night', 'overcast'] as Day[])
      for (const gloom of [0, 0.5, 1]) {
        outdoorLighting(sun, ambient, mode, gloom)
        expect(flashLight(mode, 1)).toBeGreaterThan(0)
        expect(flashLight(mode, 0)).toBe(0)
        // Above the clouds the flash meets the full sun, which needs no more.
        if (gloom === 1)
          expect(sun.intensity + ambient.intensity + flashLight(mode, 1)).toBeLessThan(noon)
      }
  })
})

describe('without a thunderstorm', () => {
  // A new Vector4 starts with w = 1, which would be a lasting flash.
  it('keeps sky, clouds and canopy dark', () => {
    const load = T.TextureLoader.prototype.load
    T.TextureLoader.prototype.load = () => new T.Texture()
    try {
      const root = new T.Group()
      cloudVolume(root, 4)
      const tex = new T.Texture()
      const { mesh, flash } = canopy(tex, tex, tex, { value: 1 }, { value: new T.Vector3() })
      expect(flash.value.w).toBe(0)
      for (const m of [skyDome().mesh, mesh, root.children[0] as T.Mesh])
        expect((m.material as T.ShaderMaterial).uniforms.flash.value.toArray()).toEqual([0, 0, 0, 0])
    } finally {
      T.TextureLoader.prototype.load = load
    }
  })
})

describe('thunder', () => {
  it('arrives after the distance divided by 343 m/s', () => {
    const claps = thunderclaps()
    const pending = new Map<string, number>()
    let heard = 0
    for (let t = 0; t < 300; t += 0.02) {
      for (const clap of claps({ ...storm, time: t })) {
        const distance = Math.hypot(clap.x - storm.x, clap.z - storm.z)
        expect(clap.distance).toBeCloseTo(distance, 6)
        expect(t - clap.time).toBeGreaterThanOrEqual(distance / 343)
        expect(t - clap.time).toBeLessThan(distance / 343 + 0.021)
        expect(pending.has(key(clap))).toBe(false)
        pending.set(key(clap), t)
        heard++
      }
    }
    expect(heard).toBeGreaterThan(20)
  })

  it('plays again after rewinding, without repeating what has already passed', () => {
    const claps = thunderclaps()
    const play = (from: number, to: number) => {
      const heard: string[] = []
      for (let t = from; t < to; t += 0.05) heard.push(...claps(flight(t)).map(key))
      return heard
    }
    const first = play(0, 60)
    expect(first.length).toBeGreaterThan(3)
    expect(play(0, 60)).toEqual(first)
    // Joining in the middle brings the thunder that is still on its way.
    const late = play(30, 60)
    expect(late.length).toBeGreaterThan(0)
    expect(first.slice(-late.length)).toEqual(late)
  })

  it('grows quieter and duller with distance', () => {
    let previous = thunderTone(0, 1)
    expect(previous.gain).toBeLessThanOrEqual(1)
    for (let d = 500; d <= 18000; d += 500) {
      const tone = thunderTone(d, 1)
      expect(tone.gain).toBeLessThan(previous.gain)
      expect(tone.cutoff).toBeLessThan(previous.cutoff)
      previous = tone
    }
    expect(previous.gain).toBeLessThan(0.1)
    expect(previous.cutoff).toBeGreaterThan(40)
    expect(thunderTone(2000, 0.5).gain).toBeLessThan(thunderTone(2000, 1).gain)
  })
})

describe('lightning channel', () => {
  it('runs without gaps from the clouds to the ground and branches on the way', () => {
    const { points, count } = boltPath(0.37, 210)
    expect(count).toBeGreaterThan(30)
    // Start xyz, width, end xyz, brightness per segment.
    const at = (i: number, j: number) => points[i * 8 + j]
    const ends = new Set<string>()
    const place = (i: number, j: number) => [0, 1, 2].map((k) => at(i, j + k).toFixed(3)).join()
    let low = Infinity,
      high = -Infinity,
      branches = 0
    for (let i = 0; i < count; i++) {
      if (i && !ends.has(place(i, 0))) throw Error('Gap before segment ' + i)
      if (i && place(i, 0) !== place(i - 1, 4)) branches++
      ends.add(place(i, 4))
      low = Math.min(low, at(i, 5))
      high = Math.max(high, at(i, 1))
    }
    expect(low).toBeCloseTo(210, 3)
    expect(high).toBeGreaterThan(1500)
    expect(branches).toBeGreaterThanOrEqual(3)
    expect(Array.from(boltPath(0.37, 210).points)).toEqual(Array.from(points))
  })

  it('draws one mesh only while a channel glows and nothing when switched off', () => {
    const scene = new T.Scene(),
      light = new T.Vector4()
    const effect = lightning(scene, light)
    const meshes: T.Mesh[] = []
    scene.traverse((o) => o instanceof T.Mesh && meshes.push(o))
    expect(meshes).toHaveLength(1)
    const bolt = meshes[0]
    expect(bolt.visible).toBe(false)
    let shown = 0,
      dark = 0
    for (let t = 0; t < 60; t += 0.05) {
      const s = { ...storm, y: 900, time: t }
      const glow = effect.update(s, true, () => 50)
      if (light.w === 0) expect(bolt.visible).toBe(false)
      expect(glow === 0).toBe(light.w === 0)
      if (bolt.visible) {
        shown++
        // Relative to the aircraft, as the whole scene is.
        expect(bolt.position.x).toBeCloseTo(light.x, 3)
        expect(bolt.position.z).toBeCloseTo(light.z, 3)
        expect(bolt.position.y).toBeCloseTo(-900, 3)
      } else dark++
    }
    expect(shown).toBeGreaterThan(5)
    expect(dark).toBeGreaterThan(shown)
    for (let t = 0; t < 60; t += 0.05) {
      expect(effect.update({ ...storm, y: 900, time: t }, false, () => 50)).toBe(0)
      expect(light.w).toBe(0)
      expect(bolt.visible).toBe(false)
    }
  })
})
