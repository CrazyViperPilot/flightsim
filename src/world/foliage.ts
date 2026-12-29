import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hash, noise } from './height'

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
      const tuft = a * 0.31 + b * 0.18 + c * 0.12
      const trunk = !plan && Math.abs(x) < 0.04 - 0.029 * y && y < 0.7
      let edge: number, light: number
      if (plan) {
        const theta = Math.atan2(y * 2 - 1, x)
        const radius = Math.hypot(x, y * 2 - 1)
        edge = 0.84 + tuft - radius + (pine ? 0.081 * Math.sin(theta * 15 + radius * 7) : 0)
        light = 0.86 - radius * 0.36 + tuft
      } else if (pine) {
        const whorl = 12 * (y + 0.17 * Math.abs(x)) + a * 0.34
        const tips = Math.cos(2 * Math.PI * whorl)
        edge = Math.min(
          (y - 0.21) * 2.8 + 0.28 * x * x,
          (1 - y) * (1.06 + tips * 0.2) + tuft * 0.74 - Math.abs(x),
        )
        light = 0.29 + 0.5 * y + 0.105 * tips
      } else {
        edge = 0.87 + tuft - Math.hypot(x, (y - 0.593) * 2.25)
        light = 0.16 + 0.71 * y + 0.12 * x
      }
      const p = (j * size + i) * 4
      const value = 255 * T.MathUtils.clamp(light + 0.48 * a + 0.36 * b + 0.38 * c, 0.12, 1)
      const bark = trunk && edge < 0
      pixels[p] = bark ? 103 : value
      pixels[p + 1] = bark ? 48 : value
      pixels[p + 2] = bark ? 32 : value
      pixels[p + 3] = edge > 0 || trunk ? 255 : 0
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
export function foliage(pine: boolean, radius: number, centreY: number) {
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
  // Leaves scatter light to both sides, so shade the canopy as a volume
  // instead of lighting the three vertical planes separately.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      objectNormal=normalize(vec3(position.x,1.3,position.z));
    `,
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal*=faceDirection;
      diffuseColor.rgb*=1.27;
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
