import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import aerialShader from '../src/world/aerial.glsl?raw'
import { sampleCount } from '../src/world/germany'
import { skyDome } from '../src/world/sky'
import skyShader from '../src/world/sky.glsl?raw'
import { tileGrids } from '../src/world/tileGrid'

// Ground and sky meet at the edge of the loaded tiles, 36 km out. Both shaders
// have to agree on the colour there, in display values.
const block = /\/\/ Beyond the tiles\.[^\n]*\n([\s\S]*?)\/\/ End beyond\./
const beyond = (source: string) => {
  const found = source.match(block)
  if (!found) throw Error('No block')
  return found[1].replace(/\s+/g, ' ')
}
const share = (eye: number, slope: number, tall = 1) => {
  const found = beyond(skyShader).match(/float reach=([^;]+);/)!
  return new Function('eye', 'slope', 'tall', 'exp', 'max', 'return ' + found[1])(
    eye,
    slope,
    tall,
    Math.exp,
    Math.max,
  ) as number
}

it('paints the land beyond the tiles alike on the ground and in the sky', () => {
  expect(beyond(aerialShader)).toBe(beyond(skyShader))
})

it('leaves a narrow bright band at the horizon and distant land below it', () => {
  const height = 9500
  const edge = height / Math.hypot(height, 33000)
  expect(share(height, edge)).toBeGreaterThan(0.6)
  expect(share(height, 0.14)).toBeGreaterThan(0.4)
  // Within two degrees of the horizon only the haze remains.
  expect(share(height, 0.03)).toBeLessThan(0.1)
  for (let s = 0.01; s < 0.3; s += 0.01) expect(share(height, s + 0.01)).toBeGreaterThan(share(height, s))
  // Low down and in bad weather the haze closes as before.
  expect(share(height, edge, 0)).toBe(0)
})

it('hides the edge of the tiles in the haze at every altitude', () => {
  const end = aerialShader.match(/farFog=max\(farFog,smoothstep\([^;]*?,([\d.]+),length\(toEye\.xz\)\)\)/)!
  // The grid reaches 36 km and follows in steps of a kilometre.
  expect(Number(end[1])).toBeLessThanOrEqual(34000)
})

it('shows distant land only above the country, not above the training area', () => {
  const load = T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load = () => new T.Texture()
  try {
    const scene = new T.Scene()
    const sky = skyDome()
    const country = (sky.mesh.material as T.ShaderMaterial).uniforms.country
    scene.add(new T.Mesh(new T.PlaneGeometry()), sky.mesh)
    sky.update(0, 9500, 0, 0)
    expect(country.value).toBe(0)
    const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)
    expect(heights.length).toBe(sampleCount)
    const grids = tileGrids(heights)
    const steps = grids.build(79000, -81000, grids.initial)
    let step = steps.next()
    while (!step.done) step = steps.next()
    const ground = new T.Mesh(step.value.geometry)
    scene.add(ground)
    sky.update(0, 9500, 0, 1)
    expect(country.value).toBe(1)
    ground.visible = false
    sky.update(0, 9500, 0, 2)
    expect(country.value).toBe(0)
  } finally {
    T.TextureLoader.prototype.load = load
  }
})
