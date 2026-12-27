import { hash } from './height'
import { surface } from '../cockpit/displays'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Airport buildings in world coordinates (metres): +X is east and runway is
 * west at x=0. Hangar doors face -X; the eight-bay line follows the east apron.
 */
export function airportBuildings(root: T.Group): { setNight(night: boolean): void } {
  const parts: T.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => {
    const geo = new T.BoxGeometry(w, h, d)
    geo.translate(x, y, z)
    const c = new T.Color(color)
    const colors = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geo)
  }
  const roof = (i: number) => [0x53646b, 0x4b6064, 0x5b625e, 0x4a585f][i % 4]
  const bayZ: number[] = []
  for (let i = 0; i < 8; i++) {
    const z = 420 + i * 115
    bayZ.push(z)
    const palette = [0xaaa99e, 0x9ea9aa, 0xb5b0a2, 0x98a5a8][i % 4]
    // Hangar shell, tall parapet and projecting roof fascia.
    box(53, 17, 75, 254, 28.5, z, palette)
    box(57, 1.15, 79, 254, 37.55, z, roof(i))
    box(55, 0.55, 77, 254, 38.35, z, 0x778383)
    // Reinforced front portal and segmented, ribbed sliding doors.
    box(1.0, 14.2, 63, 227.0, 28.1, z, 0x33444a)
    box(0.55, 12.8, 58, 226.35, 27.5, z, i % 2 ? 0x596a70 : 0x68777a)
    for (let j = 0; j <= 10; j++) box(0.24, 12.3, 0.38, 226.0, 27.45, z - 28 + j * 5.6, 0x96a1a0)
    box(0.35, 0.45, 59, 225.85, 34.0, z, 0xd7d5c7)
    // Bold safety lintel, side warning chevrons, roof vents and drain stacks.
    for (let j = 0; j < 8; j++)
      box(0.22, 0.55, 2.4, 225.65, 35.1, z - 27 + j * 7.7, j % 2 ? 0xf0f0df : 0xd04535)
    for (const side of [-1, 1]) {
      box(53, 0.5, 0.65, 254, 20.25, z + side * 37.8, 0x667474)
      box(2.2, 0.8, 3.2, 254, 38.8, z + side * 27, 0x354247)
    }
    box(2, 2.3, 2, 277, 39.25, z + 29, 0x777e79)
    // Personnel doors and glazed observation strips within the rolling doors.
    for (const sign of [-1, 1]) {
      box(0.3, 3.2, 2, 227.2, 21.64, z + sign * 33, 0x354549)
      box(0.34, 0.85, 1.42, 227.06, 22.26, z + sign * 33, 0x88afba)
      for (let j = 0; j < 5; j++) {
        const lane = z + sign * (2.8 + 5.6 * j)
        box(0.2, 1.52, 4.9, 225.99, 29.3, lane, 0x26373e)
        box(0.21, 1.07, 4.62, 225.97, 29.4, lane, 0x577d8b)
      }
    }
    box(0.6, 1.24, 59, 226.28, 20.63, z, 0x465159)
    box(1.7, 0.45, 62, 225.5, 34.38, z, 0x425057)
    for (let j = 0; j < 6; j++) box(0.56, 0.13, 59, 225.95, 21.6 + j * 1.1, z, 0x4c5a60)
    // High clerestory strip windows on the eastern back wall.
    box(0.18, 3.1, 56, 280.65, 32.5, z, 0x91bdc3)
    for (let j = 0; j < 7; j++) box(0.3, 3.6, 0.28, 280.45, 32.5, z - 25 + j * 8.3, 0x48585c)
    // Loading bay bollards and apron threshold lights.
    for (const dz of [-29, 29]) {
      box(0.65, 1.25, 0.65, 223.1, 21.3, z + dz, 0xe7bd42)
      box(0.8, 0.55, 1.1, 224.1, 20.9, z + dz, 0x3e4849)
    }
    for (let j = 0; j < 4; j++) box(0.35, 0.22, 0.35, 222.3, 20.45, z - 21 + j * 14, 0xf1d88e)
  }
  // Control tower: broad operations base and an offset, tapered glazed cab.
  box(20, 7, 24, -114, 23.5, 690, 0x858b85)
  box(22, 1, 26, -114, 27.5, 690, 0xc3b99e)
  box(10, 15, 10, -114, 35, 690, 0xa09888)
  box(5.2, 16, 5.2, -114, 35, 683.9, 0x677a81)
  for (const s of [-1, 1]) {
    box(0.3, 13, 3.1, -114 + s * 5.05, 35, 690, 0x537382)
    for (let i = 0; i < 5; i++) box(0.35, 0.25, 3.25, -114 + s * 5.07, 29 + i * 2.7, 690, 0x283c44)
  }
  box(17, 1.9, 17, -114, 42, 690, 0x3e4a4b)
  box(21, 0.85, 21, -114, 43.25, 690, 0xdedbc8)
  box(17.5, 1.9, 17.5, -114, 44.5, 690, 0x445661)
  box(17, 4.8, 17, -114, 47.5, 690, 0x416676)
  for (const s of [-1, 1]) {
    for (const [h, color] of [
      [43.9, 0x42494b],
      [45.05, 0xcac6af],
      [49.8, 0x344653],
    ]) {
      box(21, 0.16, 0.16, -114, h, 690 + s * 10.4, color)
      box(0.16, 0.16, 21, -114 + s * 10.4, h, 690, color)
    }
    for (let j = 0; j <= 8; j++) {
      const delta = -10.4 + j * 2.6
      box(0.13, 1.4, 0.13, -114 + delta, 44.36, 690 + 10.4 * s, 0x474e51)
      box(0.13, 1.4, 0.13, -114 + s * 10.4, 44.36, 690 + delta, 0x474e51)
      box(0.24, 4.8, 0.24, -114 + delta * 0.81, 47.5, 690 + 8.54 * s, 0x233440)
      box(0.24, 4.8, 0.24, -114 + s * 8.54, 47.5, 690 + delta * 0.81, 0x233440)
    }
  }
  box(21, 0.84, 21, -114, 50.2, 690, 0x333d41)
  box(20, 0.64, 20, -114, 50.85, 690, 0xccc6ae)
  box(6, 1.3, 6, -114, 51.81, 690, 0x354450)
  for (let j = 0; j < 10; j++)
    box(0.44, 1.52, 0.44, -114, 53.2 + j * 1.5, 690, j % 2 ? 0xe5e4d8 : 0xc54435)
  box(0.84, 0.9, 0.84, -114, 67.72, 690, 0xe5443f)
  for (const d of [-7, 6]) box(0.13, 5.2, 0.13, -114 + d, 53.7, 685, 0x43545a)
  box(58, 0.052, 86, -110, 20.025, 690, 0x626963)
  // Shallow, dark contact pads ground the tower footprint without extra materials.
  box(22.8, 0.035, 27.8, -114, 20.067, 690, 0x343b3a)
  for (let j = 0; j < 7; j++) box(9, 0.02, 0.15, -91, 20.064, 660 + j * 5, 0xe1d8b1)
  // Ground floor entry, canopy, windows, HVAC units and two simple service vans.
  box(3, 4.2, 0.35, -114, 22.2, 677.8, 0x35515b)
  box(7, 0.45, 4, -114, 25, 676, 0xb6b2a1)
  box(8.4, 0.12, 4.8, -114, 20.17, 676, 0x343b3d)
  for (let j = 0; j < 4; j++) box(2.5, 2.4, 0.25, -121 + j * 4.6, 23.4, 677.8, 0x9dc1c1)
  for (let j = 0; j < 3; j++) box(3.0, 1.3, 2.5, -120 + j * 6, 28.0, 694 + (j % 2) * 4, 0x606966)
  for (const [x, z, color] of [
    [-98, 662, 0xe9e5d7],
    [-91, 715, 0xd9a735],
  ] as const) {
    // Soft underbody shadow and contrasting lower sill.
    box(2.95, 0.035, 6.65, x, 20.071, z, 0x303737)
    box(2.6, 1.25, 6.3, x, 21.22, z, color)
    box(2.6, 1.26, 3.1, x, 22.43, z + 0.98, color)
    box(2.55, 0.85, 2.11, x, 22.24, z - 1.6, 0x364b55)
    box(2.62, 0.17, 2.17, x, 22.7, z - 1.6, color)
    // Broad windshield, side glazing, mirrors and a readable front fascia.
    box(2.28, 0.82, 0.09, x, 22.28, z - 2.68, 0x8db7bd)
    box(2.38, 0.12, 0.12, x, 22.77, z - 2.63, color)
    for (const side of [-1, 1]) {
      box(0.09, 0.68, 2.25, x + side * 1.31, 22.36, z + 0.9, 0x86afb6)
      box(0.14, 0.12, 0.52, x + side * 1.43, 22.18, z - 2.08, 0x303c40)
      box(0.12, 0.48, 0.12, x + side * 1.36, 22.02, z - 2.08, 0x303c40)
      // Four low-poly rubber wheels with metallic hubs.
      for (const dz of [-2.05, 2.05]) {
        const tire = new T.CylinderGeometry(0.43, 0.43, 0.24, 10)
        tire.rotateZ(Math.PI / 2)
        tire.translate(x + side * 1.32, 20.49, z + dz)
        const tc = new T.Color(0x202527)
        const cols = new Float32Array(tire.attributes.position.count * 3)
        for (let q = 0; q < cols.length; q += 3) tc.toArray(cols, q)
        tire.setAttribute('color', new T.BufferAttribute(cols, 3))
        parts.push(tire)
        box(0.045, 0.24, 0.24, x + side * 1.45, 20.49, z + dz, 0x9ca5a1)
      }
    }
    box(2.44, 0.34, 0.11, x, 20.84, z - 3.17, 0x3e4849)
    box(0.78, 0.44, 0.12, x, 21.18, z - 3.18, 0x242e31)
    // High visibility service stripe and compact roof beacon.
    box(2.62, 0.16, 0.08, x, 21.47, z - 3.16, 0xe9b638)
    box(2.62, 0.12, 5.85, x, 21.78, z, color === 0xe9e5d7 ? 0xf0bd36 : 0xe7e2cf)
    box(0.42, 0.18, 0.34, x, 23.12, z + 0.82, 0xf3a62d)
    for (const dx of [-0.9, 0.9]) box(0.48, 0.21, 0.08, x + dx, 21.37, z - 3.18, 0xffedb5)
  }
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  const merged = mergeGeometries(parts, false)
  parts.forEach((g) => g.dispose())
  if (merged) root.add(new T.Mesh(merged, mat))
  // Shared number atlas: one merged decal mesh for all eight unmistakable bays.
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#26363a'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.font = 'bold 82px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < 8; i++) {
    const x = i * 128
    ctx.fillStyle = '#d4d7cc'
    ctx.fillText(String(i + 1).padStart(2, '0'), x + 64, 63)
  }
  const atlas = new T.CanvasTexture(canvas)
  atlas.colorSpace = T.SRGBColorSpace
  const decals: T.BufferGeometry[] = []
  for (let i = 0; i < 8; i++) {
    const geo = new T.PlaneGeometry(5.2, 3.3)
    geo.rotateY(-Math.PI / 2)
    geo.translate(224.54, 35.6, bayZ[i])
    const uv = geo.attributes.uv
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (uv.getX(v) + i) / 8, uv.getY(v))
    decals.push(geo)
  }
  const numberMesh = new T.Mesh(mergeGeometries(decals, false)!, new T.MeshBasicMaterial({ map: atlas }))
  root.add(numberMesh)
  decals.forEach((g) => g.dispose())
  // One shared corrugated steel finish behind the physical ribs and glazing.
  const shutter = surface(1024, 256)
  const g = shutter.g
  const shade = g.createLinearGradient(0, 0, 0, 256)
  shade.addColorStop(0, '#2e3b42')
  shade.addColorStop(0.13, '#6d8086')
  shade.addColorStop(0.89, '#8a9496')
  shade.addColorStop(1, '#48555b')
  g.fillStyle = shade
  g.fillRect(0, 0, 1024, 256)
  for (let i = 0; i < 256; i++) {
    g.fillStyle = 'rgba(15,26,28,' + (0.065 + hash(i, 55) * 0.17) + ')'
    g.fillRect(i * 4, 0, 2, 256)
    g.fillStyle = '#c1cbd029'
    g.fillRect(i * 4 + 2, 0, 1, 256)
  }
  for (const x of [88, 897]) {
    g.fillStyle = '#c0311e'
    g.fillRect(x, 192, 37, 8)
    g.fillStyle = '#e6e3d3'
    g.fillRect(x, 200, 37, 12)
    g.font = 'bold 6px sans-serif'
    g.fillText('CAUTION', x + 3, 198)
    g.fillStyle = '#232b2e'
    g.fillText('KEEP CLEAR', x + 1, 208)
  }
  const doors = new T.InstancedMesh(
    new T.PlaneGeometry(57.6, 12.5),
    new T.MeshLambertMaterial({ map: shutter.tex }),
    8,
  )
  const light = surface(64, 64)
  const glow = light.g.createRadialGradient(32, 32, 1, 32, 32, 32)
  glow.addColorStop(0, '#ffecbeaa')
  glow.addColorStop(0.46, '#ffcc7b52')
  glow.addColorStop(1, '#ffcc7b00')
  light.g.fillStyle = glow
  light.g.fillRect(0, 0, 64, 64)
  const pools = new T.InstancedMesh(
    new T.PlaneGeometry(32, 32),
    new T.MeshBasicMaterial({
      map: light.tex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    16,
  )
  for (const [i, z] of bayZ.entries()) {
    doors.setMatrixAt(i, new T.Matrix4().makeRotationY(-Math.PI / 2).setPosition(226.06, 27.47, z))
    for (const k of [0, 1])
      pools.setMatrixAt(
        i * 2 + k,
        new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(220, 20.106, z + (k ? 20 : -20)),
      )
  }
  pools.visible = false
  root.add(doors, pools)
  // A small number of local practicals keep the tower and hangar portals legible at night.
  const points: number[] = []
  for (const z of bayZ) points.push(222.1, 35.7, z - 20, 222.1, 35.7, z + 20)
  points.push(-114, 68.7, 690, -114, 25.8, 676)
  const lightGeo = new T.BufferGeometry()
  lightGeo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const lights = new T.Points(
    lightGeo,
    new T.PointsMaterial({ color: 0xffd98b, size: 2.2, sizeAttenuation: false }),
  )
  lights.visible = false
  root.add(lights)
  return {
    setNight(night: boolean) {
      lights.visible = pools.visible = night
      doors.material.emissive.setHex(night ? 0x292621 : 0)
      numberMesh.material.color.setHex(night ? 0xa78a67 : 0xffffff)
    },
  }
}
