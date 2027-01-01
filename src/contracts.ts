// Three.js X east, Y up, -Z north. Aircraft forward -Z. SI, rad. Heading clockwise from north, pitch nose up, roll right wing down.
export interface FlightState {
  time: number
  x: number
  y: number
  z: number
  heading: number
  pitch: number
  roll: number
  speed: number
  verticalSpeed: number
  aoa: number
  g: number
  fuel: number
  rpm: number
  gearPosition: number
  // Individual oleo travel in metres, steering and accumulated spin in radians.
  noseCompression: number
  leftCompression: number
  rightCompression: number
  noseSteer: number
  noseSpin: number
  leftSpin: number
  rightSpin: number
  aileron: number
  elevator: number
  rudder: number
  brakePosition: number
  gear: boolean
  grounded: boolean
  crashed: boolean
  throttle: number
  airbrake: boolean
}
export interface ControlInput {
  turbulence?: number
  weather?: import('./world/weatherFront').Weather
  pitch: number
  roll: number
  yaw: number
  throttle: number
  gear: boolean
  brakes: boolean
  airbrake: boolean
  assist: boolean
}
export type Spawn = 'runway' | 'air' | 'approach' | 'valley' | 'apron' | 'germany'
export type Quality = 'Performance' | 'Balanced' | 'Ultra'
export const neutral = (): ControlInput => ({
  pitch: 0,
  roll: 0,
  yaw: 0,
  throttle: 0.65,
  gear: false,
  brakes: false,
  airbrake: false,
  assist: true,
})
