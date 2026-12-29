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
// A 76 x 52 m warehouse, origin at grade. Two rows of skylights, loading
// doors on the south facade and a deep foundation for shallow slopes.
export function warehouse() {
  const { box, finish } = model()
  box(0, 4, 0, 76, 20, 52, 0xcac9bd)
  box(0, 14, 0, 78, 1.3, 54, 0x89949e)
  for (const z of [-11, 11]) box(0, 15, z, 68, 1.5, 4, 0xd4e1e4)
  for (let x = -28; x <= 28; x += 14) box(x, 3.8, 26, 8, 7.6, 1, 0x455b67)
  box(0, 9, 28, 69, 1, 6, 0x586776)
  return finish()
}
// A pair of storage tanks on the same industrial plot.
export function storage() {
  const { part, box, finish } = model()
  for (const x of [-21, 21]) {
    part(new T.CylinderGeometry(17, 17, 28, 12).translate(x, 8, 0), 0xe0e0d9)
    part(new T.CylinderGeometry(5, 17.4, 4, 12).translate(x, 24, 0), 0x7d919e)
    part(new T.CylinderGeometry(17.2, 17.2, 1.7, 12).translate(x, 17, 0), 0xb95c42)
    box(x, 10, 17, 1.2, 23, 1, 0x434a4f)
  }
  return finish()
}
export function villageMaterial(level: NightLevel, centre: T.Vector2, time = { value: 0 }) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.nightLevel = level
    shader.uniforms.cityTime = time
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
        float trim=1.-smoothstep(.27,.31,max(cell.x,cell.y));
        float bar=1.-smoothstep(.01,.033,min(cell.x,cell.y));
        vec3 plaster=mix(vec3(.53,.241,.124),vec3(.92,.836,.68),smoothstep(.0,.68,fract(seed*.723)));
        vec3 frame=mix(plaster,vec3(.83,.78,.62),trim*detail);
        vec3 glass=mix(vec3(.032,.068,.096),vec3(.2,.2,.17),bar*detail);
        diffuseColor.rgb=mix(frame,glass,mix(.17,pane,detail));
        diffuseColor.rgb*=.73+.27*smoothstep(.6,3.,facade.y);
        totalEmissiveRadiance+=litWindows(grid,pane,detail,seed);
      }
    `,
      )
  }
  return mat
}
