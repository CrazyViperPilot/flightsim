import type { ControlInput, FlightState } from '../contracts'
import type { WeaponHudState } from '../weapons/types'

// Short checklists of our own. Every line stands for something the game knows, so
// each of them ticks itself and opens again when its state is gone.

export const lists = ['T/O', 'LDG', 'ARM'] as const
export type List = (typeof lists)[number]
export const titles: Record<List, string> = { 'T/O': 'TAKEOFF', LDG: 'LANDING', ARM: 'WEAPONS' }
export type Check = {
  s: FlightState
  c: ControlInput
  switches: { position: boolean; landing: boolean }
  /** The landing aid of the keypad is on. */
  ils?: boolean
  weaponHud?: WeaponHudState
  /** A contact is selected on the radar. */
  target?: boolean
}

const knot = 0.514444
const degrees = Math.PI / 180

export function checklist(list: List, { s, c, switches, ils, weaponHud, target }: Check) {
  const up = s.gearPosition <= 0.01,
    down = s.gearPosition >= 0.95
  const brakeIn = s.brakePosition <= 0.015
  const items: Record<List, [string, boolean][]> = {
    'T/O': [
      ['NAV LIGHT ON', switches.position],
      ['SPD BRK IN', brakeIn],
      ['BRAKES OFF', !c.brakes],
      ['POWER 90 %', s.throttle >= 0.895],
      ['AIRBORNE', !s.grounded],
      ['GEAR UP', up],
    ],
    LDG: [
      ['ILS ON', !!ils],
      ['BELOW 200 KT', s.speed < 200 * knot],
      ['GEAR DOWN', down],
      ['LDG LIGHT ON', switches.landing],
      ['SPD BRK OUT', s.brakePosition >= 0.5],
      ['AOA 11-14', s.aoa >= 11 * degrees && s.aoa <= 14 * degrees],
    ],
    ARM: [
      ['WEAPONS ABOARD', !!weaponHud],
      ['AMMO LEFT', !!weaponHud && weaponHud.ammo > 0],
      ['GEAR UP', up],
      ['SPD BRK IN', brakeIn],
      ['RADAR TARGET', !!target],
      ['AIM-9X LOCK', !!weaponHud?.locked],
    ],
  }
  return items[list].map(([text, done]) => ({ text, done }))
}
