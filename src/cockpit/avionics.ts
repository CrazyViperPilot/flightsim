import type { FlightState } from '../contracts'
import { capacity } from './gauges'
import { mfd, ranges } from './pages'
import { ufc } from './ufc'

const initial = {
  position: true,
  landing: false,
  orientation: false,
  runway: true,
  ladder: true,
  tapes: true,
  compass: true,
  load: true,
  hud: true,
  panel: true,
  leftMfd: true,
  rightMfd: true,
  gauges: true,
  keys: true,
  grid: true,
  filter: false,
  lampTest: false,
  fuelTest: false,
}
export type Toggle = keyof typeof initial
const levels = { hudLevel: 4, range: 1, mfdLevel: 4, flood: 0 }
export type Dial = keyof typeof levels
export type Avionics = ReturnType<typeof avionics>

export function avionics() {
  const switches = { ...initial }
  const dials = { ...levels }
  let night = false
  const upFront = ufc(capacity)
  const screens = mfd({ switches, dials, ufc: upFront })
  function reset() {
    Object.assign(switches, initial, { landing: night })
    Object.assign(dials, levels, night ? { hudLevel: 2, mfdLevel: 2, flood: 2 } : {})
    screens.reset()
    upFront.home()
  }
  return {
    switches,
    dials,
    get range() {
      return ranges[dials.range]
    },
    get northUp() {
      return switches.orientation
    },
    ufc: upFront,
    /** Page of the data display. */
    get ded() {
      return upFront.page
    },
    /** Pages and keys of both screens. */
    mfd: screens,
    get night() {
      return night
    },
    // Changing the ambient light adjusts the dimmers, leaving selected pages intact.
    setNight(enabled: boolean) {
      if (night === enabled) return
      night = enabled
      dials.flood = night ? 2 : 0
      dials.mfdLevel = dials.hudLevel = night ? 2 : 4
      switches.landing = night
    },
    reset,
    select(action: string) {
      if (upFront.press(action)) return true
      if (action === 'restore') {
        reset()
        return true
      }
      if (Object.hasOwn(switches, action)) {
        const key = action as Toggle
        switches[key] = !switches[key]
        return true
      }
      if (screens.select(action)) return true
      const dir = action.slice(-1),
        key = action.slice(0, -1)
      if ((dir !== '+' && dir !== '-') || !Object.hasOwn(dials, key)) return false
      const dial = key as Dial
      dials[dial] = Math.max(0, Math.min(4, dials[dial] + (dir === '+' ? 1 : -1)))
      return true
    },
  }
}

export function gearLabel(position: number) {
  return position >= 0.95 ? 'GEAR DN' : position > 0.01 ? 'TRANSIT' : 'GEAR UP'
}

// Local position of runway centre on the north-up scope. +Z points south.
// Preserve bearing when the runway is outside the selected range.
export function runwaySymbol(s: Pick<FlightState, 'x' | 'z'>, range: number) {
  const distance = Math.hypot(s.x, s.z) / 1852
  const factor = 1 / (1852 * Math.max(distance, range))
  return { x: -s.x * factor, y: -s.z * factor, distance, offScale: distance > range }
}
