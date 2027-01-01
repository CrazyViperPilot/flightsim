import * as T from 'three'
import type { Day } from '../missions'
import { hash } from './height'
import { lightDirection, skyColors } from './lighting'
import atlas from './cloud-volume.bin?url'
import integrate from './cloudVolume.glsl?raw'

// tools/clouds.mjs stores density and three premultiplied transmittances in
// RGBA8. Z is the slowest dimension, with empty gutters between the banks.
export function cloudTexture(bytes: Uint8Array) {
  if (bytes.length !== 160 * 120 * 200 * 4) throw Error('Unexpected cloud volume size')
  const texture = new T.Data3DTexture(bytes, 160, 120, 200)
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

// Small repeating field, sampled in bank space to keep wisps fixed during
// camera motion. Created only when the volume atlas is ready.
function erosion() {
  const size = 32
  const pixels = new Uint8Array(size ** 3)
  for (let i = 0; i < pixels.length; i++) pixels[i] = hash(i, 811) * 256
  const tex = new T.Data3DTexture(pixels, size, size, size)
  tex.format = T.RedFormat
  tex.wrapR = tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

async function loadClouds() {
  const response = await fetch(atlas)
  if (!response.ok || !response.body) throw Error('Cloud atlas unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  return cloudTexture(new Uint8Array(await new Response(stream).arrayBuffer()))
}

export function cloudVolume(
  root: T.Group,
  capacity: number,
  invalidate?: () => void,
  flash = new T.Vector4(0, 0, 0, 0),
) {
  const geo = new T.BoxGeometry()
  const bank = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  bank.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('bank', bank)
  const uniforms = {
    volume: { value: null as T.Data3DTexture | null },
    grain: { value: null as T.Data3DTexture | null },
    sun: { value: lightDirection('day') },
    horizon: { value: skyColors('day').lower },
    weather: { value: new T.Vector3() },
    resolution: { value: 24 },
    // Strike relative to the scene origin in metres, and its brightness.
    flash: { value: flash },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      // Tile, opacity, overcast and rain of the bank.
      attribute vec4 bank;
      varying vec3 ray, localEye, scaleM;
      flat varying vec4 layer;
      #ifdef USE_REVERSED_DEPTH_BUFFER
        flat varying vec2 depthRange;
      #endif
      void main(){
        vec4 centre=modelMatrix*instanceMatrix[3];
        scaleM=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
        localEye=cameraPosition-centre.xyz;
        ray=position*scaleM-localEye;
        layer=bank;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+ray,1.);
        #include <logdepthbuf_vertex>
        #ifdef USE_REVERSED_DEPTH_BUFFER
          depthRange=vec2(projectionMatrix[2][2],projectionMatrix[3][2]);
        #endif
      }`,
    fragmentShader: integrate,
  })
  const mesh = new T.InstancedMesh(geo, material, capacity)
  mesh.name = 'Cumulus volumes'
  mesh.frustumCulled = false
  mesh.visible = false
  // Composite after transparent ground features such as overhead wires
  // but before nearby rain, aircraft lights and the cockpit glass.
  mesh.renderOrder = 0.5
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(mesh)
  let started = false
  const pose = new T.Matrix4()
  return {
    /** `grey` is the overcast around the viewer. Each bank brings its own. */
    setDay(mode: Day, grey: number, gloom = 0) {
      uniforms.sun.value.copy(lightDirection(mode))
      uniforms.horizon.value.copy(skyColors(mode, gloom).lower)
      uniforms.weather.value.set(Number(mode === 'sunset'), Number(mode === 'night'), grey)
    },
    setHaze(color: T.Color) {
      uniforms.horizon.value.copy(color)
    },
    enable(requested: boolean, ultra: boolean) {
      if (requested && !started) {
        started = true
        loadClouds()
          .then((texture) => {
            uniforms.volume.value = texture
            uniforms.grain.value = erosion()
            invalidate?.()
          })
          .catch(() => console.warn('Using the lightweight cloud layer'))
      }
      uniforms.resolution.value = ultra ? 46 : 28
      mesh.visible = requested && !!uniforms.volume.value
      return mesh.visible
    },
    place(
      i: number,
      x: number,
      y: number,
      z: number,
      width: number,
      tile: number,
      fade: number,
      grey: number,
      dark: number,
    ) {
      const span = width * (1 + 0.55 * grey)
      pose.makeScale(span, width * 0.375, span * 0.625).setPosition(x, y, z)
      mesh.setMatrixAt(i, pose)
      bank.setXYZW(i, tile, fade, grey, dark)
    },
    finish(count: number) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = bank.needsUpdate = true
    },
  }
}
