import * as T from 'three'
import { hash } from './height'
import { model } from './model'
import { scenery, type Scenic } from './scenicSites'

// Indexed parts in local metres. The origin is at the waterline on the quay
// or ground level below the main tower. X runs along the facade, Y points up.
const steel = 0x455665,
  dark = 0x263542,
  white = 0xe6e4d7,
  red = 0xb93725,
  glass = 0x193954,
  lamp = 0xffef99
function builder() {
  const { part, box, finish } = model()
  function shaft(x: number, y: number, z: number, r: number, h: number, color: number, top = r, n = 20) {
    part(new T.CylinderGeometry(top, r, h, n).translate(x, y + h / 2, z), color)
  }
  function girder(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    w: number,
    r: number,
    color: number,
  ) {
    const axis = new T.Vector3(u - x, v - y, w - z)
    const geo = new T.CylinderGeometry(r, r, axis.length(), 6)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()))
    part(geo.translate((u + x) / 2, (y + v) / 2, (z + w) / 2), color)
  }
  return { part, box, shaft, girder, finish }
}
function terminal(hamburg: boolean) {
  const { part, box, shaft, girder, finish } = builder()
  const paint = hamburg ? 0x318eae : 0xc8492d
  const cargo = [0x90352c, 0x378384, 0xe39432, 0xc3c6b8, 0x385b88, 0xb64c2e, 0x536550]
  function stacks(x: number, y: number, z: number, cols: number, rows: number, seed: number) {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const n = 1 + Math.floor(hash(i + seed, j) * 4)
        for (let k = 0; k < n; k++)
          box(
            x + i * 13,
            y + 1.6 + k * 3.1,
            z + j * 4,
            12.4,
            2.96,
            3.8,
            cargo[Math.floor(hash(i + seed, 47 * j + k + 2) * cargo.length)],
          )
      }
  }
  box(0, -6, -99, 510, 23, 200, 0x777878)
  box(0, 5.6, -2, 510, 0.4, 6, 0xcac1ab)
  for (let x = -247; x <= 247; x += 13) box(x, 2, 1.3, 3, 7, 1.2, dark)
  for (const z of [-8, -38]) box(0, 5.7, z, 490, 0.5, 1.3, dark)
  for (let x = -240; x < 240; x += 13) box(x, 5.56, -58, 7, 0.13, 0.8, white)
  for (let i = 0; i < 6; i++) {
    stacks(-225 + 80 * i, 5.5, -117, 5, 9, i + 4)
    const x = -200 + 80 * i
    box(x, 15, -164, 74, 19, 51, 0xb2b4ac)
    box(x, 25, -164, 76, 2, 52, 0xcfd1cb)
    for (let u = -27; u < 33; u += 10) box(x + u, 10, -138, 7, 9, 1, steel)
    shaft(x, 5, -69, 0.65, 23, steel)
    box(x, 28, -69, 5, 1.2, 3, lamp)
  }
  // Moored container ship. Taper both the bow and the waterline.
  for (const [low, high, color] of [
    [-5, 3, red],
    [3, 12, 0x243849],
  ]) {
    const hull = new T.BoxGeometry(320, high - low, 44, 16, 1, 1)
    const p = hull.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i) + (high + low) / 2
      const taper =
        1 - 0.93 * Math.pow(Math.max(0, (x - 111) / 49), 1.6) - 0.16 * Math.max(0, (-x - 140) / 20)
      p.setXYZ(i, x - (x > 130 ? (12 - y) * 0.54 : 0), y, 31 + p.getZ(i) * taper * (0.88 + 0.01 * y))
    }
    hull.computeVertexNormals()
    part(hull, color)
  }
  stacks(-101, 12, 14, 17, 9, 31)
  box(-127, 24, 31, 25, 24, 30, white)
  box(-127, 36, 31, 19, 6, 42, white)
  box(-127, 37, 31, 19.3, 2.9, 42.4, glass)
  box(-147, 23, 31, 9, 22, 12, red)
  box(-147, 33, 31, 9.3, 4, 12.3, dark)
  shaft(-128, 39, 31, 0.7, 10, white)
  box(-128, 47, 31, 2, 1, 12, white)
  shaft(143, 11, 31, 0.6, 13, white)
  // Twin portal legs, trussed booms, diagonal stays and suspended spreaders.
  for (const x of [-195, -78, 0, 85, 195]) {
    const raised = Math.abs(x) > 150
    for (const side of [-1, 1]) {
      const u = x + side * 11
      for (const z of [-8, -38]) {
        box(u, 8, z, 13, 5, 5, steel)
        girder(u, 10, z, u, 59, z, 2.25, paint)
        girder(u, 19, z, u, 57, -23, 1.45, paint)
        girder(u, 10, z, x, 57, z, 1.12, paint)
      }
      girder(u, 58, -8, u, 99, -12, 1.8, paint)
      girder(u, 58, -38, u, 99, -12, 1.8, paint)
      girder(u, 99, -12, u, 60, -66, 0.53, dark)
      const end = raised ? 29 : 69,
        lift = raised ? 59 : 0
      for (const dy of [0, 5]) {
        girder(u, 58 + dy, -70, u, 58 + dy, -8, 1.1, paint)
        girder(u, 58 + dy, -8, u, 58 + dy + lift, end, 1.05, paint)
      }
      for (let j = 0; j < 12; j++) {
        const z = (v: number) => -8 + ((end + 8) * v) / 12
        const y = (v: number) => 58 + (lift * v) / 12 + 5 * (v % 2)
        girder(u, y(j), z(j), u, y(j + 1), z(j + 1), 0.6, paint)
      }
      for (const t of [0.5, 0.94]) girder(u, 98, -12, u, 63 + t * lift, -8 + (end + 8) * t, 0.51, dark)
    }
    box(x, 99, -12, 26, 3, 4, paint)
    box(x, 101, -12, 2, 2, 2, lamp)
    box(x, 65, -56, 24, 9, 18, white)
    box(x, 66, -56, 24.5, 3, 18.5, glass)
    box(x, 60, -23, 25, 5, 33, paint)
    if (!raised) {
      box(x, 59, 30, 24, 4, 8, paint)
      for (const d of [-6, 6]) girder(x + d, 59, 30, x + d, 33, 30, 0.35, dark)
      box(x, 33, 30, 15, 2, 5, 0xf5af26)
    }
  }
  return finish()
}

function lighthouse(name: Scenic) {
  const { part, shaft, box, finish } = builder()
  const offshore = name === 'Roter Sand',
    brick = name === 'Kap Arkona',
    pale = name === 'Warnemünde'
  const y = scenery[name].aim * 2 - 4
  const base = offshore ? 5.8 : brick ? 7.4 : 5.2
  const radius = brick ? 5.9 : pale ? 4.3 : 3.6
  const stripe = brick ? 0xa35a40 : pale ? 0x626765 : red
  if (!offshore) {
    shaft(0, -6, 0, 20, 7, 0x948770, 15)
    shaft(0, 1, 0, 14, 1.3, 0xbfb292)
  }
  shaft(0, -6, 0, base + 1.1, 10, dark, base + 0.5)
  const body = y - 8
  for (let i = 0; i < 5; i++) {
    const r = (j: number) => base + ((radius - base) * j) / 5
    shaft(
      0,
      4 + (i * body) / 5,
      0,
      r(i),
      body / 5,
      brick || (!pale && i % 2 === 0) ? stripe : white,
      r(i + 1),
    )
    if (pale || brick) shaft(0, 4 + (i * body) / 5, 0, r(i) + 0.18, 0.52, stripe)
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2,
        d = r(i + 0.5)
      box(Math.sin(a) * d, 4 + ((i + 0.5) * body) / 5, Math.cos(a) * d, 1.05, 1.9, 0.38, glass, a)
    }
  }
  shaft(0, y - 4, 0, radius, 0.98, white, radius + 1.45)
  shaft(0, y - 3.02, 0, radius + 1.5, 0.57, dark)
  shaft(0, y - 2.46, 0, radius * 0.79, 4.9, lamp)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    for (const r of [radius + 1.2, radius * 0.8])
      shaft(Math.sin(a) * r, y - 2.5, Math.cos(a) * r, 0.109, r > radius ? 1.8 : 5, dark, 0.109, 6)
  }
  part(
    new T.TorusGeometry(radius + 1.2, 0.12, 6, 24).rotateX(Math.PI / 2).translate(0, y - 0.8, 0),
    dark,
  )
  shaft(0, y + 2.35, 0, radius + 0.35, 1, dark)
  shaft(0, y + 3.35, 0, radius + 0.35, 2.4, pale ? 0x54897e : dark, 0.58)
  shaft(0, y + 5.7, 0, 0.2, 3, dark)
  if (offshore) {
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3
      const x = 4.2 * Math.sin(a),
        z = 4.2 * Math.cos(a)
      shaft(x, y - 14, z, 1.7, 10, red)
      shaft(x, y - 11, z, 1.74, 2.6, white)
      shaft(x, y - 10, z, 1.76, 1.3, glass)
    }
  } else if (brick) {
    // The smaller square Schinkel tower next to the round brick tower.
    box(-31, 5, 0, 16, 19, 15, 0xa65c42)
    box(-31, 14, 0, 18, 1.8, 17, 0xe0bb97)
    shaft(-31, 15, 0, 4, 4, glass)
    shaft(-31, 19, 0, 5, 2, dark, 1)
    for (let i = -1; i <= 1; i++)
      for (const yy of [4, 10]) box(-31 + i * 4, yy, 7.5, 1.6, 2.8, 0.4, dark)
  } else if (pale) {
    // Broad second balcony and a green copper cap.
    shaft(0, y - 11, 0, 5, 1.2, white, 6.6)
    shaft(0, y - 9.8, 0, 6.6, 0.48, steel)
  } else {
    // Westerhever's two keeper cottages on a raised grassy mound.
    part(new T.CylinderGeometry(1, 1.5, 6, 28).scale(44, 1, 20).translate(0, -1.4, 0), 0x6a8143)
    for (const x of [-25, 25]) {
      box(x, 4, 0, 23, 6, 12, 0xb56640)
      for (const side of [-1, 1]) {
        for (let i = -2; i <= 2; i++) box(x + i * 4, 4.6, side * 6, 1.85, 2.5, 0.28, white)
        part(
          new T.BoxGeometry(25, 0.65, 8.5).rotateX(side * 0.59).translate(x, 9, side * 3.35),
          0x584139,
        )
      }
      box(x - 6, 10, 0, 1.3, 5, 1.4, red)
    }
  }
  return finish()
}

// Cooling tower centre X/Z, lip height and bottom radius in metres.
export const coolingTowers = [
  [-214, 80, 164, 76],
  [-62, 95, 139, 63],
  [221, -64, 192, 87],
]
function works(power: boolean) {
  const { shaft, box, part, girder, finish } = builder()
  const roof = 0x9babb0,
    concrete = 0xbcb8aa,
    rust = 0x8c4c33
  box(0, -6, 0, power ? 670 : 490, 18, power ? 442 : 320, 0x706e68)
  function hall(x: number, z: number, w: number, h: number, d: number) {
    box(x, 6 + h / 2, z, w, h, d, concrete)
    box(x, h + 6, z, w + 1, 2, d + 1, roof)
    for (let y = 14; y < h + 4; y += 12) box(x, y, z, w + 0.4, 3, d + 0.5, glass)
    for (let u = -w / 2; u <= w / 2; u += 14) box(x + u, 6 + h / 2, z, 1.3, h, d + 2, steel)
    for (let u = -w / 2 + 9; u < w / 2; u += 18) box(x + u, h + 8, z, 6, 3, d * 0.7, white)
  }
  function stack(x: number, z: number, h: number) {
    shaft(x, 5, z, 10, h - 45, concrete, 6.7)
    for (let i = 0; i < 4; i++) shaft(x, h - 40 + 10 * i, z, 6.8, 10, i % 2 ? red : white)
    shaft(x, h, z, 6.1, 0.4, dark)
    shaft(x, h, z + 6, 0.9, 1.9, lamp)
  }
  if (power) {
    for (const [x, z, h, r] of coolingTowers) {
      const profile = Array.from({ length: 26 }, (_, i) => {
        const t = i / 25
        return new T.Vector2(r * Math.sqrt(0.315 + 1.45 * (t - 0.68) ** 2), 12 + (h - 12) * t)
      })
      const lip = profile[25].x
      profile.push(new T.Vector2(lip - 2, h), new T.Vector2(lip - 3, h - 19), new T.Vector2(0, h - 40))
      part(new T.LatheGeometry(profile, 40).translate(x, 0, z), concrete)
      shaft(x, 5, z, r, 7, dark)
      shaft(x, h - 3, z, lip + 1, 3, steel)
      shaft(x, h, z, lip - 2, 0.2, 0x353838)
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        shaft(x + r * Math.sin(a), 6, z + r * Math.cos(a), 1.2, 7, concrete)
      }
    }
    hall(-104, -93, 303, 92, 95)
    hall(171, 123, 246, 43, 88)
    for (let i = 0; i < 3; i++) stack(-195 + i * 90, -166, 206)
  } else {
    hall(-113, -72, 182, 52, 105)
    hall(135, -58, 147, 32, 89)
    for (const x of [-103, 63]) {
      shaft(x, 5, 39, 28, 40, rust, 20)
      shaft(x, 45, 39, 20, 45, steel, 15)
      for (let y = 30; y <= 91; y += 15) box(x, y, 39, 54, 2.5, 54, rust)
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          shaft(x + s * 24, 6, 39 + t * 24, 2, 106, steel)
          girder(x + s * 24, 90, 39 + t * 24, x, 121, 39, 2.4, steel)
        }
      shaft(x, 86, 39, 9, 38, concrete)
      for (let i = 0; i < 3; i++) {
        shaft(x + 42, 5, i * 25 + 15, 10, 63, rust)
        shaft(x + 42, 68, i * 25 + 15, 10, 6, steel, 4)
        girder(x + 42, 68, i * 25 + 15, x, 90, 39, 3, steel)
      }
      girder(x - 76, 8, 121, x, 107, 39, 5.6, 0xcd8c3c)
      stack(x - 58, -80, 154)
    }
    for (let i = 0; i < 3; i++) {
      shaft(184, 6, 38 + i * 45, 20, 20, white)
      shaft(184, 26, 38 + i * 45, 21, 5, steel, 5)
    }
  }
  for (const z of power ? [-28, 184] : [-6, 142]) {
    const w = power ? 316 : 215
    for (let x = -w; x < w; x += 26) box(x, 11, z, 2, 10, 9, steel)
    for (const d of [-3, 3]) girder(-w, 17, z + d, w, 17, z + d, 2.6, roof)
  }
  return finish()
}
export function scenicGeometry(name: Scenic) {
  switch (scenery[name].view) {
    case 'Hafenblick':
      return terminal(name === 'Burchardkai · Hamburg')
    case 'Industrieblick':
      return works(name === 'Kraftwerk · Niederaußem')
    case 'Leuchtturmblick':
      return lighthouse(name)
    default:
      throw new Error('Unbekanntes Küsten- oder Industrieziel')
  }
}
