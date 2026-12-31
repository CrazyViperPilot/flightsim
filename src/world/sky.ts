import * as T from 'three'
import type { Day } from '../missions'
import { lightDirection, skyColors } from './lighting'
import cirrus from './cirrus.webp'
import fragmentShader from './sky.glsl?raw'

// World metres relative to the shifted origin. The ice layer moves faster
// than the lower cumulus. Use absolute replay time, including in the hangar.
export function skyDome(invalidate?: () => void) {
  const ice = new T.TextureLoader().load(cirrus, () => invalidate?.())
  ice.wrapS = ice.wrapT = T.RepeatWrapping
  const uniforms = {
    ice: { value: ice },
    origin: { value: new T.Vector3() },
    horizon: { value: new T.Color() },
    zenith: { value: new T.Color() },
    sun: { value: lightDirection('day') },
    weather: { value: new T.Vector3() },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
        // The far limit itself. Drawn after the ground, it only fills the gaps.
        #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
          vFragDepth=1e9;
        #endif
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z=0.;
        #else
          gl_Position.z=gl_Position.w;
        #endif
      }`,
    fragmentShader,
  })
  const mesh = new T.Mesh(new T.SphereGeometry(44000, 48, 32), material)
  mesh.renderOrder = 10
  return {
    mesh,
    setDay(mode: Day, wet: boolean) {
      const { upper, lower } = skyColors(mode)
      uniforms.zenith.value.copy(upper)
      uniforms.horizon.value.copy(lower)
      uniforms.sun.value.copy(lightDirection(mode))
      uniforms.weather.value.set(
        Number(mode === 'sunset'),
        Number(mode === 'night'),
        Number(wet || mode === 'overcast'),
      )
      return lower
    },
    update(x: number, y: number, z: number, time: number, camera?: T.Vector3) {
      uniforms.origin.value.set(x - 23 * time, y, z - 4 * time)
      if (camera) uniforms.origin.value.add(camera)
    },
  }
}
