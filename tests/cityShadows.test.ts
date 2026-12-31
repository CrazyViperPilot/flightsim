import * as T from 'three'
import { it, expect, vi } from 'vitest'
import { cityShadows } from '../src/world/cityShadows'
import { skylineLayer } from '../src/world/reflection'

function setup() {
  const shadows = cityShadows()
  const scene = new T.Scene()
  const district = { group: new T.Group(), elevation: 75, sunlight: { value: 0 } }
  const render = vi.fn()
  const renderer = {
    xr: { isPresenting: false },
    render,
    getRenderTarget: () => null,
    capabilities: { reversedDepthBuffer: false },
    setRenderTarget: vi.fn(),
    info: { render: { calls: 2, triangles: 27000 } },
  }
  const draw = (level = 0, wet = 0, quality: 'Balanced' | 'Ultra' | 'Performance' = 'Balanced') =>
    shadows.draw(renderer as unknown as T.WebGLRenderer, scene, quality, district, level, wet)
  const material = new T.MeshLambertMaterial()
  shadows.receive(material, district.sunlight)
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as Parameters<
    typeof material.onBeforeCompile
  >[0]
  material.onBeforeCompile(shader, renderer as unknown as T.WebGLRenderer)
  return { district, renderer, draw, scene, uniforms: shader.uniforms }
}

it('caches city-local sunlight through grid shifts, recapturing for evening and city changes', () => {
  const { district, renderer, draw, uniforms } = setup()
  expect(draw()).toEqual({ calls: 2, triangles: 27000 })
  const point = () =>
    district.group.position
      .clone()
      .add(new T.Vector3(105, 90, 120))
      .applyMatrix4(uniforms.cityLightMatrix.value)
  const day = point()
  district.group.position.set(-4010, -100, 255)
  expect(draw()).toBeUndefined()
  expect(point().distanceTo(day)).toBeLessThan(1e-8)
  draw(0.48)
  expect(point().distanceTo(day)).toBeGreaterThan(0.005)
  expect(renderer.render).toHaveBeenCalledTimes(2)
  draw(0.48, 1)
  expect(district.sunlight.value).toBeCloseTo(0.21)
  expect(renderer.render).toHaveBeenCalledTimes(2)
  district.group = new T.Group()
  draw(0.48)
  draw(0.48, 0, 'Ultra')
  expect(renderer.render).toHaveBeenCalledTimes(4)
  // Three sizes the depth texture's image on the first real GPU bind.
  expect(uniforms.cityDepth.value.renderTarget.width).toBe(3072)
})

it('disables direct city shadows for night, distant cities, performance mode and stereo', () => {
  const { district, renderer, draw } = setup()
  draw()
  expect(district.sunlight.value).toBe(1)
  draw(1)
  expect(district.sunlight.value).toBe(0)
  draw(0.48, 0, 'Performance')
  renderer.xr.isPresenting = true
  draw(0.48)
  renderer.xr.isPresenting = false
  district.group.position.z = 7000
  draw(0.48)
  expect(renderer.render).toHaveBeenCalledTimes(1)
  expect(district.sunlight.value).toBe(0)
})

it('restores render target and scene if a shadow pass fails and retries on the next frame', () => {
  const { renderer, scene, draw } = setup()
  const background = (scene.background = new T.Color(0x5577bb))
  renderer.render.mockImplementationOnce((scene, camera) => {
    expect(scene.overrideMaterial).toBeInstanceOf(T.MeshDepthMaterial)
    expect(camera.layers.mask).toBe(1 << skylineLayer)
    throw Error('interrupted')
  })
  expect(() => draw()).toThrow('interrupted')
  expect(scene.background).toBe(background)
  expect(scene.overrideMaterial).toBeNull()
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null)
  expect(draw()?.calls).toBe(2)
})
