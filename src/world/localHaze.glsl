// Match the near layer in aerial.glsl on instanced scenery. Fog colour
// follows the time of day. Preserve the standard far and bad-weather fog.
#ifdef USE_FOG
  float rangeM=length(vViewPosition);
  float veil=.18*smoothstep(230.,4000.,rangeM);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,veil);
#endif
#include <fog_fragment>
