import * as T from 'three'
import type { FlightState } from '../contracts'
import type { RecordedFrame, Recorder } from '../recording'

// Two connected ribbons in a single draw. Each sample has two edges per
// wingtip. Recorder keeps at most 20 samples/s plus the live end of the trace.
const lifetime = 15,
  capacity = 304
function ribbons(scene: T.Scene) {
  const geo = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(T.DynamicDrawUsage)
  const tangent = new T.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(T.DynamicDrawUsage)
  const plume = new T.BufferAttribute(new Float32Array(capacity * 16), 4).setUsage(T.DynamicDrawUsage)
  const index = new T.BufferAttribute(new Uint16Array(capacity * 12), 1).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', position)
  geo.setAttribute('tangentAxis', tangent)
  geo.setAttribute('plume', plume)
  geo.setIndex(index)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { illumination: { value: 1 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 tangentAxis;
      attribute vec4 plume;
      varying vec4 mist;
      void main() {
        mist=plume;
        vec3 axis=cross(tangentAxis, cameraPosition-position);
        float age=plume.z;
        float radius=.24+1.6*sqrt(age)+age*.75;
        vec3 offset=axis*inversesqrt(max(1.e-8,dot(axis,axis)))*radius*plume.x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position+offset,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec4 mist;
      uniform float illumination;
      void main(){
        #include <logdepthbuf_fragment>
        float u=mist.x, age=mist.z, phase=mist.w*35.+age;
        float curls=sin(phase+u*5.)*sin(phase*.47-u*7.);
        float detail=sin(u*19.+phase*2.+3.*curls)*sin(phase*1.7);
        float density=1.-smoothstep(.0,1.,abs(u+.09*curls+.035*detail));
        float fade=(1.-smoothstep(6.,15.,age))/(1.+.065*age);
        vec3 dye=mix(vec3(.015,.42,1.),vec3(1.,.045,.055),step(0.,mist.y));
        vec3 tint=mix(dye,vec3(1.),.09+.018*age+.15*density);
        gl_FragColor=vec4(tint*illumination*(1.+.12*curls+.05*detail),density*fade*.94);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geo, material)
  mesh.name = 'Kunstflugrauch'
  mesh.frustumCulled = false
  scene.add(mesh)
  return { mesh, position, tangent, plume, index }
}

export function createDisplaySmoke(scene: T.Scene) {
  let batch: ReturnType<typeof ribbons> | undefined
  const e = new T.Euler(0, 0, 0, 'YXZ'),
    q = new T.Quaternion(),
    tip = new T.Vector3(),
    axis = new T.Vector3()
  function hide() {
    if (batch) batch.mesh.visible = false
    return false
  }
  function update(
    s: FlightState,
    frames: readonly RecordedFrame[],
    low: boolean,
    night: boolean,
    leadIn?: readonly RecordedFrame[],
  ) {
    let lo = 0,
      hi = frames.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (frames[mid].time <= s.time) lo = mid + 1
      else hi = mid
    }
    const last = lo - 1
    if (last < 0) return hide()
    const first = -(leadIn?.length ?? 0)
    let points = 0,
      indices = 0,
      linked = false,
      hasTangent = false
    // Work back from the displayed pose. Never read a future switch value.
    for (let i = last + 1; i >= first && points < capacity; i--) {
      const frame = i < 0 ? leadIn![i - first] : frames[Math.min(i, last)]
      const p = i > last ? s : frame
      const age = s.time - p.time
      if (age >= lifetime) break
      if (!frame.smoke) {
        linked = hasTangent = false
        continue
      }
      if (i === last && age < 0.00001) continue
      if (
        low &&
        linked &&
        i < last &&
        Math.floor(p.time * 20) % 2 &&
        (i > 0 ? frames[i - 1] : leadIn?.[i - first - 1])?.smoke
      )
        continue
      const { position, plume, index, tangent } = (batch ??= ribbons(scene))
      q.setFromEuler(e.set(p.pitch, -p.heading, -p.roll))
      for (let side = -1; side <= 1; side += 2) {
        // Wingtip rails in model metres. A quarter of the cloud wind (E, S).
        tip.set(side * 4.95, 0, 2.85).applyQuaternion(q)
        const phase = p.time * 4 + side
        tip.x += p.x - s.x + age * (1.6 + 0.19 * Math.sin(phase))
        tip.y += p.y - s.y + age * (0.46 + 0.15 * Math.sin(phase * 1.6))
        tip.z += p.z - s.z + age * 0.275
        const base = points * 4 + side + 1
        for (let j = 0; j < 2; j++) {
          position.setXYZ(base + j, tip.x, tip.y, tip.z)
          plume.setXYZW(base + j, j * 2 - 1, side, age, p.time)
        }
        if (linked) {
          // Follow the wake itself. At high angles of attack the jet axis
          // can point at the eye even though the wake is moving sideways.
          axis
            .fromBufferAttribute(position, base - 4)
            .sub(tip)
            .normalize()
          for (let j = 0; j < 2; j++) {
            tangent.setXYZ(base + j, axis.x, axis.y, axis.z)
            if (!hasTangent) tangent.setXYZ(base - 4 + j, axis.x, axis.y, axis.z)
          }
          index.setXYZ(indices, base - 4, base - 3, base)
          index.setXYZ(indices + 3, base, base - 3, base + 1)
          indices += 6
        }
      }
      points++
      hasTangent = linked
      linked = true
    }
    if (!batch || !indices) return hide()
    batch.position.needsUpdate = true
    batch.tangent.needsUpdate = true
    batch.plume.needsUpdate = true
    batch.index.needsUpdate = true
    batch.mesh.geometry.setDrawRange(0, indices)
    batch.mesh.material.uniforms.illumination.value = night ? 0.14 : 1
    batch.mesh.visible = true
    return true
  }
  return { update, hide }
}

// Bind the flight-local switch here so only the recorder and display clocks
// need to be wired into the main loop.
export function smokeControl(scene: T.Scene, canvas: HTMLCanvasElement, button: HTMLElement) {
  const trail = createDisplaySmoke(scene)
  let enabled = false,
    lastEmission = -Infinity,
    visible = false
  function set(on: boolean) {
    enabled = on
    button.setAttribute('aria-pressed', String(on))
  }
  function show(value: boolean) {
    if (visible !== value) canvas.dataset.smoke = String(value)
    visible = value
  }
  return {
    reset(allowed: boolean, auto: boolean) {
      button.hidden = !allowed
      set(auto)
      lastEmission = -Infinity
      show(trail.hide())
      canvas.dataset.smoke = 'false'
    },
    toggle() {
      if (!button.hidden) set(!enabled)
    },
    endFrame() {
      trail.hide()
    },
    emitting(s: FlightState) {
      if (!enabled || s.grounded || s.crashed) return false
      lastEmission = s.time
      return true
    },
    draw(s: FlightState, recorder: Recorder, low: boolean, night: boolean) {
      if (s.time - lastEmission < lifetime)
        show(trail.update(s, recorder.frames, low, night, recorder.smokeLeadIn))
      else if (visible) show(trail.hide())
    },
  }
}
