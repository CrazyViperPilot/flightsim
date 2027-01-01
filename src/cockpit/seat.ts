import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { surface } from './displays'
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
    color: 0x525942,
    roughness: 0.96,
    metalness: 0.02,
  })
  const edge = new T.MeshStandardMaterial({ color: 0x202923, roughness: 0.9 })
  const webbing = new T.MeshStandardMaterial({ map: weave, color: 0x93916f, roughness: 0.88 })
  const seam = new T.MeshStandardMaterial({ color: 0x73775a, roughness: 0.9 })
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
  for (let i = 0; i < 6; i++) pad(0.354, 0.044, 0.057, 0, -0.575, -0.219 + i * 0.058, fabric, 0.017)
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
      part(new T.SphereGeometry(0.002, 6, 4), s * 0.225, -0.495, z, pale)
    }
  }

  // Backrest coordinates in metres from the hip hinge. The rails, pack,
  // restraint fittings and webbing all recline together behind the eye.
  const rake = Math.PI / 6
  const back = (
    shape: T.BufferGeometry,
    x: number,
    h: number,
    z: number,
    mat: T.Material,
    angle = 0,
  ) => {
    shape.rotateZ(angle).translate(x, h, z).rotateX(rake)
    part(shape, 0, -0.54, -0.103, mat)
  }
  function block(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    m: T.Material,
    r = 0,
    angle = 0,
  ) {
    back(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z, m, angle)
  }
  const leather = new T.MeshStandardMaterial({ color: 0x252928, map: weave, roughness: 0.65 })
  const brass = new T.MeshStandardMaterial({ color: 0x927c50, metalness: 0.48, roughness: 0.46 })
  const yellow = new T.MeshStandardMaterial({ color: 0xf9bc24, roughness: 0.65 })
  block(0.55, 0.78, 0.096, 0, 0.409, 0.142, charcoal, 0.032)
  block(0.48, 0.65, 0.081, 0, 0.328, 0.079, edge, 0.035)
  pad(0.99, 0.53, 0.065, 0, -0.504, 0.552, charcoal, 0.016)
  pad(0.645, 0.7, 0.084, 0, -0.238, 0.469, black, 0.018)
  for (let i = 0; i < 5; i++) {
    const h = 0.085 + i * 0.115
    block(0.38, 0.114, 0.068, 0, h, 0.024, i === 0 ? edge : fabric, 0.029)
    block(0.32, 0.003, 0.003, 0, h - 0.032, -0.009, seam)
  }
  // Upper parachute container, padded headrest and the pale extraction fittings.
  block(0.423, 0.264, 0.17, 0, 0.774, 0.071, black, 0.033)
  block(0.405, 0.236, 0.024, 0, 0.774, -0.013, charcoal, 0.012)
  block(0.314, 0.199, 0.085, 0, 0.767, -0.058, leather, 0.04)
  block(0.282, 0.172, 0.028, 0, 0.767, -0.093, edge, 0.014)
  block(0.426, 0.028, 0.162, 0, 0.915, 0.067, metal, 0.009)
  block(0.287, 0.016, 0.072, 0, 0.932, 0.051, black, 0.005)
  for (const s of [-1, 1]) {
    block(0.086, 0.467, 0.112, s * 0.212, 0.316, 0.022, edge, 0.03)
    block(0.036, 0.837, 0.074, s * 0.271, 0.429, 0.117, metal, 0.006)
    block(0.018, 0.747, 0.017, s * 0.271, 0.45, 0.077, black, 0.003)
    block(0.085, 0.193, 0.128, s * 0.232, 0.672, 0.055, charcoal, 0.017)
    block(0.055, 0.107, 0.041, s * 0.24, 0.697, -0.021, metal, 0.008)
    block(0.048, 0.046, 0.048, s * 0.24, 0.803, 0.012, black, 0.008)
    block(0.019, 0.084, 0.018, s * 0.239, 0.855, 0.008, pale, 0.005, s * 0.06)
    back(
      new T.CylinderGeometry(0.009, 0.013, 0.067, 12).rotateX(Math.PI / 2),
      s * 0.237,
      0.89,
      -0.016,
      metal,
    )
    for (const h of [0.65, 0.744, 0.815]) {
      back(new T.CylinderGeometry(0.01, 0.01, 0.01, 8).rotateX(-Math.PI / 2), s * 0.24, h, -0.044, black)
      block(0.011, 0.002, 0.003, s * 0.24, h, -0.05, pale, 0, 0.55)
    }
    for (let i = 0; i < 6; i++) block(0.025, 0.009, 0.006, s * 0.27, 0.18 + i * 0.06, 0.067, metal)
    // Strap normals and hems follow the same curved path as the cloth.
    const strap = (rows: number[][], width: number, vertical: boolean) => {
      const vertices: number[] = [],
        faces: number[] = [],
        uv: number[] = []
      const borders = [[], []] as T.Vector3[][]
      for (const [j, [x, h, z]] of rows.entries()) {
        for (const [k, d] of [-width / 2, width / 2].entries()) {
          const u = s * x + (vertical ? d : 0),
            v = h + (vertical ? 0 : d)
          vertices.push(u, v, z)
          borders[k].push(new T.Vector3(u, v, z - 0.001))
          uv.push(k, j / (rows.length - 1))
        }
        const i = j * 2
        if (j) faces.push(i - 2, i - 1, i, i, i - 1, i + 1)
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geo.setIndex(faces)
      geo.computeVertexNormals()
      back(geo, 0, 0, 0, webbing)
      for (const border of borders)
        back(new T.TubeGeometry(new T.CatmullRomCurve3(border), 18, 0.0017, 4), 0, 0, 0, edge)
    }
    webbing.side = T.DoubleSide
    block(0.086, 0.036, 0.047, s * 0.146, 0.619, -0.007, black, 0.008)
    block(0.08, 0.013, 0.013, s * 0.146, 0.622, -0.036, metal, 0.005)
    strap(
      [
        [0.146, 0.623, -0.029],
        [0.146, 0.597, -0.054],
        [0.151, 0.54, -0.053],
        [0.147, 0.442, -0.05],
        [0.121, 0.299, -0.058],
        [0.095, 0.197, -0.086],
        [0.041, 0.103, -0.088],
        [0.012, 0.079, -0.096],
      ],
      0.058,
      true,
    )
    strap(
      [
        [0.255, 0.03, 0.023],
        [0.212, 0.064, -0.048],
        [0.146, 0.083, -0.085],
        [0.056, 0.081, -0.095],
        [0.013, 0.079, -0.095],
      ],
      0.05,
      false,
    )
    // Shoulder adjuster and lap plate.
    block(0.078, 0.06, 0.012, s * 0.146, 0.438, -0.059, brass, 0.005, -s * 0.13)
    block(0.06, 0.046, 0.009, s * 0.146, 0.438, -0.068, black, 0.003, -s * 0.13)
    block(0.055, 0.032, 0.009, s * 0.146, 0.439, -0.075, webbing, 0.002, -s * 0.13)
    block(0.064, 0.009, 0.01, s * 0.146, 0.446, -0.08, metal, 0.003, -s * 0.13)
    block(0.054, 0.045, 0.02, s * 0.058, 0.114, -0.094, metal, 0.005, -s * 0.51)
    block(0.037, 0.061, 0.014, s * 0.146, 0.079, -0.093, brass, 0.004)
    block(0.019, 0.04, 0.008, s * 0.146, 0.079, -0.103, black, 0.003)
    // Hinges and the corrugated service hose on the pilot's right.
    pad(0.036, 0.129, 0.15, s * 0.287, -0.561, 0.048, metal, 0.011)
    pad(0.041, 0.107, 0.107, s * 0.288, -0.555, 0.041, black, 0.012)
    for (let i = 0; i < 4; i++) pad(0.042, 0.005, 0.084, s * 0.288, -0.581 + i * 0.017, 0.04, metal)
  }
  const hose = new T.CatmullRomCurve3([
    new T.Vector3(0.26, 0.567, 0.028),
    new T.Vector3(0.309, 0.53, 0.01),
    new T.Vector3(0.311, 0.327, -0.02),
    new T.Vector3(0.285, 0.209, -0.098),
    new T.Vector3(0.265, 0.095, -0.074),
  ])
  back(new T.TubeGeometry(hose, 28, 0.016, 10), 0, 0, 0, black)
  for (let j = 0; j <= 32; j++) {
    const ring = new T.TorusGeometry(0.016, 0.0024, 4, 10)
    ring.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), hose.getTangentAt(j / 32)),
    )
    const p = hose.getPointAt(j / 32)
    back(ring, p.x, p.y, p.z, j % 16 === 0 ? metal : charcoal)
  }
  for (const [radius, z, m] of [
    [0.049, -0.099, metal],
    [0.041, -0.116, black],
    [0.029, -0.129, red],
  ] as const)
    back(new T.CylinderGeometry(radius, radius, 0.015, 24).rotateX(Math.PI / 2), 0, 0.079, z, m)
  block(0.045, 0.012, 0.008, 0, 0.079, -0.139, pale, 0.003, 0.32)
  // Stencilled headbox data and the yellow/black pull loop on the front lip.
  block(0.21, 0.036, 0.05, 0, 0.867, -0.045, black, 0.004)
  const plate = surface(768, 128)
  const g = plate.g
  g.fillStyle = '#191f22'
  g.fillRect(0, 0, 768, 128)
  g.fillStyle = '#d5dad3'
  g.font = 'bold 72px monospace'
  g.textAlign = 'center'
  g.fillText('ACES II', 384, 88)
  for (const x of [20, 568])
    for (let i = 0; i < 5; i++) {
      g.fillStyle = '#ecb349'
      g.beginPath()
      g.moveTo(x + i * 31, 95)
      g.lineTo(x + i * 31 + 29, 31)
      g.lineTo(x + i * 31 + 45, 31)
      g.lineTo(x + i * 31 + 16, 95)
      g.fill()
    }
  back(
    new T.PlaneGeometry(0.196, 0.033).rotateY(Math.PI),
    0,
    0.866,
    -0.071,
    new T.MeshStandardMaterial({ map: plate.tex }),
  )
  pad(0.131, 0.072, 0.062, 0, -0.63, -0.269, black, 0.01)
  for (const s of [-1, 1]) pad(0.031, 0.055, 0.024, 0.044 * s, -0.615, -0.299, metal, 0.005)
  const loop = new T.CatmullRomCurve3(
    [
      [-0.044, -0.615],
      [-0.056, -0.567],
      [-0.045, -0.528],
      [0, -0.516],
      [0.045, -0.528],
      [0.056, -0.567],
      [0.044, -0.615],
    ].map(([x, y]) => new T.Vector3(x, y, -0.294 - (y + 0.615) * 0.19)),
  )
  for (let i = 0; i < 19; i++) {
    const segment = new T.CatmullRomCurve3([0, 0.5, 1].map((k) => loop.getPointAt((i + k) / 19)))
    part(new T.TubeGeometry(segment, 4, 0.011, 10), 0, 0, 0, i % 2 ? yellow : black)
  }
}

/** Rudder pedals in the low forward footwell. They stay put when the seat moves. */
export function addPedals({ part, black, metal, charcoal }: CockpitKit) {
  const pad = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    m: T.Material,
    r: number,
  ) => part(new RoundedBoxGeometry(w, h, d, 1, r), x, y, z, m)
  for (const s of [-1, 1]) {
    const x = s * 0.235
    part(new T.CylinderGeometry(0.012, 0.014, 0.23, 10), x, -0.735, -0.355, metal, Math.PI / 2)
    pad(0.13, 0.035, 0.11, x, -0.707, -0.444, charcoal, 0.009)
    pad(0.1, 0.012, 0.08, x, -0.686, -0.444, black, 0.004)
    for (let i = -1; i <= 1; i++) pad(0.008, 0.005, 0.075, x + i * 0.028, -0.678, -0.444, metal, 0.001)
    part(new T.CylinderGeometry(0.008, 0.01, 0.09, 8), x, -0.79, -0.34, metal)
  }
}
