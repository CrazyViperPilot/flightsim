import { airportCodes, airports } from '../world/airports'
import { halfWidth, halfDepth } from '../world/germany'
import { riverAxis, terrainHeight } from '../world/height'
import type { FlightState } from '../contracts'
import { valley, type Point } from '../missions/valley'
import type { MapView } from './scope'
import type { Group, Steerpoint } from './ufc'

export const span = 64000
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

const size = 768
/** What the darkening over the chart covers, by contrast of the screen. */
const veils = { germany: [0.3, 0.43, 0.56, 0.68, 0.8], valley: [0, 0.12, 0.25, 0.42, 0.6] }
type Symbols = {
  map: MapView
  range: number
  /** Show the terrain. */
  chart: boolean
  /** Show the training runway. */
  runway: boolean
  contrast: number
  gate?: Point
  germany?: HTMLImageElement
  points: readonly Steerpoint[]
  /** Changes with `points`. */
  places: number
}

/**
 * Chart, runways, towns, steerpoints and route in one picture with north up. It
 * reaches further than the scope and is drawn anew only once the aircraft has
 * left its middle, or after a change. In between it is moved and turned.
 */
export function mapLayer() {
  const terrain = terrainChart()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  let known = ''
  let middle = { x: 0, z: 0 }

  function render({ map, range, chart, runway, contrast, gate, germany, points }: Symbols) {
    const { scale } = map
    const half = size / 2
    const at = (x: number, z: number) =>
      [half + (x - middle.x) * scale, half + (z - middle.z) * scale] as const
    const seen = (u: number, v: number) => u > -20 && v > -20 && u < size + 20 && v < size + 20
    g.clearRect(0, 0, size, size)
    if (chart) {
      const width = germany ? halfWidth * 2 : span,
        depth = germany ? halfDepth * 2 : span
      g.drawImage(germany ?? terrain, ...at(-width / 2, -depth / 2), width * scale, depth * scale)
      g.fillStyle = `rgba(6,29,40,${veils[germany ? 'germany' : 'valley'][contrast]})`
      g.fillRect(0, 0, size, size)
    }
    g.lineCap = 'butt'
    g.strokeStyle = '#adf6ff'
    g.lineWidth = 3
    if (germany)
      for (const code of airportCodes)
        for (const { start, finish } of airports[code].strips) {
          const from = at(start[0], start[1])
          if (!seen(...from)) continue
          g.beginPath()
          g.moveTo(...from)
          g.lineTo(...at(finish[0], finish[1]))
          g.stroke()
        }
    else if (runway) {
      const [u, v] = at(0, 0)
      const length = Math.max(8, 1500 * scale)
      g.fillStyle = '#ffca64'
      g.fillRect(u - 5, v - length, 10, 2 * length)
    }
    if (gate) {
      const next = valley.indexOf(gate)
      g.strokeStyle = '#62e5ff'
      g.setLineDash([6, 5])
      g.beginPath()
      for (const [x, , z] of valley.slice(Math.max(0, next))) g.lineTo(...at(x, z))
      g.stroke()
      g.setLineDash([])
    }
    for (const { group, x, z } of points) {
      const [u, v] = at(x, z)
      if (seen(u, v)) symbol(g, group, u, v, range)
    }
    if (gate) {
      g.strokeStyle = '#ffae49'
      g.lineWidth = 4
      g.beginPath()
      g.arc(...at(gate[0], gate[2]), 10, 0, Math.PI * 2)
      g.stroke()
    }
  }

  /** Draws the layer around the centre of the scope, which is the origin of `to`. */
  return (to: CanvasRenderingContext2D, s: Pick<FlightState, 'x' | 'z'>, symbols: Symbols) => {
    const { map, range, chart, runway, contrast, gate, germany, places } = symbols
    const key = [range, chart, runway, contrast, gate, !!germany, places].join()
    const reach = Math.hypot(s.x - middle.x, s.z - middle.z) * map.scale
    // From the aircraft to the far rim it takes up to 1.6 radii.
    if (key !== known || reach > size / 2 - 1.6 * map.radius - 4) {
      known = key
      middle = { x: s.x, z: s.z }
      render(symbols)
    }
    to.save()
    to.beginPath()
    to.arc(0, 0, map.radius, 0, Math.PI * 2)
    to.clip()
    to.translate(...map.own)
    to.rotate(map.turn)
    to.drawImage(
      canvas,
      (middle.x - s.x) * map.scale - size / 2,
      (middle.z - s.z) * map.scale - size / 2,
    )
    to.restore()
  }
}

/** Symbols look the same from every side, because the map turns. */
function symbol(g: CanvasRenderingContext2D, group: Group, u: number, v: number, range: number) {
  const dot = (r: number, fill?: string) => {
    g.beginPath()
    g.arc(u, v, r, 0, Math.PI * 2)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    } else g.stroke()
  }
  g.lineWidth = 2.5
  // Towns lie close together in the wide ranges.
  const far = range > 10
  switch (group) {
    case 'CITY':
      g.fillStyle = '#ffcb6b'
      g.fillRect(u - 4, v - 4, 8, 8)
      break
    case 'AIRPORT':
      g.strokeStyle = '#adf6ff'
      dot(far ? 6 : 9)
      break
    case 'SITE':
    case 'PLACE':
      dot(5, '#d6b4ff')
      break
    case 'RING':
      g.strokeStyle = '#62e5ff'
      dot(far ? 4 : 6)
      break
    case 'NAV':
      dot(4, '#85ff9c')
      break
    case 'TARGET':
      dot(far ? 3 : 5, '#ff7b66')
      break
    case 'MARK':
      g.strokeStyle = '#ffffff'
      g.beginPath()
      for (const k of [-1, 1]) {
        g.moveTo(u - 7, v - 7 * k)
        g.lineTo(u + 7, v + 7 * k)
      }
      g.stroke()
  }
}
