import * as T from 'three'
import type { Day } from '../missions'
import { cloudFootprints } from '../world/clouds'
import { lightDirection, skyColors } from '../world/lighting'

// Exterior of the bubble. Project reflected rays in world space onto the
// moving cloud deck. In the studio the bright strips stand in for softboxes.
export function glazing() {
  const origin = new T.Vector3()
  const uniforms = {
    skyTop: { value: new T.Color() },
    skyline: { value: new T.Color() },
    sunAxis: { value: new T.Vector3() },
    lightTint: { value: new T.Color() },
    overcast: { value: 0 },
    studio: { value: 0 },
    night: { value: 0 },
    banks: { value: cloudFootprints() },
    origin: { value: origin },
  }
  let previous = ''
  function setSky(mode: Day, wet = false, studio = false, gloom = 0) {
    const key = mode + Number(wet) + Number(studio) + gloom
    if (key === previous) return
    previous = key
    const { upper, lower } = skyColors(mode, gloom)
    uniforms.skyTop.value.copy(upper)
    uniforms.skyline.value.copy(lower)
    uniforms.sunAxis.value.copy(lightDirection(mode))
    uniforms.lightTint.value.setHex(
      mode === 'sunset' ? 0xffa646 : mode === 'night' ? 0x566785 : 0xfff0d7,
    )
    // A passing front has greyed the sky colours already.
    if (gloom && mode !== 'night')
      uniforms.lightTint.value.lerp(skyColors('overcast').lower, 0.8 * gloom)
    if (wet && mode !== 'night') {
      // Rain covers the evening sky as well. Keep only a trace of its colour.
      const grey = skyColors('overcast')
      uniforms.skyTop.value.lerp(grey.upper, 0.8)
      uniforms.skyline.value.lerp(grey.lower, 0.8)
      uniforms.lightTint.value.lerp(grey.lower, 0.8)
    }
    uniforms.overcast.value = wet || mode === 'overcast' ? 1 : gloom
    uniforms.night.value = Number(mode === 'night')
    uniforms.studio.value = Number(studio)
  }
  setSky('day')
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vNormalWorld,vEye;
    void main() {
      vec4 world = modelMatrix * vec4(position,1.);
      vNormalWorld = mat3(modelMatrix) * normal;
      vEye = cameraPosition - world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `
    uniform vec3 skyTop,skyline,sunAxis,lightTint,origin;
    uniform float night,overcast,studio;
    uniform sampler2D banks;
    #include <logdepthbuf_pars_fragment>
    varying vec3 vNormalWorld,vEye;
    // Opacity by viewing angle. The pilot stays visible through glass seen
    // face-on, a grazing view mirrors the sky.
    float glassCover(float rim) {
      return .2+.12*rim+.64*pow(rim,3.);
    }
    void main() {
      #include <logdepthbuf_fragment>
      vec3 n=normalize(vNormalWorld), v=normalize(vEye);
      vec3 r=reflect(-v,n);
      float rim=1.-clamp(dot(n,v),0.,1.);
      vec3 sky=mix(skyline,skyTop,pow(max(r.y,0.),.45));
      float alignment=clamp(dot(r,sunAxis),0.,1.);
      float clearSun=(1.-overcast)*(1.-studio);
      sky=mix(sky,lightTint,.85*pow(alignment,14.)*clearSun);
      vec3 ground=mix(vec3(.029,.053,.034),skyline*.5,exp(-abs(r.y)*11.));
      vec3 color=mix(ground*(1.-.86*night),sky,smoothstep(-.046,.026,r.y));
      if(studio>.5){
        vec2 p=abs(vec2(r.y-.39+.14*r.x,r.z+.24));
        float softbox=(1.-smoothstep(.055,.105,p.x))*(1.-smoothstep(.38,.57,p.y));
        color=vec3(.023,.055,.076)+vec3(.15,.26,.38)*max(0.,r.y)+vec3(.78,.89,1.)*softbox;
        color*=1.-.78*night;
      }else{
        float h=2650.-820.*overcast-origin.y;
        vec2 uv=(origin.xz+r.xz*abs(h)/max(.095,abs(r.y)))/32000.+.5;
        float cloud=textureLod(banks,uv,1.1).r;
        cloud*=smoothstep(.045,.26,r.y*sign(h))*smoothstep(0.,440.,abs(h));
        color=mix(color,mix(skyline,lightTint,.34),cloud*.79);
      }
      vec3 coating=mix(vec3(.76,.61,.33),vec3(.82,.93,1.),rim);
      color*=coating;
      color+=clearSun*lightTint*(.34*pow(alignment,75.)+2.6*pow(alignment,720.));
      gl_FragColor=vec4(color,glassCover(rim));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  return { material, setSky, origin }
}
