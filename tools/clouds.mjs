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
