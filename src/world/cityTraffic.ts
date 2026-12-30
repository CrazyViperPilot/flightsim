import * as T from 'three'
import { hash } from './height'
import { model } from './model'
import type { NightLevel } from './cityLighting'

// Street axes in landmark-local metres (+X east, +Z south). Each route
// follows a continuous piece of road between parks, water or landmarks.
const spacing = 115,
  half = spacing / 2,
  period = 18,
  radius = 710
type Route = {
  dx: number
  dz: number
  offset: number
  first: number
  last: number
  axis: number
  seed: number
}
export function streetRoutes(angle: number, seed: number, free: (x: number, z: number) => boolean) {
  const routes: Route[] = []
  for (const axis of [0, 1]) {
    const a = angle + (axis * Math.PI) / 2,
      dx = Math.cos(a),
      dz = Math.sin(a)
    for (let i = -16; i < 16; i++) {
      const offset = i * spacing + half
      const end = Math.floor(Math.sqrt(1840 ** 2 - offset ** 2))
      let first = -end
      for (let m = -end; m <= end; m += 4) {
        const x = dx * m - dz * offset,
          z = dz * m + dx * offset
        if (m + 4 <= end && free(x, z) && free(x - dz * 4, z + dx * 4) && free(x + dz * 4, z - dx * 4))
          continue
        if (m - first >= 85)
          routes.push({ dx, dz, offset, first, last: m, axis, seed: seed + axis * 131 + i })
        first = m + 4
      }
    }
  }
  return routes
}

// Advance one block per cycle. Accelerate and brake for three seconds
// each, coast for seven and wait five at the stop line. Cross traffic is
// offset by half a cycle. Slot identities travel with the queue on replay.
export function streetMotion(seconds: number) {
  const cycle = Math.floor(seconds / period),
    t = seconds - cycle * period
  const ramp = t < 3 ? (t * t) / 6 : t < 10 ? t - 1.5 : 10 - Math.max(13 - t, 0) ** 2 / 6
  return { cycle, advance: (ramp * spacing) / 10, braking: t >= 10 }
}
type Vehicle = (
  x: number,
  z: number,
  dx: number,
  dz: number,
  seed: number,
  fade: number,
  braking: boolean,
) => void
export function streetVehicles(routes: Route[], x: number, z: number, seconds: number, emit: Vehicle) {
  for (const { dx, dz, offset, first, last, axis, seed } of routes) {
    const lateral = z * dx - x * dz - offset
    if (Math.abs(lateral) > radius + 3) continue
    const centre = x * dx + z * dz
    const lo = Math.max(first, centre - radius),
      hi = Math.min(last, centre + radius)
    if (lo >= hi) continue
    for (const dir of [-1, 1]) {
      const phase = seconds - (axis * period) / 2 - 3 * hash(seed, dir)
      const { cycle, advance, braking } = streetMotion(phase)
      const lead = half + dir * (advance - 14)
      const lane = offset + dir * 2
      for (let i = Math.floor((lo - lead) / spacing); i <= (hi - lead + 20) / spacing; i++) {
        const id = i - cycle * dir
        const occupied = hash(seed + dir * 831, id)
        if (occupied < 0.33) continue
        const count = occupied > 0.935 ? 3 : occupied > 0.71 ? 2 : 1
        for (let j = 0; j < count; j++) {
          const m = lead + i * spacing - dir * 8.6 * j
          if (m < lo || m > hi) continue
          const px = dx * m - dz * lane,
            pz = dz * m + dx * lane
          const dist = Math.hypot(px - x, pz - z)
          const fade =
            (1 - T.MathUtils.smoothstep(dist, 510, radius)) *
            T.MathUtils.smoothstep(Math.min(m - first, last - m), 6, 34)
          if (fade > 0)
            emit(px, pz, dx * dir, dz * dir, hash(seed + dir * 47 + j * 328, id), fade, braking)
        }
      }
    }
  }
}

// Local +X is the nose. Taper sill, shoulder and glass independently.
// The roof outline is slightly longer on the estate variant.
function cityCar() {
  const { box, part, finish } = model()
  function shell(
    y: number,
    h: number,
    bottom: number,
    top: number,
    w: number,
    d: number,
    shift: number,
    tint: number,
  ) {
    const g = new T.BoxGeometry(1, 1, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const high = p.getY(i) > 0
      p.setXYZ(
        i,
        p.getX(i) * (high ? top : bottom) + (high ? shift : 0),
        y + (high ? h : 0),
        p.getZ(i) * (high ? d : w),
      )
    }
    g.computeVertexNormals()
    part(g, tint)
  }
  shell(0.18, 0.31, 4.35, 4.68, 1.71, 1.94, 0, 0x53575a)
  shell(0.49, 0.44, 4.68, 4.39, 1.94, 1.89, -0.06, 0xe6e5df)
  shell(0.93, 0.57, 3.8, 2.14, 1.86, 1.54, -0.22, 0x577183)
  box(-0.22, 1.52, 0, 2.2, 0.085, 1.56, 0xefefea)
  for (const z of [-0.7, 0.7]) {
    box(2.28, 0.73, z, 0.12, 0.19, 0.39, 0xfffee6)
    box(-2.31, 0.75, z, 0.12, 0.215, 0.38, 0xe82f21)
  }
  for (const x of [-1.46, 1.46]) {
    part(
      new T.CylinderGeometry(0.34, 0.34, 1.99, 8).rotateX(Math.PI / 2).translate(x, 0.34, 0),
      0x212327,
    )
  }
  box(2.33, 0.43, 0, 0.045, 0.24, 1.16, 0x282e33)
  box(-2.27, 0.68, 0, 0.09, 0.19, 0.55, 0xdedbc9)
  return finish()
}
const paints = [0xe9ece8, 0x446796, 0x863d2f, 0x86979b, 0x464956, 0xe4c288, 0xa5abb3, 0x434d52]
const capacity = 640
// The same matrices project headlights and brake spill on the road. Fade
// these transparent decals before the car reaches the end of its segment.
export function cityTraffic(level: NightLevel, wet: { value: number }) {
  const geometry = cityCar()
  const stops = new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(
    T.DynamicDrawUsage,
  )
  geometry.setAttribute('braking', stops)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const headlights = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.headlights = headlights
    shader.vertexShader =
      'attribute float braking; varying vec2 lamps;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      lamps=vec2(0.);
      // Longer rear side window on selected body colours.
      if(position.x<0. && position.y>1.3 && instanceColor.b>instanceColor.r) transformed.x-=.51;
      if(abs(position.x)>2.18 && position.y>.59 && position.y<.89 && abs(position.z)>.45){
        lamps=position.x>0.?vec2(1.,0.):vec2(0.,1.+braking*2.);
      }`,
      )
    shader.fragmentShader =
      'uniform float headlights; varying vec2 lamps;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      totalEmissiveRadiance+=vec3(2.4,2.1,1.53)*lamps.x*headlights;
      totalEmissiveRadiance+=vec3(1.,.026,.007)*lamps.y*(.22+headlights);`,
      )
  }
  const cars = new T.InstancedMesh(geometry, material, capacity)
  cars.name = 'Moving city traffic'
  cars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const quad = new T.PlaneGeometry(24, 7).rotateX(-Math.PI / 2).translate(6, 0.12, 0)
  quad.setAttribute('braking', stops)
  const spill = new T.InstancedMesh(
    quad,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { headlights },
      vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float braking;
      varying vec3 local;
      void main(){
        local=vec3(position.x,position.z,braking);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
      fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float headlights;
      varying vec3 local;
      void main(){
        #include <logdepthbuf_fragment>
        float d=max(0.,local.x-2.);
        float lateral=abs(abs(local.y)-.74);
        float beam=smoothstep(1.7,2.7,local.x)*(1.-smoothstep(0.,15.,d))*
          (1.-smoothstep(.0,.63+d*.14,lateral));
        float tail=1.-smoothstep(.0,1.62,length(vec2(local.x+2.7,lateral*1.6)));
        vec3 glow=vec3(.62,.54,.39)*beam+vec3(.76,.028,.008)*tail*(.24+local.z);
        float contact=1.-smoothstep(.63,1.15,length(local.xy/vec2(2.96,1.35)));
        float light=max(glow.r,glow.g)*headlights;
        gl_FragColor=vec4(mix(vec3(.016,.022,.03),glow/max(.01,glow.r),step(.01,light)),
                          max(contact*.69,light*.74));
      }`,
    }),
    capacity,
  )
  spill.instanceMatrix = cars.instanceMatrix
  spill.renderOrder = 1
  const pose = new T.Object3D(),
    color = new T.Color()
  const group = new T.Group()
  group.add(cars, spill)
  function update(
    routes: Route[],
    ground: (x: number, z: number) => number,
    x: number,
    y: number,
    z: number,
    seconds: number,
  ) {
    headlights.value = Math.max(level.value, wet.value * 0.53)
    let count = 0
    streetVehicles(routes, x, z, seconds, (px, pz, dx, dz, seed, fade, braking) => {
      if (count === capacity) return
      const base = ground(px, pz) + 0.35
      const size = fade * (1 - T.MathUtils.smoothstep(y - base, 430, 810))
      if (size < 0.015) return
      const grade = (ground(px + 2 * dx, pz + 2 * dz) - ground(px - 2 * dx, pz - 2 * dz)) / 4
      pose.position.set(px, base, pz)
      pose.rotation.set(0, Math.atan2(-dz, dx), Math.atan(grade), 'YXZ')
      pose.scale.set(size * (0.88 + 0.23 * seed), size, size)
      pose.updateMatrix()
      cars.setMatrixAt(count, pose.matrix)
      cars.setColorAt(count, color.setHex(paints[Math.floor(seed * paints.length)]))
      stops.setX(count++, Number(braking))
    })
    cars.count = spill.count = count
    group.visible = count > 0
    if (!count) return
    cars.instanceMatrix.needsUpdate = stops.needsUpdate = true
    cars.instanceColor!.needsUpdate = true
    cars.computeBoundingSphere()
    spill.computeBoundingSphere()
  }
  return { group, cars, update }
}
