import type { FlightState } from '../contracts'

export type Vec3 = readonly [number, number, number]

export type WeaponId = 'gun' | 'aim9x'
export type WeaponCategory = 'gun' | 'missile' | 'bomb'
export type GuidanceMode = 'ballistic' | 'ir' | 'radar' | 'optical'
export type TargetKind = 'vehicle' | 'container' | 'drone'

/**
 * Unified weapon contract so future stores (Mk 82, AIM-120, AGM-65) share
 * capacity, mount offsets, seeker, flight and impact behavior.
 * Units: SI (metres, seconds, radians, m/s, g). Local mounts use aircraft datum axes (+X right, +Y up, -Z forward).
 */
export interface WeaponSpec {
  readonly id: WeaponId
  readonly label: string
  readonly name: string
  readonly category: WeaponCategory
  readonly capacity: number
  readonly burst: boolean
  /** Fixed simulation ticks (at 120 Hz) between shots. */
  readonly cooldownTicks: number
  /** Local datum mount points in metres. */
  readonly mountOffsets: readonly Vec3[]
  readonly guidance: GuidanceMode
  readonly seekerHalfAngle: number
  readonly minRange: number
  readonly maxRange: number
  readonly lockTime: number
  readonly muzzleSpeed: number
  readonly boostAccel: number
  readonly boostTime: number
  readonly maxSpeed: number
  readonly drag: number
  readonly maxTurnG: number
  readonly maxFlightTime: number
  readonly damage: number
  readonly blastRadius: number
  readonly proximityRadius: number
  readonly spreadRad: number
}

export interface TargetPose {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  heading: number
  pitch?: number
  roll?: number
}

export interface TargetSpec {
  readonly id: string
  readonly kind: TargetKind
  readonly hp: number
  readonly radius: number
  /** Infrared signature strength (0 = cold, 1 = jet drone). */
  readonly irSignature: number
  readonly x?: number
  readonly y?: number
  readonly z?: number
  readonly heading?: number
  readonly orbit?: (time: number) => TargetPose
}

export interface WeaponInput {
  fire: boolean
  switchWeapon: boolean
}

export type WeaponEvent =
  | {
      type: 'select'
      time: number
      weapon: WeaponId
    }
  | {
      type: 'fire'
      time: number
      id: number
      weapon: WeaponId
      station: number
      origin: Vec3
      velocity: Vec3
      forward: Vec3
      targetId?: string
    }
  | {
      type: 'hit'
      time: number
      projectileId: number
      targetId: string
      position: Vec3
      weapon: WeaponId
      damage: number
    }
  | {
      type: 'destroy'
      time: number
      targetId: string
      position: Vec3
      weapon: WeaponId
      kind: TargetKind
    }
  | {
      type: 'impact'
      time: number
      projectileId: number
      position: Vec3
      surface: 'ground' | 'water' | 'air'
      weapon: WeaponId
    }

/** Audio hook events ready for Paket N sound integration. */
export interface WeaponAudioEvent {
  type: 'gun' | 'missile' | 'explosion' | 'impact'
  time: number
  position: Vec3
}

export interface MissileSample {
  time: number
  x: number
  y: number
  z: number
  fx: number
  fy: number
  fz: number
  burning: boolean
}

export interface ActiveProjectileSnapshot {
  id: number
  weapon: WeaponId
  position: Vec3
  velocity: Vec3
  age: number
}

export interface ActiveMissileSnapshot {
  id: number
  position: Vec3
  forward: Vec3
  age: number
  burning: boolean
  fireTime: number
  samples: readonly MissileSample[]
}

export interface TargetSnapshot {
  id: string
  kind: TargetKind
  x: number
  y: number
  z: number
  heading: number
  pitch: number
  roll: number
  destroyed: boolean
  destroyTime?: number
}

export interface EffectEventSnapshot {
  type: 'explosion' | 'groundImpact' | 'airBurnout'
  id: number
  time: number
  position: Vec3
  kind?: TargetKind
}

export interface MissileTrailSnapshot {
  id: number
  fireTime: number
  endTime: number
  samples: readonly MissileSample[]
}

export interface WeaponSnapshot {
  time: number
  selected: WeaponId
  ammo: Record<WeaponId, number>
  /** True while an AIM-9X remains mounted on [leftWingtip, rightWingtip]. */
  rails: [boolean, boolean]
  muzzleFlash: number
  targets: TargetSnapshot[]
  projectiles: ActiveProjectileSnapshot[]
  missiles: ActiveMissileSnapshot[]
  missileTrails: MissileTrailSnapshot[]
  effects: EffectEventSnapshot[]
}

export interface WeaponHudState {
  selected: WeaponId
  label: string
  ammo: number
  gunAmmo: number
  missileAmmo: number
  /** World-space point for gun lead pipper (Zielkreis mit Vorhalt). */
  pipper?: Vec3
  pipperRange?: number
  /** Seeker target tracking info for AIM-9X (and visible target boxes). */
  lockTargetId?: string
  lockPosition?: Vec3
  lockRange?: number
  lockProgress: number
  locked: boolean
  shoot: boolean
  targetsAlive: number
  targetsTotal: number
  /** Up to a few nearest live target world positions for HUD cueing. */
  markers: readonly { x: number; y: number; z: number; kind: TargetKind; locked: boolean }[]
}

export type GroundQuery = (x: number, z: number) => number
export type FlightSample = Pick<
  FlightState,
  'time' | 'x' | 'y' | 'z' | 'heading' | 'pitch' | 'roll' | 'speed' | 'aoa' | 'grounded' | 'crashed'
>
