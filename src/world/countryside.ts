import { paintMountains } from './mountainSites'
import { paintBerths } from './scenicSites'
import * as T from 'three'
import { halfDepth, halfWidth } from './germany'
import { crossings, roadLine, type Crossing } from './crossings'
import type { RouteLine } from './routeSections'
import { tileRaster } from './tileRaster'
import { flushCanvas } from './stripTexture'
import { landClass } from './regionalCover'
import { airportCodes, airports, apronPlan, taxiOffset } from './airports'

// tools/countryside.py encodes points in 16 m steps from the NW corner.
// Index the paths once so a flight only rasterises its immediate vicinity.
const bin = 16000
export const extent = 25000
const resolution = 2000,
  metres = extent / resolution
const widths = [0, 0, 0, 0, 0, 13, 19, 34, 13, 24, 55, 110, 230, 0, 0, 12, 0, 0, 0, 0]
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
    // Transport grounds (14) and rails (15) are painted before roads.
    const layer = (path: Path) =>
      path.kind === 19 ? 4.25 : path.kind === 14 ? 4.5 : path.kind === 15 ? 4.75 : path.kind
    return Array.from(paths).sort((a, b) => layer(a) - layer(b) || a.order - b.order)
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
  // One texel per 25 m. Additive channels keep intertidal flats even where
  // they overlap open sea. Only redraw when crossing a coastal tile.
  const coast = canvas(resolution / 2)
  const coastMap = tileRaster(resolution / 2)
  const map = tileRaster(resolution)
  const centre = new T.Vector2()
  const origin = new T.Vector2()
  const sampleSize = 1080
  let pixels = new Uint8Array()
  // The raster is stored south to north, positions count from the NW corner.
  const inset = (resolution - sampleSize) / 2
  function pixelIndex(x: number, z: number, data = pixels, east = centre.x, south = centre.y) {
    const i = Math.floor((x - east) / metres + sampleSize / 2)
    const j = Math.floor((z - south) / metres + sampleSize / 2)
    if (i < 0 || j < 0 || i >= sampleSize || j >= sampleSize) return -1
    const k = 4 * (inset + i + (resolution - 1 - inset - j) * resolution)
    return data[k + 3] < 160 ? -1 : k
  }
  // Distant skyline lots also need the outer band of the existing raster.
  // Leave the sample window for traffic, rivers and crossings unchanged.
  const residential = (x: number, z: number) => {
    const i = Math.floor((x - centre.x) / metres) + resolution / 2
    const j = Math.floor((z - centre.y) / metres) + resolution / 2
    if (i < 0 || j < 0 || i >= resolution || j >= resolution) return 0
    const k = 4 * (i + (resolution - 1 - j) * resolution)
    return pixels[k] > 175 && pixels[k + 1] > 130 && pixels[k + 2] <= 24 && pixels[k + 3] >= 160 ? 4 : 0
  }
  const sample = (x: number, z: number) => {
    const k = pixelIndex(x, z)
    if (k < 0 || pixels[k + 2] > 24) return 0
    if (Math.abs(pixels[k + 1] - 210) < 8 && pixels[k] < 8) return 0 // reserved transport grounds
    if (pixels[k] === 125 && pixels[k + 1] === 106) return 5 // industrial lot
    if (pixels[k] === 219 && pixels[k + 1] === 46) return 1
    if (pixels[k + 1] > 130) return pixels[k] > 175 ? 4 : 1
    return pixels[k] > 200 ? 2 : pixels[k] > 115 ? 3 : 0
  }
  const isWater = (data: Uint8Array, k: number) => data[k + 2] - Math.min(data[k], data[k + 1]) > 90
  type Routes = { spans: Crossing[]; roads: RouteLine[]; rails: RouteLine[] }
  let routes: Routes = { spans: [], roads: [], rails: [] }
  function paved(x: number, z: number) {
    const k = pixelIndex(x, z)
    return k >= 0 && Math.min(pixels[k], pixels[k + 1], pixels[k + 2]) > 100
  }
  function open(x: number, z: number) {
    const k = pixelIndex(x, z)
    return k >= 0 && pixels[k] < 70 && pixels[k + 2] < 30 && (pixels[k + 1] < 60 || pixels[k + 1] > 230)
  }
  // The unpainted black cells are arable. Exclude grass, paved surfaces,
  // woodland, water and the clear zones around runways.
  function arable(x: number, z: number) {
    const k = pixelIndex(x, z)
    return k >= 0 && pixels[k] + pixels[k + 1] + pixels[k + 2] === 0
  }
  function waterAt(x: number, z: number) {
    const k = pixelIndex(x, z)
    if (k >= 0) return isWater(pixels, k)
  }
  // Canvas commands are only recorded until something reads the pixels. Read
  // one regularly, or the first strip would pay for the entire drawing.
  let load = 0
  function* flush(context: CanvasRenderingContext2D, points: number): Generator<void> {
    load += points
    if (load < 1200) return
    load = 0
    flushCanvas(context)
    yield
  }
  // Paints a tile next to the visible one. The caller runs the steps over
  // several frames and then calls the returned function to show the result.
  function* prepare(east: number, south: number): Generator<boolean | void, () => void> {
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
    yield
    // Enlarging the coarse map is one slow command. Clip it into bands.
    for (let y = 0; y < resolution; y += 250) {
      g.save()
      g.beginPath()
      g.rect(0, y, resolution, 250)
      g.clip()
      g.drawImage(base.canvas, 0, 0, resolution, resolution)
      g.restore()
      yield* flush(g, Infinity)
    }
    g.setTransform(1 / metres, 0, 0, 1 / metres, -left / metres, -top / metres)
    g.lineJoin = g.lineCap = 'round'
    const fills = ['#000', '#00ff00', '#ff0000', '#980000', '#ffff00']
    const water: { shape: Path2D; width: number; points: number; sea?: boolean }[] = []
    const paths = nearby(east, south)
    yield
    const drawCoast = paths.some(({ kind }) => kind >= 16 && kind <= 18)
    if (drawCoast) {
      coast.resetTransform()
      coast.clearRect(0, 0, resolution / 2, resolution / 2)
      coast.globalCompositeOperation = 'lighter'
      coast.setTransform(0.5 / metres, 0, 0, 0.5 / metres, -left / (2 * metres), -top / (2 * metres))
    }
    yield
    for (const { kind, points } of paths) {
      const shape = new Path2D()
      if (kind === 13 || (kind >= 16 && kind <= 18)) {
        shoreline(shape, points)
        if (kind >= 16) {
          coast.fillStyle = kind === 16 ? '#f00' : kind === 17 ? '#0f0' : '#00f'
          coast.fill(shape, 'evenodd')
          if (kind === 17) {
            g.fillStyle = '#000'
            g.fill(shape, 'evenodd')
          }
        }
        if (kind <= 16) water.push({ shape, width: 0, sea: kind === 16, points: points.length })
        yield* flush(kind >= 16 ? coast : g, points.length)
        continue
      }
      const polygon = kind <= 4 || kind === 14 || kind === 19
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
      if (polygon) {
        g.fillStyle = kind === 14 ? '#00d200' : kind === 19 ? '#7d6a00' : fills[kind]
        g.fill(shape, 'evenodd')
      } else if (kind <= 7 || kind === 15) {
        g.strokeStyle = '#fff'
        g.lineWidth = widths[kind]
        g.stroke(shape)
      } else {
        water.push({ shape, width: widths[kind], points: points.length })
      }
      yield* flush(g, points.length)
    }
    // Draw the same pass for every path before the next colour, keeping
    // confluences open. Blue intensity encodes the shallow shelf at each bank.
    for (const [color, padding] of [
      ['#db2e00', 78],
      ['#000096', 32],
      ['#0000ff', 0],
    ] as const) {
      g.strokeStyle = g.fillStyle = color
      for (const { shape, width, sea, points } of water) {
        // The ocean shelf has its own sand and spray. Suppress the red
        // riparian scrub stroke that otherwise seeds trees in the surf.
        if (padding === 78) g.strokeStyle = sea ? '#000' : color
        if (!width && !padding) g.fill(shape, 'evenodd')
        else {
          g.lineWidth = width + (width && width < 50 ? padding * 0.36 : padding)
          g.stroke(shape)
        }
        yield* flush(g, points)
      }
    }
    paintBerths(g, east, south)
    paintMountains(g, east, south)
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
    yield
    yield* map.read(g)
    if (drawCoast) yield* coastMap.read(coast)
    const draft = map.draft!
    const next: Routes = { spans: [], roads: [], rails: [] }
    const wet = (x: number, z: number) => {
      const k = pixelIndex(x, z, draft, east, south)
      if (k >= 0) return isWater(draft, k)
    }
    for (const { kind, points, order } of paths) {
      if (kind !== 15 && (kind < 5 || kind > 7)) continue
      const line = roadLine(points)
      if (kind === 7) next.roads.push({ id: order, line })
      if (kind === 15) next.rails.push({ id: order, line })
      next.spans.push(...crossings(line, widths[kind], { x: east, z: south }, wet))
      yield
    }
    return () => {
      centre.set(east, south)
      origin.set(0.5 + east / (2 * halfWidth), 0.5 - south / (2 * halfDepth))
      map.swap()
      coastMap.swap(drawCoast)
      pixels = map.data!
      routes = next
    }
  }
  return {
    map: map.uniform,
    coastMap: coastMap.uniform,
    origin,
    prepare,
    get routes() {
      return routes
    },
    sample,
    residential,
    paved,
    open,
    arable,
    waterAt,
  }
}
