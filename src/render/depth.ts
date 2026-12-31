import * as T from 'three'

// Two ways to tell a 5 cm runway marking from the ground 10 km away.
//
// logarithmic: every fragment shader writes its own depth. Works everywhere,
//   but the GPU can no longer reject hidden pixels before shading them.
// reversed: near is 1, far is 0, stored as 32-bit float. As accurate, and the
//   depth test runs before shading. Needs EXT_clip_control and a float depth
//   buffer, which neither the canvas nor a headset layer offers. Both are
//   therefore drawn into targets with a depth buffer of their own.
export type DepthMode = 'reversed' | 'logarithmic'

type Internals = { _reversedDepth: boolean }

/** `?depth=log` keeps the logarithmic buffer, to compare both on a device. */
export async function depthMode(search = location.search): Promise<DepthMode> {
  if (new URLSearchParams(search).get('depth') === 'log') return 'logarithmic'
  const gl = document.createElement('canvas').getContext('webgl2')
  const able = !!gl?.getExtension('EXT_clip_control')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  if (!able) return 'logarithmic'
  // Without the layers API the headset brings a fixed 24-bit depth buffer.
  const layers =
    typeof XRWebGLBinding !== 'undefined' && 'createProjectionLayer' in XRWebGLBinding.prototype
  return !layers && (await headset()) ? 'logarithmic' : 'reversed'
}
async function headset() {
  try {
    return !!(await navigator.xr?.isSessionSupported('immersive-vr'))
  } catch {
    return false
  }
}

export const isReversed = (renderer: T.WebGLRenderer) => renderer.capabilities.reversedDepthBuffer

/** Switches a camera before its first frame, so code reading its matrix never sees the old range. */
export function reverseCamera(camera: T.PerspectiveCamera) {
  ;(camera as unknown as Internals)._reversedDepth = true
  camera.updateProjectionMatrix()
}
/** Copies the projection and its depth range from another camera. */
export function copyProjection(from: T.PerspectiveCamera, to: T.PerspectiveCamera) {
  ;(to as unknown as Internals)._reversedDepth = from.reversedDepth
  to.projectionMatrix.copy(from.projectionMatrix)
  to.projectionMatrixInverse.copy(from.projectionMatrixInverse)
  to.near = from.near
  to.far = from.far
}

const flip = new T.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -2, 1, 0, 0, 0, 1)
/** Projection with depth from -1 (near) to 1 (far), whatever range the camera uses. */
export function plainProjection(camera: T.Camera, result: T.Matrix4) {
  result.copy(camera.projectionMatrix)
  return camera.reversedDepth ? result.premultiply(flip) : result
}

/** Replaces the depth range of a matrix supplied by WebXR. Horizontal terms stay as they are. */
export function reverseHeadsetCamera(camera: T.PerspectiveCamera) {
  ;(camera as unknown as Internals)._reversedDepth = true
  const m = camera.projectionMatrix.elements,
    { near, far } = camera
  // The original range has -1 or less here, the reversed one a small positive value.
  if (m[10] > 0) return
  m[10] = near / (far - near)
  m[14] = (far * near) / (far - near)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

// three.js r188 neither reverses the cameras of a headset nor lets the caller
// choose the depth format of the layer.
function prepareHeadset(renderer: T.WebGLRenderer) {
  const { xr } = renderer
  const update = xr.updateCamera.bind(xr)
  xr.updateCamera = (camera) => {
    update(camera)
    const head = xr.getCamera()
    for (const view of [...head.cameras, head, camera]) reverseHeadsetCamera(view)
  }
  const get = xr.getBinding.bind(xr)
  const known = new WeakSet<object>()
  xr.getBinding = () => {
    const binding = get()
    if (known.has(binding)) return binding
    known.add(binding)
    const create = binding.createProjectionLayer.bind(binding)
    // The compositor would misread reversed depth. Ask for a layer without.
    binding.createProjectionLayer = (init) => {
      try {
        return create({ ...init, depthFormat: 0 })
      } catch {
        return create(init)
      }
    }
    return binding
  }
  type Attach = (target: T.WebGLRenderTarget, color: WebGLTexture, depth?: WebGLTexture) => void
  const internals = renderer as unknown as { setRenderTargetTextures: Attach }
  const attach = internals.setRenderTargetTextures.bind(renderer)
  internals.setRenderTargetTextures = (target, color, depth) => {
    if (target.depthTexture) {
      target.resolveDepthBuffer = false
      target.depthTexture.type = T.FloatType
    }
    attach(target, color, depth)
  }
}

/**
 * Stands in for the canvas while the reversed buffer is active. Colours are
 * stored as on the canvas, so blending gives the same result.
 */
export function canvasTarget(renderer: T.WebGLRenderer) {
  prepareHeadset(renderer)
  const target = new T.WebGLRenderTarget(1, 1, {
    samples: 4,
    colorSpace: renderer.outputColorSpace as T.ColorSpace,
    depthTexture: new T.DepthTexture(1, 1, T.FloatType),
    resolveDepthBuffer: false,
  })
  // Makes three.js write display colours, as it does for a headset.
  Object.assign(target, { isXRRenderTarget: true })
  // No sRGB decoding on reading, and the same format as the antialiased buffer.
  target.texture.internalFormat = 'RGBA8'
  const size = new T.Vector2()
  const camera = new T.OrthographicCamera()
  const quad = new T.Mesh(
    new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    ),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { picture: { value: target.texture } },
      vertexShader: `varying vec2 at;
        void main(){at=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 at;uniform sampler2D picture;
        void main(){gl_FragColor=vec4(texture2D(picture,at).rgb,1.);}`,
    }),
  )
  quad.frustumCulled = false
  const stage = new T.Scene()
  stage.add(quad)
  return {
    texture: target.texture,
    /** Call at the start of a frame. A headset supplies its own target. */
    begin() {
      if (renderer.xr.isPresenting) return
      renderer.getDrawingBufferSize(size)
      target.setSize(size.x, size.y)
      renderer.setRenderTarget(target)
    },
    /** Copies the finished picture to the canvas. */
    present() {
      if (renderer.xr.isPresenting) return
      renderer.setRenderTarget(null)
      renderer.render(stage, camera)
    },
  }
}
