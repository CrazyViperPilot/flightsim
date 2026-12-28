import { airportCodes, airports } from '../world/airports'
import { halfWidth, halfDepth, cities } from '../world/germany'
import { riverAxis, terrainHeight } from '../world/height'
import type { FlightState } from '../contracts'
import { valley, type Point } from '../missions/valley'

export const span = 64000
type Position = Pick<FlightState, 'x' | 'z'>
export function offset(s: Position, x: number, z: number, range: number) {
  const k = 151 / (1852 * range)
  return [(x - s.x) * k, (z - s.z) * k] as const
}
// The top edge of the chart is north (-Z), matching the HSD runway symbol.
// A single height sample per 100 m cell supplies both the tint and hillshade.
export function terrainChart() {
  const map = document.createElement('canvas')
  const size = 640
  map.width = map.height = size
  const g = map.getContext('2d')!
  const raster = g.createImageData(size, size)
  const above = new Float32Array(size)
  const bands = [0x214038, 0x34563f, 0x495d3e, 0x666344, 0x71664e, 0x807566, 0x9ca49a]
  for (let row = 0; row < size; row++) {
    const z = ((row + 0.5) / size - 0.5) * span
    let west = 0
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) / size - 0.5) * span
      const h = terrainHeight(x, z)
      const hill = Math.min(1.35, Math.max(0.55, 1 + (h * 2 - west - above[col]) / 480))
      west = above[col] = h
      const tone = h < 0 ? 0x0d354f : bands[Math.min(bands.length - 1, Math.floor(h / 300))]
      const index = (row * size + col) * 4
      raster.data[index] = (tone >> 16) * hill
      raster.data[index + 1] = ((tone >> 8) & 255) * hill
      raster.data[index + 2] = (tone & 255) * hill
      raster.data[index + 3] = 255
    }
  }
  g.putImageData(raster, 0, 0)
  g.beginPath()
  for (let z = -2100; z >= -13800; z -= 50)
    g.lineTo(size * (0.5 + riverAxis(z) / span), size * (0.5 + z / span))
  g.lineWidth = 1.6
  g.strokeStyle = '#4ab2d1'
  g.stroke()
  return map
}

export function paintChart(
  g: CanvasRenderingContext2D,
  map: HTMLCanvasElement,
  s: Position,
  range: number,
  gate?: Point,
  germany?: HTMLImageElement,
) {
  const width = germany ? halfWidth * 2 : span,
    depth = germany ? halfDepth * 2 : span
  const [left, top] = offset(s, -width / 2, -depth / 2, range)
  const scale = 151 / (1852 * range)
  g.drawImage(germany ?? map, left, top, width * scale, depth * scale)
  if (germany) {
    g.fillStyle = '#061d2890'
    g.fillRect(-151, -151, 302, 302)
    g.strokeStyle = '#adf6ff'
    g.lineWidth = 3
    for (const code of airportCodes) {
      const strips = airports[code].strips
      const [x, z] = strips[0].start
      if (Math.hypot(s.x - x, s.z - z) > range * 1852 + 6000) continue
      for (const { start, finish } of strips) {
        const [u, v] = offset(s, start[0], start[1], range)
        const [a, b] = offset(s, finish[0], finish[1], range)
        g.beginPath()
        g.moveTo(u, v)
        g.lineTo(a, b)
        g.stroke()
      }
    }
    g.fillStyle = '#ffcb6b'
    for (const [x, z] of Object.values(cities)) {
      const [u, v] = offset(s, x, z, range)
      if (Math.hypot(u, v) < 150) g.fillRect(u - 3, v - 3, 6, 6)
    }
  }
  const step = (151 * (range <= 5 ? 1 : range <= 10 ? 2 : range <= 20 ? 5 : 10)) / range
  g.strokeStyle = '#92dcba49'
  g.lineWidth = 1
  g.beginPath()
  for (let p = step; p < 151; p += step)
    for (const d of [p, -p]) {
      g.moveTo(d, -151)
      g.lineTo(d, 151)
      g.moveTo(-151, d)
      g.lineTo(151, d)
    }
  g.stroke()
  if (!gate) return
  const [dx, dy] = offset(s, gate[0], gate[2], range)
  g.strokeStyle = '#62e5ff'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(dx, dy)
  g.stroke()
  g.beginPath()
  g.moveTo(dx, dy)
  for (const [x, , z] of valley) if (z < gate[2]) g.lineTo(...offset(s, x, z, range))
  g.setLineDash([6, 5])
  g.stroke()
  g.setLineDash([])
  g.strokeStyle = '#ffae49'
  g.lineWidth = 4
  g.beginPath()
  g.arc(dx, dy, 9, 0, Math.PI * 2)
  g.stroke()
}
