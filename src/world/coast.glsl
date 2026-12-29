
// North Sea and Baltic only. Red is sea, green tidal flat, blue coastal land.
// The 4 km grid shift is exactly 160 texels, aligned through mip level 5.
if (km.y > 732. && fade > 0.) {
  vec2 coastUV = patchUV + (macro.rb*.032 + detail.gb*.006)/rasterWidth;
  vec3 zone = textureLod(coastMap,coastUV,0.).rgb;
  float shelf = textureLod(coastMap,coastUV,4.6).r;
  float nearSea = smoothstep(.01,.25,shelf);
  float strand = mix(.34,.87, smoothstep(-.18,.18,macro.g+detail.g*.32));
  vec3 sand = mix(vec3(.30,.23,.14),vec3(.75,.63,.40),strand);
  sand *= 1.+detail.r*.34+grain.b*.08;
  vec3 dunes = mix(sand,grass*.84,smoothstep(.02,.23,macro.r+detail.g*.38));
  float beach = max(zone.b, smoothstep(.32,.54,shelf));
  float landWeight = (1.-water)*(1.-smoothstep(.05,.4,town+road));
  diffuseColor.rgb = mix(diffuseColor.rgb,mix(dunes,sand,nearSea),fade*beach*landWeight);
  // Exposed sandbars and darker meandering tidal channels.
  float wetSand = smoothstep(-.12,.16,macro.b*.34 + detail.b*.08 + warp.r*.6 + grain.a*.3);
  float tidalMask = zone.g*(1.-smoothstep(.05,.4,town+road));
  vec3 tidal = mix(vec3(.069,.21,.205),sand*.59,wetSand);
  diffuseColor.rgb = mix(diffuseColor.rgb,tidal,tidalMask*fade*.87);
  // A blurred sea mask gives a continuous cross-shore coordinate. Wave
  // crests travel landward with simulation time, breaking up in spray.
  float fringe = 1.-smoothstep(.57,.98,shelf);
  float crest = cos(shelf*35. + flowTime*1.6 + macro.r*3. + detail.b*.9);
  float foam = smoothstep(.53,1.08,crest+detail.g*.73)*fringe;
  vec3 shallows = mix(vec3(.035,.34,.31), vec3(.12,.48,.42),strand);
  vec3 surf = mix(diffuseColor.rgb,shallows,fringe*.69);
  surf = mix(surf,vec3(.86,.95,.93),foam*.86);
  diffuseColor.rgb = mix(diffuseColor.rgb,surf,fade*water*zone.r*(1.-tidalMask));
}
