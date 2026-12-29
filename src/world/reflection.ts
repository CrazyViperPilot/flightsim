import * as T from 'three'
import type { Quality } from '../contracts'

// Reserved camera layer for urban silhouettes. Keep water, the aircraft,
// clouds and the rest of the country out of the reflection pass.
export const skylineLayer = 4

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
  mirror.projectionMatrix.copy(view.projectionMatrix)
  mirror.projectionMatrixInverse.copy(view.projectionMatrixInverse)
  mirror.near = view.near
  mirror.far = view.far
}
const flipX = new T.Vector3(-1, 1, 1)

type District = {
  group: T.Group
  waterBounds: T.Box3
  elevation: number
  skylineStrength: { value: number }
}

export function cityReflection() {
  const mirror = new T.PerspectiveCamera()
  mirror.layers.set(skylineLayer)
  const clip = [new T.Plane(new T.Vector3(0, 1, 0))]
  const clear = new T.Color()
  // Only allocate GPU memory when a city is near and stereo is inactive.
  const target = new T.WebGLRenderTarget(1, 1)
  const uniforms = {
    skylineMap: { value: target.texture },
    skylineProjection: { value: new T.Matrix4() },
  }
  // Several cities can be resident at once. Only one water material may
  // sample the shared target, including on the frame we change cities.
  let previous: District['skylineStrength'] | undefined
  const pos = new T.Vector3()
  const frustum = new T.Frustum()
  const bounds = new T.Box3()
  const projection = new T.Matrix4()
  function draw(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    view: T.PerspectiveCamera,
    quality: Quality,
    district: District | undefined,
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
    group.getWorldPosition(pos)
    const range = Math.hypot(pos.x, pos.z)
    if (range >= 6100) return
    const level = pos.y + elevation
    reflectCamera(view, mirror, level)
    if (view.matrixWorld.elements[13] <= level + 1) return
    // Use the district's actual river/harbour extent and allow for relief.
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
    )
    bounds.copy(waterBounds).translate(pos).expandByScalar(50)
    bounds.min.y += elevation
    bounds.max.y += elevation
    if (!frustum.intersectsBox(bounds)) return
    const size = quality === 'Ultra' ? 768 : 448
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
      // Project city-local metres onto an approximate, level water surface.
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
