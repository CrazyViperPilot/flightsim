import { expect, it } from 'vitest'
import type * as T from 'three'
import { sendStrips, stripTexture } from '../src/world/stripTexture'

const size = 600
const source = {
  getImageData: (_x: number, _y: number, w: number, h: number) => ({
    data: new Uint8ClampedArray(w * h * 4),
  }),
} as unknown as CanvasRenderingContext2D

// Counts uploads and finished mipmap chains, like three.js clears sent ranges.
function recorder() {
  const log: string[] = []
  const renderer = {
    getContext: () => ({ generateMipmap: () => log.push('mipmaps') }),
    initTexture(map: T.Texture) {
      log.push('rows ' + (map.updateRanges.length || 'all'))
      map.clearUpdateRanges()
    },
    properties: { get: () => ({}) },
    state: { pixelStorei() {}, bindTexture() {}, unbindTexture() {} },
  } as unknown as T.WebGLRenderer
  return { log, frame: () => sendStrips(renderer) }
}

it('sends one strip per frame and the mipmaps once at the end', () => {
  const { log, frame } = recorder()
  for (const _ of stripTexture(size, size).read(source)) frame()
  frame()
  frame()
  expect(log.filter((entry) => entry === 'mipmaps')).toHaveLength(1)
  expect(log.slice(0, 2)).toEqual(['rows 333', 'rows 267'])
  expect(log.at(-1)).toBe('mipmaps')
})

it('sends a picture finished within one frame in one piece', () => {
  const { log, frame } = recorder()
  for (const _ of stripTexture(size, size).read(source));
  frame()
  expect(log).toEqual(['rows all', 'mipmaps'])
})

it('forgets an abandoned picture', () => {
  const { log, frame } = recorder()
  stripTexture(size, size).read(source).next()
  frame()
  const sent = log.length
  frame()
  expect(sent).toBe(1)
  expect(log).toHaveLength(sent)
})
