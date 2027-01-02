import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { glazing } from '../src/aircraft/glazing'
import { groundShadow } from '../src/aircraft/groundShadow'
import { reflectionStep } from '../src/aircraft/skyReflection'
import type { FlightState } from '../src/contracts'
import type { Day } from '../src/missions'
import { cloudBudget, cloudLayout } from '../src/world/clouds'
import { approachCity } from '../src/world/germany'
import { lightDirection, outdoorLighting, skyColors } from '../src/world/lighting'
import { canopyWeather, rainfall } from '../src/world/rain'
import { frontPeriod, frontShader, gloomAt, storedWeather, weatherAt } from '../src/world/weatherFront'

const cruise = 205
// Weather every `step` seconds on a straight flight, heading clockwise from north.
function fly(x: number, z: number, heading: number, seconds: number, step = 0.1, speed = cruise) {
  return Array.from({ length: Math.round(seconds / step) }, (_, i) => {
    const time = i * step
    return {
      time,
      ...weatherAt(
        x + Math.sin((heading * Math.PI) / 180) * speed * time,
        z - Math.cos((heading * Math.PI) / 180) * speed * time,
        time,
      ),
    }
  })
}

describe('weather front', () => {
  it('stays between 0 and 1 and offers dry, cloudy and rainy places', () => {
    let dry = 0,
      wet = 0,
      count = 0
    for (let x = -360000; x <= 360000; x += 7300)
      for (let z = -480000; z <= 480000; z += 7300) {
        const { cover, rain } = weatherAt(x, z, 5400)
        if (!(cover >= 0 && cover <= 1 && rain >= 0 && rain <= cover)) throw Error(`${cover} ${rain}`)
        count++
        if (cover === 0) dry++
        if (rain === 1) wet++
      }
    expect(dry / count).toBeGreaterThan(0.6)
    expect(wet / count).toBeGreaterThan(0.02)
  })

  it('clouds over within about 20 to 40 s on the usual northbound course, before the rain', () => {
    let fronts = 0
    for (let x = -300000; x <= 300000; x += 24000) {
      const flight = fly(x, 300000, 0, 1400)
      for (let i = 1; i < flight.length; i++) {
        if (flight[i - 1].cover > 0 || flight[i].cover === 0) continue
        const full = flight.findIndex((w, j) => j > i && w.cover === 1)
        const drops = flight.findIndex((w, j) => j > i && w.rain > 0)
        if (full < 0 || drops < 0) continue
        fronts++
        const seconds = flight[full].time - flight[i].time
        expect(seconds).toBeGreaterThan(18)
        expect(seconds).toBeLessThan(42)
        expect(flight[drops].cover).toBeGreaterThan(0.4)
        expect(flight[drops].time - flight[i].time).toBeGreaterThan(8)
      }
    }
    expect(fronts).toBeGreaterThan(25)
  })

  it('returns to clear sky behind the rain', () => {
    const flight = fly(0, 200000, 0, 900, 1)
    const core = flight.findIndex((w) => w.rain === 1)
    expect(core).toBeGreaterThan(0)
    expect(flight.slice(core).some((w) => w.cover === 0)).toBe(true)
  })

  it('changes by less than 1 % between two frames, even at top speed', () => {
    let largest = 0
    for (const heading of [0, 70, 150, 260]) {
      const flight = fly(12000, 90000, heading, 500, 1 / 60, 640)
      for (let i = 1; i < flight.length; i++)
        largest = Math.max(
          largest,
          Math.abs(flight[i].cover - flight[i - 1].cover),
          Math.abs(flight[i].rain - flight[i - 1].rain),
        )
    }
    expect(largest).toBeGreaterThan(0)
    expect(largest).toBeLessThan(0.01)
  })

  it('drifts with the clouds and gives the same answer for the same time', () => {
    const places = Array.from({ length: 200 }, (_, i) => [i * 3100 - 300000, 250000 - i * 2300])
    const before = places.map(([x, z]) => weatherAt(x, z, 40))
    places.forEach(([x, z]) => weatherAt(x, z, 9000))
    expect(places.map(([x, z]) => weatherAt(x, z, 40))).toEqual(before)
    places.forEach(([x, z], i) => {
      const later = weatherAt(x + 6.4 * 600, z + 1.1 * 600, 640)
      expect(later.cover).toBeCloseTo(before[i].cover, 6)
      expect(later.rain).toBeCloseTo(before[i].rain, 6)
    })
    expect(before.some((w) => w.cover > 0 && w.cover < 1)).toBe(true)
  })

  it('has an irregular edge and repeats far apart', () => {
    // First cloud north of a west-east line, every 4 km.
    const edge = Array.from({ length: 30 }, (_, i) => {
      for (let z = 0; z > -2 * frontPeriod; z -= 50)
        if (weatherAt(i * 4000, z + 50, 0).cover === 0 && weatherAt(i * 4000, z, 0).cover > 0) return z
      throw Error('No front')
    })
    const steps = edge.slice(1).map((z, i) => z - edge[i])
    const typical = steps.filter((d) => Math.abs(d) < 15000)
    expect(Math.max(...typical) - Math.min(...typical)).toBeGreaterThan(1500)
    expect(frontPeriod).toBeGreaterThanOrEqual(60000)
  })

  it('shows the first front ahead of the default start over Berlin', () => {
    const { x, z } = approachCity('Berlin')
    const flight = fly(x, z, 0, 240)
    expect(flight[0].cover).toBe(0)
    const entry = flight.find((w) => w.cover > 0)!.time
    expect(entry).toBeGreaterThan(30)
    expect(entry).toBeLessThan(110)
  })

  it('uses the same outline in the shaders', () => {
    const body = frontShader.match(/float frontDepth\(float x,float z,float t\)\{([^}]*)\}/)![1]
    const depth = new Function(
      'x',
      'z',
      't',
      'sin',
      'abs',
      'floor',
      body.replace(/\bfloat /g, 'let '),
    ) as (...args: unknown[]) => number
    const ramps = [...frontShader.matchAll(/smoothstep\(([\d.]+),([\d.]+),d\)/g)].map((m) =>
      m.slice(1).map(Number),
    )
    expect(ramps).toHaveLength(2)
    for (let i = 0; i < 400; i++) {
      const x = i * 1700 - 340000,
        z = 450000 - i * 2100,
        time = i * 11
      const d = depth(x, z, time, Math.sin, Math.abs, Math.floor)
      const { cover, rain } = weatherAt(x, z, time)
      expect(T.MathUtils.smoothstep(d, ramps[0][0], ramps[0][1])).toBeCloseTo(cover, 6)
      expect(T.MathUtils.smoothstep(d, ramps[1][0], ramps[1][1])).toBeCloseTo(rain, 6)
    }
  })

  it('lets the light return above the clouds', () => {
    expect(gloomAt(0.7, 500)).toBe(0.7)
    expect(gloomAt(1, 3000)).toBeGreaterThan(0.1)
    expect(gloomAt(1, 3000)).toBeLessThan(0.9)
    expect(gloomAt(1, 4500)).toBe(0)
  })
})

it('reads options saved before the front existed', () => {
  expect(storedWeather({ rain: true })).toBe('rain')
  expect(storedWeather({ rain: false })).toBe('dry')
  expect(storedWeather({})).toBe('dry')
  expect(storedWeather({ rain: true, weather: 'dry' })).toBe('dry')
  expect(storedWeather({ weather: 'changeable' })).toBe('changeable')
  expect(storedWeather({ weather: 'hail' })).toBe('dry')
})

describe('light under the front', () => {
  const sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight()
  const measure = (mode: Day, gloom?: number) => {
    outdoorLighting(sun, ambient, mode, gloom)
    const { upper, lower } = skyColors(mode, gloom)
    return [sun.intensity, ambient.intensity, ...upper.toArray(), ...lower.toArray()]
  }
  it('fades from clear day to a sky darker than steady rain without a step', () => {
    expect(measure('day', 0)).toEqual(measure('day'))
    measure('day', 1).forEach((v, i) => expect(v).toBeLessThan(measure('overcast')[i]))
    for (const mode of ['day', 'sunset', 'night'] as const)
      for (let g = 0; g < 1; g += 0.01) {
        const a = measure(mode, g),
          b = measure(mode, g + 0.01)
        a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(0.03))
      }
  })
  it('dims the sun and keeps its direction at every time of day', () => {
    for (const mode of ['day', 'sunset', 'night'] as const) {
      const clear = measure(mode, 0)[0]
      expect(measure(mode, 1)[0]).toBeLessThan(clear * 0.5)
      expect(sun.position.clone().normalize().distanceTo(lightDirection(mode))).toBeLessThan(1e-8)
    }
  })
  it('leaves an overcast day as it is', () => {
    expect(measure('overcast', 1)).toEqual(measure('overcast'))
  })
  it('renews the reflection of the sky in a few steps only', () => {
    const steps = new Set(Array.from({ length: 1001 }, (_, i) => reflectionStep(i / 1000)))
    expect(steps.size).toBeLessThanOrEqual(5)
    expect(steps.has(0) && steps.has(1)).toBe(true)
  })
  it('greys the canopy from outside gradually', () => {
    const glass = glazing(),
      u = glass.material.uniforms
    glass.setSky('day', false, false, 0.5)
    expect(u.overcast.value).toBe(0.5)
    expect(u.skyline.value).toEqual(skyColors('day', 0.5).lower)
    glass.setSky('day')
    expect(u.overcast.value).toBe(0)
    expect(u.skyline.value).toEqual(skyColors('day').lower)
  })
})

it('gives every cloud bank the weather of its own place', () => {
  const layout = cloudLayout()
  const { x, z: south } = approachCity('Berlin')
  // Just outside the front, within the 15.8 km at which the flat clouds fade.
  const z = south - 10000
  for (const volumes of [false, true]) {
    const banks = structuredClone(layout(x, 1500, z, 30, 'day', cloudBudget.Ultra, volumes, true))
    const calm = structuredClone(layout(x, 1500, z, 30, 'day', cloudBudget.Ultra, volumes))
    expect(banks.some((b) => b.grey > 0.9)).toBe(true)
    expect(banks.some((b) => b.grey === 0)).toBe(true)
    for (const b of banks) {
      const { cover, rain } = weatherAt(x + b.dx, z + b.dz, 30)
      expect(b.grey).toBeCloseTo(cover, 6)
      expect(b.dark).toBeCloseTo(rain, 6)
      const same = calm.find((c) => c.index === b.index && c.dx === b.dx && c.dz === b.dz)
      // Cards fade with their distance, which depends on the height as well.
      if (same) expect(b.dy).toBeCloseTo(same.dy - 820 * cover, 3)
    }
    expect(calm.every((b) => b.grey === 0 && b.dark === 0)).toBe(true)
    expect(
      layout(x, 1500, z, 30, 'overcast', cloudBudget.Ultra, volumes).every(
        (b) => b.grey === 1 && b.dark === 0,
      ),
    ).toBe(true)
  }
})

it('thins out drops, haze and beads on the canopy with the rain', () => {
  const scene = new T.Scene()
  const fog = (scene.fog = new T.FogExp2(0xaaaaaa, 0.0001))
  const rain = rainfall(scene)
  const drops = scene.children[0] as T.LineSegments<T.BufferGeometry, T.LineBasicMaterial>
  const s = { x: 0, y: 400, z: 0, time: 3, heading: 0, speed: 200, verticalSpeed: 0 } as FlightState
  const at = (amount: number) => {
    fog.density = 0.0001
    rain.configure(amount)
    rain.update(s, new T.PerspectiveCamera(), false, false)
    return { visible: drops.visible, opacity: drops.material.opacity, haze: fog.density }
  }
  expect(at(0).visible).toBe(false)
  expect(at(0).haze).toBe(0.0001)
  const half = at(0.5),
    full = at(1)
  expect(half.visible && full.visible).toBe(true)
  expect(half.opacity).toBeCloseTo(full.opacity / 2)
  expect(half.haze).toBeCloseTo((0.0001 + full.haze) / 2)
  const glass = new T.Vector3()
  expect(canopyWeather(glass, 0.5, s).x).toBeCloseTo(0.5)
  expect(canopyWeather(glass, 0, s)).toEqual(new T.Vector3())
})

it('fades the shadow of the jet under the front', () => {
  const scene = new T.Scene(),
    shadow = groundShadow(scene)
  const mesh = scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  const strength = (height: number, gloom: number) => {
    shadow.configure('day', false, gloom)
    shadow.update({ x: 0, y: height, z: 0, heading: 0, pitch: 0, roll: 0 } as FlightState, () => 0)
    return mesh.visible ? mesh.material.opacity : 0
  }
  const high = [0, 0.25, 0.5, 0.75, 1].map((g) => strength(120, g))
  expect(high[0]).toBeCloseTo(0.52, 2)
  for (let i = 1; i < high.length; i++) expect(high[i]).toBeLessThan(high[i - 1])
  expect(high[4]).toBe(0)
  expect(strength(2, 1)).toBeCloseTo(0.19, 2)
})
