import highlands from './highlands.json'
import type { Scenic } from './scenicSites'
import { sites, type City } from './citySites'
import type { AirportCode } from './airports'
import cities from './cities.json'
export { cities }
export type Position = { x: number; z: number }
export type Departure = Position & {
  city?: City
  train?: boolean
  scenic?: Scenic
  airport?: AirportCode
  apron?: boolean
  heading?: number
  heightAGL?: number
}
export type GermanyFlight = { start: Departure; heights: Uint16Array }
// Equirectangular metres from 51.2 N, 10.5 E. North is -Z.
// Leave 32 km around playable bounds for the visible horizon.
export const halfWidth = 400000,
  halfDepth = 512000
export function approachCity(name: keyof typeof cities): Departure {
  if (name in sites) {
    const city = name as City
    const site = sites[city]
    return { x: site.x - 440, z: site.z + 6000, city }
  }
  const [x, z] = cities[name]
  return { x, z: z + 9000 }
}
export function mapPercent({ x, z }: Position) {
  return { left: 50 + (50 * x) / halfWidth + '%', top: 50 + (50 * z) / halfDepth + '%' }
}
export function margin({ x, z }: Position) {
  return Math.min(halfWidth - Math.abs(x), halfDepth - Math.abs(z)) - 32000
}
export function coordinates({ x, z }: Position) {
  return (51.2 - z / 111200).toFixed(3) + '° N · ' + (10.5 + x / 70000).toFixed(3) + '° E'
}
// Low passes over Berlin, the Börde, the Black Forest and Königssee.
// Headings are clockwise from north.
const berlin = sites.Berlin
const course = Math.round((berlin.angle * 180) / Math.PI)
export const berlinPass = 'Tiefflug · Berlin'
export const fieldPass = 'Tiefflug · Felder der Börde'
export const forestPass = 'Tiefflug · Schwarzwald'
export const lakePass = 'Tiefflug · Königssee'
export const lowFlights = new Map([
  [
    berlinPass,
    {
      x: berlin.x - 287.5 * Math.cos(berlin.angle) - 1550 * Math.sin(berlin.angle),
      z: berlin.z - 287.5 * Math.sin(berlin.angle) + 1550 * Math.cos(berlin.angle),
      heading: course,
      heightAGL: 150,
    },
  ],
  [fieldPass, { x: 79712, z: -81500, heading: 3, heightAGL: 125 }],
  [forestPass, { x: -174600, z: 375120, heading: 224, heightAGL: 135 }],
  [lakePass, { x: 173000, z: 409300, heading: 8, heightAGL: 190 }],
])

// Scenic targets in projected metres. Approach from the south on heading 000.
export const motorwayApproach = 'A5 · Bensheim'
export const trainApproach = 'Fernzug · Bergstraße'
export const bridgeApproach = 'Rheinbrücke · Speyer'
// At 205 m/s the northbound approach reaches the drifting bank after
// about 20 seconds. The higher route points towards the evening sun.
export const cloudApproach = 'Wolkendurchflug · Salzland'
export const aboveClouds = 'Über den Wolken · Börde'
export const landscapes: Record<string, [number, number]> = {
  [motorwayApproach]: [-133570, 162600],
  'Alpen · Zugspitze': [34000, 420000],
  Bodensee: [-77000, 401000],
  'Burg auf Fehmarn': [48635, -359680],
  'Fähre · Bodensee': [-75914, 397623],
  [trainApproach]: [-132615, 162414],
  'Frachter · Rhein': [-143134, 207896],
  'Freileitung · Börde': [79712, -83498],
  'Harz · Brocken': [8000, -66500],
  'Mittelrhein · Loreley': [-193000, 118000],
  'Nordsee · Borkum Riffgrund': [-276500, -307657],
  'Ostsee · Rügen': [205000, -342000],
  [bridgeApproach]: [-141864, 206733],
  'Schwarzwald · Feldberg': [-174500, 370000],
  'Windpark · Fehmarn': [42679, -365359],
  [cloudApproach]: [76940, -74200],
  [aboveClouds]: [76650, -84070],
}
const lowPasses: Record<string, { west: number; height: number; subject: string }> = {
  [motorwayApproach]: { west: 120, height: 340, subject: 'A5' },
  [trainApproach]: { west: 320, height: 350, subject: 'Zug' },
  'Freileitung · Börde': { west: 255, height: 370, subject: 'Masten' },
  [bridgeApproach]: { west: 460, height: 360, subject: 'Brücke' },
  'Burg auf Fehmarn': { west: 270, height: 340, subject: 'Ortskern' },
  'Fähre · Bodensee': { west: 210, height: 320, subject: 'Fähre' },
  'Frachter · Rhein': { west: 250, height: 330, subject: 'Frachter' },
  'Nordsee · Borkum Riffgrund': { west: 360, height: 390, subject: 'Windpark' },
  'Windpark · Fehmarn': { west: 330, height: 390, subject: 'Windpark' },
}
export function landscapeHint(name: string) {
  if (name === cloudApproach) return '3.250 m über Grund · Bei Tag geradeaus durch die Wolken fliegen.'
  if (name === aboveClouds) return '5.100 m über Grund · Kurs 310° zum Abendrot.'
  const approach = lowPasses[name]
  if (name === trainApproach) return '3,5 km Anflug · 350 m über Grund · Z für Zugblick.'
  return approach
    ? '3,5 km Anflug · ' + approach.height + ' m über Grund · ' + approach.subject + ' rechts.'
    : '6,5 km Anflug von Süden.'
}
export function approachLandscape(name: string): Departure {
  const [x, z] = landscapes[name]
  if (name === cloudApproach) return { x, z: z + 4200, heightAGL: 3250 }
  if (name === aboveClouds) return { x: x + 3062, z: z + 2570, heightAGL: 5100, heading: 310 }
  const approach = lowPasses[name]
  if (approach)
    return {
      x: x - approach.west,
      z: z + 3500,
      heightAGL: approach.height,
      train: name === trainApproach,
    }
  return { x, z: z + 6500 }
}
const places = Object.entries({ ...cities, ...landscapes })
export function locationHint(p: Position) {
  if (margin(p) < 12000)
    return 'Kartenrand in ' + Math.max(0, margin(p) / 1000).toFixed(1) + ' km · Umkehren'
  let nearest = '',
    distance = Infinity
  for (const [name, [x, z]] of places) {
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < distance) {
      nearest = name
      distance = d
    }
  }
  return nearest + ' · ' + (distance / 1000).toFixed(1) + ' km'
}

// Unsigned little-endian whole metres, north-west first, including both edges.
export const spacing = 500
const stride = (halfWidth * 2) / spacing + 1
const rows = (halfDepth * 2) / spacing + 1
// The detail grids follow the national grid in the same buffer, including
// when copied into the flight dynamics worker.
export const detailSpacing = highlands.step
let count = stride * rows
const tiles = highlands.bounds.map(([west, north, east, south]) => {
  const cols = (east - west) / detailSpacing + 1,
    rows = (south - north) / detailSpacing + 1
  const offset = count
  count += rows * cols
  return { west, north, east, south, cols, rows, offset }
})
export const sampleCount = count
export function nearHighlands(x: number, z: number) {
  return tiles.some(
    (t) => x >= t.west - 16000 && x <= t.east + 16000 && z >= t.north - 16000 && z <= t.south + 16000,
  )
}
export function decodeHeight(buffer: ArrayBuffer) {
  if (buffer.byteLength !== sampleCount * 2)
    throw Error('Deutschland · Höhendaten fehlen oder sind unvollständig')
  const view = new DataView(buffer)
  const heights = new Uint16Array(buffer)
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
    for (let i = 0; i < sampleCount; i++) heights[i] = view.getUint16(2 * i, true)
  }
  return heights
}
// Match PlaneGeometry's SW–NE diagonal for contact even on steep slopes.
export function elevation(data: Uint16Array, x: number, z: number) {
  for (const t of tiles) {
    if (x <= t.west || x >= t.east || z <= t.north || z >= t.south) continue
    return interpolate(
      data,
      (x - t.west) / detailSpacing,
      (z - t.north) / detailSpacing,
      t.cols,
      t.rows,
      t.offset,
    )
  }
  const u = Math.max(0, Math.min(stride - 1, (x + halfWidth) / spacing))
  const v = Math.max(0, Math.min(rows - 1, (z + halfDepth) / spacing))
  return interpolate(data, u, v, stride, rows, 0)
}
function interpolate(
  data: Uint16Array,
  u: number,
  v: number,
  stride: number,
  rows: number,
  offset: number,
) {
  const i = Math.min(stride - 2, Math.floor(u)),
    j = Math.min(rows - 2, Math.floor(v))
  const k = offset + j * stride + i,
    a = u - i,
    b = v - j
  const ne = data[k + 1],
    sw = data[k + stride]
  return a + b <= 1
    ? (1 - a - b) * data[k] + a * ne + b * sw
    : (a + b - 1) * data[k + stride + 1] + (1 - b) * ne + (1 - a) * sw
}
