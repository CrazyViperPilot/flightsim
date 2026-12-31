import * as T from 'three'
import { stripTexture } from './stripTexture'

// A square map with two buffers. The visible one stays untouched while the
// next tile is painted, read back and uploaded in strips, south to north.
export function tileRaster(size: number) {
  const empty = new T.DataTexture(new Uint8Array(4), 1, 1)
  empty.needsUpdate = true
  type Side = ReturnType<typeof stripTexture>
  let front: Side | undefined, back: Side | undefined
  const uniform: { value: T.Texture } = { value: empty }
  return {
    uniform,
    get data() {
      return front?.data
    },
    get draft() {
      return back?.data
    },
    /** Copies the painted canvas into the hidden buffer. Yields true to end the frame. */
    *read(source: CanvasRenderingContext2D) {
      back ??= stripTexture(size, size, { anisotropy: 4 })
      yield* back.read(source)
    },
    /** Shows the hidden buffer, or an empty map where the tile has no content. */
    swap(filled = true) {
      if (!filled) uniform.value = empty
      else {
        ;[front, back] = [back, front]
        uniform.value = front!.map
      }
    },
  }
}
