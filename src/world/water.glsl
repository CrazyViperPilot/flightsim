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
  #ifndef CITY_WATER
    // Reflection rays look away from the pilot, +Z south. Intersect
    // the same 24 km elevation grid as the ground, with foliage on banks.
    float daylight=1.-smoothstep(.48,.99,nightLevel);
    float valley=0.;
    float cloudCover=0.;
    if (detailedWater>.5) {
      vec2 worldM=(vMapUv-.5)*vec2(800000.,-1024000.);
      // Smooth the landscape silhouette more than the small wind glints.
      vec3 mirrorRay=mix(vec3(-viewDir.x,viewDir.y,-viewDir.z),ray,.44);
      float ceiling=2650.-altitude;
      vec2 skyPoint=worldM-vec2(6.4,1.1)*flowTime+mirrorRay.xz*ceiling/max(.10,mirrorRay.y);
      cloudCover=textureLod(cloudShadow,skyPoint/32000.+.5,1.2).r
                 *smoothstep(.055,.21,ray.y)*smoothstep(0.,450.,ceiling);
      vec3 cloudLight=mix(vec3(.94,.97,.99),vec3(1.,.61,.36),dusk);
      reflected=mix(sky,cloudLight,cloudCover*.63*daylight);
      vec2 origin=localKm*vec2(1000.,-1000.);
      float reach=smoothstep(.04,.44,1.-ray.y)*region;
      if(reach>.001){
        float width=float(textureSize(reliefMap,0).x);
        float uvScale=(width-1.)/(24000.*width);
        vec2 heights=vec2(65280.,255.);
        float base=dot(textureLod(reliefMap,.5+origin*uvScale,0.).rg,heights);
        float travel=21.;
        float wooded=0.;
        float distant=0.;
        for(int i=0;i<7;i++){
          vec2 offset=origin+mirrorRay.xz*travel;
          vec2 uv=offset*uvScale+.5;
          float y=dot(textureLod(reliefMap,uv,0.).rg,heights)-base;
          float trees=0.;
          if(i<4){
            vec3 cover=textureLod(rasterMap,.5+offset*vec2(1.,-1.)/(1000.*rasterWidth),0.).rgb;
            trees=smoothstep(.12,.6,cover.r-max(cover.g,cover.b));
            y+=trees*17.;
          }
          float margin=1.-smoothstep(10900.,11900.,max(abs(offset.x),abs(offset.y)));
          float softness=2.2+travel*.018;
          float occlusion=margin*smoothstep(-softness,softness,y-travel*max(.025,mirrorRay.y)-1.);
          float next=occlusion*(1.-valley);
          wooded+=trees*next;
          distant+=next*smoothstep(200.,4200.,travel);
          valley+=next;
          travel*=2.55;
        }
        vec3 hillside=mix(vec3(.053,.081,.072),vec3(.025,.058,.027),wooded);
        hillside=mix(hillside,vec3(.156,.235,.313),distant);
        hillside*=mix(vec3(.16,.19,.28),vec3(1.),daylight);
        valley*=reach;
        reflected=mix(reflected,hillside,valley);
        reflectance+=valley*.20;
      }
    }
  #endif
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
  #ifndef CITY_WATER
    glint*=(1.-.95*valley)*(1.-.8*cloudCover)*(1.-wetness*.95)*(1.-shadeSlope*fade);
    // Mottled shallows and wind streaks along the deeper channel.
    float shelf=smoothstep(.1,.77,deep);
    vec3 gravel=mix(vec3(.102,.18,.103),vec3(.025,.235,.191),.5+waveVariation);
    waterColor=mix(gravel*(.86+.44*ripple),waterColor,shelf);
    waterColor*=1.+.18*macro.g+.2*grain.a;
  #endif
  float sheen=min(.89,reflectance);
  waterColor*=1.-sheen;
  totalEmissiveRadiance+=water*(reflected*sheen+glint*sunTint);
  diffuseColor.rgb=mix(diffuseColor.rgb,waterColor,water);
}
