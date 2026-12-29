// The fog colour is in output space here, just like Three's fog_fragment.
// Above the lower haze layer, distant mountains retain more contrast. A
// shallow view through a valley catches more scattered light than a summit.
#ifdef USE_FOG
  float distanceM=length(worldDelta);
  float eyeHeight=altitude+worldDelta.y;
  float clearAir=smoothstep(750.,4300.,.56*eyeHeight+.44*altitude);
  float highMist=1.-smoothstep(450.,2000.,altitude);
  float sunward=pow(max(0.,dot(-normalize(worldDelta),lightAxis)),5.);
  float daylight=1.-smoothstep(.48,.99,nightLevel);
  float golden=1.-smoothstep(0.,.48,abs(nightLevel-.48));
  float weather=daylight*(1.-wetness);
  float air=distanceM*fogDensity*(1.-.33*clearAir*weather);
  float farFog=1.-exp(-air*air);
  float nearFog=weather*smoothstep(400.,5300.,distanceM)*(.115+highMist*.097+sunward*.09);
  vec3 mist=mix(vec3(.48,.645,.797),vec3(.923,.614,.424),golden);
  mist=mix(mist,vec3(1.,.876,.719),sunward*.5);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,nearFog);
  // A finite tile must merge into the sky before its nearest edge at 34 km.
  farFog=max(farFog,smoothstep(23000.,32900.,distanceM));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,farFog);
#endif
