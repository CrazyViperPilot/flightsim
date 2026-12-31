import type * as T from 'three'
import perspective from './aerial.glsl?raw'

// Shared by a single country scene, including the hangar's independent camera.
// The origin follows the aircraft. cameraPosition adds the viewer's offset.
export type Air = {
  originY: { value: number }
  nightLevel: { value: number }
  wetness: { value: number }
}

export function aerial(shader: Parameters<T.Material['onBeforeCompile']>[0], air: Air) {
  shader.uniforms.airOriginY = air.originY
  shader.uniforms.airNight = air.nightLevel
  shader.uniforms.airWet = air.wetness
  shader.fragmentShader =
    'uniform float airOriginY, airNight, airWet;\n' +
    shader.fragmentShader.replace('#include <fog_fragment>', perspective)
}
