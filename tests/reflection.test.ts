import { expect, test, vi } from 'vitest'
import * as T from 'three'
import {
  cityReflection,
  reflectCamera,
  skylineLayer,
  surfaceLayer,
  type ReflectionSurface,
} from '../src/world/reflection'
import { blockGeometry } from '../src/world/districtBlocks'

test('reflected landmarks follow a banked cockpit through the water plane', () => {
  const rig = new T.Group()
  const view = new T.PerspectiveCamera(54, 1.8, 0.1, 20000)
  const mirror = new T.PerspectiveCamera()
  rig.add(view)
  rig.position.set(13, 30, -40)
  view.position.set(0.4, 1.1, -2)
  const level = -105
  const point = new T.Vector3(85, 60, -900)
  for (const roll of [0, 0.8, Math.PI]) {
    rig.rotation.set(0.13, -0.41, roll, 'YXZ')
    reflectCamera(view, mirror, level)
    const actual = point.clone().project(mirror)
    const expected = point
      .clone()
      .setY(2 * level - point.y)
      .project(view)
    expect(actual.x).toBeCloseTo(-expected.x, 8)
    expect(actual.y).toBeCloseTo(expected.y, 8)
    expect(actual.z).toBeCloseTo(expected.z, 8)
    expect(mirror.matrixWorld.determinant()).toBeCloseTo(1)
  }
})

function setup() {
  const scene = new T.Scene()
  const view = new T.PerspectiveCamera(60, 2, 0.1, 20000)
  const district: ReflectionSurface = {
    group: new T.Group(),
    elevation: 25,
    skylineStrength: { value: 0 },
    waterBounds: new T.Box3(new T.Vector3(-500, 0, -80), new T.Vector3(500, 0, 80)),
  }
  district.group.position.set(0, -200, -1200)
  const reflection = cityReflection()
  const render = vi.fn()
  const setRenderTarget = vi.fn()
  const renderer = {
    render,
    setRenderTarget,
    xr: { isPresenting: false },
    info: { render: { calls: 2, triangles: 42 } },
    clippingPlanes: [],
    getRenderTarget: () => null,
    capabilities: { reversedDepthBuffer: false },
    getClearAlpha: () => 1,
    getClearColor: (c: T.Color) => c.set(0x334455),
    setClearColor: vi.fn(),
  }
  function draw(quality: 'Balanced' | 'Ultra' | 'Performance' = 'Balanced') {
    return reflection.draw(renderer as unknown as T.WebGLRenderer, scene, view, quality, district)
  }
  return { draw, scene, view, district, renderer, uniforms: reflection.uniforms }
}

test('the pass selects only the skyline and restores renderer state even after a failure', () => {
  const { draw, scene, district, renderer, uniforms } = setup()
  const background = (scene.background = new T.Color(0x99ccdd))
  const planes = renderer.clippingPlanes
  renderer.render.mockImplementation((_scene, camera: T.PerspectiveCamera) => {
    expect(camera.layers.mask).toBe(1 << skylineLayer)
    expect(renderer.clippingPlanes).toEqual([new T.Plane(new T.Vector3(0, 1, 0), 175)])
    expect(scene.background).toBeNull()
  })
  expect(draw()).toEqual({ calls: 2, triangles: 42 })
  expect(uniforms.skylineMap.value.image).toMatchObject({ width: 448 })
  expect(district.skylineStrength.value).toBe(1)
  renderer.render.mockImplementationOnce(() => {
    throw Error('interrupted')
  })
  expect(() => draw('Ultra')).toThrow('interrupted')
  expect(uniforms.skylineMap.value.image).toMatchObject({ width: 768 })
  expect(district.skylineStrength.value).toBe(0)
  expect(scene.background).toBe(background)
  expect(renderer.clippingPlanes).toBe(planes)
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null)
  expect(renderer.setClearColor).toHaveBeenLastCalledWith(new T.Color(0x334455), 1)
})

test('skip invisible water, distant cities, performance mode and headset views', () => {
  const { draw, view, district, renderer } = setup()
  district.group.position.z = -5200
  draw()
  expect(district.skylineStrength.value).toBeCloseTo(0.5)
  draw('Performance')
  expect(district.skylineStrength.value).toBe(0)
  renderer.xr.isPresenting = true
  draw()
  renderer.xr.isPresenting = false
  district.group.position.z = -6100
  draw()
  district.group.position.z = -1200
  view.rotation.y = Math.PI
  draw()
  view.rotation.y = 0
  view.position.y = -176
  draw()
  view.position.y = 0
  district.waterBounds.makeEmpty()
  draw()
  expect(renderer.render).toHaveBeenCalledTimes(1)
})

test('switching cities stops the old waterfront sampling the shared reflection', () => {
  const { draw, district } = setup()
  draw()
  const old = district.skylineStrength
  district.skylineStrength = { value: 0 }
  draw()
  expect(old.value).toBe(0)
  expect(district.skylineStrength.value).toBe(1)
})

test('district walls and roof triangles face outwards', () => {
  const { position, normal } = blockGeometry().attributes
  expect(position.count).toBe(14 * 3)
  for (let i = 0; i < position.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(position, i)
    const n = new T.Vector3().fromBufferAttribute(normal, i)
    expect(p.dot(n)).toBeGreaterThan(0)
    if (i >= 24) expect(n.y).toBeGreaterThan(0)
  }
})

test('reflects lake objects on a separate layer across terrain tile changes', () => {
  const { draw, district, renderer, uniforms } = setup()
  district.layer = surfaceLayer
  district.waterBounds.setFromPoints([new T.Vector3(0, 25, 0)])
  draw()
  expect(renderer.render.mock.calls[0][1].layers.mask).toBe(1 << surfaceLayer)
  const before = new T.Vector3().applyMatrix4(uniforms.skylineProjection.value)
  district.group.position.z -= 8000
  district.waterBounds.translate(new T.Vector3(0, 0, 8000))
  draw()
  const after = new T.Vector3(0, 0, 8000).applyMatrix4(uniforms.skylineProjection.value)
  expect(after.distanceTo(before)).toBeLessThan(1e-8)
  expect(district.skylineStrength.value).toBe(1)
  district.waterBounds.makeEmpty()
  draw()
  expect(district.skylineStrength.value).toBe(0)
  expect(renderer.render).toHaveBeenCalledTimes(2)
})
