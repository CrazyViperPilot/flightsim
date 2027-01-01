import type { WeaponId, WeaponSpec } from './types'

/**
 * M61A1 20mm Vulcan rotary cannon mounted in the left strake of the F-16C.
 * Mount offset in aircraft datum metres (+X right, +Y up, -Z forward).
 */
export const gunSpec: WeaponSpec = {
  id: 'gun',
  label: 'GUN',
  name: 'Bordkanone',
  category: 'gun',
  capacity: 510,
  burst: true,
  cooldownTicks: 2, // 60 rounds/s at 120 Hz fixed tick -> ~8.5 s total burst time
  mountOffsets: [[-0.92, 0.34, -1.65]],
  guidance: 'ballistic',
  seekerHalfAngle: 0,
  minRange: 60,
  maxRange: 2500,
  lockTime: 0,
  muzzleSpeed: 1050,
  boostAccel: 0,
  boostTime: 0,
  maxSpeed: 1400,
  drag: 0.04,
  maxTurnG: 0,
  maxFlightTime: 3.2,
  damage: 1,
  blastRadius: 0,
  proximityRadius: 0,
  spreadRad: 0.0012,
}

/**
 * AIM-9X Sidewinder short-range infrared air-to-air missile on wingtip LAU-129 rails.
 * Wingtip rail coordinates match tools/aircraft.py (x = ±4.943, y = -0.013, z = 1.05..3.073).
 */
export const aim9xSpec: WeaponSpec = {
  id: 'aim9x',
  label: 'AIM-9X',
  name: 'AIM-9X',
  category: 'missile',
  capacity: 2,
  burst: false,
  cooldownTicks: 60, // 0.5 s safety separation between launches
  mountOffsets: [
    [-4.95, -0.013, 1.85],
    [4.95, -0.013, 1.85],
  ],
  guidance: 'ir',
  seekerHalfAngle: (24 * Math.PI) / 180,
  minRange: 220,
  maxRange: 6200,
  lockTime: 0.6,
  muzzleSpeed: 35, // initial rail kick added to aircraft velocity
  boostAccel: 240,
  boostTime: 2.8,
  maxSpeed: 620,
  drag: 0.028,
  maxTurnG: 24,
  maxFlightTime: 11.0,
  damage: 10,
  blastRadius: 12,
  proximityRadius: 9,
  spreadRad: 0,
}

export const weaponCatalog: readonly WeaponSpec[] = [gunSpec, aim9xSpec]

export const weaponById: Record<WeaponId, WeaponSpec> = {
  gun: gunSpec,
  aim9x: aim9xSpec,
}

export function nextWeaponId(current: WeaponId): WeaponId {
  const index = weaponCatalog.findIndex((w) => w.id === current)
  return weaponCatalog[(index + 1) % weaponCatalog.length].id
}
