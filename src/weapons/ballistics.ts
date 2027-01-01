import { hash } from '../world/height'
import { gunSpec } from './catalog'
import type { FlightSample, GroundQuery, Vec3 } from './types'

export const GRAVITY = 9.81

export interface Basis {
  right: Vec3
  up: Vec3
  forward: Vec3
}

/**
 * Orthonormal aircraft axes in world coordinates (+X east, +Y up, -Z north),
 * matching Three.js Euler(pitch, -heading, -roll, 'YXZ') used by rig and obstacles.ts.
 */
export function aircraftBasis(s: Pick<FlightSample, 'heading' | 'pitch' | 'roll'>): Basis {
  const h = s.heading
  const p = s.pitch
  const r = s.roll
  const r0x = Math.cos(h),
    r0y = 0,
    r0z = Math.sin(h)
  const fx = Math.sin(h) * Math.cos(p),
    fy = Math.sin(p),
    fz = -Math.cos(h) * Math.cos(p)
  const u0x = -Math.sin(h) * Math.sin(p),
    u0y = Math.cos(p),
    u0z = Math.cos(h) * Math.sin(p)
  const cr = Math.cos(r),
    sr = Math.sin(r)
  return {
    right: [r0x * cr - u0x * sr, r0y * cr - u0y * sr, r0z * cr - u0z * sr],
    up: [r0x * sr + u0x * cr, r0y * sr + u0y * cr, r0z * sr + u0z * cr],
    forward: [fx, fy, fz],
  }
}

/** Transforms a local aircraft datum offset (+X right, +Y up, +Z aft) to world metres. */
export function mountWorldPosition(s: FlightSample, local: Vec3, basis = aircraftBasis(s)): Vec3 {
  const [lx, ly, lz] = local
  const { right: R, up: U, forward: F } = basis
  return [
    s.x + lx * R[0] + ly * U[0] - lz * F[0],
    s.y + lx * R[1] + ly * U[1] - lz * F[1],
    s.z + lx * R[2] + ly * U[2] - lz * F[2],
  ]
}

/** World velocity vector of the aircraft in m/s accounting for AoA. */
export function aircraftVelocity(s: FlightSample, basis = aircraftBasis(s)): Vec3 {
  const ca = Math.cos(s.aoa),
    sa = Math.sin(s.aoa)
  const { forward: F, up: U } = basis
  return [
    (F[0] * ca - U[0] * sa) * s.speed,
    (F[1] * ca - U[1] * sa) * s.speed,
    (F[2] * ca - U[2] * sa) * s.speed,
  ]
}

/** Deterministic small angular spread around forward for cannon bursts. */
export function applySpread(
  forward: Vec3,
  right: Vec3,
  up: Vec3,
  spreadRad: number,
  seed: number,
): Vec3 {
  if (spreadRad <= 0) return forward
  const angle = hash(seed, 3137) * Math.PI * 2
  const mag = Math.sqrt(hash(seed, 7919)) * spreadRad
  const dx = Math.cos(angle) * mag
  const dy = Math.sin(angle) * mag
  const x = forward[0] + right[0] * dx + up[0] * dy
  const y = forward[1] + right[1] * dx + up[1] * dy
  const z = forward[2] + right[2] * dx + up[2] * dy
  const len = Math.hypot(x, y, z) || 1
  return [x / len, y / len, z / len]
}

/**
 * Exact analytical solution for ballistic motion under gravity and linear drag:
 * dv/dt = -k*v - (0, g, 0). Used identically in fixed-step simulation and replay rendering.
 */
export function projectilePositionAt(origin: Vec3, velocity: Vec3, age: number, drag: number): Vec3 {
  if (age <= 0) return origin
  if (drag <= 1e-6) {
    return [
      origin[0] + velocity[0] * age,
      origin[1] + velocity[1] * age - 0.5 * GRAVITY * age * age,
      origin[2] + velocity[2] * age,
    ]
  }
  const e = (1 - Math.exp(-drag * age)) / drag
  return [
    origin[0] + velocity[0] * e,
    origin[1] + (velocity[1] + GRAVITY / drag) * e - (GRAVITY / drag) * age,
    origin[2] + velocity[2] * e,
  ]
}

export function projectileVelocityAt(velocity: Vec3, age: number, drag: number): Vec3 {
  if (age <= 0) return velocity
  if (drag <= 1e-6) return [velocity[0], velocity[1] - GRAVITY * age, velocity[2]]
  const decay = Math.exp(-drag * age)
  return [
    velocity[0] * decay,
    (velocity[1] + GRAVITY / drag) * decay - GRAVITY / drag,
    velocity[2] * decay,
  ]
}

/**
 * Continuous swept intersection between moving segment A->B and a sphere at C with radius r.
 * Returns normalized hit fraction t in [0, 1] or null if no hit.
 */
export function segmentSphereHit(a: Vec3, b: Vec3, center: Vec3, radius: number): number | null {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2]
  const fx = a[0] - center[0],
    fy = a[1] - center[1],
    fz = a[2] - center[2]
  const r2 = radius * radius
  const c = fx * fx + fy * fy + fz * fz - r2
  if (c <= 0) return 0
  const aa = dx * dx + dy * dy + dz * dz
  if (aa <= 1e-12) return null
  const halfB = fx * dx + fy * dy + fz * dz
  const disc = halfB * halfB - aa * c
  if (disc < 0) return null
  const t = (-halfB - Math.sqrt(disc)) / aa
  if (t >= 0 && t <= 1) return t
  return null
}

/**
 * Computes the LCOS/CCIP HUD gun pipper world point.
 * Placing the pipper directly over a target accounts for aircraft velocity,
 * target velocity (lead / Vorhalt), muzzle velocity, aerodynamic drag, and gravity drop.
 */
export function computeGunPipper(
  s: FlightSample,
  targetPos?: { x: number; y: number; z: number },
  targetVel?: { x: number; y: number; z: number },
  groundAt?: GroundQuery,
): { point: Vec3; range: number } {
  const basis = aircraftBasis(s)
  const origin = mountWorldPosition(s, gunSpec.mountOffsets[0], basis)
  const jetVel = aircraftVelocity(s, basis)
  const muzzleVel: Vec3 = [
    jetVel[0] + basis.forward[0] * gunSpec.muzzleSpeed,
    jetVel[1] + basis.forward[1] * gunSpec.muzzleSpeed,
    jetVel[2] + basis.forward[2] * gunSpec.muzzleSpeed,
  ]

  let tof = 1.0
  let range = 1000

  if (targetPos) {
    const tvx = targetVel?.x ?? 0
    const tvy = targetVel?.y ?? 0
    const tvz = targetVel?.z ?? 0
    // Two fixed-point iterations converge time-of-flight accurately even for crossing drones.
    const d0 = Math.hypot(targetPos.x - origin[0], targetPos.y - origin[1], targetPos.z - origin[2])
    range = d0
    tof = Math.max(
      0.05,
      Math.min(gunSpec.maxFlightTime, d0 / (gunSpec.muzzleSpeed + Math.max(0, s.speed))),
    )
    for (let i = 0; i < 2; i++) {
      const px = targetPos.x + tvx * tof
      const py = targetPos.y + tvy * tof
      const pz = targetPos.z + tvz * tof
      const d = Math.hypot(px - origin[0], py - origin[1], pz - origin[2])
      const effSpeed = gunSpec.muzzleSpeed * Math.exp(-gunSpec.drag * tof * 0.5) + s.speed * 0.5
      tof = Math.max(0.05, Math.min(gunSpec.maxFlightTime, d / Math.max(200, effSpeed)))
    }
    const bulletAtTof = projectilePositionAt(origin, muzzleVel, tof, gunSpec.drag)
    // Subtract target displacement so aligning the pipper on the current target position
    // aims the nose ahead by the exact lead offset.
    return {
      point: [bulletAtTof[0] - tvx * tof, bulletAtTof[1] - tvy * tof, bulletAtTof[2] - tvz * tof],
      range,
    }
  }

  // No specific target: ray-march along the ballistic curve to find ground CCIP impact.
  if (groundAt) {
    const step = 0.08
    let prev = origin
    for (let t = step; t <= 2.6; t += step) {
      const next = projectilePositionAt(origin, muzzleVel, t, gunSpec.drag)
      const g = groundAt(next[0], next[2])
      if (next[1] <= g) {
        const prevG = groundAt(prev[0], prev[2])
        const denom = prev[1] - prevG - (next[1] - g)
        const frac = denom > 1e-4 ? Math.max(0, Math.min(1, (prev[1] - prevG) / denom)) : 0.5
        const hit: Vec3 = [
          prev[0] + (next[0] - prev[0]) * frac,
          prev[1] + (next[1] - prev[1]) * frac,
          prev[2] + (next[2] - prev[2]) * frac,
        ]
        return {
          point: hit,
          range: Math.hypot(hit[0] - origin[0], hit[1] - origin[1], hit[2] - origin[2]),
        }
      }
      prev = next
    }
  }

  const fallback = projectilePositionAt(origin, muzzleVel, 0.9, gunSpec.drag)
  return {
    point: fallback,
    range: Math.hypot(fallback[0] - origin[0], fallback[1] - origin[1], fallback[2] - origin[2]),
  }
}
