import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CockpitKit } from './kit'

// Moving assemblies in metres, origin at each grip's base. Geometry is
// merged by finish within the pivot so the detailing adds no per-key draws.
export function grips(
  { part, box, black, metal, charcoal, pale, red }: CockpitKit,
  batch: (name: string) => T.Group,
) {
  function hat(x: number, y: number, z: number, r: number, m: T.Material, angle = 0) {
    const place = (geo: T.BufferGeometry, offset: number, material: T.Material) => {
      part(geo.translate(0, offset, 0), x, y, z, material, angle)
    }
    place(new T.CylinderGeometry(r * 1.14, r * 1.24, 0.006, 16), 0, black)
    place(new T.CylinderGeometry(r * 0.67, r * 0.6, 0.007, 12), 0.005, metal)
    place(new T.CylinderGeometry(r * 0.96, r, 0.009, 12), 0.012, m)
    for (let i = 0; i < 4; i++) {
      const ridge = new T.BoxGeometry(r * 0.25, 0.002, r * 0.57)
        .translate(0, 0, r * 0.58)
        .rotateY((i * Math.PI) / 2)
      place(ridge, 0.017, black)
    }
  }
  // Bent palm grip, lower finger shelf, paddle, two-stage trigger and thumb hats.
  const contour = [
    [0.051, 0.028, 0.004],
    [0.081, 0.031, 0.003],
    [0.094, 0.036, 0.003],
    [0.101, 0.031, 0.003],
    [0.116, 0.026, 0.004],
    [0.144, 0.024, 0],
    [0.168, 0.027, -0.006],
    [0.187, 0.033, -0.011],
    [0.21, 0.036, -0.013],
  ]
  const handle = new T.LatheGeometry(
    contour.map(([y, r]) => new T.Vector2(r, y)),
    24,
  )
  const pos = handle.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const [y, , z] = contour[i % contour.length]
    pos.setXYZ(i, pos.getX(i) - 0.065 * (y - 0.1), y, pos.getZ(i) * 1.13 + z)
  }
  handle.computeVertexNormals()
  part(handle, 0, 0, 0, black)
  box(0.08, 0.017, 0.089, -0.002, 0.092, 0, charcoal, 0.008, -0.055)
  for (let j = 0; j < 4; j++)
    box(0.043, 0.006, 0.02, -0.003, 0.109 + j * 0.016, -0.024 - j * 0.002, charcoal, 0.003)
  part(
    new RoundedBoxGeometry(0.081, 0.077, 0.096, 2, 0.024),
    -0.004,
    0.201,
    -0.009,
    black,
    -0.17,
    0,
    0.1,
  )
  part(
    new RoundedBoxGeometry(0.077, 0.032, 0.096, 2, 0.014),
    -0.006,
    0.232,
    -0.004,
    charcoal,
    -0.17,
    0,
    0.1,
  )
  part(new RoundedBoxGeometry(0.071, 0.018, 0.089, 1, 0.008), -0.007, 0.24, -0.003, black, -0.17, 0, 0.1)
  part(new RoundedBoxGeometry(0.022, 0.048, 0.016, 2, 0.006), -0.007, 0.164, -0.045, red, 0.28)
  box(0.038, 0.013, 0.012, -0.006, 0.189, -0.054, metal, 0.004)
  part(new RoundedBoxGeometry(0.024, 0.043, 0.009, 1, 0.004), -0.004, 0.117, -0.056, metal, -0.27)
  box(0.031, 0.01, 0.014, -0.004, 0.137, -0.06, black, 0.003)
  hat(0.008, 0.249, 0.016, 0.015, metal, -0.17)
  hat(-0.023, 0.238, -0.023, 0.012, charcoal, -0.17)
  hat(-0.023, 0.211, 0.039, 0.013, metal, 1.3)
  hat(0.009, 0.189, 0.04, 0.011, black, 1.4)
  part(new T.CylinderGeometry(0.011, 0.013, 0.008, 18), 0.015, 0.247, -0.021, metal, -0.17)
  part(new T.CylinderGeometry(0.008, 0.009, 0.009, 18), 0.015, 0.254, -0.022, red, -0.17)
  for (const x of [-0.033, 0.022])
    part(new T.CylinderGeometry(0.0025, 0.0025, 0.003, 8), x, 0.251, 0.031, pale)
  const stick = batch('Side stick')
  stick.position.set(0.352, -0.532, -0.165)

  // Throttle lever, ridged hand rest, end cap and rotary controls.
  box(0.039, 0.118, 0.043, 0, -0.024, 0, black, 0.009)
  box(0.053, 0.081, 0.059, 0, -0.006, 0, metal, 0.011)
  for (let i = 0; i < 4; i++) box(0.054, 0.005, 0.043, 0, -0.031 + i * 0.013, 0.004, black)
  part(new RoundedBoxGeometry(0.125, 0.083, 0.086, 2, 0.022), -0.004, 0.039, 0.002, black, -0.23)
  part(new T.CylinderGeometry(0.038, 0.038, 0.14, 24), 0.001, 0.062, 0, charcoal, 0, 0, Math.PI / 2)
  for (let i = 0; i < 13; i++)
    part(
      new T.CylinderGeometry(0.039, 0.039, 0.004, 24),
      -0.061 + i * 0.009,
      0.062,
      0,
      black,
      0,
      0,
      Math.PI / 2,
    )
  box(0.055, 0.078, 0.099, 0.053, 0.064, 0.005, black, 0.018)
  for (const z of [-0.024, 0.024]) {
    part(new T.CylinderGeometry(0.014, 0.014, 0.009, 20), 0.056, 0.105, z, metal)
    part(new T.CylinderGeometry(0.011, 0.011, 0.007, 20), 0.056, 0.112, z, black)
    for (let i = -1; i <= 1; i++) box(0.016, 0.002, 0.0016, 0.056, 0.116, z + 0.004 * i, pale)
  }
  hat(0.016, 0.099, 0.007, 0.012, metal)
  hat(0.054, 0.073, 0.052, 0.012, charcoal, Math.PI / 2)
  part(new T.CylinderGeometry(0.017, 0.018, 0.014, 16), -0.04, 0.103, 0.002, black)
  box(0.026, 0.015, 0.013, -0.04, 0.111, 0.002, red, 0.004)
  part(new T.CylinderGeometry(0.011, 0.012, 0.008, 16), 0.083, 0.07, -0.012, red, 0, 0, Math.PI / 2)
  for (const z of [-0.033, 0.041])
    part(new T.CylinderGeometry(0.004, 0.004, 0.003, 8), 0.081, 0.053, z, metal, 0, 0, Math.PI / 2)
  const throttle = batch('Throttle')
  return { stick, throttle }
}
