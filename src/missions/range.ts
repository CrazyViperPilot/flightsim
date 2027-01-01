import type { FlightState } from '../contracts'
import { terrainHeight } from '../world/height'
import type { TargetPose, TargetSpec, WeaponHudState } from '../weapons/types'

/** Mission index 9 (10th card), keeping saved best scores viper.best.0..8 intact. */
export const rangeId = 9
export const rangeDuration = 300

/**
 * Flat, tree-free valley floor clearing north of the runway, clear of river,
 * road, village, airfield and bridge. Coordinates in metres (+X east, +Y up, -Z north).
 */
export const rangeCenter = { x: -215, z: -3320 } as const

/** Perimeter marker blocks delineating the shooting range compound (metres). */
export const rangeMarkers: readonly { x: number; y: number; z: number; yaw: number }[] = [
  { x: -300, y: 20, z: -3420, yaw: 0 },
  { x: -130, y: 20, z: -3420, yaw: 0 },
  { x: -300, y: 20, z: -3220, yaw: 0 },
  { x: -130, y: 20, z: -3220, yaw: 0 },
  { x: -300, y: 20, z: -3320, yaw: Math.PI / 2 },
  { x: -130, y: 20, z: -3320, yaw: Math.PI / 2 },
  { x: -215, y: 20, z: -3420, yaw: 0 },
  { x: -215, y: 20, z: -3220, yaw: 0 },
]

/**
 * Three deterministic target drone orbits as pure functions of simulation time `t`.
 * Each drone remains well above valley terrain over the entire 5-minute mission.
 */
export function droneAt(index: number, time: number): TargetPose {
  const t = Math.max(0, time)
  if (index === 0) {
    // Starts directly ahead of valley spawn (0, 400, 0) for immediate acquisition.
    const r = 480,
      w = 72 / r,
      a = t * w
    const x = -215 + Math.sin(a) * r
    const z = -3200 + Math.cos(a) * r
    const y = 360 + Math.sin(a * 2) * 25
    const vx = Math.cos(a) * r * w
    const vz = -Math.sin(a) * r * w
    const vy = Math.cos(a * 2) * 25 * 2 * w
    const horiz = Math.hypot(vx, vz) || 1
    return {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      heading: Math.atan2(vx, -vz),
      pitch: Math.atan2(vy, horiz),
      roll: Math.atan((horiz * w) / 9.81),
    }
  }
  if (index === 1) {
    const rx = 680,
      rz = 420,
      w = -82 / 560,
      a = t * w + 0.9
    const x = -215 + Math.cos(a) * rx
    const z = -3550 + Math.sin(a) * rz
    const y = 510 + Math.sin(a) * 40
    const vx = -Math.sin(a) * rx * w
    const vz = Math.cos(a) * rz * w
    const vy = Math.cos(a) * 40 * w
    const horiz = Math.hypot(vx, vz) || 1
    return {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      heading: Math.atan2(vx, -vz),
      pitch: Math.atan2(vy, horiz),
      roll: Math.atan((horiz * w) / 9.81),
    }
  }
  const r = 850,
    w = 88 / r,
    a = t * w + 2.4
  const x = -240 + Math.cos(a) * r
  const z = -3400 + Math.sin(a) * r
  const y = 680 + Math.cos(a * 2) * 50
  const vx = -Math.sin(a) * r * w
  const vz = Math.cos(a) * r * w
  const vy = -Math.sin(a * 2) * 50 * 2 * w
  const horiz = Math.hypot(vx, vz) || 1
  return {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    heading: Math.atan2(vx, -vz),
    pitch: Math.atan2(vy, horiz),
    roll: Math.atan((horiz * w) / 9.81),
  }
}

/** Six ground targets (3 old armored vehicles + 3 containers) and three air target drones. */
export function rangeTargets(): TargetSpec[] {
  const ground = (
    id: string,
    kind: 'vehicle' | 'container',
    x: number,
    z: number,
    heading: number,
  ): TargetSpec => ({
    id,
    kind,
    hp: kind === 'vehicle' ? 2 : 1,
    radius: kind === 'vehicle' ? 5.2 : 4.6,
    irSignature: kind === 'vehicle' ? 0.4 : 0,
    x,
    y: terrainHeight(x, z) + (kind === 'vehicle' ? 1.5 : 1.4),
    z,
    heading,
  })
  return [
    ground('tank-1', 'vehicle', -255, -3265, 0.4),
    ground('tank-2', 'vehicle', -185, -3305, -0.6),
    ground('tank-3', 'vehicle', -230, -3375, 0.15),
    ground('box-1', 'container', -165, -3255, 0.0),
    ground('box-2', 'container', -265, -3345, Math.PI / 2),
    ground('box-3', 'container', -175, -3385, 0.3),
    { id: 'drone-1', kind: 'drone', hp: 1, radius: 6.0, irSignature: 1, orbit: (t) => droneAt(0, t) },
    { id: 'drone-2', kind: 'drone', hp: 1, radius: 6.0, irSignature: 1, orbit: (t) => droneAt(1, t) },
    { id: 'drone-3', kind: 'drone', hp: 1, radius: 6.0, irSignature: 1, orbit: (t) => droneAt(2, t) },
  ]
}

export interface RangeScoreInput {
  destroyed: number
  total: number
  elapsed: number
  gunLeft: number
  missilesLeft: number
}

/**
 * Scores the shooting range from 0 to 100 based on targets destroyed (70),
 * speed (15), and remaining ammunition (15).
 */
export function rangeScore({
  destroyed,
  total,
  elapsed,
  gunLeft,
  missilesLeft,
}: RangeScoreInput): number {
  if (total <= 0 || destroyed <= 0) return 0
  const hitRatio = Math.max(0, Math.min(1, destroyed / total))
  const timeRatio = Math.max(0, Math.min(1, 1 - elapsed / rangeDuration))
  const ammoRatio = Math.max(0, Math.min(1, 0.65 * (gunLeft / 510) + 0.35 * (missilesLeft / 2)))
  const raw = 70 * hitRatio + 15 * hitRatio * timeRatio + 15 * hitRatio * ammoRatio
  return Math.max(0, Math.min(100, Math.round(raw)))
}

function formatClock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

export function rangeHint(
  hud: WeaponHudState,
  alive: number,
  total: number,
  elapsed: number,
  vr: boolean,
  freeFlight = false,
) {
  const weaponStr = hud.label + ' ' + hud.ammo
  const lockStr =
    hud.selected === 'aim9x' && hud.lockRange !== undefined
      ? hud.shoot
        ? (vr ? 'FEUER ' : 'Schussfreigabe ') +
          (hud.lockRange / 1000).toFixed(1).replace('.', ',') +
          ' km'
        : (vr ? 'SUCHE ' : 'Erfassung ') + Math.round(hud.lockProgress * 100) + '%'
      : ''
  if (freeFlight) {
    if (vr) return ['FREIFLUG', weaponStr, lockStr].filter(Boolean).join(' · ')
    return ['Freier Flug', weaponStr, lockStr || 'Leertaste Feuer · X Waffe'].filter(Boolean).join(' · ')
  }
  const clock = formatClock(rangeDuration - elapsed)
  const targetStr = (vr ? 'ZIELE ' : 'Ziele ') + (total - alive) + '/' + total
  if (vr) return [weaponStr, lockStr || targetStr, clock].filter(Boolean).join(' · ')
  return [
    'Schießplatz',
    weaponStr,
    lockStr,
    targetStr,
    clock,
    lockStr ? '' : 'Leertaste Feuer · X Waffe',
  ]
    .filter(Boolean)
    .join(' · ')
}

export interface RangeProgress {
  destroyed: number
  total: number
  gunLeft: number
  missilesLeft: number
}

export class RangeMission {
  step(s: FlightState, progress?: RangeProgress) {
    const destroyed = progress?.destroyed ?? 0
    const total = progress?.total ?? 9
    const gunLeft = progress?.gunLeft ?? 510
    const missilesLeft = progress?.missilesLeft ?? 2

    if (total > 0 && destroyed >= total) {
      const score = rangeScore({ destroyed, total, elapsed: s.time, gunLeft, missilesLeft })
      return {
        title: 'Schießplatz abgeschlossen',
        text:
          'Alle ' +
          total +
          ' Ziele in ' +
          Math.round(s.time) +
          ' s zerstört · Restmunition ' +
          gunLeft +
          ' Schuss, ' +
          missilesLeft +
          ' AIM-9X.',
        score,
      }
    }
    if (s.time >= rangeDuration) {
      const score = rangeScore({ destroyed, total, elapsed: rangeDuration, gunLeft, missilesLeft })
      return {
        title: 'Zeit abgelaufen',
        text:
          destroyed +
          ' von ' +
          total +
          ' Zielen zerstört · Restmunition ' +
          gunLeft +
          ' Schuss, ' +
          missilesLeft +
          ' AIM-9X.',
        score,
      }
    }
    return undefined
  }
}
