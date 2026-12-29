import * as T from 'three'
import { windowShader, type NightLevel } from './cityLighting'

// Unit footprint, centred on the foundation. The walls reach y=.5 and
// the hip roof rises another 13% of instance height. Ridge along local X.
export function blockGeometry() {
  const p: number[] = []
  const a = [-0.5, 0.5, 0.5],
    b = [0.5, 0.5, 0.5],
    c = [0.5, 0.5, -0.5],
    d = [-0.5, 0.5, -0.5]
  const l = [-0.38, 0.63, 0],
    r = [0.38, 0.63, 0]
  const corners = [a, b, c, d]
  for (let i = 0; i < 4; i++) {
    const u = corners[i],
      v = corners[(i + 1) % 4]
    const bottomU = [u[0], -0.5, u[2]],
      bottomV = [v[0], -0.5, v[2]]
    p.push(...bottomU, ...bottomV, ...v, ...bottomU, ...v, ...u)
  }
  p.push(
    ...a,
    ...b,
    ...r,
    ...a,
    ...r,
    ...l,
    ...b,
    ...c,
    ...r,
    ...c,
    ...d,
    ...l,
    ...c,
    ...l,
    ...r,
    ...d,
    ...a,
    ...l,
  )
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.computeVertexNormals()
  return geo
}

// Split long perimeter buildings into addresses with individual finishes.
// Coordinates in metres keep floors and roof tiles at a consistent scale.
export function blockMaterial(level: NightLevel, time: { value: number }) {
  const mat = new T.MeshLambertMaterial()
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.nightLevel = level
    shader.uniforms.cityTime = time
    const varying = 'varying vec3 block,face,span; varying float blockSeed;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      // Slate-grey commercial blocks share the mesh but have flat roofs.
      bool flatRoof=instanceColor.b>instanceColor.r*.95;
      if(flatRoof && normal.y>.01) objectNormal=vec3(0.,1.,0.);
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      if(flatRoof) transformed.y=min(transformed.y,.5);
      block=(transformed+.5)*span;
      face=normal;
      blockSeed=floor(instanceMatrix[3].x*2.+instanceMatrix[3].z);
    `,
        )
    shader.fragmentShader =
      varying +
      windowShader +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float lengthM=abs(face.x)>.5?span.z:span.x;
      float u=abs(face.x)>.5?block.z:block.x;
      float parts=max(1.,floor(lengthM/19.+.5));
      float address=u/lengthM*parts;
      float top=span.y-block.y;
      float height=span.y-10.;
      float floors=max(2.,floor(height/3.55+.5));
      vec2 grid=vec2(address*5.,(block.y-10.)*floors/height);
      float footprint=max(fwidth(grid.x),fwidth(grid.y));
      float detail=1.-smoothstep(.17,.95,footprint);
      float fine=1.-smoothstep(.05,.29,footprint);
      float roofDetail=1.-smoothstep(.4,2.,length(fwidth(block.xz)));
      if(face.y<.01){
        float id=blockSeed+floor(address)*13.;
        float style=lightSeed(vec2(id,3.));
        float finish=lightSeed(vec2(id,8.));
        vec3 plaster=mix(vec3(.41,.36,.28),vec3(.86,.78,.62),finish);
        vec3 masonry=mix(vec3(.23,.081,.049),vec3(.44,.19,.12),finish);
        vec3 wall=style<.25?masonry:style>.84?vec3(.35,.404,.429):plaster;
        float corner=abs(fract(address)-.5);
        float base=1.-smoothstep(.91,1.04,grid.y);
        vec2 cell=abs(fract(grid)-.5);
        float edge=max(cell.x/(style>.84?.4:.23+.12*base),cell.y/.321);
        float glass=1.-smoothstep(.84,1.,edge);
        float frame=(1.-smoothstep(1.,1.16,edge))-glass;
        float mullion=1.-smoothstep(.009,.034,min(cell.x,abs(cell.y-.11)));
        float cornice=(1.-smoothstep(.06,.19,abs(top-.42)))+.58*(1.-smoothstep(.025,.073,abs(grid.y-1.)));
        wall*=1.-.27*base-.29*smoothstep(.454,.496,corner)*detail;
        wall+=vec3(.19,.168,.132)*(frame+cornice)*detail;
        float blind=lightSeed(floor(grid)+vec2(id,12.));
        vec3 pane=mix(vec3(.029,.044,.058),vec3(.138,.233,.296),blind);
        pane*=.52+.48*smoothstep(.0,.32,fract(grid.y));
        pane+=vec3(.21,.19,.15)*mullion*fine;
        float shop=base*step(.48,style);
        pane=mix(pane,vec3(.04,.081,.103),shop);
        float lintel=1.-smoothstep(.048,.092,abs(grid.y-.85));
        vec3 cloth=mix(vec3(.046,.16,.13),vec3(.39,.062,.032),step(.51,finish));
        vec3 facade=mix(wall,pane,mix(.32,glass,detail));
        facade=mix(facade,cloth,shop*lintel*detail);
        float shade=.56+.44*smoothstep(0.,6.,block.y-10.);
        diffuseColor.rgb=facade*shade*(.72+.28*smoothstep(.0,.8,top));
        totalEmissiveRadiance+=litWindows(grid,glass*(1.-mullion*fine),detail,id);
        totalEmissiveRadiance+=nightLevel*shop*glass*detail*vec3(.47,.27,.12);
      }else{
        vec2 uv=block.xz;
        float ridge=abs(uv.y-span.z*.5);
        float seam=abs(fract(uv.x/17.)-.5);
        float tiles=cos(uv.x*15.)*.065+cos(ridge*16.)*.084;
        vec2 skylight=abs(fract(uv/vec2(12.,9.)+.1)-.5);
        float pane=1.-smoothstep(.085,.124,max(skylight.x,skylight.y));
        vec3 roof=diffuseColor.rgb*(.93+.2*lightSeed(vec2(floor(uv.x/17.),blockSeed)));
        roof*=1.+roofDetail*(tiles-.37*step(.482,seam));
        roof=mix(roof,vec3(.064,.112,.163),pane*roofDetail);
        diffuseColor.rgb=roof*(.76+.24*smoothstep(.0,1.3,-top));
      }
    `,
      )
  }
  return mat
}
