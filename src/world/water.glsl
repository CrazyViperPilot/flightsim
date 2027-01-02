#ifdef GROUND_LITE
// M3 · WebXR slim water variant (1 waveMap fetch, desktop reflections compiled out).
vec2 waterM = km*1000.;
vec2 dxWave = dFdx(waterM), dyWave = dFdy(waterM);
if (water > .002) {
  mat2 wind = mat2(.985,.172,-.172,.985);
  vec4 swell = textureGrad(waveMap,(wind*waterM-vec2(8.1,0.)*flowTime)/145.,
                           wind*dxWave/145.,wind*dyWave/145.)-.5;
  vec2 gradient = (swell.rg*wind)*(.18+.28*openSea)*(1.+wetness*.68);
  float crest = swell.b*1.35;
  vec3 viewDir = normalize(vViewPosition)*mat3(viewMatrix);
  vec3 n = normalize(vec3(-gradient.x,1.,gradient.y));
  vec3 ray = reflect(-viewDir,n);
  float ndv = 1.-clamp(dot(viewDir,n),0.,1.);
  float fresnel = (ndv*ndv)*(ndv*ndv);
  vec3 sky = mix(waterHorizon,waterZenith,1.-exp(-3.25*max(0.,ray.y)));
  vec3 waterColor = vec3(.009,.065,.087);
  float reflectance = .105+fresnel*.68;
  float obstruction = shadeSlope*fade;
  float glint = 0.;
  vec3 sunTint = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
    vec3 sunDir = directionalLights[0].direction*mat3(viewMatrix);
    float alignment = clamp(dot(ray,sunDir),0.,1.);
    glint = .18*pow(alignment,24.)+1.65*pow(alignment,180.);
    sunTint = directionalLights[0].color*.52;
  #endif
  float bed = depth+grain.a*.09+detail.r*.105;
  float deep = mix(1.,smoothstep(.32,.95,bed),region);
  vec3 gravel = mix(vec3(.129,.166,.076),vec3(.037,.169,.124),.52+grain.b);
  waterColor = mix(gravel,waterColor,deep);
  vec3 shoal = mix(vec3(.047,.239,.185),vec3(.009,.058,.103),coastDepth);
  waterColor = mix(waterColor,shoal,openSea);
  waterColor *= 1.+.24*grain.a+.18*grain.b;
  float cap = smoothstep(.51-.18*wetness,.74-.18*wetness,crest+.1*detail.r);
  float foam = max(breakers*smoothstep(-.24,.32,swell.b+swell.a*.6+.1),openSea*cap*(.45+.32*wetness));
  glint *= (1.-obstruction)*(1.-max(wetness,overcast)*.97);
  waterColor *= 1.+crest*(.27+.54*openSea);
  float sheen = min(.89,reflectance);
  waterColor = mix(waterColor*(1.-sheen),vec3(.74,.87,.85),foam);
  totalEmissiveRadiance += water*(1.-foam)*(sky*sheen+glint*sunTint);
  diffuseColor.rgb = mix(diffuseColor.rgb,waterColor,water);
}
#else
// Map coordinates in metres, +Y north. Take gradients outside the water
// branch so mip selection also works at the edges of narrow canals.
vec2 waterM=km*1000.;
vec2 dxWave=dFdx(waterM), dyWave=dFdy(waterM);
if (water>.002) {
  #ifdef CITY_WATER
    float openSea=0., breakers=0.;
  #endif
  // Different headings and phase speeds for swell, chop and capillaries.
  // Rotate the slopes back into map space before combining the normals.
  mat2 wind=mat2(.985,.172,-.172,.985);
  mat2 crossWind=mat2(.94,-.342,.342,.94);
  vec4 swell=textureGrad(waveMap,(wind*waterM-vec2(8.1,0.)*flowTime)/293.,
                          wind*dxWave/293.,wind*dyWave/293.)-.5;
  vec4 chop=textureGrad(waveMap,(crossWind*waterM-vec2(3.7,0.)*flowTime)/73.,
                         crossWind*dxWave/73.,crossWind*dyWave/73.)-.5;
  vec4 fine=vec4(0.);
  if(detailedWater>.5){
    fine=textureGrad(waveMap,(waterM.yx-vec2(.4,1.9)*flowTime)/19.,
                     dxWave.yx/19.,dyWave.yx/19.)-.5;
  }
  vec2 gradient=(swell.rg*wind)*(.081+.24*openSea)
               +(chop.rg*crossWind)*(.125+.092*openSea)+fine.gr*(.13+.06*wetness);
  gradient*=1.+wetness*.68;
  float crest=swell.b+.57*chop.b+.26*fine.b;
  vec3 viewDir=normalize(vViewPosition)*mat3(viewMatrix);
  vec3 n=normalize(vec3(-gradient.x,1.,gradient.y));
  vec3 ray=reflect(-viewDir,n);
  float fresnel=pow(1.-clamp(dot(viewDir,n),0.,1.),4.);
  vec3 sky=mix(waterHorizon,waterZenith,1.-exp(-3.25*max(0.,ray.y)));
  float dusk=1.-smoothstep(.0,.48,abs(nightLevel-.48));
  vec3 waterColor=vec3(.009,.065,.087);
  float reflectance=.105+fresnel*.68;
  float obstruction=0.;
  vec3 reflected=sky;
  #ifndef CITY_WATER
    // Reflection rays look away from the pilot, +Z south. Intersect
    // the same 24 km elevation grid as the ground, with foliage on banks.
    float daylight=1.-smoothstep(.48,.99,nightLevel);
    float valley=0.;
    float cloudCover=0.;
    if (detailedWater>.5) {
      vec2 worldM=(vMapUv-.5)*vec2(800000.,-1024000.);
      // Smooth the landscape silhouette more than the small wind glints.
      vec3 mirrorRay=mix(vec3(-viewDir.x,viewDir.y,-viewDir.z),ray,.54);
      float ceiling=2650.-altitude;
      vec2 skyPoint=worldM-vec2(6.4,1.1)*flowTime+mirrorRay.xz*ceiling/max(.10,mirrorRay.y);
      cloudCover=textureLod(cloudShadow,skyPoint/32000.+.5,1.2).r
                 *smoothstep(.055,.21,ray.y)*smoothstep(0.,450.,ceiling);
      vec3 cloudLight=mix(vec3(.94,.97,.99),vec3(1.,.61,.36),dusk);
      reflected=mix(sky,cloudLight,cloudCover*.57*daylight*(1.-overcast));
      vec2 origin=localKm*vec2(1000.,-1000.);
      float reach=smoothstep(.04,.44,1.-ray.y)*region;
      if(reach>.001){
        float width=float(textureSize(reliefMap,0).x);
        float uvScale=(width-1.)/(24000.*width);
        vec2 heights=vec2(65280.,255.);
        float base=dot(textureLod(reliefMap,.5+origin*uvScale,0.).rg,heights);
        float travel=17.;
        float wooded=0.;
        float distant=0.;
        for(int i=0;i<7;i++){
          vec2 offset=origin+mirrorRay.xz*travel;
          vec2 uv=offset*uvScale+.5;
          float y=dot(textureLod(reliefMap,uv,0.).rg,heights)-base;
          float trees=0.;
          if(i<4){
            vec3 cover=textureLod(rasterMap,.5+offset*vec2(1.,-1.)/(1000.*rasterWidth),0.).rgb;
            // The red-green riparian brush is much shorter than a forest.
            trees=smoothstep(.11,.56,cover.r-max(cover.g,cover.b))
                 *mix(1.,.16,smoothstep(.015,.16,cover.g));
            y+=trees*17.;
          }
          float margin=1.-smoothstep(10900.,11900.,max(abs(offset.x),abs(offset.y)));
          float softness=3.+travel*.038;
          float occlusion=margin*smoothstep(-softness,softness,y-travel*max(.025,mirrorRay.y)-1.);
          float next=occlusion*(1.-valley);
          wooded+=trees*next;
          distant+=next*smoothstep(200.,4200.,travel);
          valley+=next;
          travel*=2.65;
        }
        vec3 hillside=mix(vec3(.053,.081,.072),vec3(.025,.058,.027),wooded);
        hillside=mix(hillside,vec3(.156,.235,.313),distant);
        hillside*=mix(vec3(.16,.19,.28),vec3(1.),daylight);
        valley*=reach;
        reflected=mix(reflected,hillside,valley);
        reflectance+=valley*.20;
      }
    }
    obstruction=1.-(1.-.95*valley)*(1.-.8*cloudCover)*(1.-shadeSlope*fade);
  #endif
  if(skylineStrength>0. && skylineUV.w>.1){
    vec2 uv=skylineUV.xy/skylineUV.w*.5+.5;
    // The mirror camera flips screen X. Project the wave deflection
    // through the current camera so the distortion follows cockpit roll.
    vec3 bend=mat3(viewMatrix)*(ray*vec3(1.,-1.,1.)+viewDir);
    #ifdef CITY_WATER
      uv+=vec2(-bend.x,bend.y)*.19;
    #else
      uv+=vec2(-bend.x,bend.y)*.075;
    #endif
    float border=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    float coverage=smoothstep(.0,.045,border)*skylineStrength;
    vec4 image=textureLod(skylineMap,uv,0.);
    // The clear pixels are transparent black. The filtered image is
    // already premultiplied by alpha.
    reflected=reflected*(1.-coverage*image.a)+image.rgb*coverage;
    obstruction=max(obstruction,coverage*image.a);
    reflectance+=image.a*coverage*(.16+.23*nightLevel);
  }
  float glint=0.;
  vec3 sunTint=vec3(0.);
  #if NUM_DIR_LIGHTS > 0
    vec3 sunDir=directionalLights[0].direction*mat3(viewMatrix);
    float alignment=clamp(dot(ray,sunDir),0.,1.);
    // A broad halo and sharp flashes on resolved facets. Broaden the
    // specular lobe when a pixel covers several metres of water.
    float blur=smoothstep(.4,5.,max(length(dxWave),length(dyWave)));
    float sharp=mix(2100.,330.,blur);
    glint=.16*pow(alignment,24.)+.54*pow(alignment,164.)
         +mix(5.2,1.68,blur)*pow(alignment,sharp);
    sunTint=directionalLights[0].color*.52;
  #endif
  float foam=0.;
  #ifndef CITY_WATER
    // Blend the encoded shelf with nearby water coverage. Subtract roads
    // (white) before interpreting blue as a wide, deep channel.
    vec3 reachMask=textureLod(rasterMap,patchUV,1.65).rgb;
    float channel=max(0.,reachMask.b-min(reachMask.r,reachMask.g));
    float bed=.36*depth+.64*channel+grain.a*.09+detail.r*.105;
    float deep=mix(1.,smoothstep(.39,1.,bed),region);
    vec3 gravel=mix(vec3(.129,.166,.076),vec3(.037,.169,.124),.52+macro.b);
    waterColor=mix(gravel,waterColor,deep);
    vec3 shoal=mix(vec3(.047,.239,.185),vec3(.009,.058,.103),coastDepth);
    waterColor=mix(waterColor,shoal,openSea);
    waterColor*=1.+.27*macro.g+.15*grain.a+.23*macro.b;
    // Breaking waves on the exposed coast and occasional wind-torn caps.
    float froth=chop.b+.37*swell.b+.46*fine.b+.47*swell.a+.3*chop.a;
    float cap=smoothstep(.51-.18*wetness,.74-.18*wetness,crest+.1*detail.r);
    foam=max(breakers*smoothstep(-.24,.32,froth+.1),openSea*cap*(.45+.32*wetness));
  #endif
  glint*=(1.-obstruction)*(1.-max(wetness,overcast)*.97);
  waterColor*=1.+crest*(.27+.54*openSea);
  float sheen=min(.89,reflectance);
  waterColor=mix(waterColor*(1.-sheen),vec3(.74,.87,.85),foam);
  totalEmissiveRadiance+=water*(1.-foam)*(reflected*sheen+glint*sunTint);
  diffuseColor.rgb=mix(diffuseColor.rgb,waterColor,water);
}
#endif
