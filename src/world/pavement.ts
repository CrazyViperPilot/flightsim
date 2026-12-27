import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hash, noise } from './height'

/** Airport pavement in metres. X is east, -Z is north; the field is at Y=20.07. */
export function pavement(root: T.Group): T.MeshBasicMaterial {
  const runwayTexture = runwayMap()
  runwayTexture.anisotropy = 8
  const runway = new T.MeshBasicMaterial({ map: runwayTexture })
  addPlane(root, 60, 3000, 0, 20.07, 0, runway)

  const concreteMap = apronMap()
  const concrete = new T.MeshLambertMaterial({ color: 0xf3f3ed, map: concreteMap })
  const taxiway = new T.MeshLambertMaterial({ color: 0xbdbfbe, map: concreteMap })
  // Longitudinal connector and three perpendicular runway exits.
  addPlane(root, 26, 2740, 124, 20.035, 0, taxiway)
  for (const z of [-1320, 0, 1320]) addPlane(root, 110, 26, 76, 20.04, z, taxiway)
  // Wide apron in front of the eight hangars, with room for wing clearance.
  addPlane(root, 194, 1040, 221, 20.048, 850, concrete)

  const yellow: number[][] = []
  // Hold-short markings perpendicular to each connector, solid on the taxi side.
  for (const z of [-1320, 0, 1320]) {
    rect(yellow, 77, z, 94, 0.25)
    for (const x of [76, 77]) rect(yellow, x, z, 0.36, 24)
    for (const x of [74, 75]) for (let n = -11; n <= 11; n += 2) rect(yellow, x, z + n, 0.36, 1.1)
  }
  rect(yellow, 124, 0, 0.24, 2640)
  for (let i = 0; i < 8; i++) {
    const z = 420 + i * 115
    rect(yellow, 175, z, 102, 0.23)
    for (const sign of [-1, 1]) {
      rect(yellow, 191, z + sign * 13, 36, 0.19)
      rect(yellow, 173, z + sign * 10, 0.19, 6)
      rect(yellow, 209, z + sign * 10, 0.19, 6)
      for (let j = 0; j < 4; j++) rect(yellow, 184 + 4 * j, z + sign * 1.35, 0.2, 1.8)
    }
  }
  addRects(root, yellow, 20.085, 0xffca4d)
  return runway
}

function runwayMap() {
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 4096
  const g = c.getContext('2d')!
  g.fillStyle = '#34383b'
  g.fillRect(0, 0, c.width, c.height)
  // Fine aggregate variation and faint longitudinal rubbering, deterministic.
  for (let y = 0; y < c.height; y += 2) {
    const v = 50 + 10 * noise(0.13, y / 230) + 10 * hash(11, y)
    g.fillStyle = `rgb(${v},${v + 2},${v + 3})`
    g.fillRect(0, y, c.width, 2)
  }
  for (let i = 0; i < 7200; i++) {
    const x = hash(i, 2) * c.width,
      y = hash(i, 3) * c.height
    g.fillStyle = i % 3 ? 'rgba(8,10,12,.12)' : 'rgba(190,190,183,.10)'
    g.fillRect(x, y, 1 + hash(i, 4) * 2, 1 + hash(i, 5) * 4)
  }
  const w = c.width,
    h = c.height
  // Canvas top is -Z (north). Draw the southern approach upright, then rotate
  // around the runway centre for arrivals from the north.
  g.scale(w / 60, h / 3000)
  g.fillStyle = 'rgba(12,14,16,.20)'
  for (let j = 0; j < 3000; j += 15) g.fillRect(0, j, 60, 0.5)
  for (let j = 0; j < 60; j += 7.5) g.fillRect(j, 0, 0.095, 3000)
  g.fillStyle = '#efeede'
  for (const x of [1.4, 58]) g.fillRect(x, 0, 0.55, 3000)
  for (let j = 135; j < 2890; j += 60) g.fillRect(29.56, j, 0.88, 30)
  for (const id of ['36', '18']) {
    g.fillStyle = '#efeede'
    for (let i = 0; i < 8; i++)
      for (const x of [30 + 2 + i * 3.35, 30 - 3.85 - i * 3.35]) g.fillRect(x, 2946, 1.85, 45)
    g.fillRect(1, 2994, 58, 2)
    g.save()
    g.translate(30, 2916)
    g.scale(0.48, 1)
    g.font = 'bold 34px monospace'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillText(id, 0, 0)
    g.restore()
    for (const dx of [-1, 1]) {
      g.fillRect(27 + dx * 16, 2655, 6, 45)
      for (const [d, bars] of [
        [150, 3],
        [450, 2],
        [600, 2],
        [750, 1],
        [900, 1],
      ])
        for (let i = 0; i < bars; i++) g.fillRect(29 + dx * (13 + i * 3), 3000 - d - 23, 1.8, 23)
      for (let j = 0; j < 490; j++) {
        const x = 30 + dx * (1.9 + Math.pow(hash(j, 8), 2) * 8)
        const y = 2430 + 380 * hash(j, 81)
        g.fillStyle = 'rgba(14,14,15,.07)'
        g.fillRect(x, y, 0.13 + hash(j, 21) * 0.47, 12 + hash(j, 31) * 110)
      }
      g.fillStyle = '#efeede'
    }
    g.translate(60, 3000)
    g.rotate(Math.PI)
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function apronMap() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const g = c.getContext('2d')!
  const concrete = g.createImageData(512, 512)
  for (let i = 0; i < 512 * 512; i++) {
    const x = i % 512,
      y = i >> 9
    const n = 106 + noise(x / 45, y / 45) * 31 + noise(x / 12, y / 12) * 16 + hash(x, y) * 25
    concrete.data.set([n + 3, n + 2, n, 255], i * 4)
  }
  g.putImageData(concrete, 0, 0)
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      g.fillStyle = 'rgba(50,41,20,' + (0.03 + 0.16 * hash(row + 10, col)) + ')'
      g.fillRect(row * 128, col * 128, 128, 128)
    }
  // Joint grid and restrained aggregate speckle; texture repeats across apron/taxiway.
  g.strokeStyle = 'rgba(45,46,44,.32)'
  g.lineWidth = 2
  for (let x = 0; x <= c.width; x += 128) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, c.height)
    g.stroke()
  }
  for (let y = 0; y <= c.height; y += 128) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(c.width, y)
    g.stroke()
  }
  g.fillStyle = 'rgba(226,224,214,.10)'
  for (let i = 0; i < 5000; i++) g.fillRect(hash(i, 8) * c.width, hash(i, 9) * c.height, 2, 2)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(1, 1)
  tex.anisotropy = 4
  return tex
}

function addPlane(
  root: T.Group,
  w: number,
  l: number,
  x: number,
  y: number,
  z: number,
  mat: T.Material,
) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, l), mat)
  if (mat instanceof T.MeshLambertMaterial) {
    const uv = mesh.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 28, (uv.getY(i) * l) / 28)
  }
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(x, y, z)
  root.add(mesh)
}

// Store rectangles as [centerX, centerZ, widthX, lengthZ] and merge them.
function rect(out: number[][], x: number, z: number, w: number, l: number) {
  out.push([x, z, w, l])
}
function addRects(root: T.Group, rects: number[][], y: number, color: number) {
  const geometries = rects.map(([x, z, w, l]) => {
    const geo = new T.PlaneGeometry(w, l)
    geo.rotateX(-Math.PI / 2)
    geo.translate(x, y, z)
    return geo
  })
  const merged = mergeGeometries(geometries)
  for (const geo of geometries) geo.dispose()
  if (merged) root.add(new T.Mesh(merged, new T.MeshLambertMaterial({ color })))
}
