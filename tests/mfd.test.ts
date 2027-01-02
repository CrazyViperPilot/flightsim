import { beforeEach, describe, expect, it } from 'vitest'
import { avionics } from '../src/cockpit/avionics'
import { sampleState } from '../src/cockpit/inspection'
import { pages, type Page, type Side } from '../src/cockpit/pages'
import { flightPlan } from '../src/cockpit/waypoints'
import { neutral } from '../src/contracts'
import type { Craft } from '../src/cockpit/radar'
import type { WeaponHudState } from '../src/weapons/types'

const mile = 1852
const state = { ...sampleState(), time: 10, x: 0, z: 9000, y: 500, heading: 0, pitch: 0 }
const armed = (selected: 'gun' | 'aim9x', missileAmmo = 2) =>
  ({ selected, ammo: 1, gunAmmo: 510, missileAmmo }) as WeaponHudState
const jet = (id: string, x: number, z: number): Craft => ({ id, name: id, x, y: 500, z, speed: 200 })

let a: ReturnType<typeof avionics>
let m: ReturnType<typeof avionics>['mfd']
const update = (more: Partial<Parameters<typeof m.update>[0]> = {}) =>
  m.update({ s: state, c: neutral(), ground: () => 0, ...more })
beforeEach(() => {
  a = avionics()
  a.ufc.load(flightPlan(0))
  a.ufc.update(state)
  m = a.mfd
  update()
})
const press = (...actions: string[]) => {
  for (const action of actions) expect(a.select(action), action).toBe(true)
}
const texts = (side: Side) => Object.fromEntries(m.keys(side).map(({ key, text }) => [key, text]))
/** Opens a page on the left screen from the menu. */
const menuKey: Record<Page, number> = { HSD: 19, SMS: 18, FCR: 17, CHKL: 3, ENG: 7, ADI: 8, SYS: 9 }
const open = (page: Page) => {
  while (!m.menu('left')) press('mfdL14')
  press('mfdL' + menuKey[page])
}

describe('pages and slots', () => {
  it('start with the map on the left and the engine on the right', () => {
    expect(m.page('left')).toBe('HSD')
    expect(m.page('right')).toBe('ENG')
    expect(texts('left')).toMatchObject({ 15: 'SWAP', 14: 'HSD', 13: 'SMS', 12: 'FCR' })
    expect(texts('right')).toMatchObject({ 15: 'SWAP', 14: 'ENG', 13: 'ADI', 12: 'SYS' })
  })
  it('open with their key, which is lit from then on', () => {
    press('mfdR13')
    expect(m.page('right')).toBe('ADI')
    expect(m.keys('right').filter((k) => k.lit)).toMatchObject([{ key: 13 }])
    press('mfdR12')
    expect(m.page('right')).toBe('SYS')
    expect(m.page('left')).toBe('HSD')
  })
  it('swap with everything that belongs to the screens', () => {
    press('mfdL13', 'mfdLcon+', 'mfdL15')
    expect(m.page('left')).toBe('ENG')
    expect(m.page('right')).toBe('SMS')
    expect(texts('left')).toMatchObject({ 14: 'ENG', 13: 'ADI', 12: 'SYS' })
    // The glass stays where it is.
    expect(m.contrast('left')).toBe(3)
    press('mfdR15')
    expect(m.page('left')).toBe('SMS')
  })
  it('the active key opens the menu with all pages and closes it again', () => {
    press('mfdR14')
    expect(m.menu('right')).toBe(true)
    for (const page of pages) expect(texts('right')[menuKey[page]]).toBe(page)
    press('mfdR14')
    expect(m.menu('right')).toBe(false)
    press('mfdR14', 'mfdR13')
    expect(m.menu('right')).toBe(false)
    expect(m.page('right')).toBe('ADI')
  })
  it('the menu puts a page on the active slot and never shows one twice', () => {
    press('mfdR14', 'mfdR3')
    expect(m.menu('right')).toBe(false)
    expect(texts('right')).toMatchObject({ 14: 'CHKL', 13: 'ADI', 12: 'SYS' })
    // From the same screen and from the other one both slots change places.
    press('mfdR14', 'mfdR9')
    expect(texts('right')).toMatchObject({ 14: 'SYS', 13: 'ADI', 12: 'CHKL' })
    press('mfdR14', 'mfdR19')
    expect(m.page('right')).toBe('HSD')
    expect(m.page('left')).toBe('SYS')
  })
  it('a reset restores pages, settings and lists', () => {
    const fresh = [m.signature('left'), m.signature('right')]
    press('mfdL19', 'mfdL7', 'mfdLbrt-', 'mfdRcon+', 'mfdL15', 'mfdL14', 'mfdL3', 'mfdL18')
    expect(m.signature('left')).not.toBe(fresh[0])
    a.reset()
    expect([m.signature('left'), m.signature('right')]).toEqual(fresh)
  })
  it('a screen without power has no keys', () => {
    press('leftMfd')
    expect(m.keys('left')).toEqual([])
    expect(a.select('mfdL14')).toBe(false)
    expect(a.select('mfdLbrt-')).toBe(false)
    press('mfdR13')
  })
})

describe('bezel keys', () => {
  it('have an effect wherever they carry a name, and none elsewhere', () => {
    a.ufc.weapons = true
    const contacts = { traffic: () => [jet('a', 0, 4000), jet('b', 300, 2000)], weaponHud: armed('gun') }
    for (const page of pages)
      for (const menu of [false, true]) {
        const setup = () => {
          a.reset()
          a.ufc.load(flightPlan(0))
          a.ufc.takeWeapon()
          open(page)
          if (menu) press('mfdL14')
          press('icpNext')
          update({ ...contacts, s: { ...state, time: state.time + 100 } })
        }
        const shown = () =>
          [m.signature('left'), m.signature('right'), a.ufc.nav().steer?.number].join()
        setup()
        const named = m.keys('left').map((k) => k.key)
        for (let key = 1; key <= 20; key++) {
          setup()
          const before = shown()
          const answered = a.select('mfdL' + key)
          expect(answered, `${page} ${key}`).toBe(named.includes(key))
          const changed = shown() !== before || a.ufc.takeWeapon() !== undefined
          expect(changed, `${page} ${menu} ${key}`).toBe(answered)
        }
      }
  })
  it('use short names and say in German what they do', () => {
    for (const page of pages) {
      open(page)
      for (const { text, name } of m.keys('left')) {
        expect(text.length).toBeLessThanOrEqual(4)
        expect(name.length).toBeGreaterThan(text.length)
      }
    }
  })
  it('leave out a step that is not there', () => {
    for (let i = 0; i < 3; i++) press('mfdL19')
    expect(a.range).toBe(40)
    expect(texts('left')[19]).toBeUndefined()
    expect(a.select('mfdL19')).toBe(false)
    for (let i = 0; i < 4; i++) press('mfdL18')
    expect(a.range).toBe(2)
    expect(texts('left')[18]).toBeUndefined()
  })
  it('reject names that do not exist', () => {
    for (const action of ['mfdL0', 'mfdL21', 'mfdX14', 'mfdL', 'mfdLfoo+', 'mfdL:', 'mfdL:999'])
      expect(a.select(action), action).toBe(false)
  })
  it('the rockers set each screen on its own within five steps', () => {
    press('mfdLbrt-', 'mfdLbrt-')
    expect([m.brightness('left'), m.brightness('right')]).toEqual([2, 4])
    // The dimmer on the console moves both.
    press('mfdLevel-')
    expect([m.brightness('left'), m.brightness('right')]).toEqual([1, 3])
    press('mfdLbrt-')
    expect(a.select('mfdLbrt-')).toBe(false)
    press('mfdLbrt+')
    expect(m.brightness('left')).toBe(1)
    press('mfdRcon+', 'mfdRcon+')
    expect(a.select('mfdRcon+')).toBe(false)
    expect([m.contrast('left'), m.contrast('right')]).toEqual([2, 4])
  })
})

describe('targets on the map', () => {
  const spot = (number: number) => {
    const point = a.ufc.points.find((p) => p.number === number)!
    return m.view.project(point.x, point.z)
  }
  it('become the steerpoint of the keypad', () => {
    const [u, v] = spot(1)
    const target = m.pick('left', u + 3, v - 2)!
    expect(target).toMatchObject({ id: '1', name: 'RWY 36' })
    press('mfdL:' + target.id)
    expect(a.ufc.nav().steer).toMatchObject({ number: 1, name: 'RWY 36' })
    a.ufc.update(state)
    expect(a.ufc.screen().lines[0]).toMatch(/STPT +1$/)
    press('mfdL17')
    expect(a.ufc.nav().steer).toBeUndefined()
  })
  it('are found in every view, and only where they are drawn', () => {
    for (const heading of [0, 1.9, 4])
      for (const keys of [[], ['mfdL7'], ['mfdL8'], ['mfdL7', 'mfdL8'], ['mfdL19']]) {
        a.reset()
        press(...keys)
        update({ s: { ...state, heading, z: 3000 } })
        let seen = 0
        for (const point of a.ufc.points) {
          const [u, v] = m.view.project(point.x, point.z)
          const found = m.pick('left', u, v)
          if (Math.hypot(u, v) > m.view.radius) {
            expect(found?.id).not.toBe(String(point.number))
            continue
          }
          seen++
          const other = a.ufc.points.find((p) => String(p.number) === found?.id)!
          const [p, q] = m.view.project(other.x, other.z)
          expect(Math.hypot(p - u, q - v)).toBeLessThan(0.01)
        }
        expect(seen).toBeGreaterThan(1)
      }
  })
  it('need a click close to them on the map page', () => {
    const [u, v] = spot(1)
    expect(m.pick('right', u, v)).toBeUndefined()
    expect(a.select('mfdR:1')).toBe(false)
    press('mfdL13')
    expect(m.pick('left', u, v)).toBeUndefined()
    press('mfdL14')
    update({ s: { ...state, x: 200000, z: 200000 } })
    expect(m.pick('left', 0, 0)).toBeUndefined()
  })
  it('the depressed view shows more of the way ahead, whichever way is up', () => {
    const ahead = (heading: number) =>
      m.view.project(state.x + 100 * Math.sin(heading), state.z - 100 * Math.cos(heading))
    for (const north of [false, true]) {
      a.reset()
      if (north) press('mfdL8')
      for (const heading of [0, 2]) {
        update({ s: { ...state, heading } })
        expect(Math.hypot(...m.view.own)).toBe(0)
        press('mfdL7')
        const [x, y] = m.view.own,
          [u, v] = ahead(heading)
        // Behind the centre, which lies in the direction of flight.
        expect(Math.hypot(x, y)).toBeGreaterThan(60)
        expect((x * (u - x) + y * (v - y)) / Math.hypot(x, y) / Math.hypot(u - x, v - y)).toBeCloseTo(-1)
        press('mfdL7')
      }
    }
  })
  it('marks of the pilot appear on the map', () => {
    const before = a.ufc.places
    press('icp7', 'icpEntr')
    expect(a.ufc.places).not.toBe(before)
    expect(m.pick('left', ...spot(91))).toMatchObject({ name: 'MARK 1' })
  })
})

describe('weapons', () => {
  it('are picked through the logic of the keypad', () => {
    a.ufc.weapons = true
    press('mfdL13')
    update({ weaponHud: armed('gun') })
    expect(texts('left')).toMatchObject({ 18: 'AAM' })
    expect(texts('left')[19]).toBeUndefined()
    press('mfdL18')
    expect(a.ufc.takeWeapon()).toBe('aim9x')
    update({ weaponHud: armed('aim9x') })
    expect(texts('left')).toMatchObject({ 19: 'GUN' })
    press('mfdL19')
    expect(a.ufc.takeWeapon()).toBe('gun')
  })
  it('offer no key in a mission without them', () => {
    press('mfdL13')
    expect(Object.keys(texts('left')).map(Number)).toEqual([12, 13, 14, 15])
  })
})

describe('radar page', () => {
  const near = jet('near', 0, 9000 - mile),
    far = jet('far', 500, 9000 - 3 * mile)
  const later = (time: number, craft = [far, near]) =>
    update({ s: { ...state, time }, traffic: () => craft })
  beforeEach(() => {
    press('mfdL12')
    later(20)
  })
  it('selects with the key from near to far and drops again', () => {
    expect(m.contacts.map((c) => c.id)).toEqual(['near', 'far'])
    expect(texts('left')).toMatchObject({ 7: 'NEXT' })
    press('mfdL7')
    expect(m.selected?.id).toBe('near')
    press('mfdL7')
    expect(m.selected).toMatchObject({ id: 'far', speed: 200 })
    expect(texts('left')).toMatchObject({ 8: 'DROP' })
    press('mfdL8')
    expect(m.selected).toBeUndefined()
  })
  it('selects a contact on the scope', () => {
    const { u, v } = m.contacts[1]
    expect(m.pick('left', u + 4, v)).toMatchObject({ id: 'far' })
    press('mfdL:far')
    expect(m.selected?.id).toBe('far')
  })
  it('loses a contact that is gone', () => {
    press('mfdL7')
    later(21, [far])
    expect(m.selected).toBeUndefined()
    expect(m.contacts).toHaveLength(1)
  })
  it('looks at most twice a second, and not at all when nobody watches', () => {
    let scans = 0
    const traffic = () => (scans++, [near])
    for (let i = 0; i <= 288; i++) update({ s: { ...state, time: 30 + i / 144 }, traffic })
    expect(scans).toBeGreaterThanOrEqual(3)
    expect(scans).toBeLessThanOrEqual(5)
    press('mfdL14')
    scans = 0
    for (let i = 0; i <= 288; i++) update({ s: { ...state, time: 40 + i / 144 }, traffic })
    expect(scans).toBe(0)
  })
  it('range and search area take effect at once', () => {
    press('mfdL18')
    later(20.01)
    expect(m.radarRange).toBe(2)
    expect(m.contacts.map((c) => c.id)).toEqual(['near'])
    press('mfdL17')
    expect(texts('left')[17]).toBe('AZ30')
    expect(a.range).toBe(5)
  })
  it('never reaches the weapons', () => {
    press('mfdL7')
    expect(a.ufc.takeWeapon()).toBeUndefined()
    expect(a.ufc.nav().steer).toBeUndefined()
  })
})
