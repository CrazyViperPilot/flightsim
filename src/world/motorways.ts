import * as T from 'three'
import type { riverBridges } from './riverBridges'
import { carGeometry } from './traffic'
import { elevation, type Position } from './germany'
import { hash } from './height'
import { cityNames, sites } from './citySites'

export type Motorway = { id: number; line: Position[] }
type Section = { x: number; z: number; dx: number; dz: number; start: number; end: number; id: number }
const extent = 6100,
  capacity = 1600
// Absolute distance along the entire BKG curve, even for the parts outside
// the local terrain tile. This keeps the traffic phase stable on recentering.
export function motorwaySections(
  roads: Motorway[],
  east: number,
  south: number,
  clear: (x: number, z: number) => boolean,
) {
  const sections: Section[] = []
  for (const { id, line } of roads) {
    let start = 0
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i]
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      if (!length) continue
      if (
        Math.min(a.x, b.x) < east + extent &&
        Math.max(a.x, b.x) > east - extent &&
        Math.min(a.z, b.z) < south + extent &&
        Math.max(a.z, b.z) > south - extent
      ) {
        const dx = (b.x - a.x) / length,
          dz = (b.z - a.z) / length
        const n = Math.ceil(length / 24)
        for (let j = 0; j < n; j++) {
          const d = (j * length) / n,
            x = a.x + d * dx,
            z = a.z + d * dz
          const cx = x + (dx * length) / (2 * n),
            cz = z + (dz * length) / (2 * n)
          if (Math.hypot(cx - east, cz - south) > extent || !clear(cx, cz)) continue
          sections.push({ x, z, dx, dz, start: start + d, end: start + ((j + 1) * length) / n, id })
        }
      }
      start += length
    }
  }
  return sections
}

// Right-hand traffic. One stream per direction, with stable spacing even
// when a car moves from one chord to the next. Distances and speed in SI.
export function vehicles(
  section: Section,
  seconds: number,
  emit: (x: number, z: number, dx: number, dz: number, seed: number, lane: number) => void,
) {
  const { id, start, end, dx, dz } = section
  for (const sign of [-1, 1]) {
    const gap = 74 + hash(id, sign) * 42
    const phase = sign * seconds * (27 + hash(id + 15, sign) * 6) + gap * hash(id + 8, sign)
    // Jitter within each slot without changing the order of the cars.
    for (let index = Math.floor((start - phase) / gap); index * gap + phase < end; index++) {
      const seed = hash(index + id, sign)
      const at = index * gap + phase + gap * (0.1 + 0.75 * seed)
      if (at < start || at >= end) continue
      const lane = hash(index - id, sign + 17) > 0.72 ? 3.8 : 8.25
      emit(
        section.x + dx * (at - start) - dz * sign * lane,
        section.z + dz * (at - start) + dx * sign * lane,
        sign * dx,
        sign * dz,
        seed,
        lane,
      )
    }
  }
}

function pavement(wetness: { value: number }) {
  const mat = new T.MeshLambertMaterial({ color: 0x55595d })
  mat.defines = { USE_UV: '' }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.wetness = wetness
    shader.fragmentShader =
      'uniform float wetness;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float crossRoad=abs(vUv.x);
      float stripe=1.-smoothstep(.15,.43,min(abs(crossRoad-1.6),abs(crossRoad-10.5)));
      float broken=(1.-smoothstep(.12,.38,abs(crossRoad-6.)))*step(.6,fract(vUv.y/15.));
      float aa=1.-smoothstep(.3,1.9,fwidth(vUv.x));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.15,.06),1.-smoothstep(1.,1.5,crossRoad));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.79,.69),aa*max(stripe,broken));
      float reflection=1.-abs(dot(normalize(vViewPosition),mat3(viewMatrix)*vec3(0.,1.,0.)));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.56+vec3(.17,.23,.27)*pow(reflection,3.),wetness);
    `,
      )
  }
  mat.side = T.DoubleSide
  return mat
}

export function motorwayTraffic(
  parent: T.Object3D,
  heights: Uint16Array,
  deck: ReturnType<typeof riverBridges>['motorwayDeck'],
  wetness: { value: number },
) {
  const road = new T.Mesh(new T.BufferGeometry(), pavement(wetness))
  const cars = new T.InstancedMesh(
    carGeometry(),
    new T.MeshLambertMaterial({ vertexColors: true }),
    capacity,
  )
  cars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const positions = new T.Float32BufferAttribute(new Float32Array(3 * capacity), 3)
  const colors = new T.Float32BufferAttribute(new Float32Array(3 * capacity), 3)
  const lights = new T.Points(
    new T.BufferGeometry().setAttribute('position', positions).setAttribute('color', colors),
    new T.PointsMaterial({
      vertexColors: true,
      sizeAttenuation: false,
      size: 3.6,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  lights.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      diffuseColor.a*=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));
    `,
    )
  }
  parent.add(road, cars, lights)
  let sections: Section[] = [],
    east = 0,
    south = 0
  const pose = new T.Object3D()
  const palette = [0xffffff, 0x263345, 0xbec5ce, 0xa93124, 0xededdf, 0xe89c31, 0x56708e].map(
    (c) => new T.Color(c),
  )
  const ground = (x: number, z: number) => elevation(heights, x, z)
  function refresh(roads: Motorway[], cx: number, cz: number, clear: (x: number, z: number) => boolean) {
    east = cx
    south = cz
    const cities = cityNames.filter((k) => Math.hypot(sites[k].x - cx, sites[k].z - cz) < extent + 2500)
    sections = motorwaySections(
      roads,
      cx,
      cz,
      (x, z) =>
        (clear(x, z) || !!deck(x, z)) &&
        !cities.some((k) => Math.hypot(sites[k].x - x, sites[k].z - z) < 2350),
    )
    const xyz: number[] = [],
      uv: number[] = [],
      indices: number[] = []
    for (const s of sections) {
      const mid = (s.end - s.start) / 2
      if (deck(s.x + s.dx * mid, s.z + s.dz * mid)) continue
      const offset = xyz.length / 3
      for (const d of [s.start, s.end]) {
        for (const lane of [-12, 12]) {
          const x = s.x + s.dx * (d - s.start) - s.dz * lane,
            z = s.z + s.dz * (d - s.start) + s.dx * lane
          xyz.push(x - east, ground(x, z) + 0.23, z - south)
          uv.push(lane, d)
        }
      }
      indices.push(offset, offset + 1, offset + 2, offset + 1, offset + 3, offset + 2)
    }
    road.geometry.dispose()
    road.geometry = new T.BufferGeometry()
    road.geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    road.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    road.geometry.setIndex(indices)
    road.geometry.computeVertexNormals()
    road.visible = !!sections.length
    cars.boundingSphere = lights.geometry.boundingSphere = new T.Sphere(new T.Vector3(), extent + 1800)
  }
  function update(x: number, z: number, seconds: number, lit: boolean, simple: boolean) {
    cars.count = 0
    const range = simple ? 2100 : 3650
    const renderCar = (px: number, pz: number, dx: number, dz: number, seed: number, lane: number) => {
      if (cars.count >= capacity) return
      // Match the centreline used to cut the pavement at the ramp, even
      // when a lane lies outside the tolerance on a curved approach.
      const bridge = deck(px + dz * lane, pz - dx * lane)
      let y, grade
      if (bridge) {
        const { span, u } = bridge
        const sign = dx * span.dx + dz * span.dz > 0 ? 1 : -1
        dx = span.dx * sign
        dz = span.dz * sign
        // The deck is wider. Keep the inner lane and ease the outer
        // lane away from the median along each ramp.
        const blend = 1 - T.MathUtils.smoothstep(Math.abs(u), span.half, span.end)
        const offset = lane + (lane > 6 ? 2.05 : 0)
        px = T.MathUtils.lerp(px, span.x + span.dx * u - dz * offset, blend)
        pz = T.MathUtils.lerp(pz, span.z + span.dz * u + dx * offset, blend)
        y = span.at(u) + 0.14
        grade = Math.atan2(span.at(u + sign) - span.at(u - sign), 2)
      } else {
        y = ground(px, pz) + 0.26
        grade = Math.atan2(ground(px + dx * 2, pz + dz * 2) - ground(px - dx * 2, pz - dz * 2), 4)
      }
      pose.position.set(px - east, y, pz - south)
      pose.rotation.set(0, Math.atan2(-dz, dx), grade, 'YXZ')
      pose.updateMatrix()
      cars.setMatrixAt(cars.count, pose.matrix)
      cars.setColorAt(cars.count, palette[Math.floor(seed * palette.length)])
      if (lit) {
        const front = (x - px) * dx + (z - pz) * dz > 0
        const lead = front ? 2.45 : -2.45
        positions.setXYZ(cars.count, px - east + lead * dx, y + 1.1, pz - south + lead * dz)
        colors.setXYZ(cars.count, 1, front ? 0.94 : 0.034, front ? 0.75 : 0.014)
      }
      cars.count++
    }
    for (const s of sections)
      if ((s.x - x) ** 2 + (s.z - z) ** 2 < range * range) vehicles(s, seconds, renderCar)
    cars.visible = cars.count > 0
    if (cars.visible) {
      cars.instanceMatrix.needsUpdate = true
      cars.instanceColor!.needsUpdate = true
    }
    lights.visible = lit && cars.visible
    lights.geometry.setDrawRange(0, cars.count)
    if (lights.visible) positions.needsUpdate = colors.needsUpdate = true
  }
  return { refresh, update }
}
