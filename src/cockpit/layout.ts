import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CockpitKit } from './kit'

// Where the front of the cockpit sits, in metres from the design eye. Every
// mount is the face of a panel: X to its right, Y up along the face and Z out
// of it towards the pilot. All parts on it are given in these coordinates.
function face(centre: [number, number, number], yaw: number, tilt: number) {
  const right = new T.Vector3(Math.cos(yaw), 0, Math.sin(yaw))
  const facing = new T.Vector3(-Math.sin(yaw), 0, Math.cos(yaw))
  const up = new T.Vector3(0, Math.cos(tilt), 0).addScaledVector(facing, -Math.sin(tilt))
  return new T.Matrix4().makeBasis(right, up, right.clone().cross(up)).setPosition(...centre)
}

// The auxiliary consoles fill the corner between each display, the sill and the
// side shelf. tests/cockpitFront.test.ts checks what the pilot sees and reaches.
export const mounts = {
  /** Between the knees, below the keypad. */
  pedestal: face([0, -0.6275, -0.574], 0, 0.405),
  left: face([-0.53, -0.391, -0.523], -0.764, 0.524),
  right: face([0.53, -0.391, -0.523], 0.764, 0.524),
}
export type Mount = keyof typeof mounts
/** Width and height of the faces. */
export const sizes: Record<Mount, [number, number]> = {
  pedestal: [0.33, 0.375],
  left: [0.15, 0.236],
  right: [0.15, 0.236],
}

export type Spot = readonly [x: number, y: number]
/** Centres of the instruments and controls on each face in metres. */
export const places = {
  pedestal: {
    airspeed: [-0.078, 0.127],
    altimeter: [0.078, 0.127],
    alpha: [-0.118, 0.004],
    attitude: [0, 0.004],
    climb: [0.118, 0.004],
    course: [-0.047, -0.121],
    fuelTest: [0.101, -0.121],
  },
  left: {
    gear: [-0.034, 0.0545],
    gearLamps: [0.04, 0.0585],
    airbrake: [-0.036, -0.0815],
    assist: [0.036, -0.0265],
    // The throttle covers the lower corner when pushed forward, never this one.
    brakes: [-0.036, -0.0265],
    landing: [0.036, -0.0815],
  },
  right: {
    oil: [-0.036, 0.0845],
    nozzle: [0.036, 0.0845],
    rpm: [-0.036, 0.0195],
    temperature: [0.036, 0.0195],
    fuel: [-0.036, -0.0455],
    clock: [0.036, -0.0455],
    cautions: [0, -0.0935],
  },
} satisfies Record<Mount, Record<string, Spot>>

/** A kit that builds on one of the faces. The parts join the common batches. */
export function mounted(kit: CockpitKit, mount: T.Matrix4): CockpitKit {
  const part: CockpitKit['part'] = (geo, x, y, z, m, rx = 0, ry = 0, rz = 0) => {
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z).applyMatrix4(mount)
    kit.part(geo, 0, 0, 0, m)
  }
  return {
    ...kit,
    part,
    box(w, h, d, x, y, z, m, r = 0, angle = 0) {
      part(
        r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
        x,
        y,
        z,
        m,
        0,
        0,
        angle,
      )
    },
  }
}
