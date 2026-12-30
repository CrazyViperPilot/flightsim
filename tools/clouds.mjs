// Bake four cumulus volumes to a 2x2 WebP atlas. Voxel and light integration
// run only in the authoring tool. The headset samples one RGBA texel per card.
import sharp from 'sharp'
const W = 448,
  H = 224,
  D = 96
const pixels = Buffer.alloc(W * H * 4 * 4)
let seed = 923101
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const table = Float32Array.from({ length: 64 ** 3 }, rand)
const smooth = (t) => t * t * (3 - 2 * t)
const sat = (v) => Math.min(1, Math.max(0, v))
function noise(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z)
  const u = smooth(x - i),
    v = smooth(y - j),
    w = smooth(z - k)
  const a = i & 63,
    b = (i + 1) & 63,
    c = (j & 63) << 6,
    d = ((j + 1) & 63) << 6,
    e = (k & 63) << 12,
    f = ((k + 1) & 63) << 12
  return (
    ((table[e + c + a] * (1 - u) + table[e + c + b] * u) * (1 - v) +
      (table[e + d + a] * (1 - u) + table[e + d + b] * u) * v) *
      (1 - w) +
    ((table[f + c + a] * (1 - u) + table[f + c + b] * u) * (1 - v) +
      (table[f + d + a] * (1 - u) + table[f + d + b] * u) * v) *
      w
  )
}
for (let tile = 0; tile < 4; tile++) {
  const puffs = []
  for (let n = 0; n < 18; n++) {
    const x = 58 + n * 19.5
    const cap = Math.sin((n / 17) * Math.PI)
    const r = 19 + rand() * 19 + cap * (10 + rand() * 27)
    const y = 158 - r * (0.32 + cap * rand() * (tile % 2 ? 0.85 : 1.28))
    puffs.push({ x, y, z: 28 + rand() * 37, r })
  }
  // Rasterise the overlapping puffs into a signed density field.
  const field = new Float32Array(W * H * D).fill(-1)
  for (const p of puffs) {
    const R = p.r * 1.35
    for (let y = Math.max(0, Math.floor(p.y - R)); y < Math.min(H, p.y + R); y++)
      for (let z = 0; z < D; z++) {
        const yz = (y - p.y) ** 2 + ((z - p.z) * 2) ** 2
        if (yz > R * R) continue
        for (let x = Math.max(0, Math.floor(p.x - R)); x < Math.min(W, p.x + R); x++) {
          const index = (y * D + z) * W + x
          field[index] = Math.max(field[index], 1 - (yz + (x - p.x) ** 2) / (p.r * p.r))
        }
      }
  }
  const shade = new Float32Array(W * D)
  const luminance = new Float32Array(W),
    alpha = new Float32Array(W)
  for (let y = 0; y < H; y++) {
    luminance.fill(0)
    alpha.fill(0)
    // Project optical depth from the previous row along the sun angle.
    for (let z = D - 1; z >= 0; z--)
      for (let x = W - 1; x >= 0; x--) {
        const i = z * W + x
        const mask = (shade[i] =
          x && z ? 0.34 * shade[i] + 0.37 * shade[i - 1] + 0.29 * shade[i - 1 - W] : 0)
        const base = field[y * D * W + i]
        if (base < -0.55 || y > 201) continue
        const a = x + tile * 97,
          b = y + tile * 76,
          c = z * 2
        const n =
          (noise(a / 42, b / 42, c / 42) - 0.5) * 0.8 +
          (noise(a / 18, b / 18, c / 18) - 0.5) * 0.56 +
          (noise(a / 8, b / 8, c / 8) - 0.5) * 0.33 +
          (noise(a / 3, b / 3, c / 3) - 0.5) * 0.22
        const density =
          sat((Math.min(base, (175 - y) / 32) + n - 0.18) * 2.1) *
          sat(Math.min(x, W - 1 - x, y, H - 1 - y) / 24)
        if (!density) continue
        shade[i] += density * 0.132
        const sun = Math.exp(-mask)
        const glow = 0.27 + 0.24 * (1 - y / H) + 0.55 * sun + 0.09 * Math.exp(-mask * 0.17)
        const opacity = (1 - alpha[x]) * density * 0.178
        luminance[x] += opacity * glow
        alpha[x] += opacity
      }
    for (let x = 0; x < W; x++) {
      const index = ((y + (tile >> 1) * H) * 2 * W + x + (tile % 2) * W) * 4
      const v = sat(luminance[x] / (alpha[x] + 1e-8))
      pixels[index] = Math.round(28 + 227 * v)
      pixels[index + 1] = Math.round(63 + 192 * v)
      pixels[index + 2] = Math.round(98 + 157 * v)
      pixels[index + 3] = Math.round(255 * alpha[x] * sat(Math.min(x, W - 1 - x, y, H - 1 - y) / 15))
    }
  }
}
const info = await sharp(pixels, { raw: { width: W * 2, height: H * 2, channels: 4 } })
  .webp({ quality: 91, alphaQuality: 94 })
  .toFile('src/world/cumulus.webp')
console.log('Cloud atlas', info.width, info.height, info.size)

// Desktop volume atlas. Pack four 160 x 60 x 100 banks along Y and Z. Each
// voxel is a cube before the modest weather stretch in world space.
// Bake optical depth along the daylight, sunset and vertical directions.
const nx = 160,
  ny = 60,
  nz = 100
const count = nx * ny * nz
const volume = Buffer.alloc(count * 4 * 4)
const offset = (x, y, z) => x + nx * (y + ny * z)
for (let tile = 0; tile < 4; tile++) {
  // All three axes fit the 256 texel minimum guaranteed by WebGL 2.
  const voxel = (x, y, z) => x + nx * (y + (tile % 2) * ny + 2 * ny * (z + (tile >> 1) * nz))
  const shape = new Float32Array(count).fill(-1)
  const puffs = []
  function puff(x, y, z, r) {
    puffs.push([x, y, z, r])
    const R = Math.ceil(1.38 * r)
    for (let k = Math.max(0, Math.floor(z - R)); k < Math.min(nz, z + R); k++)
      for (let j = Math.max(0, Math.floor(y - R)); j < Math.min(ny, y + R); j++) {
        const yz = (k - z) ** 2 + (j - y) ** 2
        if (yz > R * R) continue
        for (let i = Math.max(0, Math.floor(x - R)); i < Math.min(nx, x + R); i++) {
          const index = offset(i, j, k)
          shape[index] = Math.max(shape[index], 1 - ((i - x) ** 2 + yz) / (r * r))
        }
      }
  }
  // An uneven base with a few towers and small lobes clustered around it.
  puff(80, 23, 50, 22)
  for (let i = 0; i < 27; i++) {
    const x = 20 + i * 4.6
    const cap = Math.sin((i / 26) * Math.PI)
    const z = 50 + 10 * Math.sin(i * 0.32 + tile * 2) + (rand() - 0.5) * 34
    const r = 9 + rand() * 6 + cap * (3 + 6 * rand())
    puff(x, 15 + cap * (4 + 12 * rand()), z, r)
  }
  for (let i = 0; i < 85; i++) {
    const [x, y, z, r] = puffs[Math.floor(rand() * 28)]
    const a = rand() * Math.PI * 2
    puff(
      x + 0.94 * r * Math.sin(a),
      y + (rand() - 0.44) * r,
      z + 0.95 * r * Math.cos(a),
      r * (0.32 + 0.36 * rand()),
    )
  }
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = offset(x, y, z)
        if (shape[i] < -0.75) {
          shape[i] = 0
          continue
        }
        const nx0 = x + tile * 27
        const n =
          (noise(nx0 / 17, y / 17, z / 17) - 0.5) * 1.32 +
          (noise(nx0 / 7, y / 7, z / 7) - 0.5) * 0.8 +
          (noise(nx0 / 3, y / 3, z / 3) - 0.5) * 0.55 +
          (noise(nx0 / 1.35, y / 1.35, z / 1.35) - 0.5) * 0.34
        const edge = Math.min(x, nx - 1 - x, z, nz - 1 - z, y, ny - 1 - y)
        const d = sat((Math.min(shape[i], (y - 10) / 11) + n - 0.18) * 1.6) * smooth(sat((edge - 1) / 8))
        shape[i] = d
        volume[4 * voxel(x, y, z)] = Math.round(d * 255)
      }
  for (const [channel, dx, dy, dz] of [
    [1, -0.6, 0.65, -0.5],
    [2, -0.6, 0.115, -0.5],
    [3, 0, 1, 0],
  ]) {
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          const i = offset(x, y, z)
          const density = shape[i]
          if (!density) continue
          let total = 0
          for (let step = 1; step < 125 && total < 6; step++) {
            const u = Math.round(x + dx * step),
              v = Math.round(y + dy * step),
              w = Math.round(z + dz * step)
            if (u < 0 || w < 0 || v >= ny) break
            total += shape[offset(u, v, w)] * (channel === 3 ? 0.079 : 0.146)
          }
          volume[4 * voxel(x, y, z) + channel] = Math.round(255 * density * Math.exp(-total))
        }
  }
}
const { gzipSync } = await import('node:zlib')
const { writeFile } = await import('node:fs/promises')
const compressed = gzipSync(volume, { level: 9 })
await writeFile('src/world/cloud-volume.bin', compressed)
console.log('Cloud volume', volume.length, compressed.length)

// Periodic, wind-sheared ice filaments. All noise coordinates wrap by
// multiples of the 64-cell lattice across the tile boundaries.
const size = 768
const ice = Buffer.alloc(size * size)
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const u = x / size,
      v = y / size
    const a = 64 * u,
      b = 64 * v
    const wave = 2.3 * Math.sin(u * 2 * Math.PI) + 1.4 * Math.cos(v * 4 * Math.PI)
    const w = b + wave + 0.36 * (noise(a, b, 13) - 0.5)
    const body = 0.45 * noise(a, w, 29) + 0.31 * noise(a, w * 2, 8) + 0.24 * noise(a * 2, w * 4, 7)
    const bank = 0.5 + 0.24 * Math.cos((u - v) * Math.PI * 4) + 0.26 * Math.sin(v * Math.PI * 10)
    ice[y * size + x] = 255 * smooth(sat((body - 0.29) * 1.95)) * bank
  }
}
await sharp(ice, { raw: { width: size, height: size, channels: 1 } })
  .webp({ quality: 92 })
  .toFile('src/world/cirrus.webp')
