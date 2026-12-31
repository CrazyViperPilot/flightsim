import * as T from 'three'

// Rows copied from the canvas and sent to the GPU in one frame.
const strip = 100

// A square RGBA8 map with two buffers. The visible one stays untouched while
// the next tile is painted, read back and uploaded in strips. Row 0 of the
// data is the southern edge (v = 0), row 0 of the canvas the northern one.
export function tileRaster(size: number) {
  const empty = new T.DataTexture(new Uint8Array(4), 1, 1)
  empty.needsUpdate = true
  type Side = { data: Uint8Array<ArrayBuffer>; map: T.DataTexture; pending: boolean; complete: boolean }
  let front: Side | undefined, back: Side | undefined
  const uniform: { value: T.Texture } = { value: empty }
  function side(): Side {
    const data = new Uint8Array(size * size * 4)
    const map = new T.DataTexture(data, size, size)
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.anisotropy = 4
    // The full chain is allocated once and filled after the last strip.
    map.generateMipmaps = true
    map.mipmapsAutoUpdate = false
    return { data, map, pending: false, complete: false }
  }
  return {
    uniform,
    get data() {
      return front?.data
    },
    get draft() {
      return back?.data
    },
    /** Copies the painted canvas into the hidden buffer. Yields true to end the frame. */
    *read(source: CanvasRenderingContext2D): Generator<boolean | void> {
      const next = (back ??= side())
      next.complete = false
      // An abandoned tile may have left strips behind.
      next.map.clearUpdateRanges()
      for (let top = 0; top < size; top += strip) {
        const rows = Math.min(strip, size - top)
        const pixels = source.getImageData(0, top, size, rows).data
        for (let j = 0; j < rows; j++) {
          const start = (size - 1 - top - j) * size * 4
          next.data.set(pixels.subarray(j * size * 4, (j + 1) * size * 4), start)
          next.map.addUpdateRange(start, size * 4)
        }
        next.map.needsUpdate = next.pending = true
        yield true
      }
      next.complete = true
    },
    /** Shows the hidden buffer, or an empty map where the tile has no content. */
    swap(filled = true) {
      if (!filled) uniform.value = empty
      else {
        ;[front, back] = [back, front]
        uniform.value = front!.map
      }
    },
    /** Sends finished strips to the GPU, also for the map that is not visible yet. */
    upload(renderer: T.WebGLRenderer) {
      for (const entry of [front, back]) {
        if (!entry?.pending) continue
        const { map } = entry
        // A tile finished without a frame in between goes up in one piece.
        if (map.updateRanges.length === size) map.clearUpdateRanges()
        renderer.initTexture(map)
        if (!entry.complete) continue
        const gl = renderer.getContext()
        const { __webglTexture: handle } = renderer.properties.get(map) as {
          __webglTexture: WebGLTexture
        }
        renderer.state.bindTexture(gl.TEXTURE_2D, handle)
        gl.generateMipmap(gl.TEXTURE_2D)
        renderer.state.unbindTexture()
        entry.pending = false
      }
    },
  }
}
