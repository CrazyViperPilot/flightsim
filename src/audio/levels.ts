import type { FlightState } from '../contracts'
import type { WeaponEvent } from '../weapons/types'
import type { SeekerState } from './weapons'

// What should be heard, without Web Audio. Gains run from 0 to about 1,
// tones are upper limits in Hz and pans run from -1 left to 1 right.

/** What the flight state leaves out. Metres, radians, X east, Y up, -Z north. */
export interface Surroundings {
  external: boolean
  /** Yaw of the view from the nose, positive to the left. Outside, 0 looks from behind the jet. */
  look: number
  /** Visible flame, 0 to 1, from `burner()` in aircraft/exhaust.ts. */
  burner: number
  /** Rain around the jet, 0 to 1. */
  rain: number
  ground(x: number, z: number): number
  /** Second jet, relative to the own one. */
  escort?: { visible: boolean; position: { x: number; y: number; z: number } }
  /** Active weapon event log and cockpit seeker state when weapons are enabled. */
  weapons?: { events: readonly WeaponEvent[]; seeker: SeekerState }
}

export const silent = () => ({
  idle: 0,
  thrust: 0,
  burner: 0,
  whine: 0,
  /** Revolutions relative to full dry thrust. Pitch of the engine. */
  spool: 0.53,
  engineTone: 800,
  enginePan: 0,
  cabin: 0,
  canopy: 0,
  wind: 0,
  windTone: 300,
  buffet: 0,
  airbrake: 0,
  gear: 0,
  roll: 0,
  rollTone: 100,
  brakes: 0,
  rain: 0,
  escort: 0,
  escortPan: 0,
  escortTone: 800,
  stall: false,
  pullUp: false,
})
export type Levels = ReturnType<typeof silent>

const clamp = (v: number) => Math.max(0, Math.min(1, v))
function ease(v: number, from: number, to: number) {
  const t = clamp((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** True if the present, straight flight path meets the ground within four seconds. */
function collides(s: FlightState, ground: Surroundings['ground']) {
  if (s.grounded || s.crashed || s.speed < 30) return false
  // A landing sinks by up to 7 m/s here. The gear breaks at 6 m/s.
  if (s.gearPosition > 0.5 && s.verticalSpeed > -10) return false
  const level = Math.sqrt(Math.max(0, s.speed ** 2 - s.verticalSpeed ** 2))
  const east = level * Math.sin(s.heading),
    south = -level * Math.cos(s.heading)
  for (let t = 0.5; t <= 4; t += 0.5)
    if (s.y + s.verticalSpeed * t < ground(s.x + east * t, s.z + south * t) + 2) return true
  return false
}

/** Writes the levels of one moment to `out`. `slowing` is the deceleration in m/s². */
export function flightLevels(out: Levels, s: FlightState, around: Surroundings, slowing = 0) {
  const { external, look } = around
  const running = s.crashed ? 0 : 1
  const power = Math.max(ease(s.rpm, 0.56, 1) * 0.6, s.throttle * ease(s.rpm, 0.6, 0.95))
  // Outside, 1 behind the nozzle and 0 ahead of the intake.
  const rear = (1 + Math.cos(look)) / 2
  const body = running * (external ? 0.45 + 0.55 * rear : 0.56)
  out.idle = body * (0.33 - 0.25 * power)
  out.thrust = body * (0.05 + 0.75 * power)
  out.burner = body * 0.95 * around.burner
  out.whine = running * (0.1 + 0.16 * ease(s.rpm, 0.5, 1)) * (external ? 1.25 - rear : 0.35)
  out.spool = s.rpm
  out.engineTone = external ? 13000 - 7000 * rear : 650 + 450 * power
  out.enginePan = external ? 0 : -0.6 * Math.sin(look)

  // Dynamic pressure relative to 300 m/s at sea level.
  const pressure = (s.speed / 300) ** 2 * Math.exp(-Math.max(0, s.y) / 8800) * running
  out.wind = Math.min(0.75, (external ? 0.45 : 0.42) * pressure ** 0.65)
  out.windTone = 260 + 1500 * Math.sqrt(Math.min(1.5, pressure))
  out.cabin = external ? 0 : 0.11 * running
  out.canopy = external ? 0 : Math.min(0.16, 0.02 * running + 0.11 * pressure ** 0.5)
  const load = Math.max(
    ease(Math.abs(s.g), 4.8, 8) * ease(pressure, 0.05, 0.25),
    // Above the 8 degrees of a final approach and below the stall warning.
    0.8 * ease(s.aoa, 0.24, 0.42) * ease(pressure, 0.02, 0.1),
  )
  out.buffet = s.grounded ? 0 : load * running * (external ? 0.4 : 0.9)
  out.airbrake = Math.min(0.6, clamp(s.brakePosition) * 0.9 * pressure ** 0.6) * (external ? 0.8 : 1)

  const inside = external ? 0.6 : 1
  out.gear = running && s.gearPosition > 0 && s.gearPosition < 1 ? 0.3 * inside : 0
  const rolling = s.grounded ? running * clamp(s.speed / 75) : 0
  out.roll = 0.3 * inside * rolling ** 0.7
  out.rollTone = 70 + 330 * rolling
  // JSBSim slows by at most 1.7 m/s² in a free roll and by 2.2 to 4.4 m/s² with the brakes.
  out.brakes = s.grounded ? 0.28 * inside * ease(slowing, 1.8, 3.2) * ease(s.speed, 0.5, 6) * running : 0

  out.rain = running * clamp(around.rain) * (external ? 0.12 : 0.42)

  out.escort = 0
  const other = around.escort
  if (other?.visible && running) {
    const { x, y, z } = other.position
    const distance = Math.hypot(x, y, z)
    out.escort = ((external ? 0.5 : 0.22) * ease(-distance, -3500, -300)) / (1 + (distance / 45) ** 1.3)
    out.escortPan = 0.85 * Math.sin(Math.atan2(x, -z) - s.heading + look)
    out.escortTone = (external ? 5200 : 1100) * Math.exp(-distance / 1400)
  }

  out.stall = !s.grounded && !s.crashed && (s.aoa > Math.PI / 8 || s.speed < 48)
  out.pullUp = collides(s, around.ground)
  return out
}

/** The few values of a frame that the next one is compared with. */
export interface Before {
  time: number
  x: number
  y: number
  z: number
  speed: number
  verticalSpeed: number
  gearPosition: number
  grounded: boolean
  crashed: boolean
  flame: number
}
/** Copies into `before`, or into a new record on the first frame. */
export function remember(before: Before | undefined, s: FlightState, flame: number): Before {
  const b = before ?? ({} as Before)
  b.time = s.time
  b.x = s.x
  b.y = s.y
  b.z = s.z
  b.speed = s.speed
  b.verticalSpeed = s.verticalSpeed
  b.gearPosition = s.gearPosition
  b.grounded = s.grounded
  b.crashed = s.crashed
  b.flame = flame
  return b
}

const events = { jump: false, touchdown: 0, locked: false, ignition: false, crash: false }
/** What happened since `before`. The returned object is reused by the next call. */
export function flightEvents(before: Before, s: FlightState, flame: number): Readonly<typeof events> {
  const dt = s.time - before.time
  // A restart runs backwards. The end of a replay or another start place leaps ahead.
  const leap = Math.hypot(s.x - before.x, s.z - before.z) > 100 + 1.5 * Math.max(0, dt) * before.speed
  const jump = dt < 0 || dt > 2 || leap
  events.jump = jump
  events.touchdown =
    !jump && s.grounded && !before.grounded && s.speed > 18
      ? clamp(0.25 + Math.max(0, -before.verticalSpeed) / 6)
      : 0
  events.locked =
    !jump && s.gearPosition !== before.gearPosition && (s.gearPosition <= 0 || s.gearPosition >= 1)
  events.ignition = !jump && before.flame < 0.02 && flame >= 0.02
  events.crash = !jump && s.crashed && !before.crashed
  return events
}
