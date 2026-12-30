#include <logdepthbuf_pars_fragment>
varying vec3 local,eye,n,axis;
uniform sampler2D panel,readout,grain;
uniform float day;
uniform vec3 sun,weather;

// In polar coordinates around the nose of the bubble the airflow runs
// aft along a meridian. A bead and its wake share a stable place and age.
// Use analytic edges rather than sub-pixel threshold noise in stereo.
vec2 beads(vec2 coord, float wind, float clock) {
  vec2 cell=floor(coord);
  vec2 p=fract(coord);
  vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  seed=fract((seed.xxy+seed.yzz)*seed.zyx);
  float age=fract(seed.y+clock*(.74+.38*seed.z));
  float strength=smoothstep(.04,.18,age)*(1.-smoothstep(.72,.99,age));
  float lengthening=wind*(.5+.5*seed.x);
  float trail=.02+lengthening*.26;
  p-=vec2(.24+.52*seed.x,.27+.36*seed.z+.27*age*age*wind);
  p.x+=.025*sin(16.*p.y+seed.y*6.);
  float width=.035+.071*seed.y;
  vec2 q=vec2(p.x/width,p.y/(width*.53+.055*wind));
  float body=1.-smoothstep(.58,1.12,length(q));
  float thread=(1.-smoothstep(.008,.04,abs(p.x)))*smoothstep(-trail,0.,p.y)*(1.-smoothstep(-.02,.0,p.y));
  float gleam=1.-smoothstep(.15,.64,length(q-vec2(-.26,.39)));
  return vec2(body+.42*thread,gleam+.22*thread)*strength*smoothstep(.22,.6,seed.z);
}

void main(){
  #include <logdepthbuf_fragment>
  vec3 dir=normalize(local-eye);
  vec3 normal=normalize(n);
  vec3 reflected=reflect(dir,normal);
  float rim=pow(1.-clamp(dot(dir,normal),0.,1.),2.);
  float edge=smoothstep(.18,.79,abs(dir.x)+max(0.,dir.y)*.45);
  // Only the front of a display emits. Reuse its live image in the side
  // glass. Fade grazing hits and filter fine text under strong compression.
  vec3 slope=reflected/max(.001,-reflected.z);
  vec2 panelPoint=local.xy+(local.z+.665)*slope.xy;
  vec2 uv=vec2(.5)+(panelPoint+vec2(0.,.415))/vec2(1.07,.401);
  vec2 fall=smoothstep(vec2(.0),vec2(.04),min(uv,1.-uv));
  float lod=clamp(log2(max(1.,length(fwidth(panelPoint))*1400.)),1.6,4.5);
  vec3 echo=textureLod(panel,clamp(uv,.0,1.),lod).rgb*fall.x*fall.y;
  vec2 dataPoint=local.xy+(local.z+.674)*slope.xy;
  vec2 ded=.5+(dataPoint-vec2(.385,-.132))/vec2(.206,.068);
  vec2 mask=smoothstep(vec2(0.),vec2(.06),min(ded,1.-ded));
  vec2 dataUv=vec2((1.+908.*clamp(ded.x,0.,1.))/1024.,clamp(ded.y,0.,1.));
  echo+=textureLod(readout,dataUv,lod+.7).rgb*mask.x*mask.y;
  echo*=smoothstep(.04,.26,-reflected.z)*smoothstep(-.665,-.62,local.z);
  float phosphor=smoothstep(.005,.22,max(echo.r,max(echo.g,echo.b)));

  // The upper face of the glare shield is often visible in the glass
  // even when the light from the vertical instrument panel misses it.
  float hit=(local.y+.177)/max(.001,-reflected.y);
  vec2 deck=local.xz+hit*reflected.xz;
  vec2 d=abs(deck-vec2(0.,-.848))-vec2(.477,.148);
  float boundary=length(max(d,0.))+min(max(d.x,d.y),0.)-.067;
  float cowl=(1.-smoothstep(-.012,.012,boundary))*smoothstep(.0,.13,-reflected.y)*step(0.,hit);
  float trim=1.-smoothstep(.002,.016,abs(boundary+.018));
  float vents=smoothstep(.0,.024,min(.079-abs(deck.y+.82),.068-abs(abs(deck.x)-.427)));
  float slots=.5+.5*cos(deck.x*365.);
  float alignment=clamp(dot(normalize(axis),sun),0.,1.);
  float glare=pow(alignment,24.);
  float dust=texture2D(grain,local.xy*vec2(4.,2.)+local.z*.53).r;
  float hair=texture2D(grain,vec2(local.x+.19*local.y,local.y+local.x*local.x*.19)*vec2(.35,9.)).r;
  float glimmer=day*glare*(.55+max(0.,dust-.87)*2.1+max(0.,hair-.87)*1.6);
  float shield=smoothstep(.12,.34,abs(dir.x)+.9*abs(dir.y));
  vec3 tint=mix(vec3(.52,.32,.11),vec3(.086,.237,.272),smoothstep(.0,.54,dir.y));
  vec3 color=tint*day*.18+vec3(1.,.79,.51)*glimmer+echo*(1.5-.72*day);
  float strength=(.022+.086*edge+.17*rim)*day+.17*glimmer+phosphor*(.25-.15*day);
  color+=cowl*day*(trim*.047+vents*slots*.041)*vec3(.8,.87,1.);
  strength+=day*cowl*(.073+.07*rim+.053*vents*slots);
  float alpha=clamp(strength*shield,0.,.27);
  if(weather.x>0.){
    vec3 sphere=(local+vec3(0.,.165,.08))/vec3(.647,.65,1.66);
    vec2 polar=vec2(atan(sphere.x,sphere.y),atan(length(sphere.xy),-sphere.z));
    float wind=weather.y;
    vec2 wet=beads(polar*vec2(20.,13.),wind,weather.z)
             +.65*beads(polar*vec2(39.,24.)+1.79,wind,weather.z*.84);
    wet*=weather.x*shield*(1.-smoothstep(.12,.35,-dir.y));
    float opacity=min(.52,wet.x*.46);
    color=mix(color,vec3(.012,.029,.045)+vec3(.69,.86,1.)*wet.y*day,opacity/max(.001,alpha+opacity));
    alpha+=opacity*(1.-alpha);
  }
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}
