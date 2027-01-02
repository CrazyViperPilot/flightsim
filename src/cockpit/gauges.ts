import { MathUtils } from 'three'
import type { FlightState } from '../contracts'
import { burner } from '../aircraft/exhaust'
import { aperture } from '../aircraft/nozzle'

// Scales of the instruments and the values behind them. Angles run clockwise
// from twelve o'clock in radians. Painted scales and hands use the same
// functions, so they cannot disagree.

const turn = Math.PI * 2
const { clamp } = MathUtils

/** Angle that takes a hand out of view. */
export const hidden = 100
/** Counter position that shows a dash in place of a digit. */
export const dash = 11

// One full turn of the altimeter hand is 1,000 feet, including below sea level.
export const speedAngle = (knots: number) => (clamp(knots / 800, 0, 1) - 0.5) * 5.3
export const altitudeAngle = (feet: number) => (feet / 1000) * turn

const dial = (low: number, high: number) => (value: number) =>
  (clamp((value - low) / (high - low), 0, 1) - 0.5) * 4.9
/** Pounds per square inch. */
export const oilAngle = dial(0, 100)
/** Percent open. */
export const nozzleAngle = dial(0, 100)
/** Percent of N2. */
export const rpmAngle = dial(0, 110)
/** Degrees Celsius. */
export const temperatureAngle = dial(200, 1200)
/** Fuel at 100 % in pounds, the two tanks of the flight model. */
export const capacity = 3800
export const fuelAngle = dial(0, capacity)

/** Degrees on the tape for the angle of attack. */
export const alphaTape = (radians: number) => clamp(MathUtils.radToDeg(radians), -5, 32)
/** Thousands of feet per minute on the tape of the variometer. */
export const climbTape = (metresPerSecond: number) => clamp((metresPerSecond * 60) / 304.8, -6, 6)

/** From true airspeed and height in the standard atmosphere, both metric. */
export function machNumber(speed: number, height: number) {
  const kelvin = Math.max(216.65, 288.15 - 0.0065 * height)
  return speed / Math.sqrt(1.4 * 287.053 * kelvin)
}

/** Positions of the counter wheels, the highest digit first. */
export function drums(value: number, digits: number) {
  const wheels: number[] = []
  let rest = Math.abs(value)
  let carry = 0
  for (let i = 0; i < digits; i++) {
    const wheel = i ? (Math.floor(rest) % 10) + carry : rest % 10
    wheels.unshift(wheel)
    // A wheel takes the next one along between nine and zero.
    carry = Math.max(0, wheel - 9)
    rest /= 10
  }
  return wheels
}

type Place = { x: number; z: number }
/** Direction to a place relative to the nose, and its distance. North is -Z. */
export function bearingTo(s: Place & { heading: number }, place: Place) {
  const x = place.x - s.x,
    z = place.z - s.z
  let angle = Math.atan2(x, -z) - s.heading
  while (angle <= -Math.PI) angle += turn
  while (angle > Math.PI) angle -= turn
  return { angle, miles: Math.hypot(x, z) / 1852 }
}

/** Hour, minute and second hand for seconds since the start of the flight. */
export const clockAngles = (time: number) =>
  [43200, 3600, 60].map((period) => ((time % period) / period) * turn)

/** Idle speed of the engine in the flight model. */
const idle = 0.53
/**
 * The flight model supplies N2 and thrust only. The gear-driven oil pump gives
 * 15 psi at idle and 65 psi at full speed. The turbine reaches 450 °C at idle
 * and 850 °C at full speed, and the burner adds 80 °C. The nozzle is that of
 * the aircraft model. Every value depends on the present state alone.
 */
export function engineGauges({ rpm, throttle }: Pick<FlightState, 'rpm' | 'throttle'>) {
  const spool = (off: number, slow: number, fast: number) =>
    rpm < idle ? off + ((slow - off) * rpm) / idle : slow + ((fast - slow) * (rpm - idle)) / (1 - idle)
  return {
    oil: spool(0, 15, 65),
    nozzle: 100 * aperture(rpm, throttle),
    temperature: spool(15, 450, 850) + 80 * burner(throttle, rpm),
  }
}
