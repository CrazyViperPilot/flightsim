import { expect, it } from 'vitest'
import { altitudeAngle, speedAngle } from '../src/cockpit/standby'

it('places 400 kt at noon and stops the airspeed hand at the scale limits', () => {
  expect(speedAngle(400)).toBe(0)
  expect(speedAngle(200)).toBeCloseTo(-speedAngle(600))
  expect(speedAngle(-1)).toBe(speedAngle(0))
  expect(speedAngle(890)).toBe(speedAngle(800))
})

it('moves the altimeter hand through one turn per thousand feet, including below sea level', () => {
  expect(altitudeAngle(250)).toBeCloseTo(Math.PI / 2)
  expect(altitudeAngle(3609) - altitudeAngle(2609)).toBeCloseTo(2 * Math.PI)
  expect(altitudeAngle(-250)).toBeCloseTo(-Math.PI / 2)
})
