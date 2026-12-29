// Sun and sky are shared by rivers, lakes, the coast and city canals.
// All three wave scales follow map coordinates and simulator time.
vec2 waveUV = km*1.6;
vec2 dxWave = dFdx(waveUV), dyWave = dFdy(waveUV);
if (water>.002) {
  vec2 drift = vec2(.0031,-.0022)*flowTime;
  float a = textureGrad(natureMap,waveUV+drift,dxWave,dyWave).b-.5;
  float b = textureGrad(natureMap,waveUV.yx*2.35-drift*.73,dxWave.yx*2.35,dyWave.yx*2.35).b-.5;
  vec2 wind=vec2(4.3,9.7);
  float small = textureGrad(natureMap,waveUV*wind+drift*2.7,dxWave*wind,dyWave*wind).b-.5;
  float ripple = a + b*.6 + small*.27;
  vec3 waterColor = mix(vec3(.045,.235,.198),vec3(.008,.066,.094),deep);
  vec3 viewDir = normalize(vViewPosition)*mat3(viewMatrix);
  vec3 n=normalize(vec3(a*.21+small*.085,1.,b*.19+small*.13));
  vec3 ray=reflect(-viewDir,n);
  float fresnel=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
  vec3 sky=mix(vec3(.5,.71,.85),vec3(.047,.154,.325),sqrt(max(0.,ray.y)));
  float dusk=1.-smoothstep(.0,.48,abs(nightLevel-.48));
  sky=mix(sky,mix(vec3(1.,.51,.21),vec3(.16,.16,.29),smoothstep(.0,.65,ray.y)),dusk);
  sky=mix(sky,vec3(.014,.028,.065),smoothstep(.5,.98,nightLevel));
  waterColor*=1.+ripple*.53+waveVariation*.23;
  vec3 reflected=sky;
  float reflectance=.075+fresnel*.63;
  #ifdef CITY_WATER
    if(skylineStrength>0. && skylineUV.w>.1){
      vec2 uv=skylineUV.xy/skylineUV.w*.5+.5;
      float border=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
      float coverage=smoothstep(.0,.045,border)*skylineStrength;
      // The clear pixels are transparent black. The filtered skyline is
      // already premultiplied and receives a longer distortion vertically.
      uv+=vec2(b+.52*small,a+small)*vec2(.026,.079);
      vec4 image=textureLod(skylineMap,uv,0.);
      reflected=sky*(1.-coverage*image.a)+image.rgb*coverage;
      reflectance+=image.a*coverage*(.16+.23*nightLevel);
    }
  #endif
  float glint=0.;
  vec3 sunTint=vec3(0.);
  #if NUM_DIR_LIGHTS > 0
    vec3 sunDir=directionalLights[0].direction*mat3(viewMatrix);
    float alignment=max(0.,dot(ray,sunDir));
    glint=.19*pow(alignment,24.)+1.6*pow(alignment,270.)+3.4*pow(alignment,1100.);
    sunTint=directionalLights[0].color*.52;
  #endif
  float sheen=min(.89,reflectance);
  waterColor*=1.-sheen;
  totalEmissiveRadiance+=water*(reflected*sheen+glint*sunTint);
  diffuseColor.rgb=mix(diffuseColor.rgb,waterColor,water);
}
