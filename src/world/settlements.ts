import * as T from 'three'
import { model } from './model'
import { windowShader, type NightLevel } from './cityLighting'

// In metres. Foundations extend 3 m into slopes, ridge along local +X.
// Roof colours vary by instance. Wall and trim colours use vertex data.
export function house(church = false) {
  const { box, part, finish } = model()
  const plaster = 0xe6d7bd,
    stone = 0xc9bdac
  const w = church ? 27 : 18,
    h = church ? 12 : 7,
    d = church ? 14 : 12
  box(0, (h - 3) / 2, 0, w, h + 3, d, church ? stone : plaster)
  const roof = new T.CylinderGeometry(1, 1, w + 1.2, 3).rotateY(-Math.PI / 2).rotateZ(-Math.PI / 2)
  // Rotate the triangular section so its highest point is above the ridge.
  roof.scale(1, 3.8, (d + 1.6) / Math.sqrt(3)).translate(0, h + 1.9, 0)
  part(roof, church ? 0x494e54 : 0xa04732)
  if (church) {
    box(-11, 12, 0, 9, 30, 9, plaster)
    box(-11, 24, 0, 9.3, 2, 9.3, 0x443832)
    part(new T.ConeGeometry(7.7, 19, 4).rotateY(Math.PI / 4).translate(-11, 36, 0), 0x445557)
    box(-11, 46, 0, 0.4, 4, 0.4, 0xb69142)
    box(-11, 47, 0, 0.4, 0.4, 2.4, 0xb69142)
  } else {
    box(-5, 10, 1.8, 1.45, 6.6, 1.4, 0x904933)
    box(1, 1.35, 6.05, 1.65, 2.7, 0.12, 0x564633)
  }
  return finish()
}
export function villageMaterial(level: NightLevel, centre: T.Vector2) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.nightLevel = level
    shader.uniforms.villageCentre = { value: centre }
    const varying = 'varying vec3 facade; varying float wall; varying float seed;\n'
    shader.vertexShader =
      'uniform vec2 villageCentre;\n' +
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      facade=position;
      wall=abs(normal.y)<.05 && color.g>.4 ? 1. : 0.;
      seed=dot(mod(floor(instanceMatrix[3].xz+villageCentre),vec2(2179.,1871.)),vec2(1.,2.));
      // Preserve light plaster while varying the tiles with the house tint.
      vColor.rgb=color.r>.3 && color.g<.08 ? instanceColor.rgb : color;
    `,
      )
    shader.fragmentShader =
      varying +
      windowShader +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 grid=vec2((facade.x+facade.z)/3.8,facade.y/3.5);
      float detail=1.-smoothstep(.32,1.,length(fwidth(grid)));
      if(wall>.5 && facade.y>.6){
        vec2 cell=abs(fract(grid)-.5);
        float pane=1.-smoothstep(.18,.26,max(cell.x,cell.y));
        vec3 plaster=mix(vec3(.53,.241,.124),vec3(.92,.836,.68),smoothstep(.0,.68,fract(seed*.723)));
        diffuseColor.rgb=mix(plaster,vec3(.07,.1,.13),mix(.17,pane,detail));
        totalEmissiveRadiance+=litWindows(grid,pane,detail,seed);
      }
    `,
      )
  }
  return mat
}
