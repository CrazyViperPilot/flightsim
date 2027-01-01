import type * as T from 'three'

// Size and seat of the cockpit in the headset. The origin of the cockpit is the
// design eye, so a uniform scale about it keeps every viewing angle from there
// and only brings the parts closer. In stereo the full-size geometry reads as
// far too large. On the screen and in the hangar it stays as built.

/** Share of the built size, and metres the head moves against the cockpit. */
export const fitDefaults = { cockpitScale: 0.75, seatForward: 0, seatHeight: 0 }
export type FitSettings = typeof fitDefaults
export const fitRanges: Record<keyof FitSettings, [number, number]> = {
  cockpitScale: [0.6, 1],
  seatForward: [-0.15, 0.15],
  seatHeight: [-0.15, 0.15],
}

/** Headset hint field in metres from the design eye, 275 × 31.6 mm. */
export const hintPlace: [number, number, number] = [0, -0.188, -0.612]

function setting(settings: Partial<FitSettings>, key: keyof FitSettings) {
  const value = settings[key],
    [min, max] = fitRanges[key]
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value!)) : fitDefaults[key]
}

/** Scale and place of the cockpit. Without settings it is outside the headset. */
export function cockpitFit(settings?: Partial<FitSettings>) {
  if (!settings) return { scale: 1, y: 0, z: 0 }
  // The cockpit moves against the head. The rig, and with it the landscape
  // and the recentred controllers, stay where they are.
  return {
    scale: setting(settings, 'cockpitScale'),
    y: 0 - setting(settings, 'seatHeight'),
    z: setting(settings, 'seatForward'),
  }
}

type Fitted = {
  root: T.Object3D
  /** Shift of the seat inside the cockpit, in its own metres. */
  moveSeat(y: number, z: number): void
}

/**
 * Applies the fit to the cockpit. `menu` is a group at the design eye whose
 * content comes as much closer as the cockpit, so it stays in front of it.
 * Returns scale, height and depth of the cockpit as set.
 */
export function fitCockpit(cockpit: Fitted, menu: T.Object3D, settings?: Partial<FitSettings>) {
  const { root } = cockpit
  const { scale, y, z } = cockpitFit(settings)
  root.scale.setScalar(scale)
  root.position.set(0, y, z)
  // The seat stays with the pilot. Left behind, it would end up in front of
  // the eyes of one who moved back.
  cockpit.moveSeat(0 - y / scale, 0 - z / scale)
  menu.scale.setScalar(scale)
  return root.scale.x + ' ' + root.position.y + ' ' + root.position.z
}
