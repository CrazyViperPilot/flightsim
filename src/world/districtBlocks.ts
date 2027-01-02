import * as T from 'three'
import facadeShader from './districtBlocks.glsl?raw'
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
export function blockMaterial(level: NightLevel, time: { value: number }, brick = 0.28) {
  const mat = new T.MeshLambertMaterial()
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.brickShare = { value: brick }
    shader.uniforms.nightLevel = level
    shader.uniforms.cityTime = time
    // Interpolating a large seed even by one ULP changes the material hash.
    const varying =
      'varying vec3 block; flat varying vec3 face,span; flat varying float blockSeed,terrace;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      // Slate-grey commercial blocks share the mesh but have flat roofs.
      bool flatRoof=instanceColor.b>instanceColor.r*.95;
      terrace=flatRoof?1.:0.;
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
      'uniform float brickShare;\n' +
      varying +
      windowShader +
      shader.fragmentShader.replace('#include <color_fragment>', facadeShader)
  }
  return mat
}
