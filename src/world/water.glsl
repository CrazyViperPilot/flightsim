vec2 waveUV = km*1.6;
vec2 dxWave = dFdx(waveUV), dyWave = dFdy(waveUV);
if (water>.002) {
  vec2 drift = vec2(.0031,-.0022)*flowTime;
  float a = textureGrad(natureMap,waveUV+drift,dxWave,dyWave).b-.5;
  float b = textureGrad(natureMap,waveUV.yx*2.35-drift*.73,dxWave.yx*2.35,dyWave.yx*2.35).b-.5;
  float ripple = a + b*.6;
  vec3 waterColor = mix(vec3(.048,.257,.197), vec3(.008,.088,.128), deep);
  vec3 viewDir = normalize(vViewPosition);
  vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
  float fresnel = pow(1.-clamp(dot(viewDir,up)+ripple*.13,0.,1.),3.);
  vec3 skyTint = vec3(.42,.645,.81);
  float glint = 0.;
  #if NUM_DIR_LIGHTS > 0
    vec3 n = normalize(mat3(viewMatrix)*vec3(a*.34,1.,b*.29));
    glint = pow(max(0.,dot(reflect(-viewDir,n),directionalLights[0].direction)),115.);
  #endif
  waterColor *= 1. + ripple*.58 + waveVariation*.22;
  waterColor = mix(waterColor,skyTint,fresnel*.54);
  waterColor += vec3(.95,.88,.69)*(glint*1.8+smoothstep(.32,.68,ripple)*.135);
  diffuseColor.rgb = mix(diffuseColor.rgb,waterColor,water);
}
