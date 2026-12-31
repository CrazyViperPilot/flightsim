import * as T from 'three'
import { elevation } from './germany'
import { cityNames, sites } from './citySites'
import { extent } from './countryside'
import { surfaceLayer } from './reflection'
import type { WaterUniforms } from './waves'
import wakeShader from './wake.glsl?raw'
import { model } from './model'

// Scenic loops in projected metres, away from islands and shallow bays.
// Centre, major and minor radii, then heading of the long axis from east.
export const lakes = {
  Bodensee: [-76100, 396150, 5600, 1300, 0.31],
  Müritz: [154400, -247100, 4150, 1620, 0.56],
  Chiemsee: [137750, 369200, 2700, 1630, -0.52],
  Ammersee: [43700, 355250, 4930, 670, 1.49],
  'Starnberger See': [57100, 366250, 3820, 620, 1.72],
}
function loop([x, z, a, b, angle]: number[]) {
  return Array.from({ length: 161 }, (_, i) => {
    const u = a * Math.cos((i * Math.PI) / 80),
      v = b * Math.sin((i * Math.PI) / 80)
    return [x + u * Math.cos(angle) - v * Math.sin(angle), z + u * Math.sin(angle) + v * Math.cos(angle)]
  })
}

// Arc lengths are global so a tile change cannot move a vessel along its route.
export function shippingRoutes(rivers: number[][][]) {
  return [...rivers, ...Object.values(lakes).map(loop)].map((points, id) => {
    const distance = [0]
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i],
        [u, v] = points[i - 1]
      distance.push(distance[i - 1] + Math.hypot(x - u, z - v))
    }
    const length = distance[distance.length - 1]
    function point(at: number) {
      const d = ((at % length) + length) % length
      let i = 0,
        j = distance.length - 1
      while (j > i + 1) {
        const m = (i + j) >> 1
        if (distance[m] <= d) i = m
        else j = m
      }
      const t = (d - distance[i]) / (distance[j] - distance[i])
      return {
        x: T.MathUtils.lerp(points[i][0], points[j][0], t),
        z: T.MathUtils.lerp(points[i][1], points[j][1], t),
      }
    }
    const lake = id >= rivers.length
    const count = 2 * Math.ceil(length / (lake ? 5200 : 6400))
    return {
      lake,
      length,
      count,
      point,
      bounds: new T.Box2().setFromPoints(points.map(([x, z]) => new T.Vector2(x, z))),
    }
  })
}
type Route = ReturnType<typeof shippingRoutes>[number]
export function vessel(route: Route, index: number, seconds: number) {
  const { lake, count, length, point } = route
  const sign = index % 2 ? 1 : -1
  const speed = lake ? 8 : sign > 0 ? 5.8 : 4.1
  const d = T.MathUtils.euclideanModulo(
    ((index + 0.32) * length) / count + seconds * sign * speed,
    length,
  )
  if (!lake && (d < 125 || d > length - 125)) return
  const a = point(d - 44 * sign),
    b = point(d + 44 * sign),
    p = point(d)
  const l = Math.hypot(b.x - a.x, b.z - a.z)
  if (l < 1) return
  const dx = (b.x - a.x) / l,
    dz = (b.z - a.z) / l
  const side = lake ? 54 : 26
  return { x: p.x - side * dz, z: p.z + side * dx, dx, dz, speed }
}

// Local +X is the bow, +Z starboard, Y=0 the waterline in metres.
function boat(ferry: boolean) {
  const { box, part, finish } = model()
  const white = 0xf5f2de,
    dark = 0x182e3d,
    blue = 0x205477
  const hull = new T.BoxGeometry(1, 1, 1, 6, 1, 1)
  const p = hull.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i)
    p.setXYZ(
      i,
      x * 91,
      6 * y + 0.55,
      p.getZ(i) * 16 * (x > 0.48 ? 0.14 : x > 0.32 ? 0.8 : x < -0.49 ? 0.77 : 1) * (y > 0 ? 1 : 0.7),
    )
  }
  hull.computeVertexNormals()
  part(hull, ferry ? white : dark)
  box(-4, 3.8, 0, 76, 0.8, 14, ferry ? blue : 0x9b5140)
  if (ferry) {
    for (let i = 0; i < 2; i++) {
      box(-3, 5.6 + i * 3.4, 0, 62 - i * 10, 3.3, 12, white)
      box(-3, 6 + i * 3.4, 0, 62.2 - i * 10, 1.7, 12.25, dark)
      box(-3, 7.4 + i * 3.4, 0, 66 - i * 10, 0.55, 13.8, white)
    }
    // Continuous mullions, upper deck rails, lifeboats and a raked funnel.
    for (let i = -27; i <= 21; i += 3) box(i, 7.7, 0, 0.24, 5.5, 12.42, white)
    for (const sign of [-1, 1]) {
      box(-3, 11.44, 6.45 * sign, 55, 0.22, 0.23, white)
      for (let x = -30; x <= 24; x += 6) box(x, 11.24, 6.45 * sign, 0.2, 0.6, 0.23, white)
      box(-1, 2.36, 7.65 * sign, 60, 0.55, 0.44, blue)
      for (const x of [-21, -7]) {
        part(
          new T.SphereGeometry(1, 8, 4).scale(3.9, 0.88, 1.27).translate(x, 11.51, sign * 4.77),
          0xee6329,
        )
        box(x, 12.18, sign * 4.77, 4.7, 0.32, 1.42, white)
      }
    }
    part(new T.CylinderGeometry(2.1, 2.7, 5, 12).rotateZ(0.23).translate(-14, 13, 0), 0xd54724)
    part(new T.CylinderGeometry(2.15, 2.27, 1.2, 12).rotateZ(0.23).translate(-14.6, 15.6, 0), dark)
    box(9, 14.4, 0, 0.34, 7, 0.34, white)
    box(9, 16, 0, 0.48, 0.33, 5.3, white)
    box(9, 18, 0, 0.6, 0.48, 2.7, dark)
    for (const z of [-2, 2]) part(new T.SphereGeometry(0.92, 8, 4).translate(1, 11.88, z), white)
    box(16, 12, 0, 9, 2, 8, blue)
    box(16, 13.3, 0, 10, 0.65, 9, white)
  } else {
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++)
        box(
          i * 12 - 18,
          5.9,
          (j - 1) * 4.3,
          11.6,
          3.9,
          4,
          [0xa43c20, 0x296486, 0xc3b192, 0x287369, 0xb86525][(i + j * 2) % 5],
        )
    box(-34, 6.6, 0, 12, 5, 12, white)
    box(-34, 10, 0, 10, 2.4, 11, blue)
    box(-34, 11.6, 0, 11, 0.8, 12, white)
    box(-34, 14, 0, 0.7, 5, 0.7, dark)
  }
  return finish()
}
function wakes(capacity: number, waves: WaterUniforms) {
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    color: 0xdbf8f2,
  })
  mat.defines = { USE_UV: '' }
  mat.onBeforeCompile = (shader) => {
    const { flowTime, waveMap, nightLevel, rasterMap } = waves
    Object.assign(shader.uniforms, { flowTime, waveMap, nightLevel, rasterMap })
    const varying = 'varying float wakeSpeed; varying vec2 wakeUV;\n'
    shader.vertexShader =
      varying +
      'attribute float speed;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        wakeSpeed=speed;
        vec2 localXZ=(instanceMatrix*vec4(position,1.)).xz;
        wakeUV=.5+localXZ*vec2(1.,-1.)/${extent.toFixed(1)};
      `,
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D waveMap, rasterMap; uniform float flowTime, nightLevel;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', wakeShader)
  }
  const geo = new T.PlaneGeometry(178, 88).rotateX(-Math.PI / 2).translate(-44, 0.42, 0)
  const speed = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
  geo.setAttribute('speed', speed.setUsage(T.DynamicDrawUsage))
  return { foam: new T.InstancedMesh(geo, mat, capacity), speed }
}
export function shipping(
  parent: T.Object3D,
  heights: Uint16Array,
  rivers: number[][][],
  water: (x: number, z: number) => boolean | undefined,
  blocked: (x: number, z: number) => boolean,
  waves: WaterUniforms,
) {
  const routes = shippingRoutes(rivers)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const barge = new T.InstancedMesh(boat(false), material, 40)
  const ferry = new T.InstancedMesh(boat(true), material, 40)
  const { foam, speed } = wakes(80, waves)
  const waterBounds = new T.Box3()
  ferry.layers.enable(surfaceLayer)
  const meshes = [barge, ferry, foam]
  for (const mesh of meshes) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 7200)
    parent.add(mesh)
  }
  const pose = new T.Object3D()
  let east = 0,
    south = 0
  let nearby: Route[] = []
  function refresh(cx: number, cz: number) {
    east = cx
    south = cz
    nearby = routes.filter((r) => r.bounds.distanceToPoint(new T.Vector2(cx, cz)) < 7500)
  }
  function update(x: number, z: number, seconds: number, simple: boolean) {
    waterBounds.makeEmpty()
    for (const mesh of meshes) mesh.count = 0
    const range = simple ? 2200 : 3600
    for (const route of nearby) {
      const mesh = route.lake ? ferry : barge
      for (let i = 0; i < route.count && mesh.count < mesh.instanceMatrix.count; i++) {
        const s = vessel(route, i, seconds)
        if (!s || (x - s.x) ** 2 + (z - s.z) ** 2 > range ** 2) continue
        const { x: px, z: pz, dx, dz } = s
        if (cityNames.some((k) => Math.hypot(px - sites[k].x, pz - sites[k].z) < 2550)) continue
        if (
          ![-48, 0, 48].every(
            (d) => water(px + dx * d, pz + dz * d) && !blocked(px + dx * d, pz + dz * d),
          )
        )
          continue
        const h = (d: number) => elevation(heights, px + dx * d, pz + dz * d)
        const grade = Math.atan2(h(42) - h(-42), 84)
        if (Math.abs(grade) > 0.046) continue
        pose.position.set(px - east, h(0), pz - south)
        pose.rotation.set(0, Math.atan2(-dz, dx), grade, 'YXZ')
        pose.updateMatrix()
        mesh.setMatrixAt(mesh.count++, pose.matrix)
        if (route.lake) waterBounds.expandByPoint(pose.position)
        if (water(px - dx * 120, pz - dz * 120)) {
          speed.setX(foam.count, s.speed)
          foam.setMatrixAt(foam.count++, pose.matrix)
        }
      }
    }
    if (foam.count) speed.needsUpdate = true
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  }
  return { refresh, update, waterBounds }
}
