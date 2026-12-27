import { describe, expect, it } from 'vitest'
import type { FlightState } from '../src/contracts'
import { detectObstacleCollision } from '../src/world/obstacles'

const state = (x: number, y: number, z: number, extra: Partial<FlightState> = {}): FlightState => ({
  time: 0,
  x,
  y,
  z,
  heading: 0,
  pitch: 0,
  roll: 0,
  speed: 0,
  verticalSpeed: 0,
  aoa: 0,
  g: 1,
  fuel: 1,
  rpm: 0,
  gearPosition: 0,
  noseCompression: 0,
  leftCompression: 0,
  rightCompression: 0,
  noseSteer: 0,
  noseSpin: 0,
  leftSpin: 0,
  rightSpin: 0,
  aileron: 0,
  elevator: 0,
  rudder: 0,
  brakePosition: 0,
  gear: false,
  grounded: false,
  crashed: false,
  throttle: 0,
  airbrake: false,
  ...extra,
})

describe('airport obstacle collision', () => {
  it('detects all eight hangars, tower mast, and both vehicles', () => {
    for (let i = 0; i < 8; i++)
      expect(
        detectObstacleCollision(state(254, 29, 420 + i * 115), state(254, 29, 420 + i * 115))?.id,
      ).toBe(`hangar-${i + 1}`)
    expect(detectObstacleCollision(state(-114, 68, 690), state(-114, 68, 690))?.id).toBe('tower')
    expect(detectObstacleCollision(state(-98, 22, 662), state(-98, 22, 662))?.id).toBe('service-1')
    expect(detectObstacleCollision(state(-91, 22, 715), state(-91, 22, 715))?.id).toBe('service-2')
  })

  it('accounts for wing span and aircraft attitude', () => {
    // Datum is 4 m west of the shell; the starboard wing reaches the portal.
    expect(detectObstacleCollision(state(221, 29, 420), state(221, 29, 420))?.id).toBe('hangar-1')
    // A nose-up aircraft still collides with the upper shell envelope.
    expect(
      detectObstacleCollision(state(254, 38, 420, { pitch: 0.3 }), state(254, 38, 420, { pitch: 0.3 }))
        ?.id,
    ).toBe('hangar-1')
  })

  it('distinguishes the nose from the empty space ahead of the wingtips', () => {
    const nose = state(216.5, 23, 420, { heading: Math.PI / 2 })
    expect(detectObstacleCollision(nose, nose)?.id).toBe('hangar-1')
    const clear = state(216.5, 23, 463, { heading: Math.PI / 2 })
    expect(detectObstacleCollision(clear, clear)).toBeNull()
    const above = state(254, 41, 420)
    expect(detectObstacleCollision(above, above)).toBeNull()
    const banked = state(254, 41, 420, { roll: Math.PI / 2 })
    expect(detectObstacleCollision(banked, banked)?.id).toBe('hangar-1')
  })

  it('sweeps between states so a fast pass cannot tunnel through a hangar', () => {
    const hit = detectObstacleCollision(state(180, 29, 420), state(330, 29, 420))
    expect(hit?.id).toBe('hangar-1')
    expect(hit?.time).toBeGreaterThan(0)
    expect(hit?.time).toBeLessThan(1)
  })

  it('returns null for a clear, distant path', () => {
    expect(detectObstacleCollision(state(0, 100, 0), state(0, 100, 100))).toBeNull()
  })
})
