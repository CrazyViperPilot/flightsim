import { aerial, type Air } from './aerial'
import * as T from 'three'
import { strata } from './strata'

// 'uv' is cross-stream position and accumulated travel time on the falls,
// normalised horizontal position about the impact point on the pool.
export function fallingWater(time: { value: number }, pool = false, air?: Air) {
  const material = new T.MeshLambertMaterial({
    transparent: !pool,
    depthWrite: pool,
    side: T.DoubleSide,
  })
  material.forceSinglePass = true
  material.onBeforeCompile = (shader) => {
    if (air) aerial(shader, air)
    shader.uniforms.seconds = time
    shader.uniforms.sprayMap = { value: strata() }
    shader.uniforms.pool = { value: pool }
    shader.vertexShader =
      'varying vec2 streamUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstreamUV=uv;')
    shader.fragmentShader =
      'varying vec2 streamUV;uniform float seconds;uniform bool pool;uniform sampler2D sprayMap;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      if(pool){
        vec2 uv=streamUV;
        vec3 chop=texture2D(sprayMap,uv*.5-vec2(.01,.08)*seconds).rgb-.5;
        float dist=length(uv)+chop.r*.23;
        float wave=texture2D(sprayMap,vec2(dist*.37-seconds*.21,uv.x*.31)).r;
        vec3 depths=mix(vec3(.012,.103,.119),vec3(.09,.32,.294),smoothstep(.42,.95,dist));
        float foam=1.-smoothstep(.13,.62,dist-wave*.24+chop.r*.28);
        diffuseColor.rgb=mix(depths,vec3(.81,.94,.98),foam)+.15*chop.b+.085*wave;
      }else{
        // Advect both scales in seconds so the foam stretches as it accelerates.
        float x=streamUV.x;
        float age=streamUV.y-seconds;
        float eddy=texture2D(sprayMap,vec2(x*.31,age*.43)).r-.5;
        vec3 threads=texture2D(sprayMap,vec2(x*.58+eddy*.117,age*.16)).rgb-.5;
        float flecks=texture2D(sprayMap,vec2(x*1.52,age*.78)).r-.5;
        float froth=clamp(.58+threads.r*.73+eddy*1.1+flecks*.88,0.,1.);
        diffuseColor.rgb=mix(vec3(.26,.46,.54),vec3(1.,1.,1.),froth);
        diffuseColor.a=(1.-smoothstep(.02,.5,abs(x-.5)+eddy*.38))*
          smoothstep(.12,.79,froth+.36*threads.g);
      }
    `,
      )
  }
  return material
}

// One batch for all impacts. Project expanding quads in view space, preserving
// size in metres for both eyes. Each particle fades before the phase wraps.
export function impactSpray(impacts: T.Vector3[], size: number, time: { value: number }, air?: Air) {
  const material = new T.MeshLambertMaterial({ transparent: true, depthWrite: false })
  material.onBeforeCompile = (shader) => {
    if (air) aerial(shader, air)
    shader.uniforms.seconds = time
    shader.uniforms.sprayMap = { value: strata() }
    const varying = 'varying vec3 puff; varying float density;\n'
    shader.vertexShader =
      varying +
      'uniform float seconds;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        float id=float(gl_InstanceID);
        float age=fract(seconds*(.47+.13*sin(id))+id*.618034);
        float radius=instanceMatrix[0].x;
        vec3 origin=instanceMatrix[3].xyz;
        origin+=radius*vec3(sin(id*7.7)*(.55+age),age*(1.4-age),.12+age*(.5+.43*cos(id*2.7)));
        vec4 mvPosition=modelViewMatrix*vec4(origin,1.);
        mvPosition.xy+=position.xy*radius*(.54+age*1.7);
        gl_Position=projectionMatrix*mvPosition;
        puff=vec3(position.xy*2.,id*.167-age*.2);
        density=smoothstep(0.,.15,age)*(1.-smoothstep(.14,1.,age));
      `,
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D sprayMap;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        float foglet=texture2D(sprayMap,puff.xy*.27+puff.z).r;
        diffuseColor.a=density*(1.-smoothstep(.0,1.,dot(puff.xy,puff.xy)))*(.072+foglet*.47);
        diffuseColor.rgb=vec3(.81,.9,1.);
      `,
      )
  }
  const count = 38
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, count * impacts.length)
  mesh.name = 'Impact spray'
  const matrix = new T.Matrix4()
  impacts.forEach((point, i) => {
    const r = i === impacts.length - 1 ? size * 1.8 : size
    matrix.makeScale(r, r, r).setPosition(point)
    for (let j = 0; j < count; j++) mesh.setMatrixAt(i * count + j, matrix)
  })
  mesh.computeBoundingSphere()
  mesh.boundingSphere!.radius += size * 5
  mesh.renderOrder = 1
  return mesh
}
