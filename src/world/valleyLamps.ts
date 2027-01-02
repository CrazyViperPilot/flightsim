import * as T from 'three'

// Lamps of the training runway at night. Near by they keep the size of five
// pixels, further out they shrink and dim, so the rows stay a string of beads
// instead of adding up to white bars. Every second lamp leaves first.
// The numbers follow `lampAttenuation` of the German airports in runwayLayer.ts.
const { max } = Math
export function lampFade(distance: number, secondary = false) {
  const d = max(0, distance - 250)
  const size = 0.36 + 0.64 / (1 + (d / 1800) ** 1.1)
  let alpha = 0.24 + 0.76 / (1 + (d / 2000) ** 1.25)
  if (secondary) alpha *= 1 - T.MathUtils.smoothstep(distance, 1400, 4000)
  return { size, alpha }
}

/** Attribute `second` is 1 for the lamps that fade out between 1.4 and 4 km. */
export function lampMaterial(map: T.Texture) {
  const material = new T.PointsMaterial({
    vertexColors: true,
    map,
    transparent: true,
    blending: T.AdditiveBlending,
    sizeAttenuation: false,
    size: 5,
    depthWrite: false,
  })
  material.customProgramCacheKey = () => 'valley-lamps'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float second; varying float lampGlow;\n' +
      shader.vertexShader.replace(
        'gl_PointSize = size;',
        `float lampRange = length(mvPosition.xyz);
         float beyond = max(0., lampRange - 250.);
         lampGlow = .24 + .76 / (1. + pow(beyond / 2000., 1.25));
         lampGlow *= 1. - second * smoothstep(1400., 4000., lampRange);
         // Points below 1.4 pixels would flicker. Hidden ones leave the screen.
         gl_PointSize = lampGlow < .004 ? 0. : max(1.4, size * (.36 + .64 / (1. + pow(beyond / 1800., 1.1))));`,
      )
    shader.fragmentShader =
      'varying float lampGlow;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a *= lampGlow;',
      )
  }
  return material
}
