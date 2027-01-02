import { aerial, type Air } from './aerial'
import localHaze from './localHaze.glsl?raw'
import houseShader from './houses.glsl?raw'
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
  // Omit the buried foundation and the faces under the roof.
  const shell = new T.BoxGeometry(w, h + 3, d).translate(0, (h - 3) / 2, 0)
  const indices = Array.from(shell.index!.array)
  indices.splice(12, 12)
  shell.setIndex(indices)
  part(shell, church ? stone : plaster)
  // Hard roof normals keep both slopes distinct, unlike a smooth cylinder.
  // The gable is plaster, with the slates projecting over it on both ends.
  const eave = d / 2 + 0.68,
    ridge = h + 4.9
  for (const sign of [-1, 1]) {
    const pitch = Math.atan2(ridge - h, eave)
    const plane = new T.PlaneGeometry(w + 1.3, Math.hypot(eave, ridge - h))
    plane.rotateX(sign * pitch - Math.PI / 2).translate(0, (h + ridge) / 2, (sign * eave) / 2)
    part(plane, church ? 0x494e54 : 0xa04732)
    const end = new T.BufferGeometry()
    end.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [(sign * w) / 2, h, sign * eave, (sign * w) / 2, h, -sign * eave, (sign * w) / 2, ridge, 0],
        3,
      ),
    )
    end.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
    end.setIndex([0, 1, 2])
    end.computeVertexNormals()
    part(end, church ? stone : plaster)
  }
  if (church) {
    box(-11, 12, 0, 9, 30, 9, plaster)
    box(-11, 24, 0, 9.3, 2, 9.3, 0x443832)
    part(new T.ConeGeometry(7.7, 19, 4).rotateY(Math.PI / 4).translate(-11, 36, 0), 0x445557)
    box(-11, 46, 0, 0.4, 4, 0.4, 0xb69142)
    box(-11, 47, 0, 0.4, 0.4, 2.4, 0xb69142)
  } else {
    const chimney = new T.BoxGeometry(1.45, 6.6, 1.4).translate(-5, 10, 1.8)
    const faces = Array.from(chimney.index!.array)
    faces.splice(18, 6)
    chimney.setIndex(faces)
    part(chimney, 0x904933)
    part(new T.PlaneGeometry(1.65, 2.7).translate(1, 1.35, 6.11), 0x564633)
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
export function villageMaterial(level: NightLevel, centre: T.Vector2, time = { value: 0 }, air?: Air) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.nightLevel = level
    shader.uniforms.cityTime = time
    shader.uniforms.villageCentre = { value: centre }
    if (air) aerial(shader, air)
    else shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', localHaze)
    const varying =
      'varying vec3 facade,localFace; flat varying vec3 urban; flat varying float wall,roof,seed,southFacing;\n'
    shader.vertexShader =
      'uniform vec2 villageCentre;\n' +
      varying +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        #include <beginnormal_vertex>
        if(instanceColor.r<0. && instanceColor.b>abs(instanceColor.r)*.95 && normal.y>.5)
          objectNormal=vec3(0.,1.,0.);`,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      facade=position;
      localFace=normal;
      roof=normal.y>.6 && normal.y<.96 && color.g<.09 && color.r>.3 ? 1.:0.;
      southFacing=(mat3(instanceMatrix)*normal).z;
      wall=abs(normal.y)<.05 && color.g>.4 ? 1. : 0.;
      seed=dot(mod(floor(instanceMatrix[3].xz+villageCentre),vec2(2179.,1871.)),vec2(1.,2.));
      // Preserve light plaster while varying the tiles with the house tint.
      vColor.rgb=roof>.5 ? instanceColor.rgb : color;
      // Negative red marks a long frontage in this same batch. The green
      // sign selects brick. Heights above the eave stay in metres.
      urban=vec3(0.);
      if(instanceColor.r<0.){
        vec3 scale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        bool terrace=instanceColor.b>abs(instanceColor.r)*.95;
        urban=vec3(scale.y*7.,float(terrace),float(instanceColor.g<0.));
        if(color.g<.13 && roof<.5)transformed=vec3(0.);
        else {
          transformed.y=min(position.y,7.)+max(0.,position.y-7.)*(terrace?0.:.85/scale.y);
          facade=transformed*scale;
          vColor.rgb=abs(instanceColor);
        }
        // Ground takes over before a new 1 km placement tile is committed.
        float distanceM=length((modelViewMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz);
        float fade=urban.x>37.?smoothstep(9450.,10350.,distanceM):smoothstep(2300.,3470.,distanceM);
        transformed.y=mix(transformed.y,-3.,fade);
      }
    `,
        )
    shader.fragmentShader =
      varying + windowShader + shader.fragmentShader.replace('#include <color_fragment>', houseShader)
  }
  return mat
}

// A galvanized pole, short boom and diffuser in local metres. The warm
// underside shares the lamp mesh with the unlit post, using vertex colour.
export function streetLights(level: NightLevel) {
  const { box, finish } = model()
  box(0, 3.35, 0, 0.146, 7.1, 0.146, 0x495157)
  box(0, 6.82, -0.66, 0.14, 0.136, 1.42, 0x59636a)
  box(0, 6.77, -1.48, 0.5, 0.28, 0.84, 0xffddb5)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.streetLevel = level
    shader.fragmentShader =
      'uniform float streetLevel;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      totalEmissiveRadiance+=vec3(3.1,1.68,.56)*step(.75,vColor.r)*streetLevel*streetLevel;`,
      )
  }
  const lights = new T.InstancedMesh(finish(), material, 2048)
  lights.name = 'Village street lights'
  return lights
}
