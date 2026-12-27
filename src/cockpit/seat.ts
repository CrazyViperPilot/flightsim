import * as T from 'three'
import type { CockpitKit } from './kit'

/**
 * Adds the ACES II style ejection seat around the cockpit origin. The pilot's
 * eye is (0, 0, 0), forward is -Z, and the seat pan is centered just below it.
 */
export function addSeat({ part, box, black, metal, charcoal, pale, red }: CockpitKit) {
  // A small deterministic weave tile uses the cushion UVs and mipmaps.
  const thread = new Uint8Array(256 * 256 * 4)
  let seed = 341
  for (let i = 0; i < 256 * 256; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const light = 151 + (seed >>> 26) + ((i + (i >> 8)) % 4 < 2 ? 33 : 0)
    thread.set([light, light, light, 255], i * 4)
  }
  const weave = new T.DataTexture(thread, 256, 256, T.RGBAFormat)
  weave.generateMipmaps = true
  weave.magFilter = T.LinearFilter
  weave.minFilter = T.LinearMipmapLinearFilter
  weave.needsUpdate = true
  const fabric = new T.MeshStandardMaterial({
    map: weave,
    color: 0x464d40,
    roughness: 0.96,
    metalness: 0.02,
  })
  const edge = new T.MeshStandardMaterial({ color: 0x202923, roughness: 0.9 })
  const webbing = new T.MeshStandardMaterial({ map: weave, color: 0x69705a, roughness: 0.88 })
  const seam = new T.MeshStandardMaterial({ color: 0x69715f, roughness: 0.9 })
  const pad = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: T.Material,
    r = 0.035,
  ) => box(w, h, d, x, y, z, mat, r)

  // Pan and deep molded shell. Cushion top is near y=-0.58; the eye stays clear.
  pad(0.61, 0.13, 0.59, 0, -0.73, 0.015, charcoal, 0.045)
  pad(0.55, 0.12, 0.53, 0, -0.64, -0.008, fabric, 0.048)
  pad(0.36, 0.026, 0.33, 0, -0.572, -0.015, webbing, 0.025)
  // Raised thigh bolsters, slightly turned inward toward the pilot.
  for (const s of [-1, 1]) {
    pad(0.105, 0.105, 0.48, s * 0.222, -0.568, -0.018, edge, 0.042)
    pad(0.072, 0.068, 0.39, s * 0.21, -0.527, -0.033, fabric, 0.03)
    pad(0.045, 0.055, 0.44, s * 0.275, -0.668, 0.018, metal, 0.012)
    // Pan rail, adjustment track and exposed lock pins.
    pad(0.032, 0.031, 0.44, s * 0.294, -0.76, 0.025, black, 0.008)
    for (let i = 0; i < 4; i++) {
      const z = -0.15 + i * 0.115
      part(new T.CylinderGeometry(0.008, 0.008, 0.009, 10), s * 0.295, -0.737, z, pale)
    }
  }
  // Stitched perimeter and cushion channels: short tubes keep the seams subtle.
  const stitch = (pts: T.Vector3[], radius = 0.0016) => {
    const c = new T.CatmullRomCurve3(pts)
    part(new T.TubeGeometry(c, 24, radius, 5, false), 0, 0, 0, seam)
  }
  for (const s of [-1, 1]) {
    stitch([
      new T.Vector3(s * 0.165, -0.554, -0.17),
      new T.Vector3(s * 0.173, -0.553, -0.06),
      new T.Vector3(s * 0.173, -0.553, 0.08),
      new T.Vector3(s * 0.155, -0.553, 0.14),
    ])
    for (let j = 0; j < 8; j++) {
      const z = -0.19 + j * 0.045
      part(new T.SphereGeometry(0.002, 6, 4), s * 0.252, -0.522, z, pale)
    }
  }

  // The seat bucket and the back overlap behind the lowest cushion.
  pad(0.54, 0.795, 0.15, 0, -0.238, 0.326, black, 0.046)
  pad(0.49, 0.7, 0.14, 0, -0.251, 0.25, fabric, 0.043)
  for (const [i, y] of [-0.443, -0.289, -0.135].entries()) {
    pad(0.362, 0.15, 0.062, 0, y, 0.178, i === 1 ? fabric : edge, 0.03)
  }
  pad(0.426, 0.24, 0.159, 0, 0.142, 0.283, charcoal, 0.036)
  pad(0.329, 0.185, 0.092, 0, 0.128, 0.203, fabric, 0.033)
  pad(0.425, 0.036, 0.152, 0, 0.266, 0.281, black, 0.016)
  pad(0.99, 0.53, 0.065, 0, -0.504, 0.552, charcoal, 0.016)
  pad(0.645, 0.7, 0.084, 0, -0.238, 0.469, black, 0.018)
  for (const side of [-1, 1]) {
    pad(0.087, 0.45, 0.117, side * 0.203, -0.229, 0.19, edge, 0.035)
    pad(0.052, 0.704, 0.052, side * 0.273, -0.193, 0.326, metal, 0.006)
    pad(0.038, 0.72, 0.034, side * 0.273, -0.197, 0.295, charcoal, 0.006)
    pad(0.074, 0.141, 0.15, side * 0.231, 0.083, 0.237, black, 0.019)
    for (const y of [0.11, 0.051, -0.23, -0.415]) {
      part(new T.CylinderGeometry(0.011, 0.011, 0.014, 8), side * 0.235, y, 0.15, metal, Math.PI / 2)
    }
    // A ribbon of flat webbing follows the shoulder contour to the rotary lock.
    const strap = (rows: number[][], width: number, vertical: boolean) => {
      const vertices: number[] = []
      const faces: number[] = []
      for (const [j, [x, y, z]] of rows.entries()) {
        for (const d of [-width / 2, width / 2])
          vertices.push(side * x + (vertical ? d : 0), y + (vertical ? 0 : d), z)
        const i = j * 2
        if (j) faces.push(i - 2, i - 1, i, i, i - 1, i + 1)
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geo.setAttribute(
        'uv',
        new T.Float32BufferAttribute(
          rows.flatMap((_, i) => [0, i / (rows.length - 1), 1, i / (rows.length - 1)]),
          2,
        ),
      )
      geo.setIndex(faces)
      geo.computeVertexNormals()
      part(geo, 0, 0, 0, webbing)
    }
    webbing.side = T.DoubleSide
    strap(
      [
        [0.158, 0.048, 0.213],
        [0.159, 0.016, 0.148],
        [0.144, -0.091, 0.122],
        [0.099, -0.245, 0.108],
        [0.047, -0.389, 0.088],
        [0.012, -0.453, 0.066],
      ],
      0.055,
      true,
    )
    strap(
      [
        [0.26, -0.524, 0.182],
        [0.203, -0.487, 0.115],
        [0.125, -0.451, 0.092],
        [0.021, -0.45, 0.066],
      ],
      0.05,
      false,
    )
    pad(0.069, 0.052, 0.019, side * 0.14, -0.111, 0.108, metal, 0.006)
    pad(0.047, 0.031, 0.011, side * 0.14, -0.111, 0.097, black, 0.002)
    pad(0.052, 0.01, 0.011, side * 0.14, -0.111, 0.09, pale, 0.002)
    pad(0.049, 0.04, 0.019, side * 0.047, -0.397, 0.076, metal, 0.004)
    pad(0.036, 0.054, 0.018, side * 0.158, -0.463, 0.089, metal, 0.005)
    pad(0.017, 0.041, 0.013, side * 0.158, -0.463, 0.076, black, 0.003)
  }
  for (const [r, z, m] of [
    [0.046, 0.072, metal],
    [0.038, 0.052, black],
    [0.022, 0.032, red],
  ] as const)
    part(new T.CylinderGeometry(r, r, 0.021, 18), 0, -0.45, z, m, Math.PI / 2)
  pad(0.025, 0.006, 0.003, 0, -0.45, 0.02, pale)
  // Striped pull ring on the forward lip of the seat pan.
  const yellow = new T.MeshStandardMaterial({ color: 0xf9bc24, roughness: 0.65 })
  pad(0.109, 0.074, 0.054, 0, -0.627, -0.275, black, 0.008)
  for (let i = 0; i < 16; i++) {
    const ring = new T.TorusGeometry(0.051, 0.009, 6, 3, Math.PI / 8)
    part(ring, 0, -0.57, -0.289, i % 2 ? black : yellow, 0, 0, (i * Math.PI) / 8)
  }
  // Rudder pedal assemblies occupy the low forward footwell, under the panels.
  for (const s of [-1, 1]) {
    const x = s * 0.235
    part(new T.CylinderGeometry(0.012, 0.014, 0.23, 10), x, -0.735, -0.355, metal, Math.PI / 2)
    pad(0.13, 0.035, 0.11, x, -0.707, -0.444, charcoal, 0.009)
    pad(0.1, 0.012, 0.08, x, -0.686, -0.444, black, 0.004)
    for (let i = -1; i <= 1; i++) pad(0.008, 0.005, 0.075, x + i * 0.028, -0.678, -0.444, metal, 0.001)
    part(new T.CylinderGeometry(0.008, 0.01, 0.09, 8), x, -0.79, -0.34, metal)
  }
}
