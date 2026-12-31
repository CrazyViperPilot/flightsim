import { afterEach, expect, it, vi } from 'vitest'
import * as T from 'three'
import {
  copyProjection,
  depthMode,
  plainProjection,
  reverseCamera,
  reverseHeadsetCamera,
} from '../src/render/depth'

const near = 0.05,
  far = 60000
const depthAt = (camera: T.Camera, distance: number) =>
  new T.Vector3(3, -2, -distance).applyMatrix4(camera.projectionMatrix)

afterEach(() => vi.unstubAllGlobals())

it('runs from 1 at the near plane to 0 at the far plane', () => {
  const camera = new T.PerspectiveCamera(64, 1.6, near, far)
  reverseCamera(camera)
  expect(depthAt(camera, near).z).toBeCloseTo(1, 6)
  expect(depthAt(camera, far).z).toBeCloseTo(0, 9)
})

it('tells 5 cm apart at 10 km in a 32-bit float buffer', () => {
  const camera = new T.PerspectiveCamera(64, 1.6, near, far)
  reverseCamera(camera)
  const stored = (distance: number) => Math.fround(depthAt(camera, distance).z)
  expect(stored(10000)).toBeGreaterThan(stored(10000.05))
})

it('converts the asymmetric cameras of a headset once and keeps the field of view', () => {
  const eye = new T.PerspectiveCamera(50, 1, near, far)
  // WebXR delivers 32-bit matrices with depth from -1 to 1.
  const given = new Float32Array(
    new T.Matrix4().makePerspective(-0.06, 0.045, 0.05, -0.055, near, far).elements,
  )
  eye.projectionMatrix.fromArray(given)
  const before = depthAt(eye, 800)
  reverseHeadsetCamera(eye)
  const once = eye.projectionMatrix.clone()
  reverseHeadsetCamera(eye)
  expect(eye.projectionMatrix.equals(once)).toBe(true)
  expect(eye.reversedDepth).toBe(true)
  const after = depthAt(eye, 800)
  expect(after.x).toBeCloseTo(before.x, 9)
  expect(after.y).toBeCloseTo(before.y, 9)
  expect(depthAt(eye, near).z).toBeCloseTo(1, 6)
  expect(depthAt(eye, far).z).toBeCloseTo(0, 9)
  const identity = eye.projectionMatrix.clone().multiply(eye.projectionMatrixInverse).elements
  new T.Matrix4().elements.forEach((v, i) => expect(identity[i]).toBeCloseTo(v, 6))
})

it('gives shadow maps the same light matrix in both modes', () => {
  const sun = new T.OrthographicCamera(-50, 50, 40, -40, 1, 400)
  const plain = plainProjection(sun, new T.Matrix4())
  Object.assign(sun, { _reversedDepth: true })
  sun.updateProjectionMatrix()
  expect(sun.projectionMatrix.elements[10]).not.toBeCloseTo(plain.elements[10], 6)
  plainProjection(sun, new T.Matrix4()).elements.forEach((v, i) =>
    expect(v).toBeCloseTo(plain.elements[i], 9),
  )
})

it('hands the depth range on to a mirrored camera', () => {
  const view = new T.PerspectiveCamera(64, 1.6, near, far),
    mirror = new T.PerspectiveCamera()
  reverseCamera(view)
  copyProjection(view, mirror)
  expect(mirror.reversedDepth).toBe(true)
  expect(mirror.projectionMatrix.equals(view.projectionMatrix)).toBe(true)
})

function browser({ clip, vr, layers }: { clip: boolean; vr: boolean; layers: boolean }) {
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({
        getExtension: (name: string) => (name === 'EXT_clip_control' && clip ? {} : null),
      }),
    }),
  })
  vi.stubGlobal('navigator', { xr: { isSessionSupported: async () => vr } })
  vi.stubGlobal(
    'XRWebGLBinding',
    layers
      ? class {
          createProjectionLayer() {}
        }
      : undefined,
  )
}
it('falls back to the logarithmic buffer where the device lacks a part', async () => {
  browser({ clip: true, vr: true, layers: true })
  expect(await depthMode('')).toBe('reversed')
  expect(await depthMode('?depth=log')).toBe('logarithmic')
  browser({ clip: true, vr: false, layers: false })
  expect(await depthMode('')).toBe('reversed')
  browser({ clip: true, vr: true, layers: false })
  expect(await depthMode('')).toBe('logarithmic')
  browser({ clip: false, vr: true, layers: true })
  expect(await depthMode('')).toBe('logarithmic')
})
