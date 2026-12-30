// Three applies fog in output colour space. Approximate a dense low layer
// and a thin upper layer along the view ray instead of using eye height alone.
#ifdef USE_FOG
  float distanceM=length(worldDelta);
  float eyeHeight=altitude+worldDelta.y;
  float sunward=pow(max(0.,dot(-normalize(worldDelta),lightAxis)),5.);
  float daylight=1.-smoothstep(.48,.99,nightLevel);
  float golden=1.-smoothstep(0.,.48,abs(nightLevel-.48));
  float clear=daylight*(1.-smoothstep(.000105,.00015,fogDensity))*(1.-wetness);
  // Midpoints of the lower and upper halves of the path in metres.
  vec2 heights=mix(vec2(altitude),vec2(eyeHeight),vec2(.25,.75));
  float thinAir=1.-.5*dot(exp(-max(heights,0.)/1800.),vec2(1.));
  float air=distanceM*fogDensity*(1.-.69*thinAir*clear);
  float farFog=1.-exp(-air*air);
  float lowMist=1.-smoothstep(450.,2000.,altitude);
  float nearFog=clear*smoothstep(400.,5300.,distanceM)*(.115+lowMist*.097+sunward*.09)*(1.-.49*thinAir);
  vec3 mist=mix(vec3(.48,.645,.797),vec3(.923,.614,.424),golden);
  mist=mix(mist,vec3(1.,.876,.719),sunward*.5);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,nearFog);
  // Fade by horizontal range before the nearest moving tile edge at 34 km.
  farFog=max(farFog,smoothstep(21100.,32900.,length(worldDelta.xz)));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,farFog);
#endif
