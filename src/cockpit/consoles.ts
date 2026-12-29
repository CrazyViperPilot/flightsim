import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Avionics, Dial, Toggle } from './avionics'
import type { CockpitKit } from './kit'
import { surface } from './displays'

/** Side shelves. One vertical texel strip per side, nose at the top. */
export function addConsoles(
  { part, box, black, metal, charcoal, pale, red }: CockpitKit,
  root: T.Group,
  buttons: T.Object3D[],
  controls: Avionics,
) {
  const { g, tex } = surface(512, 2048)
  const faceMaterial = new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.72,
    emissiveMap: tex,
    emissive: 0x454545,
  })
  const front = -0.43,
    length = 0.974,
    width = 0.111
  const toZ = (p: number) => front + (length * p) / 2048
  const rows: [string, Toggle, Toggle][][] = [
    [
      ['LIGHTS', 'position', 'landing'],
      ['HSD', 'orientation', 'runway'],
      ['HUD', 'tapes', 'ladder'],
      ['DATA', 'compass', 'load'],
    ],
    [
      ['POWER', 'hud', 'panel'],
      ['DISPLAYS', 'leftMfd', 'rightMfd'],
      ['BACKLIGHT', 'gauges', 'keys'],
      ['VIDEO', 'grid', 'filter'],
    ],
  ]
  const labels: Record<Toggle, [string, string]> = {
    position: ['POS', 'Positionslichter'],
    landing: ['LAND', 'Landescheinwerfer'],
    orientation: ['N UP', 'Norden oben'],
    runway: ['RWY', 'Landebahn auf der Karte'],
    tapes: ['SCALE', 'HUD-Skalen'],
    ladder: ['PITCH', 'Nickleiter'],
    compass: ['HDG', 'HUD-Kurs'],
    load: ['G', 'Lastvielfaches'],
    hud: ['HUD', 'HUD'],
    panel: ['PANEL', 'Konsolenbeleuchtung'],
    leftMfd: ['LEFT', 'Linkes Display'],
    rightMfd: ['RIGHT', 'Rechtes Display'],
    gauges: ['INST', 'Instrumentenlicht'],
    keys: ['KEYS', 'Tastenbeleuchtung'],
    grid: ['GRID', 'Geländekarte und Raster'],
    filter: ['GRN', 'Grünfilter'],
    lampTest: ['LAMP TEST', 'Lampentest'],
  }
  const dials: [Dial, string, string][][] = [
    [
      ['hudLevel', 'HUD BRT', 'HUD-Helligkeit'],
      ['range', 'HSD RNG', 'Kartenreichweite'],
    ],
    [
      ['mfdLevel', 'MFD BRT', 'Displayhelligkeit'],
      ['flood', 'FLOOD', 'Innenlicht'],
    ],
  ]
  const touch = new T.MeshBasicMaterial({ visible: false })
  function button(action: string, label: string, x: number, z: number, w: number, d: number) {
    const b = new T.Mesh(new T.BoxGeometry(w, 0.045, d), touch)
    b.position.set(x, -0.45, z)
    b.userData = { action, label }
    root.add(b)
    buttons.push(b)
  }
  // The moving parts share a single draw call. Recalculate their vertices only
  // on a setting change. Always rotate from the original geometry.
  const pieces: T.BufferGeometry[] = []
  const movers: { start: number; count: number; transform: () => T.Matrix4 }[] = []
  let cursor = 0
  function moving(geo: T.BufferGeometry, color: number, transform: () => T.Matrix4) {
    const g = geo.toNonIndexed(),
      count = g.attributes.position.count
    const rgb = new Float32Array(count * 3)
    const ink = new T.Color(color)
    for (let i = 0; i < count; i++) ink.toArray(rgb, i * 3)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    movers.push({ start: cursor, count, transform })
    cursor += count
    pieces.push(g)
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const [si, side] of [-1, 1].entries()) {
    const x = side * 0.463
    // Metal mounting channels and cam locks along the inboard edge of each shelf.
    const rail = side * 0.396
    box(0.019, 0.023, length, rail, -0.486, toZ(1024), charcoal, 0.003)
    box(0.004, 0.006, length, side * 0.389, -0.475, toZ(1024), metal)
    for (let i = 0; i < 13; i++) {
      const z = toZ(59 + i * 159)
      part(new T.CylinderGeometry(0.005, 0.005, 0.003, 8), rail, -0.473, z, metal)
      box(0.006, 0.001, 0.001, rail, -0.471, z, black)
    }
    // Elbow support on the stick side. The opposite shelf stays clear of the lever.
    if (si) {
      box(0.057, 0.061, 0.282, 0.354, -0.464, 0.161, charcoal, 0.01)
      box(0.078, 0.022, 0.283, 0.354, -0.431, 0.161, metal, 0.008)
      box(0.081, 0.042, 0.289, 0.354, -0.407, 0.161, black, 0.017)
      for (let j = 0; j < 7; j++) box(0.068, 0.004, 0.004, 0.354, -0.386, 0.053 + 0.036 * j, charcoal)
    } else {
      box(0.067, 0.009, 0.505, -0.352, -0.49, 0.195, metal, 0.004)
      box(0.062, 0.008, 0.496, -0.352, -0.482, 0.195, black, 0.003)
      for (let j = 0; j < 17; j++)
        box(0.048, 0.004, 0.007, -0.352, -0.477, 0.024 + j * 0.016, charcoal, 0.001)
      for (const z of [-0.403, -0.094]) box(0.051, 0.025, 0.013, -0.329, -0.477, z, charcoal, 0.003)
    }
    box(0.121, 0.021, length + 0.008, x, -0.49, toZ(1024), black, 0.006)
    box(0.115, 0.006, length + 0.003, x, -0.478, toZ(1024), metal)
    const face = new T.PlaneGeometry(width, length)
    const uv = face.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, (si + uv.getX(i)) / 2)
    part(face, x, -0.474, toZ(1024), faceMaterial, -Math.PI / 2)
    g.save()
    g.translate(si * 256, 0)
    g.fillStyle = '#11191e'
    g.fillRect(0, 0, 256, 2048)
    const title = (str: string, xx: number, y: number, size = 25, ink = '#e5e0c9') => {
      g.font = 'bold ' + size + 'px monospace'
      g.fillStyle = ink
      g.fillText(str, xx, y)
    }
    const panel = (start: number, h: number) => {
      const coat = g.createLinearGradient(0, start, 0, start + h)
      coat.addColorStop(0, '#3b4548')
      coat.addColorStop(0.045, '#202829')
      coat.addColorStop(0.94, '#171e20')
      coat.addColorStop(1, '#080e10')
      g.fillStyle = coat
      g.fillRect(3, start + 3, 250, h - 7)
      g.strokeStyle = '#768180'
      g.lineWidth = 2
      g.strokeRect(9, start + 10, 238, h - 21)
      g.fillStyle = '#ced2bf'
      g.fillRect(30, start + 59, 196, 2)
      box(0.112, 0.003, 0.003, x, -0.473, toZ(start), black)
      if (start >= 830) {
        g.fillStyle = '#7e8985'
        g.fillRect(127, start + 72, 2, 193)
      }
      for (const dx of [-0.046, 0.046]) {
        part(new T.CylinderGeometry(0.004, 0.004, 0.003, 8), x + dx, -0.472, toZ(start + 29), metal)
        box(0.005, 0.001, 0.001, x + dx, -0.4702, toZ(start + 29), black)
      }
    }
    panel(0, 270)
    title(si ? 'LAMP TEST' : 'RESET', 128, 221, 28)
    button(
      si ? 'lampTest' : 'restore',
      si ? 'Lampentest' : 'Anzeigen zurücksetzen',
      x,
      toZ(128),
      0.094,
      0.088,
    )
    for (let j = 0; j < 9; j++) {
      g.fillStyle = j % 2 ? '#e4ad43' : '#162025'
      g.fillRect(20 + j * 24, 37, 24, 26)
    }
    for (const d of [-1, 1]) {
      box(0.009, 0.027, 0.063, x + d * 0.026, -0.461, toZ(128), black, 0.004)
      box(0.006, 0.005, 0.061, x + d * 0.026, -0.447, toZ(128), metal, 0.001)
    }
    box(0.04, 0.012, 0.05, x, -0.466, toZ(131), black, 0.003)
    box(0.035, 0.019, 0.042, x, -0.451, toZ(128), red, 0.005)
    for (let j = 0; j < 4; j++) box(0.026, 0.002, 0.0015, x, -0.441, toZ(111 + 11 * j), charcoal)
    for (let i = 0; i < 2; i++) {
      const p = 270 + 280 * i
      panel(p, 280)
      const [dial, name, caption] = dials[si][i]
      title(name, 128, p + 40)
      const z = toZ(p + 157)
      for (let j = -6; j <= 6; j++) {
        g.save()
        g.translate(128, p + 157)
        g.rotate(j * 0.38)
        g.fillStyle = '#dadcd0'
        g.fillRect(-2, -80, 4, j % 3 ? 11 : 22)
        g.restore()
      }
      title('−', 54, p + 227)
      title('+', 202, p + 227)
      part(new T.CylinderGeometry(0.024, 0.025, 0.009, 14), x, -0.468, z, metal)
      part(new T.CylinderGeometry(0.019, 0.022, 0.021, 12), x, -0.453, z, black)
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8
        part(
          new T.BoxGeometry(0.003, 0.018, 0.004),
          x + 0.02 * Math.sin(a),
          -0.454,
          z + 0.02 * Math.cos(a),
          charcoal,
          0,
          a,
        )
      }
      for (const sign of [-1, 1]) {
        const symbol = sign < 0 ? '-' : '+'
        button(dial + symbol, caption + ' ' + symbol, x + sign * 0.026, z, 0.052, 0.11)
      }
      const swivel = () =>
        new T.Matrix4().makeRotationY((2 - controls.dials[dial]) * 1.14).setPosition(x, -0.44, z)
      moving(new T.BoxGeometry(0.012, 0.008, 0.036), 0x434d52, swivel)
      moving(new T.BoxGeometry(0.004, 0.002, 0.013).translate(0, 0.005, -0.011), 0xf3ebc6, swivel)
    }
    for (const [row, [header, left, right]] of rows[si].entries()) {
      const p = 830 + row * 302
      panel(p, 302)
      title(header, 128, p + 37, 28)
      for (const [col, dx] of [-0.025, 0.025].entries()) {
        const xx = x + dx,
          z = toZ(p + 171)
        const key = col ? right : left
        button(key, labels[key][1], xx, z, 0.05, 0.099)
        title(labels[key][0], col ? 186 : 70, p + 92, 23)
        title('OFF', col ? 186 : 70, p + 252, 21, '#bac3b8')
        part(new T.CylinderGeometry(0.014, 0.014, 0.006, 6), xx, -0.47, z, metal)
        part(new T.CylinderGeometry(0.009, 0.011, 0.008, 10), xx, -0.464, z, black)
        part(new T.TorusGeometry(0.012, 0.002, 5, 16), xx, -0.466, z, metal, Math.PI / 2)
        const tilt = () =>
          new T.Matrix4().makeRotationX(controls.switches[key] ? -0.56 : 0.56).setPosition(xx, -0.461, z)
        moving(new T.CylinderGeometry(0.004, 0.005, 0.024, 8).translate(0, 0.012, 0), 0xc7c8be, tilt)
        moving(
          new T.CylinderGeometry(0.006, 0.006, 0.013, 8).translate(0, 0.027, 0),
          row === 0 && !col ? 0xd33a23 : 0x9ca9ad,
          tilt,
        )
      }
    }
    g.restore()
  }
  const base = mergeGeometries(pieces),
    geo = base.clone()
  const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.28, roughness: 0.58 })
  const movingParts = new T.Mesh(geo, material)
  movingParts.name = 'Switches and selectors'
  root.add(movingParts)
  const v = new T.Vector3()
  function refresh() {
    for (const { start, count, transform } of movers) {
      const matrix = transform()
      for (let j = start; j < start + count; j++) {
        v.fromBufferAttribute(base.attributes.position, j).applyMatrix4(matrix)
        geo.attributes.position.setXYZ(j, v.x, v.y, v.z)
        v.fromBufferAttribute(base.attributes.normal, j).transformDirection(matrix)
        geo.attributes.normal.setXYZ(j, v.x, v.y, v.z)
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true
    geo.computeBoundingSphere()
    faceMaterial.emissive.setHex(controls.switches.panel ? (controls.night ? 0xffab5f : 0x838579) : 0)
    material.emissive.setHex(controls.night ? 0x352618 : 0)
  }
  return refresh
}
