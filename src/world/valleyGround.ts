import * as T from 'three'
import { bridge } from './bridgeLayout'
import { cloudFootprints, shadeGround } from './clouds'
import { airfieldMap, streetMap } from './landscape'
import localHaze from './localHaze.glsl?raw'
import ground from './valleyGround.glsl?raw'
import { valleyPlan } from './valleyPlan'
import { reliefArea, rockSlope, valleyTextures, type Relief } from './valleyRelief'

/** Terrain material of the training valley. UV are world metres divided by 860. */
export function valleyGround(relief: Relief) {
  const { nature, rock } = valleyTextures()
  const material = new T.MeshLambertMaterial({ map: nature })
  const flow = { value: 0 },
    /** 1 adds the finest rock structure, off for the headset and Performance. */
    rich = { value: 1 }
  const uniforms = {
    natureMap: { value: nature },
    rockMap: { value: rock },
    reliefMap: { value: relief.texture() },
    reliefArea: {
      value: new T.Vector4(reliefArea.west, reliefArea.north, reliefArea.width, reliefArea.depth),
    },
    airfieldMap: { value: airfieldMap() },
    streets: { value: streetMap() },
    cloudShadow: { value: cloudFootprints() },
    bridgeX: { value: bridge.x },
    flowTime: flow,
    rich,
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'varying float groundHeight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngroundHeight=position.y;',
      )
    shader.fragmentShader =
      `varying float groundHeight;
      uniform sampler2D natureMap, rockMap, reliefMap, airfieldMap, streets, cloudShadow;
      uniform vec4 reliefArea; uniform float flowTime, rich, bridgeX;
      // Broken rock on two upright planes, which avoids the smear of a map laid
      // over a cliff. xyz the slope in world axes times the tile, w the height.
      vec4 rockAt(vec2 eastern,vec2 northern,float share){
        vec3 e=texture2D(rockMap,eastern).xyz, n=texture2D(rockMap,northern).xyz;
        vec3 a=mix(e,n,share);
        vec2 s=vec2(e.x,n.x)*255.-128.;
        return vec4(s.x*(1.-share),a.y*255.-128.,s.y*share,(a.z-.5)*127./${rockSlope}.)*${rockSlope}./127.;
      }
      ${valleyPlan}\n` +
      shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace('#include <color_fragment>', ground + shadeGround)
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal=normalize(mat3(viewMatrix)*ground);',
        )
        .replace(
          '#include <fog_fragment>',
          `
          // Mirrored sky, in display colours like the haze. Flat views see
          // more of it. The sun adds a soft glitter along the ripples.
          if(wet>0.){
            vec3 toEye=normalize(vViewPosition*mat3(viewMatrix));
            float grazing=pow(1.-max(0.,dot(toEye,ground)),4.);
            #ifdef USE_FOG
              vec3 sky=fogColor*mix(vec3(.5,.68,.86),vec3(1.),grazing);
              gl_FragColor.rgb=mix(gl_FragColor.rgb,sky,wet*(.16+.62*grazing));
            #endif
            #if NUM_DIR_LIGHTS > 0
              vec3 sunDir=directionalLights[0].direction*mat3(viewMatrix);
              float glint=pow(max(0.,dot(reflect(-toEye,ground),sunDir)),90.);
              gl_FragColor.rgb+=wet*glint*.3*min(vec3(1.),directionalLights[0].color*.4);
            #endif
          }
          ${localHaze}`,
        )
  }
  return { material, flow, rich }
}
