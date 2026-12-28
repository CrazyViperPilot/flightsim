import * as T from 'three'
import { halfDepth, halfWidth } from './germany'
import { crossings, roadLine, type Crossing } from './crossings'
import { landClass } from './regionalCover'
import { airportCodes, airports, apronPlan, taxiOffset } from './airports'

// tools/countryside.py encodes points in 16 m steps from the NW corner.
// Index the paths once so a flight only rasterises its immediate vicinity.
const bin = 16000
export const extent = 25000
const resolution = 2000,
  metres = extent / resolution
const widths = [0, 0, 0, 0, 0, 13, 19, 34, 13, 24, 55, 110, 230, 0]
type Path = { kind: number; points: Uint16Array; order: number }
export function pathIndex(buffer: ArrayBuffer) {
  if (!buffer.byteLength || buffer.byteLength % 2)
    throw Error('Deutschland · Ungültige Landschaftsdaten')
  const values = new Uint16Array(buffer)
  const cells = new Map<number, Path[]>()
  for (let i = 0; i < values.length;) {
    const kind = values[i++],
      count = values[i++]
    if (!(kind > 0 && kind < widths.length && count > 0 && i + count * 2 <= values.length))
      throw Error('Deutschland · Ungültige Landschaftsdaten')
    const path = { kind, order: i, points: values.subarray(i, i + count * 2) }
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity
    for (let k = 0; k < count; k++) {
      const x = values[i++] * 16 - halfWidth,
        z = values[i++] * 16 - halfDepth
      if (values[i - 2] === 65535) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, z)
      bottom = Math.max(bottom, z)
    }
    for (let x = Math.floor(left / bin); x <= Math.floor(right / bin); x++)
      for (let z = Math.floor(top / bin); z <= Math.floor(bottom / bin); z++) {
        const key = z * 128 + x
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key)!.push(path)
      }
  }
  return (east: number, south: number) => {
    const paths = new Set<Path>()
    const radius = extent / 2 + 500
    for (let x = Math.floor((east - radius) / bin); x <= Math.floor((east + radius) / bin); x++)
      for (let z = Math.floor((south - radius) / bin); z <= Math.floor((south + radius) / bin); z++)
        for (const path of cells.get(z * 128 + x) ?? []) paths.add(path)
    return Array.from(paths).sort((a, b) => a.kind - b.kind || a.order - b.order)
  }
}

// Round the simplified polygon corners without moving the banks on long
// straight reaches. Rings are closed in the source and separated by 65535.
function shoreline(shape: Path2D, points: Uint16Array) {
  let start = 0
  for (let end = 0; end <= points.length; end += 2) {
    if (end < points.length && points[end] !== 65535) continue
    for (let i = start; i < end - 2; i += 2) {
      const x = points[i] * 16 - halfWidth,
        z = points[i + 1] * 16 - halfDepth
      const previous = i === start ? end - 4 : i - 2
      const dx = (points[previous] - points[i]) * 16,
        dz = (points[previous + 1] - points[i + 1]) * 16
      const tx = (points[i + 2] - points[i]) * 16,
        tz = (points[i + 3] - points[i + 1]) * 16
      const a = Math.min(0.29, 125 / Math.max(1, Math.hypot(dx, dz)))
      const b = Math.min(0.29, 125 / Math.max(1, Math.hypot(tx, tz)))
      if (i === start) shape.moveTo(x + a * dx, z + a * dz)
      else shape.lineTo(x + a * dx, z + a * dz)
      shape.quadraticCurveTo(x, z, x + b * tx, z + b * tz)
    }
    shape.closePath()
    start = end + 2
  }
}

function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c.getContext('2d', { willReadFrequently: true })!
}

// One fixed-resolution decal on the existing terrain triangles. R = broadleaf,
// dark red = conifer, green = grass, yellow = town, white = road, blue = water.
// The alpha channel fades out to the base map at the national boundary.
export function countryside(buffer: ArrayBuffer, cover: Uint8Array) {
  const nearby = pathIndex(buffer)
  const g = canvas(resolution),
    base = canvas(extent / 250)
  const map = new T.CanvasTexture(g.canvas)
  map.anisotropy = 4
  const centre = new T.Vector2()
  const origin = new T.Vector2()
  const sampleSize = 1080
  let pixels: Uint8ClampedArray
  function pixelIndex(x: number, z: number) {
    const i = Math.floor((x - centre.x) / metres + sampleSize / 2)
    const j = Math.floor((z - centre.y) / metres + sampleSize / 2)
    if (i < 0 || j < 0 || i >= sampleSize || j >= sampleSize) return -1
    const k = 4 * (i + j * sampleSize)
    return pixels[k + 3] < 160 ? -1 : k
  }
  const sample = (x: number, z: number) => {
    const k = pixelIndex(x, z)
    if (k < 0 || pixels[k + 2] > 24) return 0
    if (Math.abs(pixels[k + 1] - 210) < 8 && pixels[k] < 8) return 0 // reserved runway verge
    if (pixels[k] === 219 && pixels[k + 1] === 46) return 1
    if (pixels[k + 1] > 130) return pixels[k] > 175 ? 4 : 1
    return pixels[k] > 200 ? 2 : pixels[k] > 115 ? 3 : 0
  }
  const spans: Crossing[] = []
  function waterAt(x: number, z: number) {
    const k = pixelIndex(x, z)
    if (k < 0) return
    return pixels[k + 2] - Math.min(pixels[k], pixels[k + 1]) > 90
  }
  function update(east: number, south: number) {
    centre.set(east, south)
    origin.set(0.5 + east / (2 * halfWidth), 0.5 - south / (2 * halfDepth))
    const left = east - extent / 2,
      top = south - extent / 2
    g.resetTransform()
    g.clearRect(0, 0, resolution, resolution)
    const background = base.createImageData(base.canvas.width, base.canvas.height)
    for (let j = 0; j < base.canvas.height; j++)
      for (let i = 0; i < base.canvas.width; i++) {
        const kind = landClass(cover, left + i * 250 + 125, top + j * 250 + 125)
        if (kind === 3) continue
        const offset = (i + j * base.canvas.width) * 4
        background.data[offset] = kind === 1 ? 150 : kind === 2 ? 255 : 0
        background.data[offset + 1] = kind === 2 ? 255 : 0
        background.data[offset + 3] = 255
      }
    base.putImageData(background, 0, 0)
    g.drawImage(base.canvas, 0, 0, resolution, resolution)
    g.setTransform(1 / metres, 0, 0, 1 / metres, -left / metres, -top / metres)
    g.lineJoin = g.lineCap = 'round'
    const fills = ['#000', '#00ff00', '#ff0000', '#980000', '#ffff00']
    const water: { shape: Path2D; width: number }[] = []
    // The local land-use layer groups airport grounds with built-up areas.
    // Identify airport polygons by their runway midpoints in canvas pixels.
    const fields = airportCodes
      .flatMap((code) =>
        airports[code].strips.map(({ start, finish }) => ({
          x: ((start[0] + finish[0]) / 2 - left) / metres,
          y: ((start[1] + finish[1]) / 2 - top) / metres,
        })),
      )
      .filter((p) => p.x >= 0 && p.x < resolution && p.y >= 0 && p.y < resolution)
    const paths = nearby(east, south)
    for (const { kind, points } of paths) {
      const shape = new Path2D()
      if (kind === 13) {
        shoreline(shape, points)
        water.push({ shape, width: 0 })
        continue
      }
      const polygon = kind <= 4
      for (let i = 0; i < points.length; i += 2) {
        const x = points[i] * 16 - halfWidth,
          z = points[i + 1] * 16 - halfDepth
        if (points[i] === 65535) {
          shape.closePath()
          continue
        }
        if (!i || points[i - 2] === 65535) shape.moveTo(x, z)
        else if (!polygon && i + 2 < points.length)
          shape.quadraticCurveTo(
            x,
            z,
            (x + points[i + 2] * 16 - halfWidth) * 0.5,
            (z + points[i + 3] * 16 - halfDepth) * 0.5,
          )
        else shape.lineTo(x, z)
      }
      if (kind <= 4) {
        g.fillStyle = fills[kind]
        g.fill(shape, 'evenodd')
        if (kind === 4) {
          // Transport polygons may extend far beyond the airport along roads.
          for (const p of fields) {
            if (!g.isPointInPath(shape, p.x, p.y, 'evenodd')) continue
            g.save()
            g.clip(shape, 'evenodd')
            g.fillStyle = '#00d200'
            g.beginPath()
            g.arc(left + p.x * metres, top + p.y * metres, 3300, 0, Math.PI * 2)
            g.fill()
            g.restore()
          }
        }
      } else if (kind <= 7) {
        g.strokeStyle = '#fff'
        g.lineWidth = widths[kind]
        g.stroke(shape)
      } else {
        water.push({ shape, width: widths[kind] })
      }
    }
    // Draw the same pass for every path before the next colour, keeping
    // confluences open. Blue intensity encodes the shallow shelf at each bank.
    for (const [color, padding] of [
      ['#db2e00', 78],
      ['#000096', 32],
      ['#0000ff', 0],
    ] as const) {
      g.strokeStyle = g.fillStyle = color
      for (const { shape, width } of water) {
        if (!width && !padding) g.fill(shape, 'evenodd')
        else {
          g.lineWidth = width + (width && width < 50 ? padding * 0.36 : padding)
          g.stroke(shape)
        }
      }
    }
    // Keep tree crowns and ripples clear of the flattened runway approaches.
    g.strokeStyle = '#00d200'
    for (const code of airportCodes) {
      const { centre, half, position, length } = apronPlan(code)
      const reserve = (from: number, to: number, v: number, width: number) => {
        const a = position(from, v),
          b = position(to, v)
        g.lineWidth = width
        g.beginPath()
        g.moveTo(a.x, a.z)
        g.lineTo(b.x, b.z)
        g.stroke()
      }
      reserve(70, length - 70, taxiOffset / 2, 240)
      reserve(centre - half, centre + half, 265, 300)
      g.lineWidth = 220
      for (const { start, finish } of airports[code].strips) {
        g.beginPath()
        g.moveTo(start[0], start[1])
        g.lineTo(finish[0], finish[1])
        g.stroke()
      }
    }
    const offset = (resolution - sampleSize) / 2
    pixels = g.getImageData(offset, offset, sampleSize, sampleSize).data
    spans.length = 0
    for (const { kind, points } of paths) {
      if (kind < 5 || kind > 7) continue
      spans.push(...crossings(roadLine(points), widths[kind], { x: east, z: south }, waterAt))
    }
    map.needsUpdate = true
  }
  return { map, origin, update, sample, spans }
}
