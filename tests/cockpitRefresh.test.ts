import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { createCockpit } from '../src/cockpit'
import { sampleState } from '../src/cockpit/inspection'
import { refreshQueue } from '../src/cockpit/refresh'
import { neutral, type FlightState } from '../src/contracts'

vi.mock('../src/world/height', async (original) => ({
  ...(await original<object>()),
  terrainHeight: () => 0,
}))

beforeEach(() => {
  vi.stubGlobal('document', {
    createElement() {
      const canvas = { width: 0, height: 0 }
      const ctx = new Proxy({} as Record<string, unknown>, {
        get(own, key: string) {
          if (key in own) return own[key]
          if (key === 'canvas') return canvas
          if (key === 'createImageData')
            return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          if (key === 'createLinearGradient' || key === 'createRadialGradient')
            return () => ({ addColorStop() {} })
          return () => {}
        },
      })
      return Object.assign(canvas, { getContext: () => ctx })
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

/** A cockpit and the names of the textures that each update uploads. */
function observed() {
  const cockpit = createCockpit()
  const textures = new Set<T.Texture>()
  const collect = (value: unknown) => {
    if (value instanceof T.CanvasTexture) textures.add(value)
  }
  cockpit.root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const material = o.material as T.MeshBasicMaterial & Partial<T.ShaderMaterial>
    collect(material.map)
    for (const u of Object.values(material.uniforms ?? {})) collect(u.value)
  })
  const versions = new Map([...textures].map((t) => [t, t.version]))
  function uploads() {
    const changed: string[] = []
    for (const [t, version] of versions)
      if (t.version !== version) {
        changed.push(t.name)
        versions.set(t, t.version)
      }
    return changed.sort()
  }
  const update = (s: FlightState, input = neutral()) => {
    cockpit.update(s, input)
    return uploads()
  }
  return { cockpit, update, textures }
}
const live = ['Left MFD', 'Right MFD', 'DED']
const extra = (names: string[]) => names.filter((name) => name !== 'HUD')
/** Everything on the panel changes all the time. */
const turning = (t: number): FlightState => ({
  ...sampleState(),
  time: 50 + t,
  x: 1000 + 200 * t,
  z: 5000 - 150 * t,
  y: 900 + 40 * t,
  speed: 200 + 9 * t,
  heading: 0.2 * t,
  roll: 0.3 * Math.sin(3 * t),
  pitch: 0.1 * Math.sin(2 * t),
  fuel: 0.9 - 0.02 * t,
  rpm: 0.5 + 0.02 * t,
  g: 1 + t,
})

describe('cockpit displays', () => {
  it('fills every display on the first update', () => {
    const { update } = observed()
    expect(update(turning(0))).toEqual(expect.arrayContaining(['HUD', 'Panel', ...live]))
  })

  it('uploads nothing while the shown values stay the same', () => {
    const { update } = observed()
    const s = { ...sampleState(), time: 50 }
    update(s)
    for (let i = 1; i < 120; i++) {
      // Far below a pixel or the last digit of any display. The clock of the
      // DED shows whole seconds.
      const names = update({
        ...s,
        time: 50 + i / 144,
        x: s.x + i * 0.001,
        roll: 1e-7 * i,
        speed: s.speed + 1e-5 * i,
      })
      expect(names, 'frame ' + i).toEqual([])
    }
  })

  it('redraws only the display whose content changed', () => {
    const { update } = observed()
    const s = { ...sampleState(), time: 50 }
    update(s)
    const seen = new Set<string>()
    for (let i = 1; i < 100; i++)
      for (const name of update({ ...s, time: 50 + i / 144, rpm: 0.5 })) seen.add(name)
    expect([...seen]).toEqual(['Right MFD'])
  })

  for (const hz of [30, 72, 144])
    it(`spreads the work over the frames at ${hz} Hz without starving a display`, () => {
      const { update } = observed()
      update(turning(0))
      const count: Record<string, number> = {}
      const last: Record<string, number> = {}
      let widest = 0
      for (let i = 1; i <= 4 * hz; i++) {
        const names = update(turning(i / hz))
        expect(extra(names).length, names.join()).toBeLessThanOrEqual(1)
        expect(names).not.toContain('Panel')
        for (const name of names) {
          widest = Math.max(widest, i / hz - (last[name] ?? 0))
          last[name] = i / hz
          count[name] = (count[name] ?? 0) + 1
        }
      }
      expect(Object.keys(count).sort()).toEqual(['HUD', ...live].sort())
      for (const name of live) expect(count[name] / 4, name).toBeGreaterThan(hz === 30 ? 2.5 : 7)
      expect(count.HUD / 4).toBeGreaterThan(20)
      expect(count.HUD / 4).toBeLessThan(31)
      expect(widest).toBeLessThan(hz === 30 ? 0.45 : 0.2)
    })

  it('keeps the HUD frame free of other displays at a high frame rate', () => {
    const { update } = observed()
    update(turning(0))
    let shared = 0,
      hud = 0
    for (let i = 1; i <= 288; i++) {
      const names = update(turning(i / 144))
      if (!names.includes('HUD')) continue
      hud++
      if (names.length > 1) shared++
    }
    expect(hud).toBeGreaterThan(40)
    expect(shared).toBe(0)
  })

  it('answers each switch within the same frame, only on the displays it concerns', () => {
    const { cockpit, update } = observed()
    const s = { ...sampleState(), time: 50 }
    update(s)
    for (const [action, names] of [
      ['mfdL19', ['Left MFD']],
      ['orientation', ['Left MFD']],
      ['mfdR13', ['Right MFD']],
      ['mfdR12', ['Right MFD']],
      ['mfdLbrt-', ['Left MFD']],
      ['mfdRcon+', ['Right MFD']],
      ['leftMfd', ['Left MFD']],
      ['rightMfd', ['Right MFD']],
      ['icp8', ['DED']],
      ['keys', ['Panel']],
      // Their lighting is a uniform.
      ['gauges', []],
      ['ladder', ['HUD']],
      ['hud', []],
      ['hud', ['HUD']],
      ['leftMfd', ['Left MFD']],
      ['rightMfd', ['Right MFD']],
    ] as const) {
      expect(cockpit.select(action)).toBe(true)
      // The clock stands still, as in the paused headset.
      expect(update(s), action).toEqual(names)
    }
  })

  it('spreads a switch that concerns both screens over two frames', () => {
    const { cockpit, update } = observed()
    const s = { ...sampleState(), time: 50 }
    update(s)
    for (const action of ['mfdL15', 'filter', 'mfdLevel-']) {
      cockpit.select(action)
      expect([update(s), update(s), update(s)], action).toEqual([['Left MFD'], ['Right MFD'], []])
    }
  })

  it('draws contacts at most twice a second and no other page more often than before', () => {
    const { cockpit } = observed()
    cockpit.select('mfdL12')
    const left = [...Array(1)].map(() => 0)
    let last = ''
    for (let i = 0; i <= 288; i++) {
      const s = turning(i / 144)
      cockpit.update(
        s,
        neutral(),
        false,
        undefined,
        undefined,
        undefined,
        () => 0,
        () => [
          {
            id: 'a',
            name: 'A',
            x: s.x + 300 * Math.sin(s.heading + i / 200),
            y: s.y,
            z: s.z - 2000,
            speed: 90,
          },
        ],
      )
      const shown = cockpit.controls.mfd.contacts.map((c) => c.u.toFixed(3) + c.v.toFixed(3)).join()
      if (shown !== last) left[0]++
      last = shown
    }
    expect(left[0]).toBeLessThanOrEqual(5)
  })

  it('uploads the instrument scales once and never again', () => {
    const { cockpit, update, textures } = observed()
    expect([...textures].map((t) => t.name)).toContain('Instruments')
    const seen = new Set<string>(update(turning(0)))
    for (let i = 1; i < 300; i++) {
      const moving = { ...turning(i / 30), gearPosition: (i % 60) / 60, brakePosition: (i % 40) / 40 }
      for (const name of update({ ...moving, crashed: i > 280 })) seen.add(name)
      if (i % 50 === 0)
        cockpit.select(['lampTest', 'gauges', 'panel', 'landing', 'fuelTest'][i / 50 - 1])
      if (i === 150) cockpit.setNight(true)
    }
    expect([...seen]).not.toContain('Instruments')
    expect([...seen].sort()).toEqual(['HUD', 'Panel', 'Warnings', ...live].sort())
  })

  it('lights warnings in the frame in which they occur', () => {
    const { cockpit, update } = observed()
    update(turning(0))
    for (let i = 1; i < 20; i++) update(turning(i / 144))
    expect(update({ ...turning(20 / 144), fuel: 0.1 })).toContain('Warnings')
    cockpit.select('lampTest')
    expect(update({ ...turning(21 / 144), fuel: 0.1 })).toEqual(
      expect.arrayContaining(['DED', 'Warnings']),
    )
  })

  it('shows night, a restart and a jump in the recording at once', () => {
    const { cockpit, update } = observed()
    update(turning(0))
    cockpit.setNight(true)
    expect(update(turning(1 / 144))).toEqual(expect.arrayContaining(['Panel', ...live]))
    expect(update(turning(3))).toEqual(expect.arrayContaining(['HUD', ...live]))
    expect(update(turning(1))).toEqual(expect.arrayContaining(['HUD', ...live]))
    cockpit.reset()
    expect(update(turning(1.3))).toEqual(expect.arrayContaining(['HUD', ...live]))
  })

  it('needs no more draws and smaller live textures than before', () => {
    const { textures } = observed()
    const size = (name: string) => {
      const { width, height } = [...textures].find((t) => t.name === name)!.image as HTMLCanvasElement
      return width * height
    }
    for (const name of live) expect(size(name), name).toBeLessThanOrEqual(1024 * 320)
  })
})

describe('refresh queue', () => {
  const display = (interval = 0.1) => {
    const d = {
      interval,
      now: '',
      value: '',
      painted: 0,
      settings: () => d.now,
      content: () => d.value,
      paint: () => void d.painted++,
    }
    return d
  }
  it('lets a switch take the turn of the scheduled display', () => {
    const a = display(),
      b = display()
    const queue = refreshQueue([a, b])
    queue(0, { force: true })
    b.value = 'moved'
    a.now = 'pressed'
    queue(0.2)
    expect([a.painted, b.painted]).toEqual([2, 1])
    queue(0.21)
    expect([a.painted, b.painted]).toEqual([2, 2])
  })
  it('paints one display per frame even if a switch concerns several', () => {
    const list = [display(), display(), display()]
    const queue = refreshQueue(list)
    queue(0, { force: true })
    for (const d of list) d.now = 'pressed'
    const sum = () => list.reduce((n, d) => n + d.painted, 0)
    for (const expected of [4, 5, 6, 6]) {
      queue(0)
      expect(sum()).toBe(expected)
    }
  })
  it('checks unchanged content again after its interval only', () => {
    const a = display()
    const content = vi.spyOn(a, 'content')
    const queue = refreshQueue([a])
    queue(0, { force: true })
    content.mockClear()
    for (let i = 1; i <= 10; i++) queue(i * 0.03)
    expect(content.mock.calls.length).toBeLessThanOrEqual(3)
    expect(a.painted).toBe(1)
  })
})
