import { cloudVolume } from './cloudVolume'
import * as T from 'three'
import atlas from './cumulus.webp'
import type { Quality } from '../contracts'
import type { Day } from '../missions'
import { hash } from './height'
import { frontShader, weatherAt } from './weatherFront'

// A repeating 32 km square of cloud banks, in world metres. The three
// constituents of a bank have independent depth, size and silhouette. The
// volumes use the first, the shadows on the ground all of them.
const period = 32000
const wrap = (d: number) => d - period * Math.round(d / period)
export const cloudBudget = { Performance: 36, Balanced: 90, Ultra: 132 } satisfies Record<
  Quality,
  number
>
function formation(i: number) {
  const bank = Math.floor(i / 3),
    part = i % 3
  const x = (hash(bank, 241) - 0.5) * period
  const z = (hash(bank, 985) - 0.5) * period
  const w = 2900 + hash(bank, 32) * 3700
  return {
    x: x + (part === 0 ? 0 : part === 1 ? -0.3 : 0.32) * w,
    z: z + (hash(i, 918) - 0.5) * w * 0.55,
    y: 1920 + hash(bank, 345) * 1260 + (part === 0 ? 320 : hash(i, 494) * 230),
    width: w * (part === 0 ? 1 : 0.36 + hash(i, 3) * 0.33),
    aspect: 0.28 + hash(i, 652) * 0.22,
    tile: Math.floor(hash(i, 102) * 4),
    index: i,
    bank,
    dx: 0,
    dy: 0,
    dz: 0,
    distance: 0,
    fade: 0,
    // Overcast and rain at this bank, 0 to 1.
    grey: 0,
    dark: 0,
  }
}
/** Flat cards of a bank, for the headset and the profile Performance. */
export const cardsPerBank = 4
// Three wide cards gave long rolls. These are smaller and almost round, stand
// around the middle of the bank and cover the same area altogether. Place
// across and along the bank, width, each as a share of the width of the bank.
const puffs = [
  [0, 0, 0.555],
  [-0.2, 0.06, 0.435],
  [0.21, -0.07, 0.45],
  [0.04, 0.19, 0.385],
]
function card(i: number) {
  const bank = Math.floor(i / cardsPerBank)
  const [across, along, size] = puffs[i % cardsPerBank]
  const middle = formation(3 * bank)
  const turn = 2 * Math.PI * hash(bank, 77),
    width = middle.width * size * (0.92 + 0.16 * hash(i, 3))
  const aspect = 0.6 + 0.16 * hash(i, 652)
  const x = across * middle.width,
    z = along * middle.width
  return {
    ...middle,
    x: middle.x + x * Math.cos(turn) - z * Math.sin(turn),
    z: middle.z + x * Math.sin(turn) + z * Math.cos(turn),
    // Level bases. They lie at 0.28 of the height below the middle of a card.
    y: middle.y + 0.28 * width * aspect - 0.11 * middle.width + 130 * hash(i, 494),
    width,
    aspect,
    tile: Math.floor(hash(i, 102) * 4),
    index: i,
  }
}
// Reuse storage between updates. Recompute from time so seeking in a replay
// and switching quality do not change wind phase or the positions of banks.
export function cloudLayout() {
  const all = Array.from({ length: cloudBudget.Ultra }, (_, i) => formation(i))
  // Within 26 km at most two repeats along each axis can be visible.
  const repeats = Array.from({ length: cloudBudget.Ultra }, (_, i) => formation(3 * Math.floor(i / 3)))
  const cards = Array.from({ length: (cloudBudget.Ultra / 3) * cardsPerBank }, (_, i) => card(i))
  const visible: typeof all = []
  const local = { cover: 0, rain: 0 }
  // With `front`, each bank takes the weather of its own place. Both move with
  // the same wind, so a bank keeps its look while it is in sight.
  return (
    x: number,
    y: number,
    z: number,
    time: number,
    mode: Day,
    budget: number,
    volumes = false,
    front = false,
  ) => {
    visible.length = 0
    const count = volumes ? budget : (budget / 3) * cardsPerBank
    for (let i = 0; i < count; i += volumes ? 3 : 1) {
      const centre = volumes ? all[i] : cards[i]
      const dx = wrap(centre.x + time * 6.4 - x)
      const dz = wrap(centre.z + time * 1.1 - z)
      for (let j = 0; j < (volumes ? 4 : 1); j++) {
        const c = j === 0 ? centre : repeats[i + j - 1]
        c.dx = dx - (j & 1 ? Math.sign(dx || 1) * period : 0)
        c.dz = dz - (j & 2 ? Math.sign(dz || 1) * period : 0)
        if (front) weatherAt(x + c.dx, z + c.dz, time, local)
        c.grey = mode === 'overcast' ? 1 : front ? local.cover : 0
        c.dark = front ? local.rain : 0
        c.dy = c.y - y - 820 * c.grey
        c.distance = Math.sqrt(c.dx * c.dx + c.dy * c.dy + c.dz * c.dz)
        // The entire volume is visible inside. Only its horizontal distance
        // controls the blend at the horizon, even at cruise altitude.
        c.fade = volumes
          ? 1 - T.MathUtils.smoothstep(Math.hypot(c.dx, c.dz), 16400, 26000)
          : T.MathUtils.smoothstep(c.distance, c.width * 0.13, c.width * 0.42) *
            (1 - T.MathUtils.smoothstep(c.distance, 11200, 15800)) *
            // Almost overhead a card would show that it is flat.
            (1 - T.MathUtils.smoothstep(c.dy / c.distance, 0.78, 0.95))
        if (c.fade > 0) visible.push(c)
      }
    }
    return visible.sort((a, b) => b.distance - a.distance || a.index - b.index)
  }
}

/** `flash` is the current strike relative to the aircraft, with its brightness. */
export function cloudBanks(root: T.Group, invalidate?: () => void, flash = new T.Vector4(0, 0, 0, 0)) {
  const layout = cloudLayout()
  const volume = cloudVolume(root, (cloudBudget.Ultra / 3) * 4, invalidate, flash)
  const map = new T.TextureLoader().load(atlas, () => invalidate?.())
  map.colorSpace = T.SRGBColorSpace
  const geo = new T.PlaneGeometry(1, 1)
  const capacity = (cloudBudget.Ultra / 3) * cardsPerBank
  const data = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  data.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('bank', data)
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  // Gloom below a front, matches the darker sky overhead in sky.glsl.
  const sombre = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sombre = sombre
    shader.uniforms.flash = { value: flash }
    shader.vertexShader =
      'attribute vec4 bank; uniform vec4 flash; varying float attenuation,lit;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      vMapUv.x = bank.z < 0.0 ? 1.0-vMapUv.x : vMapUv.x;
      vMapUv = (vMapUv + bank.xy) * 0.5;
      attenuation = bank.w;
      vec3 gap = (modelMatrix * instanceMatrix[3]).xyz - flash.xyz;
      lit = flash.w / pow(1. + dot(gap, gap) / 6e7, 2.);`,
      )
    shader.fragmentShader =
      'varying float attenuation,lit; uniform float sombre;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
      diffuseColor.a *= attenuation;`,
        )
        .replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
      gl_FragColor.rgb *= 1. - .42 * sombre;
      // A strike shines through the haze in front of the bank.
      gl_FragColor.rgb += vec3(.5, .56, .68) * lit * (.35 + .65 * sampledDiffuseColor.g);`,
        )
  }
  const mesh = new T.InstancedMesh(geo, material, capacity)
  mesh.frustumCulled = false
  mesh.renderOrder = -2
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  root.add(mesh)
  const pose = new T.Object3D()
  let budget: number = cloudBudget.Balanced
  let mode: Day = 'day',
    front = false
  const clear = new T.Color(),
    sullen = new T.Color(),
    tint = new T.Color()
  return {
    /** Lets every bank follow the passing fronts instead of a single sky. */
    setFront(enabled: boolean) {
      front = enabled
    },
    /** Haze at the horizon, which follows a flash. */
    setHaze: volume.setHaze,
    quality(q: Quality) {
      budget = cloudBudget[q]
    },
    setDay(day: Day, wet = false, gloom = 0) {
      mode = wet ? 'overcast' : day
      volume.setDay(day, mode === 'overcast' ? 1 : gloom, gloom)
      sombre.value = front ? gloom : 0
      sullen.setHex(day === 'night' ? 0x2b3650 : day === 'sunset' ? 0x8d8088 : 0xaab8c3)
      clear.setHex(
        day === 'night'
          ? 0x435477
          : day === 'sunset'
            ? 0xffc7a2
            : day === 'overcast'
              ? 0xaab8c3
              : 0xffffff,
      )
      material.opacity = day === 'night' ? 0.45 : 0.96
    },
    update(x: number, y: number, z: number, time: number, camera?: T.Vector3, xr = false) {
      if (camera) {
        x += camera.x
        y += camera.y
        z += camera.z
      }
      const spatial = volume.enable(
        !xr && budget !== cloudBudget.Performance,
        budget === cloudBudget.Ultra,
      )
      mesh.visible = !spatial
      const banks = layout(x, y, z, time, mode, budget, spatial, front)
      if (spatial) {
        for (let i = 0; i < banks.length; i++) {
          const c = banks[i]
          volume.place(i, x + c.dx, y + c.dy, z + c.dz, c.width * 1.25, c.tile, c.fade, c.grey, c.dark)
        }
        volume.finish(banks.length)
        return
      }
      mesh.count = banks.length
      for (let i = 0; i < banks.length; i++) {
        const c = banks[i]
        pose.position.set(x + c.dx, y + c.dy, z + c.dz)
        // One orientation per bank for both eyes. Tilting towards the viewer
        // keeps the cards readable from above and below the layer.
        pose.rotation.set(Math.asin(c.dy / c.distance), Math.atan2(-c.dx, -c.dz), 0, 'YXZ')
        pose.scale.set(c.width * (1 + 0.5 * c.grey), c.width * c.aspect, 1)
        pose.updateMatrix()
        mesh.setMatrixAt(i, pose.matrix)
        // Steady weather colours all cards alike through `clear`.
        tint.copy(clear)
        if (front) tint.lerp(sullen, c.grey).multiplyScalar(1 - 0.42 * c.dark)
        mesh.setColorAt(i, tint)
        data.setXYZW(i, c.tile % 2, Math.floor(c.tile / 2), c.index % 2 ? 1 : -1, c.fade)
      }
      data.needsUpdate = mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    },
  }
}

// A soft overhead projection of the persistent banks. A single repeating
// texture serves both landscapes. Motion uses the same wind as cloudLayout.
export function cloudFootprints() {
  const size = 512
  const pixels = new Uint8Array(size * size)
  for (let i = 0; i < cloudBudget.Balanced; i++) {
    const c = formation(i)
    const x = (c.x / period + 0.5) * size,
      y = (c.z / period + 0.5) * size
    const radius = ((c.width * 0.57) / period) * size
    for (let v = Math.floor(y - radius); v <= y + radius; v++)
      for (let u = Math.floor(x - radius); u <= x + radius; u++) {
        const d = Math.hypot(u - x, (v - y) * 1.32) / radius
        const n = ((v + size) % size) * size + ((u + size) % size)
        pixels[n] = Math.max(pixels[n], 255 * (1 - T.MathUtils.smoothstep(d, 0.24, 1)))
      }
  }
  const map = new T.DataTexture(pixels, size, size, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Shade of a passing front on the ground, on top of `shadeGround`. `frontLight`
// holds the loss of light below it and the gloom at the viewer, for whom the
// lamps are dimmed already. Looking out from below, the land beyond is bright.
export const shadeFront = `
  if(frontLight.x>0.)
    diffuseColor.rgb*=(1.-frontLight.x*frontAt(groundXZ,flowTime).x)/(1.-frontLight.x*frontLight.y);
`

// World positions in metres, +X east, +Z south. Move the projected shade
// towards the bank on rising ground and attenuate it above the cloud deck.
export const shadeGround = `
#if NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
  vec3 sunDirection=directionalLights[0].direction*mat3(viewMatrix);
  float thickness=clamp(2650.-groundHeight,0.,3000.);
  vec2 projected=groundXZ-flowTime*vec2(6.4,1.1)+sunDirection.xz*thickness/max(.24,sunDirection.y);
  float shade=texture2D(cloudShadow,projected/32000.+.5).r;
  float sunPower=smoothstep(.72,2.1,directionalLights[0].color.r);
  // By day a cloud takes away the sunlight. The blue light of the sky remains.
  vec3 sunlight=directionalLights[0].color*max(0.,sunDirection.y);
  vec3 skylight=hemisphereLights[0].skyColor;
  vec3 byDay=(skylight+.35*sunlight)/(skylight+sunlight);
  vec3 left=mix(vec3(.46,.58,.77),byDay,smoothstep(.2,.5,sunDirection.y));
  diffuseColor.rgb*=mix(vec3(1.),left,shade*sunPower*smoothstep(0.,900.,thickness));
#endif
`
