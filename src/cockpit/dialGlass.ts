import * as T from 'three'
import type { PanelLighting } from './lighting'

// Shallow spherical cap over each instrument. The flat mounting plane is
// 44 mm from the centre at the rim, with a 4 mm sag above the needle pivot.
export const dialRadius = 0.044
const sag = 0.004
const curvature = (dialRadius ** 2 + sag ** 2) / (2 * sag)

export function dialCover() {
  const geo = new T.RingGeometry(0, dialRadius, 56, 6)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const r2 = p.getX(i) ** 2 + p.getY(i) ** 2
    p.setZ(i, Math.sqrt(curvature ** 2 - r2) - curvature + sag)
  }
  geo.computeVertexNormals()
  return geo
}

// Three covers share one draw. Compute the reflection per eye, using the
// cockpit sill in local space and the sky gradient in world space.
export function dialGlass(day: { value: number }, lights: PanelLighting) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      day,
      gauges: lights.gauges,
      sources: lights.sources,
      slope: { value: dialRadius / curvature },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 disc;
      varying vec3 ray, up;
      void main(){
        disc=uv*2.-1.;
        ray=position-(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        up=vec3(0.,1.,0.)*mat3(modelMatrix);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 disc;
      varying vec3 ray, up;
      uniform float day, gauges, slope;
      uniform vec4 sources;
      void main(){
        #include <logdepthbuf_fragment>
        float r=length(disc);
        vec2 xy=disc*slope;
        vec3 n=vec3(xy,sqrt(1.-dot(xy,xy)));
        vec3 bounce=reflect(normalize(ray),n);
        float sky=smoothstep(.15,.43,bounce.y);
        float horizon=dot(up,bounce);
        float line=exp(-55.*abs(bounce.y-.26+.135*bounce.x));
        float glare=sky*(.46+.54*smoothstep(-.05,.75,horizon));
        float rim=smoothstep(.87,.99,r);
        float seal=exp(-110.*abs(r-.962));
        float amber=(gauges+.36*sources.w)*(.11*rim+.25*seal+.04*exp(-14.*abs(bounce.y+.1)));
        float cool=day*(.079*glare+.095*line+.19*seal+.06*rim);
        vec3 color=vec3(.5,.71,.94)*cool+vec3(1.,.37,.084)*amber;
        float a=cool+amber+.18*rim;
        gl_FragColor=vec4(color/max(a,.001),min(.45,a));
        #include <colorspace_fragment>
      }`,
  })
}

// Project the moving hand onto the dial, retaining the static scale atlas.
export function dialFace(map: T.Texture, hands: T.Vector4) {
  const face = new T.MeshBasicMaterial({ map })
  face.onBeforeCompile = (shader) => {
    shader.uniforms.hands = { value: hands }
    shader.fragmentShader =
      'uniform vec4 hands;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        vec2 point=vec2(fract(vMapUv.x*2.),vMapUv.y)*2.-1.+vec2(-.024,.045);
        vec2 axis=vMapUv.x<.5?hands.xy:hands.zw;
        float along=clamp(dot(axis,point),-.16,.8);
        float shade=1.-smoothstep(.012,.097,length(point-axis*along));
        diffuseColor.rgb*=1.-.75*shade;
      `,
      )
  }
  return face
}
