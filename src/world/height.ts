const cap = (f: number) => Math.max(0, Math.min(1, f))
function smooth(x: number) {
  return x * x * (3 - 2 * x)
}
export function hash(x: number, z: number) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    a = smooth(x - i),
    b = smooth(z - j)
  return (
    (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) +
    (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
  )
}
function valleyAxis(z: number) {
  return -Math.sin(z * 0.00093) * 450 * smooth(cap((-z - 2100) / 2200))
}
export function riverAxis(z: number) {
  return valleyAxis(z) + Math.sin(z * 0.003) * 86
}
export function clearOfCorridor(x: number, z: number) {
  if (z > -2100 || z < -13800) return true
  const dx = x - riverAxis(z)
  return Math.abs(dx) > 68 && Math.abs(dx - 162) > 16
}
export function terrainHeight(x: number, z: number) {
  const coast = 7550 + 1250 * Math.sin(z * 0.00073) + 980 * (noise(z / 1500, 1.3) - 0.5)
  if (x > coast + 400) return -40
  const coastFactor = smooth(cap((coast - x) / 2700))
  const width = 750 + 650 * smooth(cap((z + 5200) / 3000))
  const d = Math.abs(x - valleyAxis(z))
  const wall = smooth(cap((d - width * 0.43) / 2200))
  const highlands = smooth(cap((-z - 14000) / 4400))
  const amp = Math.max(wall, highlands)
  let f = 0,
    weight = 1
  for (let i = 0; i < 6; i++) {
    const k = 2 ** i / 3900
    const ridge = 1 - Math.abs(2 * noise((x + z * 0.37) * k + 24.3, (z - x * 0.37) * k - 6.1) - 1)
    f += ridge * ridge * weight
    weight *= 0.49
  }
  const ridge = amp * (400 + 1450 * f) * (0.6 + noise(x / 5600, z / 6000) * 0.62)
  const h = 20 + ridge + smooth(cap((d - 350) / 1200)) * 100 * noise(x / 600, z / 600)
  if (Math.abs(x) < 385 && z >= -1900 && z <= 7300) return 20
  return (h + 40) * coastFactor - 40
}
