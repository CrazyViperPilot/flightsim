import * as T from 'three'
import { elevation } from './germany'
import { cityNames, sites } from './citySites'
import { airportCodes, airports, stripDistance } from './airports'
import { model } from './model'

// Generalised GridKit polylines, x east and z south in metres. Spans are
// subdivided independently of tile position, so no support moves on refresh.
type Mast = { x: number; y: number; z: number; yaw: number }
export function localSpans(
  lines: number[][][],
  east: number,
  south: number,
  heights: Uint16Array,
  clear: (x: number, z: number) => boolean,
) {
  const spans: [Mast, Mast][] = []
  const strips = airportCodes
    .flatMap((k) => airports[k].strips)
    .filter((s) => stripDistance({ x: east, z: south }, s) < 10000)
  const urban = cityNames.filter((k) => Math.hypot(sites[k].x - east, sites[k].z - south) < 9600)
  for (const path of lines) {
    let previous: Mast | undefined
    for (let i = 1; i < path.length; i++) {
      const [x0, z0] = path[i - 1],
        [x1, z1] = path[i]
      const dx = x1 - x0,
        dz = z1 - z0
      const n = Math.ceil(Math.hypot(dx, dz) / 345)
      if (!n) continue
      if (
        Math.min(x0, x1) > east + 6300 ||
        Math.max(x0, x1) < east - 6300 ||
        Math.min(z0, z1) > south + 6300 ||
        Math.max(z0, z1) < south - 6300
      ) {
        previous = undefined
        continue
      }
      for (let j = previous ? 1 : 0; j <= n; j++) {
        const x = x0 + (dx * j) / n,
          z = z0 + (dz * j) / n
        if (
          Math.hypot(x - east, z - south) > 6300 ||
          !clear(x, z) ||
          strips.some((s) => stripDistance({ x, z }, s) < 1500) ||
          urban.some((k) => Math.hypot(sites[k].x - x, sites[k].z - z) < 2600)
        ) {
          previous = undefined
          continue
        }
        const mast = { x, z, y: elevation(heights, x, z), yaw: Math.atan2(-dz, dx) }
        if (previous) {
          const a = previous
          // Keep the lowest conductor above the terrain between towers.
          if (
            [0.25, 0.5, 0.75].every(
              (t) =>
                wireHeight(a.y, mast.y, 29, t) >
                elevation(heights, T.MathUtils.lerp(a.x, x, t), T.MathUtils.lerp(a.z, z, t)) + 9,
            )
          )
            spans.push([a, mast])
        }
        previous = mast
      }
    }
  }
  return spans
}
export function wireHeight(y1: number, y2: number, h: number, t: number) {
  return T.MathUtils.lerp(y1, y2, t) + h - 36 * t * (1 - t)
}
const arms = [
  [29, 13],
  [39, 9],
]
// 49 m high double-circuit tower with local +X along the conductors.
function lattice() {
  const { box, part, finish } = model()
  const metal = 0x535f5b
  function beam(a: T.Vector3, b: T.Vector3, w: number) {
    const d = b.clone().sub(a)
    const geo = new T.BoxGeometry(w, d.length(), w)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    part(geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), metal)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const y = i * 9 - 1,
        r = 5.1 - i * 0.86,
        q = r - 0.86
      for (const sign of [-1, 1]) {
        const a = new T.Vector3(sign * r, y, side * r)
        beam(a, new T.Vector3(sign * q, y + 9, side * q), 0.55)
        beam(a, new T.Vector3(-sign * q, y + 9, side * q), 0.32)
        beam(a, new T.Vector3(sign * q, y + 9, -side * q), 0.32)
      }
    }
    for (const [h, w] of arms) {
      box(0, h + 3, (side * w) / 2, 1.2, 0.7, w + 0.7, metal)
      beam(new T.Vector3(0, h + 6, 0), new T.Vector3(0, h + 3, side * w), 0.42)
      for (const offset of w === 13 ? [6, w] : [w])
        box(0, h + 1.5, side * offset, 0.59, 3, 0.59, 0x446764)
    }
  }
  box(0, 46, 0, 0.7, 6, 0.7, metal)
  return finish()
}
// Smoothly fade overhead conductors between 1.5 km and 3.0 km from the camera
// so distant spans do not collapse into a dark floating bar; towers stay visible.
export function wireFade(distance: number) {
  const t = Math.min(1, Math.max(0, (distance - 1500) / (3000 - 1500)))
  return 1 - t * t * (3 - 2 * t)
}
export function powerLines(
  parent: T.Object3D,
  lines: number[][][],
  heights: Uint16Array,
  clear: (x: number, z: number) => boolean,
) {
  const towers = new T.InstancedMesh(lattice(), new T.MeshLambertMaterial({ vertexColors: true }), 640)
  const wireMaterial = new T.LineBasicMaterial({
    color: 0x303636,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  })
  wireMaterial.customProgramCacheKey = () => 'power-wires-fade-v1'
  wireMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vWireFade;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vWireFade = 1.0 - smoothstep( 1500.0, 3000.0, length( mvPosition.xyz ) );`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vWireFade;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.a *= vWireFade;
if ( diffuseColor.a < 0.005 ) discard;`,
      )
  }
  const wires = new T.LineSegments(new T.BufferGeometry(), wireMaterial)
  parent.add(towers, wires)
  const pose = new T.Object3D()
  let masts: Mast[] = []
  function refresh(east: number, south: number) {
    const used = new Set<Mast>(),
      xyz: number[] = []
    for (const [a, b] of localSpans(lines, east, south, heights, clear)) {
      if (used.size + 2 > towers.instanceMatrix.count) break
      used.add(a)
      used.add(b)
      for (const [h, w] of arms) {
        for (const v of w === 13 ? [-13, -6, 6, 13] : [-9, 9]) {
          for (let j = 0; j < 8; j++) {
            for (const t of [j / 8, (j + 1) / 8]) {
              xyz.push(
                T.MathUtils.lerp(a.x + v * Math.sin(a.yaw), b.x + v * Math.sin(b.yaw), t) - east,
                wireHeight(a.y, b.y, h, t),
                T.MathUtils.lerp(a.z + v * Math.cos(a.yaw), b.z + v * Math.cos(b.yaw), t) - south,
              )
            }
          }
        }
      }
    }
    masts = [...used]
    towers.visible = wires.visible = masts.length > 0
    towers.count = masts.length
    masts.forEach(({ x, y, z, yaw }, i) => {
      pose.position.set(x - east, y, z - south)
      pose.rotation.y = yaw
      pose.updateMatrix()
      towers.setMatrixAt(i, pose.matrix)
    })
    towers.instanceMatrix.needsUpdate = true
    towers.computeBoundingSphere()
    wires.geometry.dispose()
    wires.geometry = new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute(xyz, 3),
    )
  }
  function shadows(stamp: (x: number, z: number, r: number) => void) {
    for (const p of masts) for (let y = 0; y < 45; y += 6) stamp(p.x + y * 0.92, p.z + y * 0.77, 8)
  }
  return { refresh, shadows }
}
