import * as T from 'three'
import type { PanelLighting } from './lighting'

// Shallow spherical cap over each instrument. The flat mounting plane is
// 44 mm from the centre at the rim, with a 4 mm sag above the needle pivot.
export const dialRadius = 0.044
const sag = 0.004
const curvature = (dialRadius ** 2 + sag ** 2) / (2 * sag)

/** Cap with the same bulge for its size. The unit circle of its UVs is the rim. */
export function dialCover(radius = dialRadius, segments = 56, rings = 6) {
  const size = radius / dialRadius
  const geo = new T.RingGeometry(0, radius, segments, rings)
  const { position: p, normal } = geo.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / size,
      y = p.getY(i) / size
    const depth = Math.sqrt(curvature ** 2 - x * x - y * y)
    p.setZ(i, (depth - curvature + sag) * size)
    normal.setXYZ(i, x / curvature, y / curvature, depth / curvature)
  }
  return geo
}

// All covers share one draw. Compute the reflection per eye, using the
// cockpit sill in local space and the sky gradient in world space.
export function dialGlass(day: { value: number }, lights: PanelLighting) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      day,
      gauges: lights.gauges,
      sources: lights.sources,
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 disc;
      varying vec3 ray, up, bulge;
      void main(){
        disc=uv*2.-1.;
        bulge=normal;
        ray=position-(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        up=vec3(0.,1.,0.)*mat3(modelMatrix);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 disc;
      varying vec3 ray, up, bulge;
      uniform float day, gauges;
      uniform vec4 sources;
      void main(){
        #include <logdepthbuf_fragment>
        float r=length(disc);
        vec3 n=normalize(bulge);
        vec3 incident=normalize(ray);
        vec3 bounce=reflect(incident,n);
        float grazing=1.-clamp(-dot(incident,n),0.,1.);
        float fresnel=.035+.965*pow(grazing,5.);

        // A broad opening above the sill and its narrow, curved lower edge.
        // Fade the reflection over the pointer hub, retaining it at the rim.
        float sill=bounce.y+.055+.12*bounce.x-.18*bounce.x*bounce.x;
        float sky=smoothstep(-.075,.15,sill)*(.48+.52*smoothstep(-.2,.65,dot(up,bounce)));
        float glint=1.-smoothstep(.0,.042+fwidth(sill),abs(sill));
        float rim=smoothstep(.78,.995,r);
        float seal=1.-smoothstep(.0,.026+fwidth(r),abs(r-.962));
        float clearZone=mix(.28,1.,smoothstep(.22,.88,r));
        float cool=day*(min(.24,fresnel*(2.45*sky+3.1*glint))*clearZone+.21*seal+.04*rim);

        // Keep the scale lighting independent of the display dimmers. Each
        // screen contributes only on the side facing its reflected direction.
        vec2 lateral=smoothstep(vec2(.26),vec2(.88),vec2(-bounce.x,bounce.x));
        float green=(dot(lateral,sources.xy)*.058+sources.z*.026*smoothstep(.1,.45,bounce.y))*rim;
        float amber=gauges*(.089*rim+.24*seal)+sources.w*(.065*rim+.035*clearZone);
        vec3 color=vec3(.55,.76,1.)*cool+vec3(1.,.4,.095)*amber+vec3(.15,1.,.57)*green;
        float a=cool+amber+green+.14*rim;
        gl_FragColor=vec4(color/max(a,.001),min(.45,a));
        #include <colorspace_fragment>
      }`,
  })
}
