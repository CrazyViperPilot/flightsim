import { MathUtils, type Object3D } from 'three'
import type { FlightState } from '../contracts'

export type Undercarriage = Pick<
  FlightState,
  | 'gearPosition'
  | 'noseSteer'
  | 'noseCompression'
  | 'leftCompression'
  | 'rightCompression'
  | 'noseSpin'
  | 'leftSpin'
  | 'rightSpin'
>

// Absolute poses make a reversal during travel or a seek in the replay deterministic.
// Door travel leads the legs on extension and trails them on retraction.
export function bindGear(scene: Object3D) {
  function find(name: string) {
    const node = scene.getObjectByName(name)
    if (!node) throw new Error('Fehlendes Fahrwerksgelenk ' + name)
    return node
  }
  const sets = (['N', 'L', 'R'] as const).map((tag) => {
    const side = tag === 'N' ? 0 : tag === 'L' ? -1 : 1
    const leg = find(side === 0 ? 'NoseGear' : side < 0 ? 'LeftMainGear' : 'RightMainGear')
    const piston = find('Piston_' + tag)
    const door = find('Door_' + tag)
    const outer = side ? find('OuterDoor_' + tag) : null
    return {
      side,
      leg,
      piston,
      door,
      outer,
      wheel: find('Wheel_' + tag),
      rest: piston.position.y,
      angle: door.rotation.z,
      outerAngle: outer?.rotation.z ?? 0,
    }
  })
  return function pose(s: Undercarriage) {
    const open = MathUtils.smoothstep(s.gearPosition, 0, 0.24)
    const folded = 1 - MathUtils.smoothstep(s.gearPosition, 0.18, 1)
    const swivel = MathUtils.smoothstep(folded, 0.24, 0.84)
    for (const { side, leg, door, outer, piston, wheel, rest, angle, outerAngle } of sets) {
      door.rotation.z = angle * open
      if (outer) outer.rotation.z = outerAngle * open
      leg.visible = s.gearPosition > 0.012
      if (!side) {
        leg.rotation.x = -1.52 * folded
        piston.rotation.y = -s.noseSteer * (1 - folded)
      } else {
        leg.rotation.set(1.37 * folded, side * 0.56 * swivel, 0, 'YXZ')
        piston.rotation.y = (side * swivel * Math.PI) / 2
      }
      const compression = !side ? s.noseCompression : side < 0 ? s.leftCompression : s.rightCompression
      piston.position.y = rest + MathUtils.clamp(compression, 0, 0.17) * (1 - folded)
      wheel.rotation.x = -(side === 0 ? s.noseSpin : side < 0 ? s.leftSpin : s.rightSpin)
    }
  }
}
