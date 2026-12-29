import * as T from 'three'
import { coolingTowers } from './scenicModels'
import type { NightLevel } from './cityLighting'

// Each instanced quad follows a rising parcel above its own cooling tower.
// Billboard in view space, so both WebXR eyes see the same volume in metres.
export function coolingSteam(time: { value: number }, level: NightLevel) {
  const material = new T.MeshBasicMaterial({ transparent: true, opacity: 0.29, depthWrite: false })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = time
    shader.uniforms.nightLevel = level
    shader.vertexShader =
      'uniform float seconds; varying vec2 plumeUV; varying float opacityScale;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
     float id=float(gl_InstanceID);
     float phase=fract(seconds/18.+id*.618034);
     vec3 centre=instanceMatrix[3].xyz;
     centre+=vec3(phase*phase*118.,phase*137.,phase*28.);
     centre.xz+=vec2(cos(id*4.8+phase*3.),sin(id*2.7+phase*4.))*(12.+14.*phase);
     vec4 mvPosition=modelViewMatrix*vec4(centre,1.);
     mvPosition.xy+=position.xy*(59.+phase*109.);
     gl_Position=projectionMatrix*mvPosition;
     plumeUV=position.xy*2.;
     opacityScale=(1.-smoothstep(.2,1.,phase))*smoothstep(0.,.11,phase);
   `,
      )
    shader.fragmentShader =
      'uniform float nightLevel; varying vec2 plumeUV; varying float opacityScale;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     diffuseColor.a*=opacityScale*(1.-smoothstep(.07,1.,dot(plumeUV,plumeUV)));
     diffuseColor.rgb*=mix(vec3(.82,.84,.83),vec3(.09,.117,.15),nightLevel);
   `,
      )
  }
  const count = 26
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, coolingTowers.length * count)
  coolingTowers.forEach(([x, z, h], i) => {
    const origin = new T.Matrix4().makeTranslation(x, h, z)
    for (let k = 0; k < count; k++) mesh.setMatrixAt(i * count + k, origin)
  })
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 224, 0), 510)
  return mesh
}
