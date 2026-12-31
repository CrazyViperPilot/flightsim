import type { Air } from './aerial'
import { scenicFirs, type FirSite } from './foliage'
import * as T from 'three'
import { elevation } from './germany'
import { alpineRock } from './alpineRock'
import { hash, noise } from './height'
import { dams } from './highlands.json'
import { model } from './model'
import { mountains, type Mountain } from './mountainSites'
import { waterfall } from './waterfall'

// Local X along the main facade, +Z towards the valley, origin on the DEM.
const plaster = 0xeee1c4,
  slate = 0x445159,
  wood = 0x643a25,
  glass = 0x193954,
  trim = 0xc2b59b
export function mountainModel(
  name: Mountain,
  heights: Uint16Array,
  material: T.MeshLambertMaterial,
  time: { value: number },
  terrain?: T.Material,
  air?: Air,
) {
  const site = mountains[name],
    c = Math.cos(site.angle),
    s = Math.sin(site.angle)
  const base = elevation(heights, site.x, site.z)
  const ground = (x: number, z: number) =>
    elevation(heights, site.x + c * x + s * z, site.z + c * z - s * x) - base
  const parts = model()
  const { box, part, finish } = parts
  const extras: T.Object3D[] = []
  function column(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    color: number,
    top = r,
    n = 12,
  ) {
    part(new T.CylinderGeometry(top, r, h, n).translate(x, y + h / 2, z), color)
  }
  function roof(x: number, y: number, z: number, w: number, d: number, rise: number, color: number) {
    const geo = new T.CylinderGeometry(1, 1, w, 3).rotateY(-Math.PI / 2).rotateZ(-Math.PI / 2)
    part(geo.scale(1, rise / 1.5, d / Math.sqrt(3)).translate(x, y + rise / 3, z), color)
  }
  const firs: FirSite[] = []
  function fir(x: number, z: number, h: number, y = ground(x, z)) {
    firs.push({ x, y, z, h })
  }
  function chalet(x: number, z: number, i: number) {
    const y = ground(x, z),
      w = 16 + hash(i, 8) * 10,
      h = 6 + hash(i, 18) * 4
    const color = [plaster, 0xc79168, 0xe9d2ac, 0xe4ddcb][i % 4]
    box(x, y + h / 2 - 3, z, w, h + 6, 13, color)
    box(x, y + h - 1.6, z, w + 0.3, 3.3, 13.2, wood)
    roof(x, y + h, z, w + 3, 16, 3.7, i % 3 === 0 ? slate : 0x98442d)
    box(x + w * 0.28, y + h + 2, z - 2, 1.3, 6, 1.4, trim)
    for (const side of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        for (const dy of [2.4, h - 1.7])
          box(x + j * w * 0.18, y + dy, z + side * 6.65, 1.7, 1.88, 0.18, glass)
      }
      box(x, y + h - 3.1, z + side * 7.4, w + 0.7, 0.35, 2.1, wood)
      box(x, y + h - 2.6, z + side * 8.32, w + 0.7, 0.95, 0.25, 0x94613a)
    }
  }
  if (site.view === 'Dorfblick') {
    const ramsau = name === 'Ramsau bei Berchtesgaden'
    // Church with a copper onion dome, flanking inns and staggered farmsteads.
    const copper = ramsau ? 0x455b52 : 0x468075
    box(0, 4, 0, 42, 19, 19, plaster)
    roof(0, 13.5, 0, 44, 21, 9, ramsau ? slate : 0x9b442e)
    column(21, -5, 0, 9.3, 18, plaster)
    column(21, 13, 0, 10, 7, slate, 0)
    for (let i = -2; i <= 2; i++) for (const d of [-1, 1]) box(i * 7, 8, d * 9.5, 2.7, 6, 0.45, glass)
    const tx = -21
    box(tx, 12, 3, 11, 38, 11, plaster)
    box(tx, 25, 3, 12, 0.9, 12, trim)
    box(tx, 31, 3, 12.5, 1.4, 12.5, trim)
    for (const d of [-1, 1]) {
      box(tx, 28, d * 5.5 + 3, 3, 4, 0.32, glass)
      box(tx + d * 5.5, 28, 3, 0.32, 4, 3, glass)
    }
    const dome = [7.9, 5, 4.7, 6.6, 6.1, 3.4, 1.2, 0.65]
    for (let i = 1; i < dome.length; i++) column(tx, 30 + i * 1.6, 3, dome[i - 1], 1.6, copper, dome[i])
    column(tx, 42.8, 3, 1.4, 5, copper, 0.2)
    box(tx, 49, 3, 0.45, 4, 0.45, 0xf3b13e)
    box(tx, 49, 3, 2.6, 0.45, 0.45, 0xf3b13e)
    if (ramsau) {
      // Timber footbridge over the village stream.
      const y = ground(15, 41) + 4
      box(15, y, 41, 5, 1.3, 36, wood)
      for (const d of [-1, 1]) {
        box(15 + d * 2.35, y + 2, 41, 0.25, 0.3, 36, wood)
        for (let v = 25; v <= 57; v += 4) box(15 + d * 2.35, y - 2, v, 0.35, 8, 0.35, wood)
      }
    }
    for (let j = -2; j <= 2; j++)
      for (let i = -4; i <= 4; i++) {
        if ((j === 0 && Math.abs(i) <= 1) || (ramsau && j === 1)) continue
        const seed = i + 4 + (j + 2) * 9
        const x = i * 34 + hash(seed, 13) * 6 - 3,
          z = j * 42 + hash(seed, 11) * 12 - 6
        if (hash(seed, 90) > 0.2) chalet(x, z, seed)
        else
          for (let j = 0; j < 4; j++)
            fir(x + hash(seed, j) * 19 - 10, z + hash(seed + 9, j) * 14 - 7, 14 + hash(seed, j + 5) * 9)
        fir(x + 14, z - 9, 11 + hash(seed, 31) * 12)
      }
    for (let i = 0; i < 80; i++) {
      const x = hash(i, 7) * 332 - 166,
        z = hash(i, 15) * 242 - 121
      if (Math.abs(x) > 150 || Math.abs(z) > 106) fir(x, z, 14 + hash(i, 55) * 13)
    }
  } else if (site.view === 'Gipfelblick') {
    // Taper the station ridge into the DEM along broken spurs. Keep the
    // terrace level and give the cross its own rocky outcrop to the east.
    const ridge = new T.PlaneGeometry(502, 382, 124, 96)
    const p = ridge.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + hash(i, 5) * 1.5,
        z = -p.getY(i) + hash(i, 6) * 1.5
      const ribs = noise(x * 0.042 + z * 0.016, z * 0.017) - 0.5
      const slope = Math.hypot((x + 12) / 232, z / 177)
      const t = T.MathUtils.smoothstep(slope + ribs * 0.17, 0.26, 1)
      const top = -4 - 0.66 * Math.max(0, Math.abs(x + 12) - 62) - 1.15 * Math.max(0, Math.abs(z) - 17)
      const crag = 8 - Math.hypot((x - 57) * 1.45, z * 1.81)
      const relief =
        (ribs * 86 + (noise(x * 0.11, z * 0.08) - 0.5) * 12 + hash(i, 29) * 4) *
        T.MathUtils.smoothstep(Math.max(Math.abs(x + 12) - 65, Math.abs(z) - 15), 0, 49)
      const y = T.MathUtils.lerp(Math.max(crag, top) + relief, ground(x, z) - 14, t)
      p.setXYZ(i, x, y, z)
    }
    ridge.computeVertexNormals()
    extras.push(new T.Mesh(ridge, alpineRock(true, air)))
    box(-16, -7, 0, 115, 16, 36, 0x96948f)
    box(-16, 1, 0, 118, 2, 39, 0xd1dadc)
    // Cable-car hall, recessed observation windows and snow-covered parapets.
    for (let i = 0; i < 13; i++) {
      const x = -68 + i * 8.6
      box(x, -2, 18.05, 7.74, 2.52, 0.23, glass)
      box(x, -4, 18.31, 8.48, 0.46, 0.74, slate)
    }
    for (const x of [-55, -22, 15]) {
      box(x, 7, 0, 29, 12, 27, plaster)
      box(x, 9, 0, 29.4, 6, 27.5, glass)
      box(x, 13, 0, 31, 1.8, 29, slate)
      box(x, 13.97, 0, 30.5, 0.28, 28.5, 0xe5edee)
      for (const side of [-1, 1]) {
        for (let j = -4; j <= 4; j++) {
          box(x + j * 3, 9, side * 13.8, 0.29, 6, 0.38, trim)
          box(x + side * 14.75, 9, j * 2.85, 0.29, 6, 0.29, trim)
        }
        box(x, 10.6, side * 13.85, 29, 0.18, 0.2, trim)
        box(x, 5.7, side * 13.83, 30, 0.46, 1.58, slate)
      }
    }
    box(-53, 16, -3, 15, 7, 19, slate)
    column(-54, 19, -2, 0.68, 19, trim)
    for (let k = 0; k < 4; k++) box(-54, 24 + k * 3, -2, 6, 0.32, 0.5, slate)
    part(new T.SphereGeometry(4.4, 12, 10).translate(-30, 18, 0), 0xf0f0ef)
    box(43, 3, 1, 18, 1, 9, slate)
    for (const z of [-18.8, 18.8]) {
      for (let i = -18; i <= 18; i++) box(i * 3.2 - 16, 2.77, z, 0.105, 1.55, 0.105, slate)
      for (const y of [2.4, 2.91, 3.54]) box(-16, y, z, 116, 0.105, 0.105, slate)
    }
    column(57, -3, 0, 0.52, 19, 0xf0ab1d)
    box(57, 13, 0, 6, 0.87, 0.92, 0xffcb29)
  } else if (name in dams) {
    const { span, drop } = dams[name as keyof typeof dams]
    const half = span / 2
    const arc = (x: number) => 84 + 32 * (x / half) ** 2
    // Curved masonry, crest road, outlet gates and inspection galleries.
    for (let i = 0; i < 44; i++) {
      const x = ((i - 21.5) * span) / 44,
        z = arc(x),
        angle = -Math.atan((64 * x) / (half * half))
      const w = span / 44 / Math.cos(angle) + 0.85
      box(x, -drop / 2, z, w, drop + 13, 18, i % 3 === 0 ? 0x9e9381 : 0xada18d, angle)
      box(x, 7, z, w, 2, 21, slate, angle)
      for (const d of [-1, 1]) box(x, 8.5, z + d * 9, w, 1.6, 1.4, trim, angle)
      box(x, 8.1, z, w * 0.55, 0.18, 0.7, plaster, angle)
      if (i % 2 === 0) box(x, -drop / 2, z + 10, 3.2, drop + 10, 6, 0x8f8b80, angle)
      if (Math.abs(x) < half * 0.3) {
        box(x, 1, z + 9, w * 0.75, 7, 1.5, 0x314654, angle)
        box(x, -5, z + 10, w, 3, 3, 0x766c5c, angle)
      }
    }
    // The Black Forest dam has a plain crest and a separate intake tower.
    if (name === 'Schluchsee') {
      column(78, -3, 31, 9, 16, trim)
      column(78, 13, 31, 10, 5, glass)
      column(78, 18, 31, 12, 6, slate, 0)
      box(78, 8, 61, 6, 1.4, 51, trim)
    }
    const towers =
      name === 'Edersee' ? [-0.77, -0.34, 0.34, 0.77] : name === 'Möhnesee' ? [-0.42, 0.42] : []
    for (const t of towers) {
      const x = t * half,
        z = arc(x) + 9
      column(x, -drop - 6, z, 9, drop + 22, 0xc3b69f, 7.6)
      column(x, 16, z, 8.3, 3, glass)
      column(x, 19, z, 9, name === 'Möhnesee' ? 16 : 8, slate, 1)
      column(x, 8, z, 8.9, 1.2, trim)
    }
    box(0, -drop + 6, 142, 90, 17, 29, 0xbfb5a4)
    roof(0, -drop + 14, 142, 94, 32, 5, slate)
    for (let i = -5; i <= 5; i++) box(i * 7, -drop + 8, 157, 4, 8, 0.6, glass)
    // Continue the horizontal water surface as far as the upstream face.
    const shelf = new T.PlaneGeometry(span, 1, 44, 1)
    const p = shelf.attributes.position
    for (let j = 0; j < p.count; j++) p.setXYZ(j, p.getX(j), 0.25, p.getY(j) > 0 ? -4 : arc(p.getX(j)))
    shelf.computeVertexNormals()
    if (terrain) {
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i)
        shelf.attributes.uv.setXY(
          i,
          0.5 + (site.x + c * x + s * z) / 800000,
          0.5 - (site.z + c * z - s * x) / 1024000,
        )
      }
      extras.push(new T.Mesh(shelf, terrain))
    } else part(shelf, 0x36758b)
  } else {
    extras.push(waterfall(parts, ground, name === 'Röthbachfall' ? 292 : 92, time, fir, air))
  }
  const mesh = new T.Mesh(finish(), site.view === 'Wasserfallblick' ? alpineRock(false, air) : material)
  if (firs.length) mesh.add(scenicFirs(firs, air))
  for (const extra of extras) mesh.add(extra)
  return mesh
}
