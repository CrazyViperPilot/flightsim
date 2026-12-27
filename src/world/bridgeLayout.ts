import { riverAxis } from './height'

/** In metres, centred over the river. X east, Y up, -Z north. */
export const bridge = {
  x: riverAxis(-5500),
  z: -5500,
  deckY: 27.5,
  halfLength: 144,
  halfWidth: 8,
  trussHalf: 74,
  top: 43,
  deckThickness: 3,
  rampLength: 34,
  pierSpacing: 55,
  laneOffset: 3.2,
  ground: 20,
} as const
export const rise = bridge.deckY - bridge.ground
export const slope = Math.atan2(rise, bridge.rampLength)
export const roadEnd = bridge.halfLength + bridge.rampLength
export function roadHeight(offset: number) {
  return (
    bridge.deckY -
    rise * Math.min(1, Math.max(0, (Math.abs(offset) - bridge.halfLength) / bridge.rampLength))
  )
}
