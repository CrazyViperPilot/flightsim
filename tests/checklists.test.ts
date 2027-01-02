import { expect, it } from 'vitest'
import { avionics } from '../src/cockpit/avionics'
import { checklist, lists, type Check } from '../src/cockpit/checklists'
import { sampleState } from '../src/cockpit/inspection'
import { neutral } from '../src/contracts'
import type { WeaponHudState } from '../src/weapons/types'

const knot = 0.514444
const { switches } = avionics()
const base: Check = {
  s: { ...sampleState(), gearPosition: 0, speed: 200 * knot, throttle: 0.5 },
  c: neutral(),
  switches,
}
const done = (list: (typeof lists)[number], more: Partial<Check> = {}, state = {}) =>
  Object.fromEntries(
    checklist(list, { ...base, ...more, s: { ...base.s, ...state } }).map((i) => [i.text, i.done]),
  )

it('ticks gear and speed brake by their real position', () => {
  expect(done('LDG')).toMatchObject({ 'GEAR DOWN': false, 'SPD BRK OUT': false })
  expect(done('LDG', {}, { gearPosition: 0.5 })['GEAR DOWN']).toBe(false)
  expect(done('LDG', {}, { gearPosition: 1, brakePosition: 1 })).toMatchObject({
    'GEAR DOWN': true,
    'SPD BRK OUT': true,
  })
  expect(done('T/O', {}, { gearPosition: 1, brakePosition: 1 })).toMatchObject({
    'GEAR UP': false,
    'SPD BRK IN': false,
  })
  expect(done('T/O')).toMatchObject({ 'GEAR UP': true, 'SPD BRK IN': true })
})
it('follows levers, lights, power and speed', () => {
  expect(done('T/O', { c: { ...neutral(), brakes: true } })['BRAKES OFF']).toBe(false)
  expect(done('T/O', { switches: { ...switches, position: false } })['NAV LIGHT ON']).toBe(false)
  expect(done('T/O', {}, { throttle: 0.95 })['POWER 90 %']).toBe(true)
  expect(done('LDG', { switches: { ...switches, landing: true }, ils: true })).toMatchObject({
    'LDG LIGHT ON': true,
    'ILS ON': true,
  })
  expect(done('LDG', {}, { speed: 150 * knot })['BELOW 200 KT']).toBe(true)
})
it('knows the weapons of the mission', () => {
  expect(Object.values(done('ARM')).filter(Boolean).length).toBe(2)
  const weaponHud = { selected: 'aim9x', ammo: 2, locked: true } as WeaponHudState
  expect(Object.values(done('ARM', { weaponHud, target: true })).every(Boolean)).toBe(true)
  expect(done('ARM', { weaponHud: { ...weaponHud, ammo: 0 } })['AMMO LEFT']).toBe(false)
})
it('stays short enough for large letters', () => {
  for (const list of lists) {
    const items = checklist(list, base)
    expect(items.length).toBeLessThanOrEqual(6)
    for (const { text } of items) expect(text.length).toBeLessThanOrEqual(14)
  }
})
