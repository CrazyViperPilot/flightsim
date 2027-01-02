import { airportCodes, airports, axis } from './airports'
import cities from './cities.json'
import { cityNames, sites, type City } from './citySites'
import { hash } from './height'

// Distances, footprints and eave heights in metres, centred on the landmark.
// The probabilities describe the local share of brickwork and clay tiles.
type Profile = { radius: number; peak: number; brick: number; red: number }
export type Area = Profile & { name: string; x: number; z: number; landmark: boolean }
const profiles: Record<City, Profile> = {
  Berlin: { radius: 10700, peak: 108, brick: 0.25, red: 0.36 },
  Hamburg: { radius: 9100, peak: 93, brick: 0.81, red: 0.43 },
  München: { radius: 9000, peak: 74, brick: 0.1, red: 0.86 },
  Köln: { radius: 7900, peak: 89, brick: 0.42, red: 0.41 },
  Frankfurt: { radius: 8100, peak: 181, brick: 0.14, red: 0.27 },
  Stuttgart: { radius: 7400, peak: 76, brick: 0.16, red: 0.69 },
  Düsseldorf: { radius: 7700, peak: 118, brick: 0.31, red: 0.33 },
  Leipzig: { radius: 8200, peak: 85, brick: 0.26, red: 0.58 },
  Dortmund: { radius: 7400, peak: 88, brick: 0.45, red: 0.35 },
  Essen: { radius: 7400, peak: 102, brick: 0.53, red: 0.29 },
  Bremen: { radius: 7100, peak: 63, brick: 0.7, red: 0.61 },
  Dresden: { radius: 7000, peak: 67, brick: 0.19, red: 0.64 },
  Hannover: { radius: 7200, peak: 91, brick: 0.46, red: 0.41 },
  Nürnberg: { radius: 6900, peak: 62, brick: 0.17, red: 0.81 },
  Duisburg: { radius: 6900, peak: 82, brick: 0.58, red: 0.26 },
}
export const areas: Area[] = cityNames.map((name) => ({
  ...sites[name],
  ...profiles[name],
  name,
  landmark: true,
}))
for (const [name, [x, z]] of Object.entries(cities)) {
  if (name in sites) continue
  const north = z < -110000,
    south = z > 160000
  areas.push({
    name,
    x,
    z,
    landmark: false,
    radius: 4300 + 1400 * hash(x, z),
    peak: 53 + 29 * hash(z, x),
    brick: north ? 0.64 : 0.23,
    red: south ? 0.77 : 0.43,
  })
}

export function densityAt(area: Area, x: number, z: number) {
  const r = Math.hypot(x - area.x, z - area.z) / area.radius
  return Math.max(0, 1 - r)
}

// Cover the terminal too. Beyond each threshold the protected half-width
// grows by 8 m per 100 m of approach. Test with the footprint radius.
const strips = airportCodes.flatMap((code) =>
  airports[code].strips.map((strip) => {
    const { dx, dz, length } = axis(strip)
    return { x: strip.start[0], z: strip.start[1], c: dx / length, s: dz / length, length }
  }),
)
export function inApproach(x: number, z: number, r = 0) {
  return strips.some((a) => {
    const dx = x - a.x,
      dz = z - a.z
    if (Math.abs(dx) > a.length + 6500 + r || Math.abs(dz) > a.length + 6500 + r) return false
    const u = dx * a.c + dz * a.s
    const beyond = Math.max(0, -u, u - a.length)
    return beyond <= 6000 + r && Math.abs(dz * a.c - dx * a.s) < 490 + r + beyond * 0.08
  })
}

type Footprint = { x: number; z: number; width: number; depth: number; angle: number }
export function clearLot(
  { x, z, width, depth, angle }: Footprint,
  sample: (x: number, z: number) => number,
) {
  // Include the roof overhang of the scaled village mesh.
  const halfWidth = width * 0.54,
    halfDepth = depth * 0.56
  const r = Math.hypot(halfWidth, halfDepth) + 2
  if (
    inApproach(x, z, r) ||
    cityNames.some((k) => (x - sites[k].x) ** 2 + (z - sites[k].z) ** 2 < (2330 + r) ** 2)
  )
    return false
  // Test every intersected 12.5 m land texel, including narrow rails and
  // river banks between the corners. The raster origin is a multiple of 4 km.
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const pad = 6.25 * (Math.abs(c) + Math.abs(s)) + 2
  const w = halfWidth + pad,
    d = halfDepth + pad
  for (let u = Math.floor((x - r) / 12.5) * 12.5 + 6.25; u <= x + r + 6.25; u += 12.5)
    for (let v = Math.floor((z - r) / 12.5) * 12.5 + 6.25; v <= z + r + 6.25; v += 12.5) {
      if (Math.abs((u - x) * c + (v - z) * s) > w || Math.abs((v - z) * c - (u - x) * s) > d) continue
      if (sample(u, v) !== 4) return false
    }
  return true
}

export type Building = Footprint & { height: number; roof: number }
const slate = [0x675e56, 0x75584b, 0x948679]
const clay = [0xb45939, 0x993f29, 0x964934]
const flat = [0x727d84, 0xaab1b2, 0x84858a]
function roofing(area: Area, n: number, office: boolean) {
  return (office ? flat : n < area.red ? clay : slate)[Math.floor(n * 17) % 3]
}

// The inverse of the two bends in countryside.glsl. Keep the centreline
// between adjacent rows, even where an avenue runs diagonally across a tile.
export function urbanLots(
  wx: number,
  wz: number,
  strength: number,
  area: Area,
  simple: boolean,
  plantPark?: (x: number, z: number) => void,
) {
  const lots: Building[] = []
  // Adjacent 250 m cells share a commercial estate. Keep the same
  // streets and protected land as housing, with space for loading yards.
  const estate =
    strength > 0.32 && strength < 0.66 && hash(Math.floor(wx / 500), Math.floor(wz / 500)) < 0.105
  for (const dx of [-62.5, 62.5])
    for (const dz of [-62.5, 62.5]) {
      const u = wx + dx,
        v = wz + dz
      const x = u + 29 * Math.sin(v * 0.0061),
        z = v + 31 * Math.sin(x * 0.0054)
      // Split the two shears between both axes. Shorten frontages
      // where the grid skews, allowing for the eaves and 9 m half-road.
      const bendX = 0.1769 * Math.cos(v * 0.0061),
        bendZ = 0.1674 * Math.cos(x * 0.0054)
      const angle = Math.atan((bendZ - bendX) * 0.5)
      const span = Math.min(45, 44 / (1 + Math.abs(bendZ + bendX) * 0.5))
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const park = hash(Math.floor(u / 125) & 511, Math.floor(v / 125) & 511)
      // Same truncation as the Uint8Array backing detailMap.
      if (Math.floor(255 * park) < 19) {
        plantPark?.(x, z)
        continue
      }
      const n = hash(u, v)
      if (estate) {
        lots.push({
          x,
          z,
          angle,
          width: Math.min(74 + 12 * n, span * 2),
          depth: 48 + 15 * n,
          height: 10 + 6 * n,
          roof: roofing(area, n, true),
        })
        continue
      }
      const closed = strength > 0.68 && n < 0.72
      const office = n > 1 - Math.max(0, strength - 0.54) * (area.landmark ? 0.19 : 0.54)
      const sides = office ? 1 : closed && !simple ? 4 : 2
      for (let i = 0; i < sides; i++) {
        const a = hash(u + i * 17, v + 86),
          b = hash(u + 391, v - i)
        const lateral = i >= 2
        const inset = closed ? span - 10 : strength > 0.46 ? span - 12 : 26
        const offset = office ? 0 : (i % 2 ? 1 : -1) * inset
        const frontage = strength > 0.46 ? Math.min(span * 2, 68 + 19 * a) : 44 + 19 * a
        const width = office ? 40 + 16 * a : closed ? 2 * (lateral ? span - 20 : span) : frontage
        const depth = office ? 36 : closed ? 20 : strength > 0.46 ? 18 : 14
        const height = office
          ? area.landmark
            ? 28 + 8 * b
            : 38 + (area.peak - 38) * b
          : 6 + strength * (10 + 14 * b)
        lots.push({
          x: x + offset * (lateral ? c : -s),
          z: z + offset * (lateral ? s : c),
          angle: angle + (lateral ? Math.PI / 2 : 0),
          width,
          depth,
          height,
          roof: roofing(area, a, office || height > 23 || b < 0.16),
        })
      }
    }
  return lots
}

// Inside the detailed plan, leave the 18 m belt road and both verges
// clear. Its centre wanders 15 m each side of the nominal radius.
export const beltRadius = 2300
type Wing = { turn: number; setback: number; width: number; depth: number; height: number; roof: number }
export function coreBlock(area: Area, i: number, j: number, radius: number) {
  const wings: Wing[] = []
  if (radius + 65 > beltRadius - 30) return wings
  const n = hash(i + area.x, j + 310)
  const core = Math.max(0, 1 - radius / 2100)
  const office = radius > 300 && n < core * (area.peak > 120 ? 0.32 : 0.2)
  if (office) {
    // Wide shopping plinth, narrower shaft and an optional recessed
    // top floor. All share the same foundation and flat-roof shader.
    const a = hash(area.x + i * 4, j + 40),
      b = hash(i, j)
    const height = 34 + (area.peak - 34) * Math.sqrt(core) * b
    const width = 31 + 16 * a,
      depth = 29 + 12 * b
    const tower = (width: number, depth: number, height: number, shade: number) => {
      wings.push({ width, depth, height, turn: 0, setback: 0, roof: roofing(area, shade, true) })
    }
    tower(68 + 16 * b, 52 + 20 * a, 10 + 10 * a, a)
    const step = height > 62 && a > 0.32
    tower(width, depth, step ? height - 9 : height, b)
    if (step) tower(width * 0.72, depth * 0.8, height, n)
    return wings
  }
  const rows = n > 0.66 + core * 0.27
  const closed = !rows && n < 0.35 + core * 0.5
  const turn = rows && hash(i, j + 789) > 0.5 ? Math.PI / 2 : 0
  for (let k = 0; k < 4; k++) {
    const a = hash(area.x + i * 4 + k, j + 40),
      b = hash(i + k * 91, j)
    if (rows ? k % 2 : !closed && a < 0.16) continue
    const width = (k % 2 ? 50 : 90) * (closed ? 1 : 0.7 + 0.3 * a)
    const depth = closed ? 20 : 15 + a * 5
    const height = 10 + 12 * b + core * (6 + 9 * a)
    wings.push({
      width,
      depth,
      height,
      turn: turn + (k * Math.PI) / 2,
      setback: rows ? 25 : 35,
      roof: roofing(area, hash(i + 3 * k, j + area.x), height > 28 || a < 0.18),
    })
  }
  return wings
}
