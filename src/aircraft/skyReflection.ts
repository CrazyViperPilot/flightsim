import * as T from 'three'
import type { Day } from '../missions'
import { lightDirection, skyColors } from '../world/lighting'

// Prefiltered sky and ground for the painted skin and bare metal. World axes,
// so highlights travel across the airframe while it rolls. One small capture
// per light mode and step of a passing front, no work in the frames between.
const steps = 3
/** Gloom in the few steps for which a capture is kept. */
export const reflectionStep = (gloom: number) => Math.round(gloom * steps) / steps

export function skyReflection(renderer: T.WebGLRenderer) {
  const generator = new T.PMREMGenerator(renderer)
  const uniforms = {
    zenith: { value: new T.Color() },
    horizon: { value: new T.Color() },
    sun: { value: new T.Vector3() },
    glow: { value: new T.Color() },
    ground: { value: new T.Color() },
  }
  const scene = new T.Scene()
  scene.add(
    new T.Mesh(
      new T.SphereGeometry(10, 48, 32),
      new T.ShaderMaterial({
        uniforms,
        side: T.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 ray;
          void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `
          varying vec3 ray;uniform vec3 zenith,horizon,sun,glow,ground;
          void main(){
            vec3 d=normalize(ray);
            vec3 sky=mix(horizon,zenith,1.-exp(-max(0.,d.y)*3.25));
            float facing=max(0.,dot(d,sun));
            // The directional light adds the disc itself. This is its aureole.
            sky+=glow*(.5*pow(facing,9.)+2.2*pow(facing,90.));
            vec3 land=mix(ground,horizon*.62,exp(d.y*7.));
            gl_FragColor=vec4(mix(land,sky,smoothstep(-.03,.02,d.y)),1.);
          }`,
      }),
    ),
  )
  const cache = new Map<string, T.Texture>()
  function capture(mode: Day, wet: boolean, gloom = 0) {
    const step = reflectionStep(gloom)
    const key = mode + Number(wet) + step
    let texture = cache.get(key)
    if (texture) return texture
    const night = mode === 'night',
      dusk = mode === 'sunset'
    const { upper, lower } = skyColors(mode, step)
    uniforms.zenith.value.copy(upper)
    uniforms.horizon.value.copy(lower)
    uniforms.sun.value.copy(lightDirection(mode))
    uniforms.glow.value
      .setHex(dusk ? 0xff9a4d : night ? 0x3b4d74 : 0xfff0d7)
      .multiplyScalar(wet || mode === 'overcast' ? 0 : (night ? 0.3 : 1) * (1 - step))
    uniforms.ground.value.setHex(night ? 0x05070b : dusk ? 0x3a2f24 : 0x4a5238)
    const xr = renderer.xr.enabled
    renderer.xr.enabled = false
    texture = generator.fromScene(scene, 0, 0.1, 40).texture
    renderer.xr.enabled = xr
    cache.set(key, texture)
    return texture
  }
  return {
    capture,
    /** Every step in advance, so that none of them interrupts the flight. */
    prepare(mode: Day) {
      for (let i = 0; i <= steps; i++) capture(mode, false, i / steps)
    },
  }
}

// Hemisphere light already supplies the diffuse part, so keep only the glossy
// part of the environment. Otherwise the shaded belly would lose its contrast.
export function reflectSky(material: T.MeshStandardMaterial) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey() + '-sky-gloss'
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_maps>',
      T.ShaderChunk.lights_fragment_maps.replace(
        'irradiance += getIBLIrradiance( geometryNormal );',
        '',
      ),
    )
  }
}
