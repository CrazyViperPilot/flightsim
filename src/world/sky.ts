import * as T from 'three'
import type { Day } from '../missions'
import { lightDirection, skyColors } from './lighting'
import cirrus from './cirrus.webp'
import sky from './sky.glsl?raw'
import { frontShader } from './weatherFront'

// World metres relative to the shifted origin. The ice layer moves faster
// than the lower cumulus. Use absolute replay time, including in the hangar.
// `flash` is the current strike relative to the aircraft, with its brightness.
export function skyDome(invalidate?: () => void, flash = new T.Vector4(0, 0, 0, 0)) {
  const ice = new T.TextureLoader().load(cirrus, () => invalidate?.())
  ice.wrapS = ice.wrapT = T.RepeatWrapping
  const uniforms = {
    ice: { value: ice },
    origin: { value: new T.Vector3() },
    horizon: { value: new T.Color() },
    zenith: { value: new T.Color() },
    sun: { value: lightDirection('day') },
    weather: { value: new T.Vector3() },
    // East and south in metres, seconds, and 1 while fronts pass.
    front: { value: new T.Vector4() },
    // 1 above the map of Germany, whose ground fades into distant land.
    country: { value: 0 },
    // Gloom at the viewer below a front.
    sombre: { value: 0 },
    flash: { value: flash },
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
    fragmentShader: frontShader + sky,
  })
  const mesh = new T.Mesh(new T.SphereGeometry(44000, 48, 32), material)
  mesh.renderOrder = 10
  // Only the ground of the country carries the baked `terrainLight`. The sea
  // of the training area fades into plain haze instead.
  let ground: T.Object3D | undefined
  const countryGround = () =>
    (ground ??= mesh.parent?.children.find(
      (o) => o instanceof T.Mesh && !!o.geometry.getAttribute('terrainLight'),
    ))
  return {
    mesh,
    setFront(enabled: boolean) {
      uniforms.front.value.w = Number(enabled)
    },
    setDay(mode: Day, wet: boolean, gloom = 0) {
      const { upper, lower } = skyColors(mode, gloom)
      uniforms.zenith.value.copy(upper)
      uniforms.horizon.value.copy(lower)
      uniforms.sun.value.copy(lightDirection(mode))
      uniforms.sombre.value = gloom
      uniforms.weather.value.set(
        Number(mode === 'sunset'),
        Number(mode === 'night'),
        wet || mode === 'overcast' ? 1 : gloom,
      )
      return lower
    },
    setHaze(color: T.Color) {
      uniforms.horizon.value.copy(color)
    },
    update(x: number, y: number, z: number, time: number, camera?: T.Vector3) {
      uniforms.origin.value.set(x - 23 * time, y, z - 4 * time)
      uniforms.country.value = Number(!!countryGround()?.visible)
      const { value } = uniforms.front
      value.set(x + (camera?.x ?? 0), z + (camera?.z ?? 0), time, value.w)
      if (camera) uniforms.origin.value.add(camera)
    },
  }
}
