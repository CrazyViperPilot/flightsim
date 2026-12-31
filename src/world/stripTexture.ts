import * as T from 'three'

// Pixels copied from the canvas and sent to the GPU in one frame.
const quota = 200000
type Strips = { send: (renderer: T.WebGLRenderer) => void }
const waiting = new Set<Strips>()

/** Runs recorded canvas commands now. They would otherwise pile up until the first read. */
export function flushCanvas(context: CanvasRenderingContext2D) {
  context.getImageData(0, 0, 1, 1)
}
/** A canvas in main memory, for pictures that are read back in strips. */
export function paintCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true })!
}

// An RGBA8 texture filled from a canvas over several frames. Row 0 of the
// data is the lower edge (v = 0), row 0 of the canvas the upper one.
export function stripTexture(
  width: number,
  height: number,
  { anisotropy = 1, colorSpace = T.NoColorSpace as T.ColorSpace } = {},
) {
  const data = new Uint8Array(width * height * 4)
  const map = new T.DataTexture(data, width, height)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = anisotropy
  map.colorSpace = colorSpace
  // The full chain is allocated once and filled after the last strip.
  map.generateMipmaps = true
  map.mipmapsAutoUpdate = false
  const strip = Math.max(1, Math.floor(quota / width))
  let complete = false
  const strips: Strips = {
    send(renderer) {
      // A picture finished without a frame in between goes up in one piece.
      if (map.updateRanges.length === height) map.clearUpdateRanges()
      const gl = renderer.getContext() as WebGL2RenderingContext
      // three.js asks the GPU for these values unless it has set them before,
      // and that question waits for all outstanding work.
      for (const name of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS])
        renderer.state.pixelStorei(name, 0)
      renderer.initTexture(map)
      // The next strip joins the queue again. An abandoned picture never does.
      waiting.delete(strips)
      if (!complete) return
      const { __webglTexture: handle } = renderer.properties.get(map) as { __webglTexture: WebGLTexture }
      renderer.state.bindTexture(gl.TEXTURE_2D, handle)
      gl.generateMipmap(gl.TEXTURE_2D)
      renderer.state.unbindTexture()
    },
  }
  map.addEventListener('dispose', () => waiting.delete(strips))
  return {
    map,
    data,
    /** Copies the painted canvas. Yields true to end the frame. */
    *read(source: CanvasRenderingContext2D): Generator<true> {
      complete = false
      // An abandoned picture may have left strips behind.
      map.clearUpdateRanges()
      for (let top = 0; top < height; top += strip) {
        const rows = Math.min(strip, height - top)
        const pixels = source.getImageData(0, top, width, rows).data
        for (let j = 0; j < rows; j++) {
          const start = (height - 1 - top - j) * width * 4
          data.set(pixels.subarray(j * width * 4, (j + 1) * width * 4), start)
          map.addUpdateRange(start, width * 4)
        }
        map.needsUpdate = true
        waiting.add(strips)
        yield true
      }
      complete = true
      waiting.add(strips)
    },
  }
}

/** Call once per frame before drawing. */
export function sendStrips(renderer: T.WebGLRenderer) {
  for (const strips of waiting) strips.send(renderer)
}
