import { aerial, type Air } from './aerial'
import * as T from 'three'
import { strata } from './strata'
import surface from './alpineRock.glsl?raw'

// Site coordinates in metres, Y up. Waterfalls store the wet channel in UV.x.
// Use the terrain's filtered relief texture for both limestone and granite.
export function alpineRock(summit: boolean, air?: Air) {
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: !summit,
    color: summit ? 0x958f87 : 0xffffff,
  })
  material.onBeforeCompile = (shader) => {
    if (air) aerial(shader, air)
    shader.uniforms.strataMap = { value: strata() }
    shader.uniforms.summit = { value: summit }
    const varying = 'varying vec3 cliffPoint,cliffNormal; varying float channel;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncliffPoint=position; cliffNormal=normal; channel=uv.x;',
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D strataMap; uniform bool summit;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', surface)
  }
  return material
}
