// The three projections are paired with uv() in aircraft.py. Draw in atlas pixels.
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
await mkdir('.cache', { recursive: true })
process.env.XDG_CACHE_HOME ??= resolve('.cache')
const { default: sharp } = await import('sharp')
const page = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 2048 2048">
<defs>
<linearGradient id="top"><stop stop-color="#404c56"/><stop offset=".23" stop-color="#63717e"/><stop offset=".83" stop-color="#768490"/><stop offset="1" stop-color="#576572"/></linearGradient>
<linearGradient id="shell"><stop stop-color="#65727f"/><stop offset=".43" stop-color="#798994"/><stop offset=".55" stop-color="#a1aeb7"/><stop offset="1" stop-color="#a5b1b8"/></linearGradient>
<linearGradient id="fin" x2="0" y2="1"><stop stop-color="#b9c5cd"/><stop offset=".7" stop-color="#81909c"/><stop offset="1" stop-color="#434e59"/></linearGradient></defs>
<rect width="2048" height="2048" fill="#84939d"/>`,
]
// Keep relief geometry separate from paint and markings so only structural
// seams, access panels, and fasteners contribute to the baked material maps.
const relief = []
function atlasGroup(tag) {
  page.push(tag)
  relief.push(tag)
}
function rect(x, y, w, h, fill, rx = 0, op = 1) {
  page.push(
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" opacity="${op}"/>`,
  )
}
function path(d, fill) {
  page.push(`<path d="${d}" fill="${fill}"/>`)
}
function seam(d, w = 1.6) {
  relief.push(
    `<path d="${d}" fill="none" stroke="#a0a0a0" stroke-width="${Math.max(4.5, w + 3)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#252525" stroke-width="${Math.max(2.8, w + 1.2)}" stroke-linecap="round" stroke-linejoin="round"/>`,
  )
  page.push(
    `<g fill="none" stroke-linejoin="round"><path transform="translate(0 1.7)" d="${d}" stroke="#d3dae0" stroke-opacity=".38" stroke-width="${w}"/><path d="${d}" stroke="#192634" stroke-opacity=".65" stroke-width="${w}"/><path transform="translate(3 4)" d="${d}" stroke="#243445" stroke-opacity=".6" stroke-dasharray="1.6 7" stroke-width="1.3"/></g>`,
  )
}
function panel(x, y, w, h) {
  rect(x, y, w, h, '#233342', 5, 0.15)
  seam(
    `M${x + 5} ${y} h${w - 10} q5 0 5 5 v${h - 10} q0 5 -5 5 h-${w - 10} q-5 0 -5 -5 v-${h - 10} q0 -5 5 -5Z`,
    1.5,
  )
  for (const i of [x + 5, x + w - 5]) for (const j of [y + 5, y + h - 5]) rect(i, j, 2, 2, '#303a43', 1)
}
function label(x, y, size, t, c = '#273441') {
  page.push(
    `<text font-family="DejaVu Sans" font-weight="bold" font-size="${size}" fill="${c}" x="${x}" y="${y}">${t}</text>`,
  )
}
function stencil(x, y, text, size = 8, color = '#d1d7d9') {
  page.push(
    `<text font-family="DejaVu Sans" font-weight="bold" letter-spacing="1.1" font-size="${size}" fill="${color}" fill-opacity=".78" x="${x}" y="${y}">${text}</text>`,
  )
}
function fasteners(x, y, count, dx, color = '#35434d') {
  for (let i = 0; i < count; i++) {
    const cx = x + i * dx
    page.push(
      `<circle cx="${cx}" cy="${y}" r="1.7" fill="${color}"/><path d="M${cx - 1} ${y}h2" stroke="#b0bbc1" stroke-opacity=".55" stroke-width=".7"/>`,
    )
  }
}
function roundel(x, y, r) {
  page.push(
    `<g transform="translate(${x} ${y}) scale(${r / 50})"><circle r="48" stroke="#313e4c" stroke-width="4" fill="none"/><path fill="#313e4c" d="M-78 -9H-32V9H-78ZM32 -9H78V9H32ZM0 -36L30 21L0 6L-30 21Z"/><path fill="#c6ced1" d="M0 -21L13 5L0 -2L-13 5Z"/></g>`,
  )
}
// Wings. 160 texels per metre with a shared left and right planform.
rect(0, 0, 882, 2048, 'url(#top)')
path('M0 530L811 1042V1100L0 595Z', '#a0adb5')
path('M0 1000L805 1076V1254L0 1254Z', '#83919b')
path('M0 1138L508 1477V1514L0 1175Z', '#8d9ba4')
path('M647 944L756 1014V1260L647 1234Z', '#35434f')
path('M727 980L747 990V1257L727 1252Z', '#ef672e')
path('M761 995L770 1001V1260L761 1256Z', '#cad0d1')
for (const d of [
  'M0 522L804 1030',
  'M0 566L804 1073',
  'M0 1024L810 1099',
  'M0 1090H820',
  'M0 1122H810',
  'M0 987L740 1049',
  'M188 666V1410',
  'M227 681V1222',
  'M317 756V1210',
  'M498 859V1205',
  'M603 940V1186',
  'M673 977V1182',
  'M754 1037V1183',
  'M0 1190L540 1518',
  'M0 1256L534 1563',
  'M0 1470L493 1610',
  'M0 1496L496 1640',
  'M268 1366V1680',
  'M404 1440V1680',
])
  seam(d)
for (const [x, y, w, h] of [
  [214, 846, 71, 128],
  [244, 766, 43, 59],
  [345, 874, 126, 77],
  [326, 987, 101, 40],
  [129, 1018, 49, 116],
  [385, 1043, 64, 28],
  [224, 1330, 31, 66],
  [323, 1448, 55, 34],
])
  panel(x, y, w, h)
for (const [x, y] of [
  [140, 736],
  [147, 872],
  [178, 918],
  [260, 1019],
  [519, 986],
  [396, 1104],
  [188, 1256],
  [369, 1520],
]) {
  relief.push(
    `<circle cx="${x}" cy="${y}" r="13" fill="#777"/><circle cx="${x}" cy="${y}" r="8" fill="#b0b0b0"/>`,
  )
  page.push(
    `<circle cx="${x}" cy="${y}" r="13" fill="#53616c" stroke="#263645" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="8" fill="none" stroke="#8c9da7"/>`,
  )
}
roundel(541, 1014, 47)
label(341, 858, 10, 'NO STEP')
label(352, 1081, 10, 'NO STEP')
label(214, 1180, 11, 'KEEP OFF')
label(247, 945, 9, '016')
// Small, legible service legends and wear cues on the wing upper surface.
// Coordinates follow the same 160 texels/metre planform projection as aircraft.py.
rect(286, 804, 73, 35, '#a0adb5', 4, 0.18)
rect(467, 888, 58, 34, '#667580', 4, 0.18)
fasteners(292, 808, 7, 9)
fasteners(472, 893, 6, 8)
stencil(288, 820, 'FUEL', 8)
stencil(288, 831, '315 GAL', 6, '#c7a64e')
stencil(464, 905, 'CAUTION', 7, '#c7a64e')
stencil(466, 914, 'HOT SURFACE', 5)
stencil(359, 1038, 'FLAP ACTUATOR', 6)
stencil(356, 1047, 'ACCESS', 5)
stencil(100, 1167, 'RESCUE', 6, '#ded8c4')
stencil(104, 1176, 'PULL TO OPEN', 5, '#ded8c4')
for (const d of ['M112 1205l37 23', 'M117 1212l29 18', 'M643 1195l20 9', 'M650 1201l17 8'])
  page.push(
    `<path d="${d}" fill="none" stroke="#34434e" stroke-opacity=".24" stroke-width="2.2" stroke-linecap="round"/>`,
  )
// Left and right tail have individually readable lettering.
for (const start of [890, 1460]) {
  atlasGroup(`<g transform="translate(${start} 0)">`)
  rect(0, 0, 568, 532, 'url(#fin)')
  const rev = start > 900
  atlasGroup(rev ? '<g transform="translate(566 0) scale(-1 1)">' : '<g>')
  path('M0 0H568V118L0 340Z', '#253342')
  path('M0 331L568 109V126L0 348Z', '#e9622c')
  path('M0 353L568 131V136L0 358Z', '#e2e5df')
  rect(0, 0, 568, 75, '#ec6732')
  for (const d of [
    'M0 92H550',
    'M0 291H550',
    'M0 395H550',
    'M0 415H550',
    'M443 80V468',
    'M453 96V441',
    'M309 294V424',
    'M0 325L420 74',
  ])
    seam(d, 1.3)
  panel(219, 361, 65, 41)
  for (const y of [125, 212, 354]) rect(436, y, 18, 8, '#243444')
  path('M353 86L383 115L402 87L387 135L372 145L332 105L370 122Z', '#e6e9e9')
  atlasGroup('</g>')
  label(rev ? 144 : 300, 269, 82, 'VP')
  label(rev ? 149 : 310, 320, 41, '016')
  label(rev ? 143 : 305, 345, 14, 'F-16C  BLK 50')
  label(rev ? 161 : 314, 66, 14, 'V I P E R', '#fff1d2')
  atlasGroup('</g>')
}
// Fuselage. Top centreline on the left, belly on the right, nose at the top.
atlasGroup('<g transform="translate(956 540)">')
rect(-8, 0, 1073, 1508, 'url(#shell)')
path('M-8 0H1080V360H465L344 446L233 682L-8 732Z', '#98a8b2')
path('M-4 230H111L280 428L173 585L0 655Z', '#354452')
path('M0 1286H340L488 1435H0Z', '#525e6b')
for (const y of [
  177, 234, 316, 348, 477, 534, 692, 760, 791, 945, 1050, 1103, 1215, 1244, 1305, 1348, 1372, 1408,
])
  seam(`M0 ${y}H1030`, 1.05)
for (const x of [70, 233, 324, 367, 501, 532, 648, 779, 866]) seam(`M${x} 244V1430`, 1.1)
for (const [x, y, w, h] of [
  [295, 378, 84, 66],
  [399, 440, 64, 70],
  [450, 551, 76, 45],
  [230, 701, 83, 60],
  [28, 828, 72, 93],
  [143, 812, 55, 79],
  [314, 884, 125, 41],
  [110, 997, 99, 51],
  [373, 1109, 71, 95],
  [217, 1135, 89, 82],
  [78, 1128, 42, 37],
  [128, 1252, 80, 65],
  [564, 752, 152, 85],
  [628, 920, 95, 111],
  [693, 1074, 80, 67],
])
  panel(x, y, w, h)
for (const [x, y] of [
  [351, 603],
  [190, 916],
  [264, 1264],
  [625, 1155],
  [343, 868],
]) {
  for (let i = 0; i < 8; i++) rect(x, y + 5 * i, 47, 3, '#2c363e', 1)
}
page.push('<g transform="translate(444 566) rotate(90)">')
path('M0 0L28 -17V-9H90V9H28V17Z', '#eac055')
label(26, 4, 11, 'RESCUE')
page.push('</g>')
path('M361 498L387 548L335 548Z', '#a43525')
path('M361 506L380 544L342 544Z', '#dfd8bf')
label(357, 540, 15, '!')
// Upper fuselage inspection legends and door fasteners, kept clear of the canopy.
rect(1094, 852, 63, 42, '#354451', 5, 0.12)
rect(1173, 984, 79, 40, '#a2afb7', 5, 0.11)
rect(1238, 1143, 56, 38, '#53616c', 5, 0.13)
fasteners(1100, 856, 6, 9)
fasteners(1178, 989, 7, 10)
fasteners(1243, 1148, 5, 9)
stencil(1111, 872, 'OIL', 7)
stencil(1110, 881, 'SERVICING', 5)
stencil(1189, 1004, 'HYDRAULIC', 6)
stencil(1190, 1012, 'RESERVOIR', 5)
stencil(1254, 1162, 'ECS', 7)
stencil(1254, 1171, 'ACCESS', 5)
stencil(1055, 1309, 'DRAIN', 5, '#bdc5c7')
for (const d of ['M1164 1032q13 6 25 1', 'M1302 1186q17 7 28 1', 'M1072 1326q11 5 19 1'])
  page.push(
    `<path d="${d}" fill="none" stroke="#35434e" stroke-opacity=".2" stroke-width="3" stroke-linecap="round"/>`,
  )
atlasGroup('</g>')
page.push('</svg>')
// Render the same seam and panel commands at atlas resolution. No typography,
// roundels, rescue graphics, or paint blocks are included in this layer.
const reliefSvg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 2048 2048"><rect width="2048" height="2048" fill="#808080"/>${relief.join('')}</svg>`,
)
const height = await sharp(reliefSvg)
  .resize(1024, 1024, { kernel: 'lanczos3' })
  .removeAlpha()
  .greyscale()
  .raw()
  .toBuffer()
const normal = Buffer.alloc(1024 * 1024 * 3)
const orm = Buffer.alloc(1024 * 1024 * 3)
let materialSeed = 16016
const materialRand = () =>
  (materialSeed = (Math.imul(materialSeed, 1664525) + 1013904223) >>> 0) / 4294967296
const materialNoise = Float32Array.from({ length: 256 * 256 }, () => materialRand() - 0.5)
for (let y = 0; y < 1024; y++) {
  for (let x = 0; x < 1024; x++) {
    const i = y * 1024 + x
    const left = height[y * 1024 + Math.max(0, x - 1)]
    const right = height[y * 1024 + Math.min(1023, x + 1)]
    const up = height[Math.max(0, y - 1) * 1024 + x]
    const down = height[Math.min(1023, y + 1) * 1024 + x]
    // Height slopes are intentionally modest so the 2x atlas downsample keeps
    // seams readable in Quest mipmaps without looking like thick raised wires.
    const nx = (left - right) * 0.009
    const ny = (down - up) * 0.009
    const length = Math.hypot(nx, ny, 1)
    normal[i * 3] = Math.round(((nx / length) * 0.5 + 0.5) * 255)
    normal[i * 3 + 1] = Math.round(((ny / length) * 0.5 + 0.5) * 255)
    normal[i * 3 + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255)

    const reliefDepth = Math.max(0, 128 - height[i])
    const grain = materialNoise[(y >> 2) * 256 + (x >> 2)]
    // Restrained aircraft paint values: mostly dielectric, with subtle
    // roughness variation and local occlusion in the recessed seam channel.
    orm[i * 3] = Math.max(0, Math.min(255, Math.round(246 + grain * 4 - reliefDepth * 0.18)))
    orm[i * 3 + 1] = Math.max(0, Math.min(255, Math.round(147 + grain * 20 + reliefDepth * 0.12)))
    orm[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(24 + grain * 4)))
  }
}
await Promise.all([
  sharp(normal, { raw: { width: 1024, height: 1024, channels: 3 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile('.cache/panels-normal.png'),
  sharp(orm, { raw: { width: 1024, height: 1024, channels: 3 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile('.cache/panels-orm.png'),
])
// Mottled paint and directional weathering. Keep noise low frequency for mobile mipmaps.
const pixels = await sharp(Buffer.from(page.join('')))
  .removeAlpha()
  .raw()
  .toBuffer()
let seed = 16016
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const layers = [8, 31, 113].map((scale) => {
  const n = Math.ceil(2048 / scale) + 2,
    data = Float32Array.from({ length: n * n }, () => rand() - 0.5)
  return (x, y) => {
    x /= scale
    y /= scale
    const i = Math.floor(x) + n * Math.floor(y),
      u = x % 1,
      v = y % 1
    return (
      (data[i] * (1 - u) + data[i + 1] * u) * (1 - v) + (data[i + n] * (1 - u) + data[i + n + 1] * u) * v
    )
  }
})
for (let y = 0; y < 2048; y++)
  for (let x = 0; x < 2048; x++) {
    const i = (y * 2048 + x) * 3,
      shade = Math.round((layers[0](x, y) * 7 + layers[1](x, y) * 14 + layers[2](x, y) * 17) / 3) * 3
    for (let c = 0; c < 3; c++) pixels[i + c] = Math.min(255, Math.max(0, pixels[i + c] + shade))
  }
await sharp(pixels, { raw: { width: 2048, height: 2048, channels: 3 } })
  .png({ palette: true, colours: 256, dither: 0 })
  .toFile('.cache/livery.png')
