import { MathUtils } from 'three'

// Visual approximation. This JSBSim engine exposes N2 but no nozzle area.
// Close toward dry thrust, then open the exhaust again for the burner effect.
export function aperture(rpm: number, throttle: number) {
  const running = MathUtils.smoothstep(rpm, 0.6, 0.94)
  return 1 - running * (1 - MathUtils.smoothstep(throttle, 0.84, 1))
}
