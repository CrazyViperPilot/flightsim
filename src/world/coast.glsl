#ifdef GROUND_LITE
// M3 · WebXR slim coast variant (2 coastMap fetches instead of 3, reusing grain/detail).
float openSea=0., coastDepth=1., breakers=0.;
if (km.y > 732. && fade > .001) {
  vec2 coastUV = patchUV + (grain.rb*.028 + detail.gb*.006)/rasterWidth;
  vec3 zone = textureLod(coastMap,coastUV,0.).rgb;
  float shelf = textureLod(coastMap,coastUV,3.5).r;
  float inlet = mix(zone.r,shelf,.5);
  float nearSea = smoothstep(.01,.25,shelf);
  float strand = mix(.34,.87,smoothstep(-.18,.18,grain.a*.8+detail.g*.32));
  vec3 sand = mix(vec3(.30,.23,.14),vec3(.75,.63,.40),strand)*(1.+detail.r*.34+grain.b*.08);
  vec3 dunes = mix(sand,grass*.84,smoothstep(.02,.23,grain.r*.8+detail.g*.38));
  float beach = max(zone.b,smoothstep(.32,.54,shelf));
  float landWeight = (1.-water)*(1.-smoothstep(.05,.4,town+road));
  float wash = smoothstep(.24,.54,inlet+.09*detail.g);
  diffuseColor.rgb = mix(diffuseColor.rgb,mix(dunes,sand,nearSea)*(1.-.52*wash),fade*beach*landWeight);
  float wetSand = smoothstep(-.12,.16,grain.b*.34+detail.b*.08+grain.r*.5+grain.a*.3);
  float tidalMask = zone.g*(1.-smoothstep(.05,.4,town+road));
  vec3 tidal = mix(vec3(.069,.21,.205),sand*.59,wetSand);
  diffuseColor.rgb = mix(diffuseColor.rgb,tidal,tidalMask*fade*.87);
  water *= 1.-tidalMask*fade*.87;
  openSea = fade*smoothstep(.16,.76,max(zone.r,inlet));
  float across = .65*inlet+.35*shelf;
  coastDepth = smoothstep(.45,1.,.34*inlet+.66*shelf+.17*grain.r+.06*detail.g);
  float front = cos(across*37.+flowTime*1.35+grain.r*4.+detail.b*1.3);
  breakers = openSea*(1.-smoothstep(.57,.93,across))*(.47+.53*smoothstep(.17,.99,front));
  coastDepth = mix(1.,coastDepth,openSea);
}
openSea = max(openSea,sea*(1.-region)*smoothstep(732.,750.,km.y)*(1.-smoothstep(0.,4.,altitude)));
#else
// North Sea and Baltic. Red is sea, green tidal flat, blue coastal land.
// The 4 km grid shift is exactly 160 texels, aligned through mip level 5.
float openSea=0., coastDepth=1., breakers=0.;
if (km.y > 732. && fade > 0.) {
  vec2 coastUV = patchUV + (macro.rb*.032 + detail.gb*.006)/rasterWidth;
  vec3 zone = textureLod(coastMap,coastUV,0.).rgb;
  float shelf = textureLod(coastMap,coastUV,4.6).r;
  float inlet = textureLod(coastMap,coastUV,2.4).r;
  float nearSea = smoothstep(.01,.25,shelf);
  float strand = mix(.34,.87, smoothstep(-.18,.18,macro.g+detail.g*.32));
  vec3 sand = mix(vec3(.30,.23,.14),vec3(.75,.63,.40),strand);
  sand *= 1.+detail.r*.34+grain.b*.08;
  vec3 dunes = mix(sand,grass*.84,smoothstep(.02,.23,macro.r+detail.g*.38));
  float beach = max(zone.b, smoothstep(.32,.54,shelf));
  float landWeight = (1.-water)*(1.-smoothstep(.05,.4,town+road));
  float wash=smoothstep(.24,.54,inlet+.09*detail.g);
  diffuseColor.rgb = mix(diffuseColor.rgb,mix(dunes,sand,nearSea)*(1.-.52*wash),fade*beach*landWeight);
  // Exposed sandbars and darker meandering tidal channels.
  float wetSand = smoothstep(-.12,.16,macro.b*.34 + detail.b*.08 + warp.r*.6 + grain.a*.3);
  float tidalMask = zone.g*(1.-smoothstep(.05,.4,town+road));
  vec3 tidal = mix(vec3(.069,.21,.205),sand*.59,wetSand);
  diffuseColor.rgb = mix(diffuseColor.rgb,tidal,tidalMask*fade*.87);
  water*=1.-tidalMask*fade*.87;
  openSea=fade*smoothstep(.16,.76,max(zone.r,inlet));
  // Estimate the distance offshore from two filtered scales of the sea mask.
  // Advancing phase travels towards smaller values, up the beach.
  float across=.65*inlet+.35*shelf;
  coastDepth=smoothstep(.45,1.,.34*inlet+.66*shelf+.17*macro.r+.06*detail.g);
  float front=cos(across*37.+flowTime*1.35+macro.r*5.+detail.b*1.3);
  breakers=openSea*(1.-smoothstep(.57,.93,across))*(.47+.53*smoothstep(.17,.99,front));
  coastDepth=mix(1.,coastDepth,openSea);
}
// Offshore beyond the BKG polygons the base map still covers open water.
openSea=max(openSea,sea*(1.-region)*smoothstep(732.,750.,km.y)*(1.-smoothstep(0.,4.,altitude)));
#endif
