// Exponential aerosol profile integrated between eye and target, in metres.
// Use actual slant range even at the edge of a wide-angle view or in XR.
#if defined(USE_FOG) && defined(FOG_EXP2)
{
  vec3 toEye=vViewPosition*mat3(viewMatrix);
  float rangeM=length(toEye);
  float eye=airOriginY+cameraPosition.y;
  vec2 ends=max(vec2(eye,eye-toEye.y),0.)/1350.;
  float span=abs(ends.x-ends.y);
  // Limit as the ray approaches horizontal, without subtractive cancellation.
  float column=exp(-min(ends.x,ends.y))*
      (span<.01 ? 1.-span*.5 : (1.-exp(-span))/span);
  float dusk=1.-smoothstep(.0,.48,abs(airNight-.48));
  float clear=(1.-smoothstep(.49,.99,airNight))*
              (1.-smoothstep(.000105,.00015,fogDensity))*(1.-airWet);
  float facing=0.;
  #if NUM_DIR_LIGHTS > 0
    facing=max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction));
  #endif
  float forwardGlow=pow(facing,6.);
  float low=1.-smoothstep(420.,2150.,eye-toEye.y);
  // A cool veil separates successive ridges. At low sun the denser
  // aerosol layer along the valley floor scatters warm light forward.
  float path=max(0.,rangeM-145.)*.001;
  float depth=path*(.024+.054*column+.024*low)*(.98+.31*dusk+.84*forwardGlow);
  float veil=(1.-exp(-depth))*clear;
  vec3 haze=mix(vec3(.48,.65,.82),vec3(.69,.544,.53),dusk);
  vec3 warm=mix(vec3(.98,.89,.73),vec3(1.,.687,.405),dusk);
  haze=mix(haze,warm,min(.93,forwardGlow*.76+dusk*low*.26));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,veil);
  // Preserve the weather system's visibility in rain and at night. In clear
  // air, fade the upper peaks later than the foothills below them.
  float air=rangeM*fogDensity*mix(1.,.33+.63*column,clear);
  float farFog=1.-exp(-air*air);
  farFog=max(farFog,smoothstep(21100.,32900.,length(toEye.xz)));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,farFog);
}
#else
  #include <fog_fragment>
#endif
