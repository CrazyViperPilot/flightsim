import { valley, valleyIndex } from '../missions/valley'
import { neutral, type FlightState } from '../contracts'

const limit = (v: number, m: number) => Math.max(-m, Math.min(m, v))
// Desktop demonstration for this fixed game route. The normal JSBSim step
// consumes the same control inputs as a player. No pose or velocity overrides.
export function demoControls(s: FlightState) {
  const c = { ...neutral(), throttle: 0.25 }
  const target = valley[valleyIndex(s.z)]
  if (!target) return c
  const [x, y, z] = target
  const seconds = Math.max(2.2, (s.z - z) / s.speed)
  const heading = Math.atan2(Math.sin(s.heading), Math.cos(s.heading))
  const bank = limit((Math.atan2(x - s.x, seconds * s.speed) - heading) * 5, 0.88)
  c.roll = limit(1.7 * (bank - s.roll) + s.roll * 0.72, 1)
  const climb = limit((y - s.y) / seconds, 15)
  c.pitch = limit((climb - s.verticalSpeed) * 0.022 + climb * 0.009, 0.4)
  return c
}
