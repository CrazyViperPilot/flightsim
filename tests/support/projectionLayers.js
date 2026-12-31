// Browser script. IWER emulates the headset but not the WebXR layers API of
// the Quest browser. This adds one side-by-side projection layer backed by
// ordinary textures. `window.testLayer` holds the options the app asked for.
// A function in `window.testPicture` receives the next frame, bottom row first.
{
  const width = 1024,
    height = 512
  XRWebGLBinding.prototype.createProjectionLayer = function (init) {
    const gl = document.getElementById('flight').getContext('webgl2')
    const session = this._session
    window.testLayer = init
    const color = gl.createTexture()
    const before = gl.getParameter(gl.TEXTURE_BINDING_2D)
    gl.bindTexture(gl.TEXTURE_2D, color)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height)
    gl.bindTexture(gl.TEXTURE_2D, before)
    const source = gl.createFramebuffer()
    const frame = session.requestAnimationFrame.bind(session)
    session.requestAnimationFrame = (call) =>
      frame((time, xrFrame) => {
        call(time, xrFrame)
        if (!window.testPicture) return
        const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source)
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
        const pixels = new Uint8Array(width * height * 4)
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read)
        window.testPicture({ width, height, pixels: Array.from(pixels) })
        window.testPicture = undefined
      })
    const update = session.updateRenderState.bind(session)
    session.updateRenderState = ({ layers, ...state }) =>
      update(layers ? { ...state, baseLayer: new XRWebGLLayer(session, gl) } : state)
    return {
      color,
      textureWidth: width,
      textureHeight: height,
      ignoreDepthValues: init.depthFormat === 0,
      fixedFoveation: 0,
    }
  }
  XRWebGLBinding.prototype.getViewSubImage = (layer, view) => ({
    colorTexture: layer.color,
    depthStencilTexture: null,
    viewport: { x: view.eye === 'right' ? width / 2 : 0, y: 0, width: width / 2, height },
  })
}
