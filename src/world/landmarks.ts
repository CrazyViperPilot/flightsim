import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { City } from './citySites'

// One vertex-coloured mesh per skyline. All y arguments are metres above the
// local base, except the centres of spheres. Extend foundations into slopes.
const stone = 0xd7c8ac,
  brick = 0x9e4935,
  copper = 0x467c72,
  slate = 0x374756,
  glass = 0x5591aa,
  steel = 0x9fb1bf,
  white = 0xeee9dd,
  red = 0xcc3726,
  gold = 0xf5c452
export function landmark(city: City) {
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, color: number, x: number, y: number, z: number, angle = 0) {
    const part = g.index ? g.toNonIndexed() : g
    part.deleteAttribute('uv')
    const count = part.attributes.position.count,
      colors = new Float32Array(count * 3),
      c = new T.Color(color)
    for (let i = 0; i < count; i++) c.toArray(colors, 3 * i)
    part.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(part.rotateY(angle).translate(x, y, z))
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, angle = 0) {
    add(new T.BoxGeometry(w, h, d), c, x, y + h / 2, z, angle)
  }
  function drum(x: number, y: number, z: number, r: number, top: number, h: number, c: number, n = 20) {
    add(new T.CylinderGeometry(top, r, h, n), c, x, y + h / 2, z)
  }
  function ball(x: number, y: number, z: number, r: number, h: number, c: number) {
    add(new T.SphereGeometry(r, 28, 18).scale(1, h / r, 1), c, x, y, z)
  }
  function beam(a: number[], b: number[], r: number, c: number) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      mid = start.clone().lerp(end, 0.5)
    const g = new T.CylinderGeometry(r, r, start.distanceTo(end), 7)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize()),
    )
    add(g, c, mid.x, mid.y, mid.z)
  }
  function mast(x: number, y: number, z: number, h: number) {
    for (let i = 0; i < 8; i++)
      drum(x, y + (i * h) / 8, z, 3 - i * 0.29, 2.71 - i * 0.29, h / 8, i % 2 ? white : red)
  }
  function roof(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    const g = new T.CylinderGeometry(0.01, 1, h, 4)
      .rotateY(Math.PI / 4)
      .scale(w / Math.SQRT2, 1, d / Math.SQRT2)
    add(g, c, x, y + h / 2, z)
  }
  function hall(x: number, z: number, w: number, h: number, d: number, c: number, top: number) {
    box(x, -7, z, w, h + 7, d, c)
    roof(x, h, z, w + 4, h * 0.5, d + 4, top)
    for (let i = -w / 2 + 6; i < w / 2 - 2; i += 9)
      for (const side of [-1, 1]) box(x + i, h * 0.32, z + (side * d) / 2, 4, h * 0.5, 1, slate)
  }
  function spire(x: number, z: number, w: number, h: number, c: number, top: number) {
    box(x, -5, z, w, h * 0.58 + 5, w, c)
    for (const side of [-1, 1]) {
      box(x, h * 0.36, z + (side * w) / 2, w * 0.36, h * 0.16, 1, slate)
      box(x + (side * w) / 2, h * 0.36, z, 1, h * 0.16, w * 0.36, slate)
    }
    box(x, h * 0.55, z, w + 2, 3, w + 2, stone)
    drum(x, h * 0.58, z, w * 0.63, 0.4, h * 0.42, top, 8)
  }
  function crane(x: number, z: number, c: number) {
    for (const s of [-1, 1]) beam([x + s * 10, 0, z], [x, 30, z], 2, c)
    box(x, 29, z, 16, 6, 9, slate)
    beam([x - 9, 32, z], [x + 38, 54, z], 1.7, c)
    beam([x + 38, 54, z], [x + 38, 24, z], 0.45, slate)
  }
  switch (city) {
    case 'Berlin':
      drum(0, -6, 0, 24, 17, 14, stone)
      drum(0, 0, 0, 12, 6, 203, white)
      ball(0, 212, 0, 19, 19, steel)
      drum(0, 207, 0, 19.5, 19.5, 6, slate)
      drum(0, 214, 0, 19.3, 18.3, 3, glass)
      drum(0, 229, 0, 7, 5, 21, white)
      for (let i = 0; i < 4; i++) drum(0, 235 + i * 5, 0, 10, 10, 1, slate)
      mast(0, 250, 0, 118)
      for (let i = 0; i < 8; i++) box(0, 5, 0, 12, 7, 108, white, (i * Math.PI) / 8)
      // Red town hall, west of Alexanderplatz
      hall(-165, 235, 105, 24, 75, brick, 0x684039)
      spire(-165, 199, 22, 78, brick, copper)
      break
    case 'Stuttgart':
    case 'Düsseldorf': {
      const rhine = city === 'Düsseldorf',
        h = rhine ? 166 : 150
      drum(0, -15, 0, 10, 5, h + 20, stone)
      drum(0, h - 8, 0, 6, rhine ? 21 : 15, 14, steel)
      drum(0, h + 6, 0, rhine ? 21 : 15, 16, 15, slate)
      for (let j = 0; j < 4; j++)
        drum(0, h + 6 + j * 5, 0, rhine ? 21 - j : 16, rhine ? 21 - j : 16, 1.4, white)
      drum(0, h + 21, 0, 16, 6, 6, steel)
      mast(0, h + 27, 0, rhine ? 48 : 40)
      if (rhine) {
        drum(110, -8, 38, 52, 52, 30, brick)
        drum(110, 22, 38, 45, 43, 5, glass)
        for (const s of [-1, 1]) drum(110 + s * 53, -8, 38, 27, 27, 26, stone)
      } else drum(0, -9, 0, 35, 33, 18, white)
      break
    }
    case 'Hamburg':
      box(0, -9, 0, 118, 46, 80, brick)
      box(0, 37, 0, 120, 5, 82, slate)
      // Promenade and a continuous, recessed band of plaza windows.
      box(0, -6, 0, 139, 8, 105, 0x806f60)
      box(0, 2, 0, 140, 0.9, 106, 0xc0ad96)
      box(0, 37.7, 0, 121, 3.8, 83, 0x285678)
      for (const k of [-1, 1]) {
        for (let i = -6; i <= 6; i++) {
          const x = i * 9
          box(x, 28, k * 40.3, 5.1, 2.1, 1, 0x314e67)
          box(x, 38, k * 41.7, 0.48, 4, 0.46, steel)
          box(x, 35.8, k * 40.4, 6, 0.45, 0.6, 0xffd173)
        }
        for (let i = -3; i <= 3; i++) {
          box(k * 59.1, 6, i * 10, 1, 21, 4, 0x613532)
          box(k * 59.3, 28, i * 10, 1, 2.1, 5, 0x314e67)
        }
        for (let i = -5; i <= 5; i++) {
          drum(i * 12, 2.9, k * 50, 0.21, 0.17, 4.7, slate, 6)
          drum(i * 12, 7.6, k * 50, 0.49, 0.58, 0.85, 0xffd173, 8)
        }
        box(0, 3.7, k * 52, 137, 0.16, 0.16, steel)
        for (let i = -17; i <= 17; i++) box(i * 4, 2.9, k * 52, 0.12, 0.92, 0.12, steel)
      }
      // Glass sails with an asymmetric, scalloped white roofline.
      {
        const crest = (x: number, z: number) => {
          const u = (x + 60) / 120,
            v = (z + 40) / 80
          return (
            77 +
            Math.pow(Math.cos(u * Math.PI * 2.7), 4) *
              (34 - 19 * u) *
              (1 - 0.55 * Math.sin(v * Math.PI)) +
            6 * Math.cos(v * 6 + u * 5)
          )
        }
        for (const cap of [false, true]) {
          const panel = new T.BoxGeometry(cap ? 122 : 120, 1, cap ? 82 : 80, 56, 1, 24)
          const p = panel.attributes.position
          for (let i = 0; i < p.count; i++) {
            const y = crest(p.getX(i), p.getZ(i))
            p.setY(i, p.getY(i) > 0 ? y + (cap ? 2 : 0) : cap ? y - 0.3 : 42)
          }
          panel.computeVertexNormals()
          add(panel, cap ? white : glass, 0, 0, 0)
        }
        for (let i = -58; i < 60; i += 4)
          for (const z of [-40, 40]) box(i, 42, z, 1, crest(i, z) - 42, 1, steel)
        for (let i = -54; i < 55; i += 9) for (const z of [-40, 40]) box(i, 5, z, 4, 22, 1, 0x613532)
      }
      for (let i = 0; i < 6; i++) box(0, 46 + 5 * i, 0, 121, 1, 81, steel)
      for (let i = 0; i < 5; i++) crane(-360 + 120 * i, 485, red)
      break
    case 'Köln':
    case 'München':
    case 'Bremen': {
      const gothic = city === 'Köln',
        onion = city === 'München'
      const facade = gothic ? 0x655e54 : onion ? brick : stone
      const length = gothic ? 145 : 108
      hall(0, 0, length, gothic ? 47 : 35, 42, facade, gothic ? slate : onion ? brick : copper)
      if (!onion) hall(14, 0, 36, gothic ? 46 : 32, gothic ? 89 : 62, facade, slate)
      for (const s of [-1, 1]) {
        const x = -length / 2 + 10,
          z = s * (gothic ? 19 : 15)
        if (onion) {
          box(x, -6, z, 21, 90, 21, brick)
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2
            box(x + 10.5 * Math.sin(a), 61, z + 10.5 * Math.cos(a), 7, 17, 1, slate, a)
          }
          for (let i = 1; i <= 4; i++) box(x, i * 15, z, 22, 1, 22, stone)
          drum(x, 84, z, 11, 11, 6, stone, 8)
          ball(x, 92, z, 11, 9, copper)
          drum(x, 98, z, 4, 0, 7, copper)
        } else spire(x, z, gothic ? 28 : 20, gothic ? 157 : 98, facade, gothic ? 0x3e4146 : copper)
        for (let i = 0; i < 9; i++) {
          const bx = -length * 0.32 + i * length * 0.09
          box(bx, 0, s * 22, 3, gothic ? 44 : 30, 4, facade)
          if (gothic) drum(bx, 44, s * 22, 3, 0, 12, slate, 6)
        }
        if (gothic)
          for (const a of [-1, 1])
            for (const b of [-1, 1]) spire(x + 12 * a, z + 12 * b, 5, 112, facade, slate)
      }
      if (gothic) {
        drum(14, 58, 0, 5, 0, 50, slate, 8)
        // Three arches of the Hohenzollern bridge
        box(386, 6, -85, 413, 6, 35, slate)
        for (const x of [180, 318, 456, 594]) box(x, -7, -85, 14, 14, 42, stone)
        for (const side of [-1, 1])
          for (let i = 0; i < 3; i++)
            for (let j = 0; j < 12; j++) {
              const pt = (t: number) => [
                180 + 138 * i + t * 11.5,
                13 + 32 * Math.sin((Math.PI * t) / 12),
                -85 + side * 16,
              ]
              beam(pt(j), pt(j + 1), 2, copper)
              beam(pt(j), [pt(j)[0], 10, pt(j)[2]], 0.8, copper)
            }
      }
      if (onion) {
        hall(140, 126, 105, 28, 42, stone, brick)
        spire(120, 146, 18, 85, stone, copper)
      }
      if (city === 'Bremen') hall(-100, -68, 72, 22, 34, brick, copper)
      break
    }
    case 'Frankfurt': {
      function tower(x: number, z: number, w: number, d: number, h: number, c: number) {
        box(x, -12, z, w, h + 12, d, c)
        for (let i = 9; i < h; i += 6) box(x, i, z, w + 1, 1, d + 1, steel)
        box(x, h, z, w * 0.6, 5, d * 0.6, slate)
      }
      // Commerzbank’s triangular atrium, Main Tower and the twin glass towers
      for (let i = 0; i < 3; i++) {
        const a = (2 * Math.PI * i) / 3
        const x = 22 * Math.sin(a),
          z = 22 * Math.cos(a)
        box(x, -8, z, 44, 247, 20, glass, a)
        drum(2 * x, -8, 2 * z, 9, 9, 267, stone, 8)
        for (let j = 0; j < 4; j++) box(x, 22 + j * 54, z, 45, 12, 21, slate, a)
      }
      mast(0, 259, 44, 41)
      drum(-74, -10, -312, 23, 23, 210, glass)
      for (let j = 0; j < 32; j++) drum(-74, 6 * j, -312, 24, 24, 1, steel)
      mast(-74, 200, -312, 40)
      tower(-120, -300, 35, 41, 168, 0x527282)
      tower(-305, -455, 46, 53, 155, 0x305974)
      tower(-365, -410, 46, 53, 155, 0x305974)
      tower(-375, -137, 58, 49, 166, glass)
      tower(193, -96, 37, 32, 115, 0x668497)
      tower(-660, -62, 64, 52, 203, stone)
      drum(-660, 203, -62, 26, 26, 9, 0xabc8d2)
      break
    }
    case 'Hannover':
    case 'Dresden': {
      const church = city === 'Dresden'
      if (!church) hall(0, 0, 152, 34, 58, stone, copper)
      box(0, -8, 0, 54, 45, 54, stone)
      for (const side of [-1, 1])
        for (let i = -2; i <= 2; i++) {
          box(i * 8, 9, side * 27, 4, 18, 1, slate)
          box(side * 27, 9, i * 8, 1, 18, 4, slate)
        }
      drum(0, 37, 0, 27, 24, 13, stone, 12)
      ball(0, 52, 0, 25, 27, church ? 0xb7a58b : copper)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        box(24 * Math.sin(a), 40, 24 * Math.cos(a), 4, 9, 2, slate, a)
        beam(
          [25 * Math.sin(a), 52, 25 * Math.cos(a)],
          [10 * Math.sin(a), 77, 10 * Math.cos(a)],
          0.8,
          stone,
        )
      }
      drum(0, 76, 0, 7, 6, 10, stone, 8)
      drum(0, 86, 0, 8, 0, 10, copper)
      ball(0, 97, 0, 2, 2, gold)
      for (const x of [-24, 24]) for (const z of [-24, 24]) spire(x, z, 10, 58, stone, slate)
      if (church) {
        hall(-390, -100, 95, 34, 65, stone, copper)
        spire(-375, -120, 16, 91, stone, copper)
      }
      break
    }
    case 'Dortmund':
      box(0, -5, 0, 75, 6, 113, 0x529342)
      for (const s of [-1, 1]) {
        box(s * 66, 0, 0, 50, 34, 193, slate)
        box(0, 0, s * 79, 88, 34, 43, slate)
        box(s * 66, 35, 0, 56, 4, 200, white)
        box(0, 35, s * 79, 90, 4, 47, white)
        for (const t of [-1, 1])
          for (const [x, z] of [
            [s * 89, t * 51],
            [s * 47, t * 99],
          ]) {
            beam([x, 0, z], [x * 1.12, 77, z * 1.12], 3, gold)
            beam([x * 1.12, 77, z * 1.12], [x * 0.5, 38, z * 0.5], 1.4, gold)
          }
      }
      for (let i = -2; i <= 2; i++) box(0, 1, 21 * i, 73, 0.2, 10, 0x73ae54)
      break
    case 'Leipzig':
      box(0, -9, 0, 127, 23, 125, 0x887968)
      for (let i = 0; i < 10; i++) box(0, 1.4 * i, -84 + i * 2, 53, 2, 5, stone)
      for (let i = -1; i <= 1; i++) box(20 * i, 0, 63, 12, 16, 2, slate)
      drum(0, 14, 0, 71, 41, 26, 0x998b78, 8)
      drum(0, 40, 0, 39, 35, 31, 0x716452, 12)
      for (let i = 0; i < 12; i++) {
        const a = (2 * Math.PI * i) / 12
        drum(36 * Math.sin(a), 42, 36 * Math.cos(a), 6, 4, 28, stone, 6)
      }
      drum(0, 71, 0, 41, 17, 20, 0x938472, 12)
      break
    case 'Nürnberg':
      box(0, -8, 0, 255, 16, 95, 0x967f6e)
      for (let i = 0; i < 5; i++) hall(i * 45 - 90, (i % 2) * 22, 47, 26 + (i % 2) * 7, 30, stone, brick)
      for (let i = -11; i < 12; i++) box(i * 11, 8, 45, 6, 4, 5, stone)
      for (const x of [-92, 55]) {
        drum(x, -8, -21, 14, 14, 48, stone)
        drum(x, 40, -21, 17, 0, 22, brick, 8)
      }
      break
    case 'Essen':
      for (const s of [-1, 1]) {
        for (const x of [-22, 22]) beam([x, 0, s * 9], [x * 0.3, 54, s * 9], 2, red)
        box(0, 49, s * 9, 33, 4, 4, red)
        box(0, 36, s * 9, 29, 3, 4, red)
        for (const x of [-7, 7]) add(new T.TorusGeometry(5, 1, 5, 18), slate, x, 45, s * 9)
      }
      for (let i = 0; i < 3; i++) hall(-91 + i * 84, -100, 70, 23, 80, brick, slate)
      for (const x of [-120, -70]) drum(x, -5, -165, 6, 3, 90, brick)
      break
    case 'Duisburg':
      for (let i = -3; i <= 3; i++) {
        hall(i * 85, -121, 76, 32, 45, brick, slate)
        crane(i * 85, 88, gold)
      }
      break
  }
  const footprints = parts.map((part) => {
    part.computeBoundingBox()
    return part.boundingBox!
  })
  const geometry = mergeGeometries(parts)
  geometry.computeBoundingBox()
  return { mesh: new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true })), footprints }
}
