import { Euler, Quaternion, Vector3 } from 'three'
import type { FlightState } from './contracts'

const shots = ['follow', 'pass', 'wing', 'front'] as const
export type ReplayMode = (typeof shots)[number] | 'auto' | 'free'
const duration = 5
export function shotAt(seconds: number) {
  return shots[Math.floor(seconds / duration) % shots.length]
}

const channels = [
  'x',
  'y',
  'z',
  'speed',
  'verticalSpeed',
  'aoa',
  'g',
  'fuel',
  'throttle',
  'rpm',
  'gearPosition',
  'noseCompression',
  'leftCompression',
  'rightCompression',
  'noseSteer',
  'noseSpin',
  'leftSpin',
  'rightSpin',
  'aileron',
  'elevator',
  'rudder',
  'brakePosition',
] as const
const back = new Vector3(0, 0, 1)

// All scratch storage belongs to one player. No previous pose or wall time
// enters the calculation. Offset and rotation are in world axes relative to CG.
export class ReplayCamera {
  zoom = 1
  readonly offset = new Vector3()
  readonly rotation = new Quaternion()
  readonly attitude = new Quaternion()
  private readonly e = new Euler(0, 0, 0, 'YXZ')
  private readonly q = new Quaternion()
  private readonly direction = new Vector3()
  private readonly directionTarget = new Vector3()
  private readonly state: FlightState
  private readonly anchor: FlightState

  constructor(
    private readonly frames: readonly FlightState[],
    private readonly ground: (x: number, z: number) => number,
  ) {
    this.state = { ...frames[0] }
    this.anchor = { ...frames[0] }
  }

  private interpolate(time: number, s: FlightState, rotation: Quaternion) {
    const path = this.frames
    let lo = 0,
      hi = path.length - 1
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (path[mid].time <= time) lo = mid
      else hi = mid
    }
    const a = path[lo],
      b = path[hi]
    const f = b.time === a.time ? 1 : Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time)))
    const flags = f < 1 ? a : b
    s.gear = flags.gear
    s.grounded = flags.grounded
    s.airbrake = flags.airbrake
    s.crashed = flags.crashed
    s.time = time
    for (const k of channels) s[k] = a[k] + (b[k] - a[k]) * f
    // Heading and roll can both jump by pi when crossing the vertical.
    rotation.setFromEuler(this.e.set(a.pitch, -a.heading, -a.roll))
    rotation.slerp(this.q.setFromEuler(this.e.set(b.pitch, -b.heading, -b.roll)), f)
    this.e.setFromQuaternion(rotation, 'YXZ')
    s.pitch = this.e.x
    s.heading = -this.e.y
    s.roll = -this.e.z
  }

  sample(time: number, mode: ReplayMode, aspect = 1.6, yaw = -0.58, pitch = 0.31, distance = 12.8) {
    const s = this.state,
      p = this.offset,
      r = this.rotation
    const elapsed = time - this.frames[0].time
    const shot = mode === 'auto' ? shotAt(elapsed) : mode
    const scale = Math.max(1, 1.05 / aspect)
    this.interpolate(time, s, this.attitude)
    if (shot === 'pass') {
      const start = time - (elapsed % duration)
      const mid = (start + Math.min(start + duration, this.frames[this.frames.length - 1].time)) / 2
      const a = this.anchor
      this.interpolate(mid, a, r)
      // Choose a horizontal normal across the track. Keep the tripod on
      // the far side of every segment of this shot, even on a tight turn.
      p.set(1, 0, 0).applyQuaternion(r)
      if (Math.hypot(p.x, p.z) < 0.2) p.set(0, 1, 0).applyQuaternion(r)
      p.y = 0
      p.normalize()
      let extent = 0
      for (let i = 0; i < this.frames.length; i++) {
        const frame = this.frames[i]
        if (i + 1 < this.frames.length && this.frames[i + 1].time < start) continue
        extent = Math.max(extent, (frame.x - a.x) * p.x + (frame.z - a.z) * p.z)
        if (frame.time >= start + duration) break
      }
      r.setFromEuler(this.e.set(0, Math.atan2(p.x, p.z), 0))
      p.multiplyScalar(extent + 36 * scale)
      p.x += a.x - s.x
      p.y = a.y + 5 - s.y
      p.z += a.z - s.z
    } else {
      if (shot === 'free') {
        r.setFromEuler(this.e.set(-pitch, yaw, 0))
        p.set(0, 0, distance * Math.max(1, 1.22 / aspect)).applyQuaternion(r)
      } else {
        if (shot === 'wing') p.set(12.6, 1.8, 3.5)
        else if (shot === 'front') p.set(-6, 2, -17)
        else p.set(-6, 4, 16)
        p.multiplyScalar(scale)
        r.setFromEuler(this.e.set(-Math.atan2(p.y, Math.hypot(p.x, p.z)), Math.atan2(p.x, p.z), 0))
      }
      p.applyQuaternion(this.attitude)
      r.premultiply(this.attitude)
    }
    const floor = Math.max(0, this.ground(s.x + p.x, s.z + p.z)) + 2 - s.y
    p.y = Math.max(p.y, floor)
    // Keep a 9.5 m sphere clear even when lifting a downward-facing mount.
    if (p.lengthSq() < 9.5 ** 2) p.y = Math.sqrt(9.5 ** 2 - p.x * p.x - p.z * p.z)
    // A longer lens follows the passing aircraft without moving the tripod.
    this.zoom = shot === 'pass' ? Math.min(20, p.length() / (31 * scale)) : 1
    // Transport the original up axis instead of using world-up at the poles.
    this.direction.copy(back).applyQuaternion(r)
    r.premultiply(this.q.setFromUnitVectors(this.direction, this.directionTarget.copy(p).normalize()))
    return s
  }
}
