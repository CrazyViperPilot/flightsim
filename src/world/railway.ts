import * as T from 'three'
import { elevation, landscapes, trainApproach } from './germany'
import { sites, cityNames } from './citySites'
import { hash } from './height'
import { model } from './model'
import { routeSections, type RouteLine, type Section } from './routeSections'
import type { riverBridges } from './riverBridges'

type Deck = ReturnType<typeof riverBridges>['railwayDeck']
type Point = { x: number; z: number; y: number; at: number }
type Run = { id: number; points: Point[] }

// Follow the distance from the start of the BKG line. Split at water without
// a deck, reserved runway areas and the hand-drawn city centres.
export function railRuns(
  lines: RouteLine[],
  east: number,
  south: number,
  heights: Uint16Array,
  clear: (x: number, z: number) => boolean,
  deck: Deck,
) {
  const cities = cityNames.filter((k) => Math.hypot(sites[k].x - east, sites[k].z - south) < 9000)
  const sections = routeSections(
    lines,
    east,
    south,
    (x, z) =>
      (clear(x, z) || !!deck(x, z)) &&
      !cities.some((k) => Math.hypot(sites[k].x - x, sites[k].z - z) < 2350),
  )
  function point(s: Section, at: number) {
    let x = s.x + s.dx * (at - s.start),
      z = s.z + s.dz * (at - s.start)
    const crossing = deck(x, z)
    if (!crossing) return { x, z, y: elevation(heights, x, z) + 0.34, at }
    const { span, u } = crossing
    const a = 1 - T.MathUtils.smoothstep(Math.abs(u), span.half, span.end)
    x = T.MathUtils.lerp(x, span.x + span.dx * u, a)
    z = T.MathUtils.lerp(z, span.z + span.dz * u, a)
    return { x, z, y: span.at(u) + 0.25, at }
  }
  const runs: Run[] = []
  let run: Run | undefined
  for (const s of sections) {
    if (!run || run.id !== s.id || Math.abs(run.points[run.points.length - 1].at - s.start) > 1e-6) {
      run = { id: s.id, points: [point(s, s.start)] }
      runs.push(run)
    }
    run.points.push(point(s, s.end))
  }
  return runs
}
function onTrack(points: Point[], at: number) {
  let a = 0,
    b = points.length - 1
  while (b - a > 1) {
    const i = (a + b) >> 1
    if (points[i].at > at) b = i
    else a = i
  }
  const p = points[a],
    q = points[b],
    t = (at - p.at) / (q.at - p.at)
  return new T.Vector3(
    T.MathUtils.lerp(p.x, q.x, t),
    T.MathUtils.lerp(p.y, q.y, t),
    T.MathUtils.lerp(p.z, q.z, t),
  )
}

// Six individually articulated cars. Orient each using its two bogies.
// Both trains keep to their own track. One timetable per line and direction.
export function trains(
  { points, id }: Run,
  seconds: number,
  emit: (p: T.Vector3, heading: number, pitch: number, cab: boolean, index: number) => void,
) {
  const gap = 5600
  for (const sign of [-1, 1]) {
    const phase = hash(id, sign) * gap + seconds * sign * (44 + hash(id + 7, sign) * 16)
    const start = points[0].at + 73,
      end = points[points.length - 1].at - 73
    for (let d = Math.ceil((start - phase) / gap) * gap + phase; d <= end; d += gap) {
      for (let j = 0; j < 6; j++) {
        const at = d + sign * (2.5 - j) * 24
        const a = onTrack(points, at - 9 * sign),
          b = onTrack(points, at + 9 * sign)
        const dx = b.x - a.x,
          dz = b.z - a.z
        const yaw = Math.atan2(-dz, dx),
          pitch = Math.atan2(b.y - a.y, Math.hypot(dx, dz))
        const p = a.lerp(b, 0.5)
        p.x += Math.sin(yaw) * 2.1
        p.z += Math.cos(yaw) * 2.1
        emit(p, j === 5 ? yaw + Math.PI : yaw, j === 5 ? -pitch : pitch, j === 0 || j === 5, j)
      }
    }
  }
}

function trackGeometry(runs: Run[], east: number, south: number) {
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (const { points } of runs) {
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(i + 1, points.length - 1)]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l = Math.hypot(dx, dz) || 1
      const k = vertices.length / 3
      for (const v of [-4.3, 4.3]) {
        vertices.push(p.x - east - (v * dz) / l, p.y, p.z - south + (v * dx) / l)
        uv.push(v, p.at)
      }
      if (i) indices.push(k - 2, k - 1, k, k - 1, k + 1, k)
    })
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
function ballast() {
  const m = new T.MeshLambertMaterial({ side: T.DoubleSide })
  m.defines = { USE_UV: '' }
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float lane=abs(abs(vUv.x)-2.1);
      float rail=1.-smoothstep(.105,.21,abs(lane-.76));
      float sleepers=step(.51,fract(vUv.y/1.1))*step(lane,1.52)*(1.-smoothstep(.35,1.,fwidth(vUv.y)));
      float detail=1.-smoothstep(.45,2.,fwidth(vUv.x));
      diffuseColor.rgb=mix(vec3(.135,.115,.104)-sleepers*.09,vec3(.62,.61,.58),rail*detail);
    `,
    )
  }
  return m
}

// 24 m coupler spacing, local +X forward, origin at rail level.
function carriage(cab: boolean) {
  const { box, part, finish } = model()
  const white = 0xecefe9,
    dark = 0x182634
  const length = cab ? 19 : 23.6,
    x = cab ? -2.3 : 0
  box(x, 2, 0, length, 3.2, 3.44, white)
  box(x, 2.52, 0, length + 0.02, 1.03, 3.5, dark)
  box(x, 1.42, 0, length + 0.05, 0.42, 3.52, 0xcf222b)
  box(x, 3.68, 0, length, 0.3, 3.05, 0xb7bdbe)
  box(x, 0.42, 0, length, 0.57, 2.8, dark)
  for (let i = -11; i < length - 11; i += 2.9) box(i, 2.5, 0, 0.24, 1.1, 3.53, white)
  if (cab) {
    const nose = new T.BoxGeometry(4.6, 3.2, 3.44)
    const p = nose.attributes.position
    for (let i = 0; i < p.count; i++)
      if (p.getX(i) > 0) {
        p.setY(i, p.getY(i) > 0.1 ? -0.3 : -1.6)
        p.setZ(i, p.getZ(i) * 0.56)
      }
    nose.computeVertexNormals()
    part(nose.translate(9.5, 2, 0), white)
    box(8.35, 3.19, 0, 2.5, 0.18, 2.8, dark, 0, -0.39)
    box(11.8, 1.22, 0, 0.1, 0.36, 1.8, 0xffd989)
  }
  return finish()
}
export function railway(
  parent: T.Object3D,
  heights: Uint16Array,
  deck: Deck,
  clear: (x: number, z: number) => boolean,
) {
  const tracks = new T.Mesh(new T.BufferGeometry(), ballast())
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const cars = new T.InstancedMesh(carriage(false), material, 256)
  const ends = new T.InstancedMesh(carriage(true), material, 128)
  const pose = new T.Object3D()
  let east = 0,
    south = 0,
    runs: Run[] = []
  for (const mesh of [cars, ends]) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 7500)
  }
  parent.add(tracks, cars, ends)
  function refresh(rails: RouteLine[], cx: number, cz: number) {
    east = cx
    south = cz
    runs = railRuns(rails, cx, cz, heights, clear, deck)
    tracks.geometry.dispose()
    tracks.geometry = trackGeometry(runs, east, south)
    tracks.visible = runs.length > 0
  }
  function update(x: number, z: number, seconds: number, simple: boolean, follow = false) {
    cars.count = ends.count = 0
    const range = follow ? 4450 : simple ? 2200 : 3900
    const [tx, tz] = landscapes[trainApproach]
    let focus: T.Vector3 | undefined
    for (const run of runs)
      trains(run, seconds, (p, yaw, pitch, cab, index) => {
        const mesh = cab ? ends : cars
        if (mesh.count >= mesh.instanceMatrix.count || (p.x - x) ** 2 + (p.z - z) ** 2 > range ** 2)
          return
        // Match the southbound train during the Bergstraße fly-by. Do not
        // switch to an oncoming train as the two consists pass one another.
        if (follow && index === 2 && Math.sin(yaw) < -0.8 && Math.hypot(p.x - tx, p.z - tz) < 1900)
          focus = p
        pose.position.set(p.x - east, p.y, p.z - south)
        pose.rotation.set(0, yaw, pitch, 'YXZ')
        pose.updateMatrix()
        mesh.setMatrixAt(mesh.count++, pose.matrix)
      })
    for (const mesh of [cars, ends]) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
    return focus
  }
  return { refresh, update }
}
