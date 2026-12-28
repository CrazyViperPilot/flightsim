import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { apronPlan, type AirportCode, type Strip } from './airports'
import { circuit, serviceRoad } from './airportRoutes'

// Metres, +X forward, +Y up, +Z starboard. Bake rigid parts into a single
// draw call per model. The aircraft origin is at the centre of its fuselage.
const white = 0xf2f5ef,
  dark = 0x152637,
  metal = 0x99a8af,
  orange = 0xff9918,
  teal = 0x007e89
function model() {
  const parts: T.BufferGeometry[] = []
  function part(geo: T.BufferGeometry, color: number) {
    const c = new T.Color(color)
    const rgb = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(geo)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    yaw = 0,
    tilt = 0,
  ) {
    part(new T.BoxGeometry(w, h, d).rotateY(yaw).rotateZ(tilt).translate(x, y, z), color)
  }
  function wheel(x: number, y: number, z: number, r: number) {
    part(new T.CylinderGeometry(r, r, 0.35, 10).rotateX(Math.PI / 2).translate(x, y, z), dark)
  }
  function finish() {
    const geo = mergeGeometries(parts, false)!
    parts.forEach((p) => p.dispose())
    return geo
  }
  return { part, box, wheel, finish }
}

function airliner() {
  const { part, box, finish } = model()
  const profile = [
    [-17, 0.12],
    [-14, 0.83],
    [-9, 1.66],
    [10, 1.66],
    [12.6, 1.5],
    [14, 1.1],
    [15.4, 0.74],
    [16, 0.14],
    [16.05, 0],
  ]
  const hull = new T.LatheGeometry(
    profile.map(([x, r]) => new T.Vector2(r, x)),
    24,
  ).rotateZ(-Math.PI / 2)
  part(hull, white)
  box(-13, 3, 0, 3.8, 6, 0.45, teal, 0, 0.4)
  box(-14, 5.1, 0, 3.75, 0.65, 0.49, orange, 0, 0.12)
  for (const s of [-1, 1]) {
    box(13.45, 0.79, s * 0.75, 1.45, 0.58, 0.77, dark, s * 0.38, -0.27)
    for (let i = -9; i <= 11; i++) box(i, 0.38, s * 1.61, 0.44, 0.49, 0.09, dark)
    box(1, -0.28, s * 1.64, 21, 0.34, 0.08, teal)
    // Taper and sweep the wing back towards the tip.
    const wing = new T.BoxGeometry(1, 1, 1)
    const p = wing.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = p.getZ(i) * s + 0.5
      p.setXYZ(
        i,
        1 - 7 * t + p.getX(i) * (6 - 4.6 * t),
        -0.72 + 1.6 * t + p.getY(i) * (0.74 - 0.52 * t),
        s * (1 + 15 * t),
      )
    }
    wing.computeVertexNormals()
    part(wing, metal)
    box(-6.3, 1.7, s * 16, 1.45, 2, 0.17, orange, 0, 0.42)
    box(-13.8, 0.4, s * 3.1, 2.2, 0.26, 6.6, metal, -s * 0.45)
    box(-0.25, -1, s * 5.2, 2, 1, 0.48, metal)
    for (const [x, r, d, c] of [
      [0.5, 0.87, 3.8, teal],
      [2.25, 0.89, 0.34, white],
      [2.45, 0.72, 0.08, dark],
      [2.51, 0.18, 0.09, metal],
    ]) {
      part(
        new T.CylinderGeometry(r, r * 0.95, d, 16).rotateZ(-Math.PI / 2).translate(x, -1.47, s * 5.2),
        c,
      )
    }
  }
  return finish()
}

function landingGear() {
  const { box, wheel, finish } = model()
  for (const [x, z, r] of [
    [11, 0, 0.33],
    [-1.8, 2, 0.45],
    [-1.8, -2, 0.45],
  ]) {
    box(x, -1.91, z, 0.16, 1.47, 0.16, metal)
    for (const d of [-0.21, 0.21]) wheel(x, -2.95 + r, z + d, r)
  }
  return finish()
}

// Plan view on the level runway during flare and rollout.
function jetShadow() {
  const outline = [
    [16, 0],
    [14, 1.15],
    [10, 1.7],
    [4, 1.7],
    [2.5, 4.4],
    [2.5, 6],
    [1, 6],
    [-5.3, 16],
    [-6.7, 16],
    [-2, 1.7],
    [-10, 1.45],
    [-14, 6.1],
    [-16, 6.1],
    [-14, 0.85],
    [-17, 0],
  ]
  const shape = new T.Shape()
  shape.moveTo(16, 0)
  for (const [x, z] of outline.slice(1)) shape.lineTo(x, z)
  for (const [x, z] of outline.slice(1, -1).reverse()) shape.lineTo(x, -z)
  shape.closePath()
  return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2)
}

export function addAirTraffic(parent: T.Group, code: AirportCode, strip: Strip) {
  const route = circuit(code)
  if (route.strip !== strip) return
  const paint = new T.MeshLambertMaterial({ vertexColors: true })
  const jet = new T.Mesh(airliner(), paint)
  const gear = new T.Mesh(landingGear(), paint)
  const positions = new T.BufferGeometry()
  positions.setAttribute(
    'position',
    new T.Float32BufferAttribute([-6, 1.95, -16, -6, 1.95, 16, -16, 1, 0, 7, -1, 0], 3),
  )
  positions.setAttribute(
    'color',
    new T.Float32BufferAttribute([1, 0.01, 0.01, 0.02, 1, 0.18, 1, 1, 1, 1, 0.94, 0.71], 3),
  )
  const nav = new T.Points(
    positions,
    new T.PointsMaterial({ vertexColors: true, size: 3, sizeAttenuation: false }),
  )
  jet.add(gear, nav)
  const shadow = new T.Mesh(
    jetShadow(),
    new T.MeshBasicMaterial({ color: 0x0c1421, transparent: true, depthWrite: false }),
  )
  parent.add(jet, shadow)
  const target = new T.Vector3()
  return {
    runway: strip.low,
    follow(camera: T.PerspectiveCamera, aspect: number) {
      jet.getWorldPosition(target)
      // Stay above the runway even while the aircraft banks or rotates.
      camera.position.set(39, 14, 30).applyAxisAngle(T.Object3D.DEFAULT_UP, jet.rotation.y)
      parent.localToWorld(camera.position.add(jet.position))
      camera.lookAt(target)
      camera.aspect = aspect
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(0.47 / Math.min(1.35, aspect)))
      camera.updateProjectionMatrix()
    },
    update(time: number, lit: boolean) {
      const p = route.at(time)
      const airborne = Math.max(0, Math.min(1, (p.y - 2.55) / 5))
      jet.position.set(p.x, p.y + 0.5, p.z)
      jet.rotation.set(p.bank, p.yaw, p.pitch * airborne, 'YZX')
      gear.visible = p.gear > 0
      gear.scale.y = p.gear
      nav.visible = lit
      paint.emissive.setHex(lit ? 0x171d24 : 0)
      shadow.visible = !lit && p.y < 30
      shadow.position.set(p.x, 0.122, p.z)
      shadow.material.opacity = Math.max(0, 0.45 * (1 - p.y / 30))
    },
  }
}

function vehicle(kind: 'bus' | 'tug' | 'trailer') {
  const { box, wheel, finish } = model()
  const bus = kind === 'bus',
    tug = kind === 'tug',
    len = bus ? 11 : 3.4
  box(0, 0.68, 0, len, 0.56, 2.36, tug ? orange : white)
  if (bus) {
    box(0, 1.83, 0, len, 1.82, 2.42, dark)
    box(0, 2.85, 0, len, 0.3, 2.5, white)
    box(0, 1.08, 0, len + 0.02, 0.45, 2.48, teal)
    box(-1.5, 3.07, 0, 3, 0.27, 2, metal)
    for (let i = -4; i <= 4; i += 2) box(i, 2, 0, 0.16, 1.5, 2.46, metal)
  } else if (tug) {
    box(0.6, 1.52, 0, 1.85, 1.38, 2, dark)
    box(0.6, 2.28, 0, 2, 0.23, 2.1, orange)
    box(0.6, 2.53, 0, 0.38, 0.28, 0.38, orange)
  } else {
    box(0, 1.55, 0, 3, 1.28, 2.1, metal)
    box(0, 1.86, 0, 3.05, 0.3, 2.18, orange)
    box(2, 0.5, 0, 1, 0.15, 0.22, dark)
  }
  for (const s of [-1, 1]) {
    for (const sign of [-1, 1]) wheel(sign * len * 0.31, 0.47, s * 1.12, 0.42)
    box(len / 2, 0.83, s * 0.86, 0.06, 0.22, 0.33, 0xfff6be)
    box(-len / 2, 0.83, s * 0.86, 0.06, 0.22, 0.33, 0xed321b)
  }
  return finish()
}

export function groundTraffic(parent: T.Group, code: AirportCode) {
  const plan = apronPlan(code),
    road = serviceRoad(plan)
  const count = plan.gates >= 5 ? 2 : 1
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  function fleet(type: Parameters<typeof vehicle>[0], n: number) {
    const mesh = new T.InstancedMesh(vehicle(type), mat, n)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(plan.centre, 1, 294), plan.half + 100)
    parent.add(mesh)
    return mesh
  }
  const buses = fleet('bus', count),
    tugs = fleet('tug', count),
    trailers = fleet('trailer', count * 3)
  const pose = new T.Matrix4()
  function place(mesh: T.InstancedMesh, i: number, d: number) {
    const p = road.at(d)
    pose.makeRotationY(-p.angle).setPosition(p.x, 0.05, p.z)
    mesh.setMatrixAt(i, pose)
  }
  return (seconds: number, lit: boolean) => {
    mat.emissive.setHex(lit ? 0x23252b : 0)
    for (let i = 0; i < count; i++) {
      const d = seconds * 5 + plan.half - 76 + (i * road.length) / count
      place(buses, i, d)
      const tug = d - 84
      place(tugs, i, tug)
      for (let j = 0; j < 3; j++) place(trailers, i * 3 + j, tug - 4.15 * (j + 1))
    }
    for (const mesh of [buses, tugs, trailers]) mesh.instanceMatrix.needsUpdate = true
  }
}
