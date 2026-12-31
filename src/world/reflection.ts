import * as T from 'three'
import type { Quality } from '../contracts'
import { copyProjection, isReversed } from '../render/depth'

// Reserved camera layer for urban silhouettes. Keep water, the aircraft,
// clouds and the rest of the country out of the reflection pass.
export const skylineLayer = 4
// Offshore turbines and lake ferries share the capture target with cities,
// but must never enter the city shadow pass.
export const surfaceLayer = 5

// Mirror through world Y = level, then flip local X to preserve handedness
// and front-face culling. Projective sampling below accounts for that flip.
export function reflectCamera(view: T.PerspectiveCamera, mirror: T.PerspectiveCamera, level: number) {
  view.updateWorldMatrix(true, false)
  mirror.matrixAutoUpdate = false
  mirror.matrix
    .makeScale(1, -1, 1)
    .setPosition(0, 2 * level, 0)
    .multiply(view.matrixWorld)
    .scale(flipX)
  mirror.updateMatrixWorld(true)
  copyProjection(view, mirror)
}
const flipX = new T.Vector3(-1, 1, 1)

export type ReflectionSurface = {
  layer?: number
  group: T.Object3D
  waterBounds: T.Box3
  elevation: number
  skylineStrength: { value: number }
}

export function cityReflection() {
  const mirror = new T.PerspectiveCamera()
  const clip = [new T.Plane(new T.Vector3(0, 1, 0))]
  const clear = new T.Color()
  // Only allocate GPU memory when water is visible and stereo is inactive.
  const target = new T.WebGLRenderTarget(1, 1)
  const uniforms = {
    skylineMap: { value: target.texture },
    skylineProjection: { value: new T.Matrix4() },
  }
  // Several cities can be resident at once. Only one water material may
  // sample the shared target, including on the frame we change cities.
  let previous: ReflectionSurface['skylineStrength'] | undefined
  const pos = new T.Vector3()
  const frustum = new T.Frustum()
  const bounds = new T.Box3()
  const projection = new T.Matrix4()
  function draw(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    view: T.PerspectiveCamera,
    quality: Quality,
    district: ReflectionSurface | undefined,
  ) {
    if (previous) previous.value = 0
    previous = district?.skylineStrength
    if (
      !district ||
      district.waterBounds.isEmpty() ||
      quality === 'Performance' ||
      renderer.xr.isPresenting
    )
      return
    const { group, elevation, waterBounds } = district
    mirror.layers.set(district.layer ?? skylineLayer)
    group.getWorldPosition(pos)
    // The terrain group follows the grid origin. Measure from the nearest
    // object bounds instead of the centre of a moving terrain tile.
    bounds.copy(waterBounds).translate(pos)
    const range =
      district.layer === surfaceLayer
        ? Math.hypot(
            T.MathUtils.clamp(0, bounds.min.x, bounds.max.x),
            T.MathUtils.clamp(0, bounds.min.z, bounds.max.z),
          )
        : Math.hypot(pos.x, pos.z)
    if (range >= 6100) return
    const level = pos.y + elevation
    reflectCamera(view, mirror, level)
    if (view.matrixWorld.elements[13] <= level + 1) return
    // Use the district's actual river/harbour extent and allow for relief.
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
      view.coordinateSystem,
      view.reversedDepth,
    )
    bounds.min.y = bounds.max.y = level
    bounds.expandByScalar(district.layer === surfaceLayer ? 240 : 50)
    if (!frustum.intersectsBox(bounds)) return
    const size = quality === 'Ultra' ? 768 : 448
    if (isReversed(renderer)) target.depthTexture ??= new T.DepthTexture(1, 1, T.FloatType)
    target.setSize(size, Math.max(128, Math.round(size / Math.max(1, view.aspect))))
    clip[0].constant = -level
    const oldTarget = renderer.getRenderTarget(),
      background = scene.background
    const oldAlpha = renderer.getClearAlpha(),
      planes = renderer.clippingPlanes
    renderer.getClearColor(clear)
    try {
      scene.background = null
      renderer.setRenderTarget(target)
      renderer.setClearColor(0, 0)
      renderer.clippingPlanes = clip
      renderer.render(scene, mirror)
      // Project group-local metres onto an approximate, level water surface.
      uniforms.skylineProjection.value
        .multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
        .multiply(offset.makeTranslation(pos.x, level, pos.z))
      district.skylineStrength.value = 1 - T.MathUtils.smoothstep(range, 4300, 6100)
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
    } finally {
      renderer.setRenderTarget(oldTarget)
      renderer.clippingPlanes = planes
      renderer.setClearColor(clear, oldAlpha)
      scene.background = background
    }
  }
  const offset = new T.Matrix4()
  return { uniforms, draw }
}
