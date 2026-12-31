import { aerial, type Air } from './aerial'
import localHaze from './localHaze.glsl?raw'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hash, noise } from './height'

// Nearest spray in a jittered lattice. Model the bulge and the shaded
// gap between neighbours in the atlas, once at load time. Units are texels.
function spray(u: number, v: number) {
  const x = Math.floor(u),
    y = Math.floor(v)
  let distance = 2,
    side = 0
  for (let j = y - 1; j <= y + 1; j++)
    for (let i = x - 1; i <= x + 1; i++) {
      const dx = u - i - 0.12 - 0.76 * hash(i + 501, j)
      const dy = v - j - 0.12 - 0.76 * hash(i, j + 45)
      const d = dx * dx + dy * dy
      if (d < distance) {
        distance = d
        side = 0.35 * dy - 0.18 * dx
      }
    }
  return 0.27 - Math.min(0.67, distance * 1.35) + side
}

// Two views of the same tree in a linear RGBA atlas. The upper half is the
// crown seen from above. Mipmaps filter the twigs down to a canopy at range.
function atlas(pine: boolean) {
  const size = 256
  const pixels = new Uint8Array(size * size * 8)
  for (let j = 0; j < size * 2; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / 128 - 1,
        y = ((j % size) + 0.5) / 256
      const plan = j >= size
      const a = noise(i / 21, j / 21) - 0.5
      const b = noise(i / 7, j / 6) - 0.5
      const c = hash(i, j) - 0.5
      const clump = spray(i / 31 + b * 0.29, j / (pine ? 13 : 26) + a * 0.43)
      const twig = spray(i / 9 + c * 0.21, j / 7 + b * 0.22)
      const tuft = a * 0.28 + b * 0.15 + c * 0.164 + clump * 0.19 + twig * 0.17
      const trunk = !plan && Math.abs(x) < 0.04 - 0.029 * y && y < 0.7
      let edge: number, light: number
      if (plan) {
        const theta = Math.atan2(y * 2 - 1, x)
        const radius = Math.hypot(x, y * 2 - 1)
        edge = 0.84 + tuft - radius + (pine ? 0.081 * Math.sin(theta * 15 + radius * 7) : 0)
        light = 0.81 - radius * 0.45 + tuft * 0.4
        if (pine) {
          const needles = Math.sin(theta * 23 + radius * 8 + a)
          light += 0.13 * needles
          edge += 0.093 * needles
        }
      } else if (pine) {
        const whorl = 12 * (y + 0.17 * Math.abs(x)) + a * 0.34
        const tips = Math.cos(2 * Math.PI * whorl)
        edge = Math.min(
          (y - 0.21) * 2.8 + 0.28 * x * x,
          (1 - y) * (1.06 + tips * 0.2) + tuft * 0.74 - Math.abs(x),
        )
        light = 0.2 + 0.6 * y + 0.164 * tips
      } else {
        const dy = (y - 0.606) * 2.65
        edge = 0.86 + tuft - Math.hypot(x, dy)
        light = 0.16 + 0.64 * y - 0.076 * x
      }
      const p = (j * size + i) * 4
      const value = T.MathUtils.clamp(
        light + 0.4 * a + 0.24 * b + 0.41 * c + 0.73 * clump + 0.49 * twig,
        0.068,
        1,
      )
      // Thin the outer sprays, preserving a continuous canopy at lower mips.
      const airy = clump + twig * 0.68 + 0.44 * c < -0.38 && edge < 0.24
      const bark = trunk && edge < 0
      pixels[p] = bark ? 129 : 255 * value * (0.69 + 0.31 * value)
      pixels[p + 1] = bark ? 58 : 255 * value
      pixels[p + 2] = bark ? 33 : 255 * value * (1 - 0.28 * value)
      pixels[p + 3] = (edge > 0 && !airy) || trunk ? 255 : 0
    }
  const map = new T.DataTexture(pixels, size, size * 2)
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

// +Y up, root at zero, unit height. Intersecting branch planes and sloped
// crown facets maintain coverage when looking straight down or banking.
export function foliage(pine: boolean, radius: number, centreY: number, air?: Air) {
  const cards: T.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const cap = i >= 3
    const r = radius * (i === 4 ? 0.58 : 1)
    const card = cap ? new T.CircleGeometry(r, 7) : new T.PlaneGeometry(2 * r, 1)
    if (cap) {
      // A sloping seven-sided whorl hides the crossing of the upright
      // branches when seen from above. The two tiers have different widths.
      const rise = i === 4 ? 0.31 : 0.37
      const pos = card.attributes.position
      pos.setZ(0, rise)
      for (let j = 1; j < pos.count; j++) pos.setZ(j, 0.14 * hash(j % 7, i))
      card.rotateX(-Math.PI / 2).translate(0, (i === 4 ? 0.135 : -0.07) - (pine ? 0.105 : 0), 0)
    }
    const uv = card.attributes.uv
    for (let n = 0; n < uv.count; n++) uv.setY(n, (uv.getY(n) * 0.994 + 0.003 + (cap ? 1 : 0)) / 2)
    card.rotateY((i * Math.PI) / 3).translate(0, centreY, 0)
    cards.push(card)
  }
  const geometry = mergeGeometries(cards)
  const material = new T.MeshLambertMaterial({
    map: atlas(pine),
    side: T.DoubleSide,
    alphaTest: 0.32,
    alphaToCoverage: true,
  })
  // The valley and city use the lighter local fog program.
  if (air) material.defines = { ...material.defines, COUNTRY_AIR: 1 }
  // Leaves scatter light to both sides, so shade the canopy as a volume
  // instead of lighting the three vertical planes separately.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      objectNormal=normalize(vec3(position.x,.83,position.z));
    `,
    )
    if (air) aerial(shader, air)
    else shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', localHaze)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal*=faceDirection;
      // Warm light transmitted by thin foliage near the sun. At a
      // distance soften contrast where the canopy meets the hazy terrain.
      diffuseColor.rgb*=1.38;
      #if NUM_DIR_LIGHTS > 0
        float through=max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction));
        diffuseColor.rgb*=1.+vec3(.69,.41,.13)*pow(through,5.)*smoothstep(.6,2.,directionalLights[0].color.r);
      #endif
    `,
    )
  }
  return { geometry, material }
}

// A second layer under the taller trees. Two intersecting branch cards and
// a single canopy card share the full trees' atlas. Fade towards the ground
// before the 1 km placement grid changes, even at its diagonal corners.
export const canopyRange = 1260
export function understory(source: T.MeshLambertMaterial, pine: boolean) {
  const planes = [0, 1, 2].map((i) => {
    const card = new T.PlaneGeometry(2.35, i === 2 ? 2.35 : 1)
    const uv = card.attributes.uv
    for (let n = 0; n < uv.count; n++) uv.setY(n, (uv.getY(n) * 0.994 + 0.003 + (i === 2 ? 1 : 0)) * 0.5)
    if (i === 2) card.rotateX(-Math.PI / 2).translate(0, pine ? -0.065 : 0.13, 0)
    else card.rotateY((i * Math.PI) / 2)
    return card
  })
  const geometry = mergeGeometries(planes)
  const material = source.clone()
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer)
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float dist=length((modelMatrix*instanceMatrix[3]).xyz);
      float fade=smoothstep(680.,${canopyRange.toFixed(1)},dist);
      transformed.y-=fade;
      transformed.xz*=1.-smoothstep(.76,1.,fade);
    `,
    )
  }
  return new T.InstancedMesh(geometry, material, 48000)
}

// Local metres on cliff ledges, castle rocks and in mountain villages.
// All sites reuse one geometry and material, keeping each site's own bounds.
export type FirSite = { x: number; y: number; z: number; h: number }
const crowns = new WeakMap<Air, ReturnType<typeof foliage>>()
export function scenicFirs(sites: FirSite[], air?: Air) {
  let scenicCrown = air && crowns.get(air)
  if (!scenicCrown) {
    scenicCrown = foliage(true, 0.37, 0.5, air)
    if (air) crowns.set(air, scenicCrown)
  }
  const trees = new T.InstancedMesh(scenicCrown.geometry, scenicCrown.material, sites.length)
  trees.name = 'Hillside firs'
  const pose = new T.Object3D(),
    tint = new T.Color()
  sites.forEach(({ x, y, z, h }, i) => {
    const tone = hash(x + 31, z)
    pose.position.set(x, y - 1.6, z)
    pose.rotation.y = hash(z, i) * Math.PI * 2
    pose.scale.set(h * (0.84 + 0.26 * tone), h + 1.6, h * 0.92)
    pose.updateMatrix()
    trees.setMatrixAt(i, pose.matrix)
    trees.setColorAt(i, tint.setRGB(0.026 + 0.024 * tone, 0.085 + 0.07 * tone, 0.038 + 0.026 * tone))
  })
  return trees
}
