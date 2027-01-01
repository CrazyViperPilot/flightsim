import * as T from 'three'
import { hash } from './height'
import type { FlightState } from '../contracts'

// A periodic 48 m volume in world space. Offset on the CPU before converting
// to GPU floats so the drops stay stable even at the edge of the country.
export const rainPeriod = 48
export function rainIntensity(altitude: number) {
  return 1 - T.MathUtils.smoothstep(altitude, 1800, 2750)
}
export function rainfall(scene: T.Scene) {
  const max = 4600
  const drops = new Float32Array(max * 6)
  for (let i = 0; i < max; i++) {
    for (let j = 0; j < 3; j++)
      drops[i * 6 + j] = drops[i * 6 + j + 3] = rainPeriod * hash(i + 37, j + 31)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(drops, 3))
  const mat = new T.LineBasicMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    color: 0xd9eaff,
  })
  const phase = new T.Vector3(),
    trail = new T.Vector3()
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rainPhase = { value: phase }
    shader.uniforms.rainTrail = { value: trail }
    shader.vertexShader =
      'uniform vec3 rainPhase,rainTrail; varying float strength;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=mod(position+rainPhase,vec3(48.))-24.;
      float r=length(transformed);
      strength=smoothstep(3.,7.,r)*(1.-smoothstep(15.,24.,r));
      float endPoint=float(gl_VertexID%2);
      transformed += rainTrail*endPoint;
      strength*=1.-endPoint*.85;
    `,
      )
    shader.fragmentShader =
      'varying float strength;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      diffuseColor.a*=strength;
    `,
      )
  }
  const rain = new T.LineSegments(geo, mat)
  rain.visible = false
  rain.frustumCulled = false
  rain.renderOrder = 1
  scene.add(rain)
  let strength = 0,
    density = 0
  const fog = scene.fog as T.FogExp2
  return {
    /** Rain on the ground, 0 to 1. Call after the fog has its dry density. */
    configure(amount: number) {
      strength = amount
      rain.visible = false
      density = fog.density
    },
    update(s: FlightState, camera: T.Camera, simple: boolean, night: boolean) {
      if (!strength) return
      camera.getWorldPosition(rain.position)
      const altitude = s.y + rain.position.y
      const amount = strength * rainIntensity(altitude)
      fog.density = T.MathUtils.lerp(density, 0.00031, amount)
      rain.visible = amount > 0
      if (!rain.visible) return
      geo.setDrawRange(0, simple ? 3600 : max * 2)
      mat.opacity = amount * (night ? 0.15 : 0.34)
      // Match the horizontal drift of the cloud layer, with 14 m/s fall speed.
      phase.set(
        (6.4 * s.time - s.x - rain.position.x) % rainPeriod,
        (-14 * s.time - altitude) % rainPeriod,
        (1.1 * s.time - s.z - rain.position.z) % rainPeriod,
      )
      const horizontal = Math.sqrt(Math.max(0, s.speed * s.speed - s.verticalSpeed * s.verticalSpeed))
      trail
        .set(
          horizontal * Math.sin(s.heading) - 6.4,
          s.verticalSpeed + 14,
          -horizontal * Math.cos(s.heading) - 1.1,
        )
        .multiplyScalar(0.021)
        .clampLength(0, 2.4)
    },
  }
}

// Amount, airflow and phase for the inner glass. Avoid integrating distance
// over frames so seeking backwards in a recording reproduces the same beads.
export function canopyWeather(
  out: T.Vector3,
  rain: number,
  s: Pick<FlightState, 'y' | 'speed' | 'time'>,
) {
  if (!rain) return out.set(0, 0, 0)
  const wind = T.MathUtils.smoothstep(s.speed, 4, 125)
  return out.set(rain * rainIntensity(s.y), wind, s.time * 0.95)
}
