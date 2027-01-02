#include <logdepthbuf_pars_fragment>
#ifdef USE_REVERSED_DEPTH_BUFFER
  flat varying vec2 depthRange;
#endif
uniform highp sampler3D volume,grain;
uniform vec3 sun, horizon, weather;
uniform float resolution;
uniform vec4 flash;
varying vec3 ray, localEye, scaleM;
flat varying vec4 layer;

void main() {
  // The rasterised back faces give the exit point even when the eye is
  // inside the bank. Compute entry on the same ray in world metres.
  float farM=length(ray);
  vec3 dir=ray/farM;
  vec3 enter=(-.5*scaleM-sign(dir)*localEye)/max(abs(dir),vec3(.000001));
  float nearM=max(0.,max(enter.x,max(enter.y,enter.z)));
  float chord=farM-nearM;
  if(chord<1.) discard;
  float dusk=weather.x, night=weather.y, grey=layer.z;
  float forward=max(0.,dot(dir,sun));
  float glow=pow(forward,10.)*(1.-grey);
  // Rain clouds weigh heavier by day, when the land below them is still light.
  float level=(1.-.955*night)*(1.-mix(.54,.42,max(dusk,night))*layer.w);
  vec3 tint=mix(vec3(1.,.959,.887),vec3(1.,.48,.21),dusk);
  vec3 shade=mix(vec3(.085,.133,.204),vec3(.106,.092,.146),dusk);
  shade=mix(shade,vec3(.092,.132,.18),grey);
  vec3 diffuse=mix(vec3(.398,.476,.547),vec3(.414,.246,.151),dusk);
  // Vary spacing continuously. Rounding the step count first produces
  // visible bands as the length of the chord changes across the screen.
  float limit=mix(resolution,12.,smoothstep(8000.,23500.,nearM));
  float steps=clamp(chord/scaleM.x*limit*1.7,6.,limit);
  float stride=chord/steps;
  float optical=29.*stride/scaleM.x;
  float detail=1.-smoothstep(2300.,9400.,nearM);
  vec3 stepUVW=dir*stride/scaleM;
  vec3 uvw=.5+(localEye+nearM*dir)/scaleM+.5*stepUVW;
  uvw.yz=(uvw.yz+vec2(mod(layer.x,2.),floor(layer.x*.5)))*.5;
  stepUVW.yz*=.5;

  vec3 radiance=vec3(0.);
  float alpha=0., depth=0.;
  for(int i=0;i<46;i++){
    if(float(i)+.5>steps || alpha>.992) break;
    vec3 sampleAt=uvw;
    uvw+=stepUVW;
    vec4 sampleD=textureLod(volume,sampleAt,0.);
    if(sampleD.r<.003)continue;
    float fleck=0.;
    if(detail>0.) {
      vec3 p=sampleAt*vec3(7.,5.25,8.75);
      fleck=detail*(textureLod(grain,p,0.).r-.5);
    }
    float density=smoothstep(.065,.87,sampleD.r+fleck*.35);
    float weight=(1.-alpha)*(1.-exp(-optical*density));
    vec3 tr=sampleD.gba/sampleD.r;
    float direct=mix(tr.x,tr.y,dusk)*(1.-grey);
    // Diffuse skylight on tops, warmer direct light and bright rims when
    // looking towards the sun. Keep the obscured sides cool at sunset.
    vec3 light=shade+diffuse*tr.z*(.84-.38*grey);
    light+=tint*(direct*(.62+.7*glow)+.16*glow*tr.z);
    radiance+=light*weight*(1.+.15*fleck);
    depth+=weight*(float(i)+.5);
    alpha+=weight;
  }
  if(alpha<.006) discard;
  float metres=nearM+stride*depth/alpha;
  vec3 color=radiance*(level/alpha);
  // A strike lights the banks around it from within. Keep their relief.
  if(flash.w>0.){
    vec3 gap=cameraPosition+dir*metres-flash.xyz;
    float near=1./(1.+dot(gap,gap)/2.4e7);
    float relief=clamp(radiance.g/alpha*2.4,.16,1.);
    color+=vec3(.66,.77,1.)*flash.w*near*near*relief*mix(.95,.7,night);
  }
  // The air around the viewer decides how far a front can be seen.
  float haze=metres*mix(.000043,.000095,weather.z);
  // Seen from outside, the banks of a front fade into its dark wall.
  vec3 wall=mix(mix(vec3(.155,.2,.255),vec3(.17,.13,.17),dusk),vec3(.008,.012,.02),night);
  vec3 remote=mix(horizon,wall,.85*max(0.,grey-weather.z));
  color=mix(color,remote,1.-exp(-haze*haze));
  // Test at the effective scattering depth, not the back of the box.
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    gl_FragDepth=log2(1.+(vFragDepth-1.)*metres/farM)*logDepthBufFC*.5;
  #endif
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_FragDepth=depthRange.y*gl_FragCoord.w*farM/metres-depthRange.x;
  #endif
  gl_FragColor=vec4(color,alpha*layer.y);
  #include <colorspace_fragment>
}
