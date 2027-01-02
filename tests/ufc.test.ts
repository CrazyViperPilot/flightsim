import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { sampleState } from '../src/cockpit/inspection'
import { keys, ufc, type Key, type Plan } from '../src/cockpit/ufc'
import type { FlightState } from '../src/contracts'

const mile = 1852
const plan: Plan = {
  channel: 'TOWER',
  points: [
    { number: 1, name: 'ALPHA', group: 'CITY', x: 0, z: -10 * mile },
    { number: 2, name: 'BRAVO', group: 'CITY', x: 20 * mile, z: 0 },
    { number: 101, name: 'EDAA', group: 'AIRPORT', x: 0, z: 40 * mile },
    { number: 102, name: 'EDBB', group: 'AIRPORT', x: 0, z: 5 * mile },
  ],
  runways: [
    // Landing north on a field 20 m above the sea.
    { name: 'TEST 36', x: 0, z: 1500, height: 20, heading: 0, length: 3000 },
    { name: 'TEST 18', x: 0, z: -1500, height: 20, heading: Math.PI, length: 3000 },
  ],
}
const state = (change: Partial<FlightState> = {}): FlightState => ({
  ...sampleState(),
  time: 10,
  x: 0,
  y: 1000,
  z: 0,
  heading: 0,
  speed: 200,
  fuel: 0.8,
  grounded: false,
  ...change,
})
let u: ReturnType<typeof ufc>
const press = (...list: (Key | number)[]) => {
  for (const key of list) u.press(typeof key === 'number' ? (`icp${key}` as Key) : key)
}
const text = () => u.screen().lines.join('\n')
/** The characters that the display highlights. */
const field = () => {
  const { lines, field } = u.screen()
  return field && lines[field.line].slice(field.start, field.start + field.length)
}
beforeEach(() => {
  u = ufc(3800)
  u.load(plan)
  u.update(state())
})

it('is plain logic without Three.js', () => {
  expect(readFileSync('src/cockpit/ufc.ts', 'utf8')).not.toMatch(/from '(three|\.\/(displays|gauges))/)
})

it('always fills five lines of 24 characters, on every page and after every key', () => {
  u.weapons = true
  const seen = new Set<string>()
  for (const page of [
    [],
    [1],
    [2],
    [4],
    [5],
    [6],
    [7],
    [8],
    ['icpList', 2],
    ['icpList', 3],
    ['icpList'],
  ])
    for (const key of [undefined, ...Object.keys(keys)] as (Key | undefined)[]) {
      u.reset()
      u.update(state({ time: 359999, x: -380000, z: 490000, y: 15000, speed: 680, heading: -0.001 }))
      press(...(page as (Key | number)[]))
      if (key) press(key)
      seen.add(u.page)
      const { lines, field } = u.screen()
      expect(lines).toHaveLength(5)
      for (const line of lines) expect(line.length, `${u.page} "${line}"`).toBe(24)
      if (field) expect(field.start + field.length).toBeLessThanOrEqual(24)
    }
  expect([...seen].sort()).toEqual(
    ['ALOW', 'BNGO', 'CNI', 'CRUS', 'DATA', 'FIX', 'LIST', 'MARK', 'STPT', 'T-ILS', 'TIME'].sort(),
  )
})

describe('keys', () => {
  it('open their page while no field is active', () => {
    for (const [key, page] of [
      [1, 'T-ILS'],
      [2, 'ALOW'],
      [4, 'STPT'],
      [5, 'CRUS'],
      [6, 'TIME'],
      [7, 'MARK'],
      [8, 'FIX'],
    ] as const) {
      press('dcsRtn', key)
      expect(u.page).toBe(page)
    }
    press('dcsRtn')
    expect(u.page).toBe('CNI')
  })

  it('reach the further pages through LIST', () => {
    for (const [key, page] of [
      [2, 'BNGO'],
      [3, 'DATA'],
      [5, 'CRUS'],
      [6, 'TIME'],
      [8, 'FIX'],
    ] as const) {
      press('icpList')
      expect(u.page).toBe('LIST')
      expect(text()).toContain(`${key} ${page}`)
      press(key)
      expect(u.page).toBe(page)
    }
  })

  it('enter digits in an active field instead', () => {
    press(2, 4, 5, 0)
    expect(u.page).toBe('ALOW')
    expect(field()).toMatch(/^ *450$/)
  })

  it('enter all ten digits', () => {
    press(2)
    for (let digit = 0; digit < 10; digit++) {
      press('icpRcl', 'icpRcl')
      press(2)
      press(digit)
      expect(field()!.trim()).toBe(String(digit))
      press('icpRcl')
    }
  })

  it('RCL takes back the last digit first and the whole entry next', () => {
    press(2, 1, 2, 3, 4, 'icpRcl')
    expect(field()!.trim()).toBe('123')
    press('icpRcl')
    expect(field()!.trim()).not.toContain('12')
    expect(u.page).toBe('ALOW')
    // A digit in between starts over.
    press(1, 2, 3, 'icpRcl', 9, 'icpRcl')
    expect(field()!.trim()).toBe('12')
    press('icpRcl', 'icpRcl')
    expect(u.page).toBe('CNI')
  })

  it('ignores digits beyond the width of the field', () => {
    press(2, 1, 2, 3, 4, 5, 6)
    expect(field()!.trim()).toBe('12345')
  })

  it('say NOT AVAIL for two seconds for systems the game does not have', () => {
    for (const key of ['icpCom2', 'icpIff', 'icp3', 'icp9', 'icp0', 'icpAA', 'icpAG'] as const) {
      u.reset()
      u.update(state())
      const before = text()
      expect(u.press(key), key).toBe(true)
      expect(text(), key).toContain('NOT AVAIL')
      u.update(state({ time: 11.9 }))
      expect(text()).toContain('NOT AVAIL')
      u.update(state({ time: 12.1 }))
      expect(text()).not.toContain('NOT AVAIL')
      expect(u.page).toBe('CNI')
      expect(before).not.toContain('NOT AVAIL')
    }
  })

  it('A-A and A-G pick the missile and the gun where the mission has them', () => {
    expect(u.takeWeapon()).toBeUndefined()
    press('icpAA')
    expect(u.takeWeapon()).toBeUndefined()
    u.weapons = true
    press('icpAA')
    expect(text()).toContain('AIM-9X')
    expect(u.takeWeapon()).toBe('aim9x')
    expect(u.takeWeapon()).toBeUndefined()
    press('icpAG')
    expect(u.takeWeapon()).toBe('gun')
  })

  it('leaves actions of other controls alone', () => {
    for (const action of ['gear', 'com1', 'rangeUp', 'toString']) expect(u.press(action)).toBe(false)
  })
})

describe('invalid values', () => {
  it('blink and change nothing until they are corrected', () => {
    press(2, 9, 0, 0, 'icpEntr')
    expect(u.nav().alow).toBe(900)
    press(9, 9, 9, 9, 9, 'icpEntr')
    expect(u.nav().alow).toBe(900)
    expect(u.screen().invalid).toBe(true)
    const shown = new Set<string>()
    for (let i = 0; i < 20; i++) {
      u.update(state({ time: 10 + i * 0.1 }))
      shown.add(field()!.trim())
    }
    expect([...shown].sort()).toEqual(['', '99999'])
    // The next digit starts a new entry.
    press(7)
    expect(u.screen().invalid).toBe(false)
    expect(field()!.trim()).toBe('7')
    press('icpEntr')
    expect(u.nav().alow).toBe(7)
  })
  it('are dropped by RCL and by leaving the page', () => {
    press(4, 9, 9, 'icpEntr')
    expect(u.screen().invalid).toBe(true)
    press('icpRcl')
    expect(u.screen().invalid).toBe(false)
    expect(u.page).toBe('STPT')
    press(9, 9, 'icpEntr', 'dcsRtn', 4)
    expect(u.screen().invalid).toBe(false)
    expect(u.nav().steer).toBeUndefined()
  })
})

describe('CNI and DATA', () => {
  it('shows channel, steerpoint, time and heading first', () => {
    u.update(state({ time: 3661.4, heading: -Math.PI / 2 }))
    expect(u.page).toBe('CNI')
    expect(text()).toContain('COM1 TOWER')
    expect(text()).toContain('01:01:01')
    expect(text()).toContain('HDG 270')
    expect(text()).toMatch(/STPT +AUTO/)
    press('icpNext')
    expect(text()).toMatch(/STPT +1/)
    expect(text()).toMatch(/ALPHA +000° +10\.0NM/)
  })
  it('names the automatic target that the compass already shows', () => {
    u.update(state(), { auto: { name: 'RING 2', x: 0, z: -2 * mile } })
    expect(text()).toMatch(/RING 2 +000° +2\.0NM/)
    expect(u.nav().steer).toBeUndefined()
  })
  it('keeps speed, height, fuel and gear together on one page', () => {
    press('dcsSeq')
    expect(u.page).toBe('DATA')
    expect(text()).toMatch(/389 KT/)
    expect(text()).toMatch(/3281 FT/)
    expect(text()).toMatch(/3040 LB/)
    expect(text()).toMatch(/GEAR DN/)
    press('dcsSeq')
    expect(u.page).toBe('CNI')
  })
  it('reports the limits that are set', () => {
    press(2, 5, 0, 0, 'icpEntr', 'icpList', 2, 1, 2, 0, 0, 'icpEntr', 'dcsRtn')
    expect(text()).toMatch(/AL +500/)
    expect(text()).toMatch(/BNGO +1200/)
  })
})

describe('STPT', () => {
  it('previews the name and steers after ENTR only', () => {
    press(4, 1, 0, 2)
    expect(text()).toContain('EDBB')
    expect(u.nav().steer).toBeUndefined()
    press('icpEntr')
    expect(u.nav().steer).toMatchObject({ number: 102, name: 'EDBB' })
    expect(u.nav().steer!.bearing).toBeCloseTo(Math.PI)
    expect(u.nav().steer!.miles).toBeCloseTo(5)
  })
  it('follows the aircraft', () => {
    press(4, 2, 'icpEntr')
    u.update(state({ x: 10 * mile }))
    expect(u.nav().steer!.miles).toBeCloseTo(10)
    expect(text()).toMatch(/090° +10\.0 NM/)
  })
  it('returns to automatic with 0', () => {
    press(4, 1, 'icpEntr', 0, 'icpEntr')
    expect(u.nav().steer).toBeUndefined()
    expect(text()).toContain('AUTO')
  })
  it('steps through all points with the rocker, round the ends, also from CNI', () => {
    const order = () => u.nav().steer?.number
    for (const number of [1, 2, 101, 102, 1]) {
      press('icpNext')
      expect(order()).toBe(number)
    }
    press('icpPrev')
    expect(order()).toBe(102)
    press(5, 'icpPrev')
    expect(order()).toBe(101)
    press(4, 'dcsDown')
    expect(order()).toBe(2)
    press('dcsUp')
    expect(order()).toBe(101)
  })
  it('SEQ jumps to the nearest point of the next group', () => {
    press(4, 'dcsSeq')
    expect(u.nav().steer!.number).toBe(1)
    press('dcsSeq')
    expect(u.nav().steer!.number).toBe(102)
    press('dcsSeq')
    expect(u.nav().steer!.number).toBe(1)
    u.update(state({ x: 19 * mile }))
    press('dcsSeq', 'dcsSeq')
    expect(u.nav().steer!.number).toBe(2)
  })
})

describe('warnings', () => {
  const alow = (change: Partial<FlightState>, ground = 100) => {
    u.update(state(change), { ground })
    return u.nav().low
  }
  it('stay silent without limits, however low', () => {
    expect(alow({ y: 101, fuel: 0.001 })).toBe(false)
    expect(u.nav().bingo).toBe(false)
  })
  it('ALOW warns below the height above the ground, in the air only', () => {
    press(2, 1, 0, 0, 0, 'icpEntr')
    const feet = 0.3048
    expect(alow({ y: 100 + 1001 * feet })).toBe(false)
    expect(alow({ y: 100 + 999 * feet })).toBe(true)
    expect(alow({ y: 100 + 999 * feet }, 0)).toBe(false)
    expect(alow({ y: 101, grounded: true })).toBe(false)
    press(0, 'icpEntr')
    expect(alow({ y: 101 })).toBe(false)
  })
  it('has a second field for the height above the sea', () => {
    press(2, 'dcsDown', 5, 0, 0, 0, 'icpEntr')
    expect(u.nav()).toMatchObject({ alow: 0, floor: 5000 })
    expect(alow({ y: 1500 }, 0)).toBe(true)
    expect(alow({ y: 1600 }, 0)).toBe(false)
    press('dcsUp', 3, 0, 0, 'icpEntr')
    expect(u.nav()).toMatchObject({ alow: 300, floor: 5000 })
  })
  it('BINGO warns at the fuel limit', () => {
    press('icpList', 2, 1, 9, 0, 0, 'icpEntr')
    u.update(state({ fuel: 0.51 }))
    expect(u.nav().bingo).toBe(false)
    u.update(state({ fuel: 0.5 }))
    expect(u.nav().bingo).toBe(true)
    // More than the tanks hold.
    press(3, 8, 0, 1, 'icpEntr')
    expect(u.screen().invalid).toBe(true)
  })
  it('the rocker moves a limit by 100 within its range', () => {
    press(2, 'icpPrev')
    expect(u.nav().alow).toBe(0)
    press('icpNext', 'icpNext')
    expect(u.nav().alow).toBe(200)
    press('icpList', 2, 3, 7, 5, 0, 'icpEntr', 'icpNext')
    expect(u.nav().bingoAt).toBe(3800)
  })
})

describe('CRUS', () => {
  const fly = (seconds: number, burn = 0.0001) => {
    for (let t = 0; t <= seconds; t += 0.25) u.update(state({ time: 10 + t, fuel: 0.8 - burn * t }))
  }
  it('gives distance, time and fuel left at the steerpoint', () => {
    press('icpNext', 5)
    fly(20)
    expect(text()).toContain('10.0 NM')
    // 18,520 m at 200 m/s take 92.6 s, 0.38 lb/s from 3,032.4 lb leave 2,997.
    expect(text()).toContain('00:01:33')
    expect(text()).toMatch(/2997 LB/)
  })
  it('shows dashes without a target, while standing and before the burn is known', () => {
    press(5)
    fly(20)
    expect(text()).not.toMatch(/\d NM/)
    press('icpNext')
    u.update(state({ time: 31, speed: 2 }))
    expect(text()).toContain('--:--:--')
    u.update(state({ time: 500 }))
    expect(text()).toMatch(/-+ LB/)
  })
  it('never promises less than an empty tank', () => {
    press(4, 1, 0, 1, 'icpEntr', 'dcsRtn', 5)
    fly(20, 0.01)
    expect(text()).toMatch(/ 0 LB/)
  })
  it('does not depend on the frame rate', () => {
    const at = (hz: number) => {
      const own = ufc(3800)
      own.load(plan)
      own.press('icpNext')
      own.press('icp5')
      for (let i = 0; i <= 30 * hz; i++)
        own.update(state({ time: 10 + i / hz, fuel: 0.8 - (0.0001 * i) / hz }))
      return own.screen().lines
    }
    expect(at(30)).toEqual(at(144))
  })
})

describe('TIME', () => {
  it('runs, holds and clears the stopwatch in flight time', () => {
    press(6)
    const at = (time: number) => {
      u.update(state({ time }))
      return text()
    }
    expect(at(65)).toMatch(/00:01:05[^]*00:00:00/)
    press('icpNext')
    expect(at(75.5)).toMatch(/00:01:15[^]*00:00:10/)
    press('icpNext')
    expect(at(100)).toContain('00:00:10')
    press('icpEntr')
    expect(at(105)).toContain('00:00:15')
    press('icpPrev')
    expect(at(106)).toMatch(/00:01:46[^]*00:00:00/)
  })
})

describe('MARK', () => {
  it('stores the position as a steerpoint and steers to it on request', () => {
    press(7)
    expect(text()).toContain('91')
    u.update(state({ x: 3 * mile }))
    press('icpEntr')
    expect(text()).toMatch(/91 STORED/)
    expect(u.nav().steer).toBeUndefined()
    u.update(state({ x: 0 }))
    press(0)
    expect(u.nav().steer).toMatchObject({ number: 91, name: 'MARK 1', x: 3 * mile, z: 0 })
    expect(u.nav().steer!.miles).toBeCloseTo(3)
    press('dcsRtn', 4, 2, 'icpEntr', 9, 1, 'icpEntr')
    expect(u.nav().steer!.number).toBe(91)
  })
  it('has no steerpoint to offer before one is stored', () => {
    press(7, 0)
    expect(text()).toContain('NOT AVAIL')
    expect(u.nav().steer).toBeUndefined()
  })
  it('keeps nine and then replaces the oldest', () => {
    press(7)
    for (let i = 0; i < 10; i++) {
      u.update(state({ x: i }))
      press('icpEntr')
    }
    press(4, 9, 1, 'icpEntr')
    expect(u.nav().steer!.x).toBe(9)
    press(9, 9, 'icpEntr')
    expect(u.nav().steer!.x).toBe(8)
  })
  it('does not touch the plan, which other flights share', () => {
    press(7, 'icpEntr')
    expect(plan.points).toHaveLength(4)
  })
})

describe('T-ILS', () => {
  // Five kilometres south of the threshold, touchdown 300 m behind it.
  const final = (change: Partial<FlightState> = {}) =>
    state({ z: 6500, y: 20 + 5300 * Math.tan(Math.PI / 60), ...change })
  it('offers the nearest runway ahead and needs ENTR', () => {
    u.update(final())
    press(1)
    expect(text()).toContain('TEST 36')
    expect(u.nav().ils).toBeUndefined()
    press('icpEntr')
    expect(u.nav().ils).toMatchObject({ name: 'TEST 36' })
  })
  it('centres both needles on the approach path', () => {
    u.update(final())
    press(1, 1, 'icpEntr')
    const { across, above } = u.nav().ils!
    expect(across).toBeCloseTo(0)
    expect(above).toBeCloseTo(0)
  })
  it('measures the angle right of the centreline and above the glide path', () => {
    press(1, 1, 'icpEntr')
    u.update(final({ x: 100 }))
    // The localizer stands at the far end, 8 km ahead.
    expect(u.nav().ils!.across).toBeCloseTo(Math.atan2(100, 8000))
    u.update(final({ x: -100, y: 20 }))
    expect(u.nav().ils!.across).toBeLessThan(0)
    expect(u.nav().ils!.above).toBeCloseTo(-Math.PI / 60)
  })
  it('works for the opposite direction', () => {
    press(1, 2, 'icpEntr')
    u.update(final({ z: -6500, x: 100 }))
    expect(u.nav().ils!.across).toBeCloseTo(-Math.atan2(100, 8000))
    expect(u.nav().ils!.above).toBeCloseTo(0)
  })
  it('has no signal behind the field, far off or beside the beam', () => {
    press(1, 1, 'icpEntr')
    for (const change of [{ z: -4000 }, { z: 60000 }, { x: 9000 }]) {
      u.update(final(change))
      expect(u.nav().ils).toMatchObject({ name: 'TEST 36' })
      expect(u.nav().ils!.across).toBeUndefined()
      expect(u.nav().ils!.above).toBeUndefined()
    }
  })
  it('SEQ switches it off and on, the rocker changes the runway', () => {
    press(1, 1, 'icpEntr', 'dcsSeq')
    expect(u.nav().ils).toBeUndefined()
    press('dcsSeq')
    expect(u.nav().ils!.name).toBe('TEST 36')
    press('icpNext')
    expect(u.nav().ils!.name).toBe('TEST 18')
    press(3, 'icpEntr')
    expect(u.screen().invalid).toBe(true)
    expect(u.nav().ils!.name).toBe('TEST 18')
  })
})

describe('reset', () => {
  const nothing = {
    steer: undefined,
    ils: undefined,
    alow: 0,
    floor: 0,
    bingoAt: 0,
    low: false,
    bingo: false,
  }
  it('starts without any influence on the flight', () => {
    expect(u.nav()).toEqual(nothing)
  })
  it('clears every entry', () => {
    u.weapons = true
    const fresh = ufc(3800)
    fresh.load(plan)
    fresh.update(state())
    press(2, 5, 0, 0, 'icpEntr', 'icpList', 2, 9, 0, 0, 'icpEntr', 7, 'icpEntr', 0, 'dcsRtn')
    press(1, 'icpEntr', 'dcsRtn', 6, 'icpNext', 'icpAA', 'dcsRtn', 4, 1)
    u.reset()
    u.update(state())
    expect(u.nav()).toEqual(nothing)
    expect(u.screen()).toEqual(fresh.screen())
    expect(u.takeWeapon()).toBeUndefined()
    press(6)
    expect(text()).toContain('00:00:00')
    press(4, 9, 1, 'icpEntr')
    expect(u.screen().invalid).toBe(true)
  })
  it('a new plan drops entries that belong to the old map', () => {
    press('icpNext')
    u.load({ ...plan, points: plan.points.slice(1) })
    expect(u.nav().steer).toBeUndefined()
  })
  it('home returns to CNI and keeps what has been entered', () => {
    press(2, 5, 0, 0, 'icpEntr', 1, 2)
    u.home()
    expect(u.page).toBe('CNI')
    expect(u.nav().alow).toBe(500)
  })
  it('the same keys at the same flight times give the same display', () => {
    const run = () => {
      const own = ufc(3800)
      own.load(plan)
      const shown: string[] = []
      const list = [
        'icp4',
        'icp2',
        'icpEntr',
        'dcsRtn',
        'icp6',
        'icpNext',
        'dcsRtn',
        'icp7',
        'icpEntr',
        'icp0',
      ]
      for (let i = 0; i < 200; i++) {
        own.update(state({ time: i / 7, x: i * 30, fuel: 0.9 - i * 1e-4 }))
        if (i % 20 === 0) own.press(list[i / 20])
        shown.push(own.screen().lines.join() + JSON.stringify(own.nav()))
      }
      return shown
    }
    expect(run()).toEqual(run())
  })
  it('only reads the state of the flight', () => {
    const s = Object.freeze(state())
    u.update(s)
    for (const key of Object.keys(keys)) u.press(key)
    u.update(s)
  })
})
