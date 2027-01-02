import type { WeaponEvent } from '../weapons/types'

// Pure selection of weapon audio from the deterministic WeaponEvent log,
// previous and displayed simulation time, and listener position/orientation.
// Units: SI (metres, seconds, radians, Hz). Coordinates: +X east, +Y up, -Z north.

/** Speed of sound in metres per second for distant explosions and impacts. */
export const SOUND_SPEED = 340

/** Maximum step in seconds treated as continuous playback; larger steps are jumps. */
export const MAX_STEP = 0.5

/** Full gun rattle hold time after the most recent round (matches muzzleFlash window). */
export const GUN_HOLD = 0.045

/** Total duration until gun rattle fades smoothly to silence after the last round. */
export const GUN_TAIL = 0.18

/** Minimum event-time spacing in seconds between audible gun impacts (frame-rate independent). */
export const IMPACT_SPACING = 0.14

/** Maximum audible distances in metres for distant explosions and gun impacts. */
export const EXPLOSION_MAX_DIST = 12000
export const IMPACT_MAX_DIST = 4500

const MAX_SHOTS_PER_FRAME = 8
const MAX_IMPACTS_PER_FRAME = 2
const MIN_AUDIBLE_GAIN = 0.008

export type SeekerState = 'off' | 'tracking' | 'locked'

export type WeaponShotKind = 'missile' | 'explosion' | 'impact' | 'click'

export interface WeaponShot {
  kind: WeaponShotKind
  gain: number
  cutoff: number
  pan: number
  distance: number
}

export interface WeaponAudioListener {
  /** Jet position in world metres (+X east, +Y up, -Z north). */
  x: number
  y: number
  z: number
  /** Previous jet position for exact wavefront crossing on fast motion (defaults to x, y, z). */
  prevX?: number
  prevY?: number
  prevZ?: number
  /** Aircraft heading in radians (0 = north, +PI/2 = east). */
  heading: number
  /** View yaw relative to nose in radians (positive left). */
  look: number
  /** True in external camera or replay, false in cockpit. */
  external: boolean
  /** Current AIM-9X seeker state (only audible in cockpit). */
  seeker?: SeekerState
  /** True while aircraft is crashed. */
  crashed?: boolean
}

export interface WeaponAudioFrame {
  jump: boolean
  gun: number
  gunTone: number
  seekerGrowl: number
  seekerLock: number
  shots: WeaponShot[]
  readonly pool: WeaponShot[]
}

/** Allocates a reusable result container for zero-allocation per-frame evaluation. */
export function createWeaponAudioFrame(): WeaponAudioFrame {
  const pool: WeaponShot[] = []
  for (let i = 0; i < MAX_SHOTS_PER_FRAME; i++) {
    pool.push({ kind: 'click', gain: 0, cutoff: 1000, pan: 0, distance: 0 })
  }
  return {
    jump: false,
    gun: 0,
    gunTone: 1400,
    seekerGrowl: 0,
    seekerLock: 0,
    shots: [],
    pool,
  }
}

function emit(
  out: WeaponAudioFrame,
  kind: WeaponShotKind,
  gain: number,
  cutoff: number,
  pan: number,
  distance: number,
) {
  const idx = out.shots.length
  if (idx >= out.pool.length) return
  const slot = out.pool[idx]
  slot.kind = kind
  slot.gain = gain
  slot.cutoff = cutoff
  slot.pan = pan
  slot.distance = distance
  out.shots.push(slot)
}

function spatialPan(
  dx: number,
  dy: number,
  dz: number,
  dist: number,
  heading: number,
  look: number,
): number {
  const horiz = Math.hypot(dx, dz)
  if (horiz <= 1 || dist <= 1e-3) return 0
  return 0.85 * (horiz / dist) * Math.sin(Math.atan2(dx, -dz) - heading + look)
}

/**
 * Pure selection of continuous weapon levels and newly arriving one-shot sounds
 * for the displayed simulation timestamp `time` (following `prevTime`).
 *
 * Own shots and launches sound immediately; distant explosions and gun impacts
 * arrive with 340 m/s sound delay, distance attenuation, lowpass dulling, and
 * stereo panning. Jumps forward or backward emit no skipped one-shots.
 */
export function selectWeaponAudio(
  events: readonly WeaponEvent[],
  prevTime: number,
  time: number,
  listener: WeaponAudioListener,
  out: WeaponAudioFrame = createWeaponAudioFrame(),
): WeaponAudioFrame {
  out.shots.length = 0
  const dt = time - prevTime
  const jump = !Number.isFinite(prevTime) || !Number.isFinite(time) || dt < 0 || dt > MAX_STEP
  out.jump = jump

  const { x, y, z, heading, look, external } = listener
  const prevX = listener.prevX ?? x
  const prevY = listener.prevY ?? y
  const prevZ = listener.prevZ ?? z
  const crashed = !!listener.crashed
  const seeker = listener.seeker ?? 'off'

  // Cockpit-only AIM-9X seeker tones (silent outside or after crash).
  if (!external && !crashed) {
    out.seekerGrowl = seeker === 'tracking' ? 0.16 : 0
    out.seekerLock = seeker === 'locked' ? 0.22 : 0
  } else {
    out.seekerGrowl = 0
    out.seekerLock = 0
  }

  let lastGunTime = -Infinity
  let lastAcceptedImpactTime = -Infinity
  let impactsThisFrame = 0

  for (let i = 0; i < events.length; i++) {
    const ev = events[i]
    // Events are chronological up to sub-tick interpolation (< 1/120 s).
    if (ev.time > time + 0.02) break
    if (ev.time > time) continue

    if (ev.type === 'fire') {
      if (ev.weapon === 'gun') {
        if (ev.time > lastGunTime) lastGunTime = ev.time
      } else if (ev.weapon === 'aim9x' && !jump && ev.time > prevTime) {
        const wingPan = (ev.station === 0 ? -0.35 : 0.35) * Math.cos(look)
        emit(out, 'missile', external ? 0.88 : 0.52, external ? 9500 : 1800, wingPan, 0)
      }
      continue
    }

    if (ev.type === 'select') {
      if (!jump && ev.time > prevTime) {
        emit(out, 'click', external ? 0.12 : 0.22, external ? 4000 : 6000, 0, 0)
      }
      continue
    }

    // Distant events: explosion (destroy or AIM-9X ground/water impact) and gun impacts.
    let isExplosion = false
    let isGunImpact = false
    let pos: readonly [number, number, number]

    if (ev.type === 'destroy') {
      isExplosion = true
      pos = ev.position
    } else if (ev.type === 'impact') {
      if (ev.weapon === 'aim9x' && ev.surface !== 'air') {
        isExplosion = true
        pos = ev.position
      } else if (ev.weapon === 'gun' && ev.surface !== 'air') {
        isGunImpact = true
        pos = ev.position
      } else {
        continue
      }
    } else if (ev.type === 'hit') {
      if (ev.weapon !== 'gun') continue
      // Skip fatal hit that is paired with an immediate destroy event at the same timestamp.
      const next = events[i + 1]
      if (next && next.type === 'destroy' && next.targetId === ev.targetId && next.time === ev.time) {
        continue
      }
      isGunImpact = true
      pos = ev.position
    } else {
      continue
    }

    // Frame-rate-independent decimation of rapid 60 Hz gun impacts using event timestamps.
    if (isGunImpact) {
      if (ev.time - lastAcceptedImpactTime < IMPACT_SPACING) continue
      lastAcceptedImpactTime = ev.time
    }

    if (jump || dt === 0) continue

    const dx = pos[0] - x
    const dy = pos[1] - y
    const dz = pos[2] - z
    const dist = Math.hypot(dx, dy, dz)

    const maxDist = isExplosion ? EXPLOSION_MAX_DIST : IMPACT_MAX_DIST
    if (dist >= maxDist) continue

    const prevDist = Math.hypot(pos[0] - prevX, pos[1] - prevY, pos[2] - prevZ)
    const prevWave = (prevTime - ev.time) * SOUND_SPEED
    const currWave = (time - ev.time) * SOUND_SPEED

    // Wavefront crosses listener in (prevTime, time].
    if (prevWave < prevDist && currWave >= dist) {
      const pan = spatialPan(dx, dy, dz, dist, heading, look)
      if (isExplosion) {
        const fade = (1 / (1 + (dist / 950) ** 1.25)) * Math.max(0, 1 - (dist / EXPLOSION_MAX_DIST) ** 2)
        const gain = (external ? 1.0 : 0.62) * fade
        if (gain >= MIN_AUDIBLE_GAIN) {
          const cutoff = (external ? 5200 : 1200) * Math.exp(-dist / 1800) + 95
          emit(out, 'explosion', gain, cutoff, pan, dist)
        }
      } else if (impactsThisFrame < MAX_IMPACTS_PER_FRAME) {
        const fade = (1 / (1 + (dist / 450) ** 1.35)) * Math.max(0, 1 - (dist / IMPACT_MAX_DIST) ** 2)
        const gain = (external ? 0.34 : 0.18) * fade
        if (gain >= MIN_AUDIBLE_GAIN) {
          const cutoff = (external ? 4200 : 1100) * Math.exp(-dist / 1200) + 120
          emit(out, 'impact', gain, cutoff, pan, dist)
          impactsThisFrame++
        }
      }
    }
  }

  // Continuous gun rattle envelope: full during burst, smooth short tail-off after last shot.
  let gunEnv = 0
  if (!crashed && lastGunTime > -Infinity) {
    const age = time - lastGunTime
    if (age >= 0 && age <= GUN_HOLD) {
      gunEnv = 1
    } else if (age > GUN_HOLD && age < GUN_TAIL) {
      const u = (age - GUN_HOLD) / (GUN_TAIL - GUN_HOLD)
      gunEnv = (1 - u) * (1 - u)
    }
  }
  out.gun = gunEnv * (external ? 0.95 : 0.62)
  out.gunTone = external ? 7500 : 1400

  return out
}
