import { canopy, coaming, enamel, hudGlass, panelFinish } from './finish'
import type { Point } from '../missions/valley'
import { addSeat } from './seat'
import { addConsoles } from './consoles'
import { instruments } from './dataEntry'
import { dataKeys, commands, gearLabel } from './avionics'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { FlightState, ControlInput } from '../contracts'
import { hud, cluster, surface } from './displays'

export function createCockpit(separateAssemblies = false) {
  const root = new T.Group(),
    buttons: T.Object3D[] = []
  // A shared grain tile breaks up the solid finishes. No extra light passes
  // or per-frame noise generation are required on the headset.
  const pixels = new Uint8Array(128 * 128 * 4)
  let seed = 105
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const gray = 184 + (seed >>> 26)
    pixels[i] = pixels[i + 1] = pixels[i + 2] = gray
    pixels[i + 3] = 255
  }
  const grain = new T.DataTexture(pixels, 128, 128, T.RGBAFormat)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.generateMipmaps = true
  grain.magFilter = T.LinearFilter
  grain.minFilter = T.LinearMipmapLinearFilter
  grain.needsUpdate = true
  const daylight = { value: 1 }
  const paint = (color: number) => enamel(color, grain, color === 0x515e67)
  const black = paint(0x0d1318),
    metal = paint(0x515e67),
    charcoal = paint(0x252e34),
    pale = paint(0xa6ada8),
    red = paint(0xc32915)
  const parts = new Map<T.Material, T.BufferGeometry[]>()
  // Static cockpit parts are batched by finish, including hardware and fasteners.
  function part(
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    m: T.Material,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    if (!parts.has(m)) parts.set(m, [])
    const g = geo.index ? geo.toNonIndexed() : geo
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    parts.get(m)!.push(g)
  }
  function box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    m: T.Material,
    r = 0,
    angle = 0,
  ) {
    part(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z, m, 0, 0, angle)
  }
  function bolt(x: number, y: number, z: number, r = 0.008) {
    part(new T.CylinderGeometry(r, r, 0.006, 8), x, y, z, metal, Math.PI / 2)
    box(r * 1.3, 0.001, 0.001, x, y, z + 0.0033, black, 0, 0.7)
  }
  function mesh(
    geo: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    p: T.Object3D = root,
  ) {
    const o = new T.Mesh(geo, m)
    o.position.set(x, y, z)
    p.add(o)
    return o
  }
  root.name = 'Viper Cockpit'
  function batch(name: string) {
    const group = new T.Group()
    group.name = name
    root.add(group)
    for (const [m, geos] of parts) {
      const o = mesh(mergeGeometries(geos), m, 0, 0, 0, group)
      o.name = name + ' ' + group.children.length
    }
    parts.clear()
  }
  const kit = { part, box, black, metal, charcoal, pale, red }
  addSeat(kit)
  if (separateAssemblies) batch('Seat and pedals')
  coaming(kit)
  const instrument = cluster()
  const glass = canopy(instrument.tex, grain, daylight)
  root.add(glass.mesh)
  const controls = instrument.controls
  const updateData = instruments(kit, controls)
  const refreshConsoles = addConsoles(kit, root, buttons, controls)
  const fixedSwitches = new Set(buttons)
  if (separateAssemblies) batch('Side consoles')
  box(1.21, 0.13, 1.76, 0, -0.86, -0.25, black)
  box(1.15, 0.59, 0.22, 0, -0.51, -0.82, charcoal, 0.042)
  box(1.1, 0.39, 0.042, 0, -0.415, -0.69, black, 0.024)
  mesh(new T.PlaneGeometry(1.07, 0.401), panelFinish(instrument.tex, daylight), 0, -0.415, -0.665)
  // Physical MFD bezels follow the screen rectangles drawn by cluster() on the
  // 1.07 x 0.401 m panel plane. The rails sit just ahead of the glass edges.
  for (const cx of [-0.35, 0.35]) {
    const w = 0.276,
      h = 0.287,
      z = -0.655,
      y = -0.39
    box(w, 0.014, 0.022, cx, y + h / 2, z, metal, 0.006)
    box(w, 0.014, 0.022, cx, y - h / 2, z, metal, 0.006)
    box(0.014, h, 0.022, cx - w / 2, y, z, metal, 0.006)
    box(0.014, h, 0.022, cx + w / 2, y, z, metal, 0.006)
    // Knurled edge screws and small tactile bezel keys, kept outside the image.
    for (let i = 0; i < 5; i++) {
      const xx = cx - 0.096 + i * 0.048
      box(0.032, 0.021, 0.018, xx, y + h / 2 + 0.019, z, charcoal, 0.005)
      box(0.032, 0.021, 0.018, xx, y - h / 2 - 0.019, z, charcoal, 0.005)
      bolt(xx, y + h / 2, z + 0.011, 0.003)
      bolt(xx, y - h / 2, z + 0.011, 0.003)
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const yy = y + 0.096 - i * 0.048
        box(0.021, 0.032, 0.018, cx + side * (w / 2 + 0.019), yy, z, charcoal, 0.005)
        part(
          new T.CylinderGeometry(0.0035, 0.0035, 0.003, 8),
          cx + side * (w / 2 - 0.002),
          yy,
          z + 0.012,
          pale,
          Math.PI / 2,
        )
      }
  }
  // The six lower softkeys accept hits on the illuminated legend and on
  // the raised bezel below it. Hit planes are not submitted for drawing.
  const pads: T.Mesh[] = []
  const touch = new T.MeshBasicMaterial({ visible: false })
  for (const [side, actions] of commands.entries()) {
    for (const [i, action] of actions.entries()) {
      const pad = mesh(
        new T.PlaneGeometry(0.088, 0.064),
        touch,
        (side ? 0.35 : -0.35) + (i - 1) * 0.092,
        -0.526,
        -0.643,
      )
      pad.userData.action = action
      pads.push(pad)
      buttons.push(pad)
    }
  }
  // The key labels use the same atlas as the instruments. A separate cap
  // surface on each raised key preserves legibility when viewed from the side.
  const keyFaces = new T.MeshBasicMaterial({ map: instrument.tex })
  const px = (x: number) => ((x - 1024) * 1.07) / 2048
  const py = (y: number) => -0.415 + ((384 - y) * 0.401) / 768
  function keycap(x: number, y: number, w: number, h: number) {
    const cx = px(x + w / 2),
      cy = py(y + h / 2)
    box((w * 1.07) / 2048, (h * 0.401) / 768, 0.011, cx, cy, -0.66, charcoal, 0.003)
    const face = new T.PlaneGeometry(((w - 5) * 1.07) / 2048, ((h - 5) * 0.401) / 768)
    const attr = face.attributes.uv
    for (let i = 0; i < attr.count; i++)
      attr.setXY(
        i,
        (x + 2.5 + attr.getX(i) * (w - 5)) / 2048,
        1 - (y + 2.5 + (1 - attr.getY(i)) * (h - 5)) / 768,
      )
    part(face, cx, cy, -0.6541, keyFaces)
  }
  for (let i = 0; i < 6; i++) keycap(720 + i * 102, 27, 90, 58)
  for (let i = 0; i < 12; i++) keycap(832 + (i % 3) * 130, 108 + Math.floor(i / 3) * 78, 119, 63)
  // LIST, 5 CRUS, 6 TIME, 8 FIX and RCL on the raised centre keypad.
  const keyCentres = [
    [1071, 56],
    [1021.5, 217.5],
    [1151.5, 217.5],
    [1021.5, 295.5],
    [891.5, 373.5],
  ]
  dataKeys.forEach(([action, label], i) => {
    const [x, y] = keyCentres[i]
    const pad = mesh(new T.PlaneGeometry(i ? 0.062 : 0.047, 0.034), touch, px(x), py(y), -0.653)
    pad.userData = { action, label }
    buttons.push(pad)
  })
  for (const x of [772, 1274])
    for (const y of [159, 321]) {
      const cx = px(x),
        cy = py(y - 17)
      part(new T.CylinderGeometry(0.017, 0.02, 0.026, 16), cx, cy, -0.652, black, Math.PI / 2)
      part(new T.CylinderGeometry(0.015, 0.016, 0.005, 16), cx, cy, -0.638, metal, Math.PI / 2)
      for (let j = -3; j <= 3; j++)
        box(0.026 - Math.abs(j) * 0.002, 0.0016, 0.0017, cx, cy + j * 0.0037, -0.635, black)
      box(0.003, 0.008, 0.0018, cx - 0.004, cy + 0.008, -0.634, pale, 0, 0.4)
    }
  for (let i = 0; i < 3; i++) {
    const x = px(815 + i * 210),
      y = py(580)
    part(new T.TorusGeometry(0.051, 0.004, 6, 36), x, y, -0.661, metal)
    part(new T.TorusGeometry(0.049, 0.003, 6, 36), x, y, -0.657, black)
  }
  // Panel joints and recessed fasteners add scale around the instruments.
  for (const x of [-0.522, -0.18, 0.18, 0.522]) {
    box(0.0025, 0.345, 0.003, x, -0.415, -0.663, metal)
    for (const y of [-0.57, -0.26]) bolt(x, y, -0.661, 0.004)
  }
  // Sculpted glare shield and a recessed projector, above the instrument stack.
  box(0.5, 0.04, 0.32, 0, -0.197, -0.809, black, 0.017)
  box(0.44, 0.014, 0.28, 0, -0.17, -0.825, charcoal, 0.007)
  for (const side of [-1, 1]) {
    const k = side
    box(0.115, 0.47, 1.55, k * 0.582, -0.505, -0.175, charcoal, 0.027)
    box(0.24, 0.23, 1.044, k * 0.461, -0.612, 0.066, black, 0.017)
    box(0.09, 0.055, 1.6, k * 0.56, -0.247, -0.155, metal, 0.012)
    box(0.052, 0.026, 1.68, k * 0.545, -0.212, -0.161, black, 0.009)
    box(0.432, 0.052, 0.36, k * 0.397, -0.219, -0.833, black, 0.015, -k * 0.1)
    box(0.397, 0.018, 0.35, k * 0.4, -0.187, -0.842, charcoal, 0.007, -k * 0.1)
    box(0.04, 0.087, 0.17, k * 0.534, -0.158, -0.812, black, 0.012)
    for (let j = 0; j < 7; j++) {
      const x = k * (0.248 + j * 0.046)
      bolt(x, -0.205 - j * 0.0046, -0.65, 0.006)
      box(0.019, 0.011, 0.002, x, -0.195 - j * 0.0046, -0.65, j === 1 ? red : metal, 0.001)
    }
    for (let i = 0; i < 13; i++) {
      const z = 0.465 - i * 0.085
      part(new T.CylinderGeometry(0.005, 0.005, 0.003, 8), k * 0.547, -0.198, z, metal)
      box(0.006, 0.001, 0.001, k * 0.547, -0.196, z, black)
    }
    // Recessed sidewall stiffeners and the canopy rail below the sill.
    box(0.012, 0.024, 0.98, k * 0.52, -0.297, 0.036, black, 0.003)
    for (let i = 0; i < 6; i++) {
      const z = -0.374 + i * 0.16
      box(0.012, 0.135, 0.017, k * 0.52, -0.383, z, black, 0.003)
      for (const y of [-0.298, -0.436])
        part(new T.CylinderGeometry(0.005, 0.005, 0.006, 8), k * 0.512, y, z, metal, 0, 0, Math.PI / 2)
    }
    box(0.02, 0.18, 0.031, k * 0.228, -0.083, -0.814, charcoal, 0.007, k * 0.055)
    box(0.031, 0.164, 0.094, k * 0.241, -0.102, -0.777, black, 0.008, -k * 0.07)

    box(0.19, 0.012, 0.014, k * 0.119, -0.164, -0.779, metal, 0.005)
  }
  // F-16 front coaming is a low, layered glare shield; the curved canopy bow
  // belongs behind the pilot's eye and is intentionally absent from the HUD view.
  box(1.12, 0.055, 0.24, 0, -0.194, -0.96, charcoal, 0.055)
  box(1.06, 0.028, 0.17, 0, -0.157, -0.984, black, 0.03)
  box(0.78, 0.012, 0.07, 0, -0.139, -0.999, charcoal, 0.005)
  // Annunciators share one small atlas, updated only on state changes.
  const lamps = surface(768, 128)
  const lampMat = new T.MeshBasicMaterial({ map: lamps.tex })
  let lastLampState = ''
  function annunciate(s: FlightState) {
    const test = controls.switches.lampTest
    const caution = test || s.fuel < 0.15 || (s.aoa > 0.35 && !s.grounded) || s.crashed
    const right = test ? 'LAMP TEST' : s.brakePosition > 0.015 ? 'SPD BRK' : gearLabel(s.gearPosition)
    const state = Number(caution) + right
    if (state === lastLampState) return
    lastLampState = state
    const g = lamps.g
    g.textAlign = 'center'
    g.font = 'bold 49px monospace'
    for (const i of [0, 1]) {
      g.fillStyle = i ? '#172f2b' : caution ? '#db550d' : '#2b2722'
      g.fillRect(i * 384, 0, 384, 128)
      g.fillStyle = i ? '#a8d1c3' : caution ? '#fff1be' : '#928677'
      g.fillText(i ? 'STATUS' : 'MASTER', i * 384 + 192, 53)
      g.fillText(i ? right : 'CAUTION', i * 384 + 192, 107)
    }
    lamps.tex.needsUpdate = true
  }
  for (const side of [-1, 1]) {
    if (side < 0) {
      box(0.116, 0.046, 0.061, side * 0.33, -0.148, -0.75, black, 0.006)
      const face = new T.PlaneGeometry(0.096, 0.032)
      const uv = face.attributes.uv
      for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * 0.5)
      part(face, side * 0.33, -0.148, -0.719, lampMat)
      const status = face.clone()
      const attr = status.attributes.uv
      for (let j = 0; j < attr.count; j++) attr.setX(j, attr.getX(j) + 0.5)
      box(0.116, 0.046, 0.061, -0.451, -0.148, -0.75, black, 0.006)
      part(status, -0.451, -0.148, -0.719, lampMat)
    }
    for (let i = 0; i < 6; i++) {
      const x = side * (0.401 + i * 0.017)
      box(0.009, 0.004, 0.094, x, -0.175 - i * 0.0017, -0.826, black, 0.001)
    }
  }
  for (const x of [-0.48, -0.34, 0.34, 0.48]) {
    bolt(x, -0.16, -0.84, 0.005)
    box(0.036, 0.01, 0.018, x, -0.136, -0.939, metal, 0.004)
  }
  // Seat shoulder frame and harness hardware sit behind the eye point, outside
  // the forward sightline, and visually anchor the rear cockpit silhouette.
  for (const side of [-1, 1]) {
    const rail = new T.CatmullRomCurve3([
      new T.Vector3(side * 0.55, -0.68, 0.553),
      new T.Vector3(side * 0.52, -0.15, 0.568),
      new T.Vector3(side * 0.42, 0.48, 0.62),
      new T.Vector3(side * 0.28, 0.66, 0.72),
    ])
    part(new T.TubeGeometry(rail, 20, 0.025, 8, false), 0, 0, 0, charcoal)
    part(new T.TubeGeometry(rail, 20, 0.006, 6, false), -side * 0.018, 0, -0.01, metal)
    box(0.092, 0.155, 0.071, side * 0.443, 0.35, 0.584, black, 0.012, side * 0.18)
    for (let i = 0; i < 4; i++) bolt(side * (0.45 - i * 0.0065), 0.29 + i * 0.036, 0.548, 0.004)
  }
  const combiner = hudGlass(daylight)
  combiner.position.z = -0.814
  root.add(combiner)
  combiner.renderOrder = 4
  const display = hud(controls)
  root.add(display.plane)
  const stick = new T.Group(),
    throttle = new T.Group()
  stick.name = 'Side stick'
  throttle.name = 'Throttle'
  root.add(stick, throttle)
  stick.position.set(0.352, -0.532, -0.165)
  mesh(new T.CylinderGeometry(0.028, 0.036, 0.178, 12), charcoal, 0, 0.09, 0, stick)
  mesh(new RoundedBoxGeometry(0.078, 0.098, 0.103, 2, 0.022), black, 0, 0.196, 0, stick)
  mesh(new T.SphereGeometry(0.014, 12, 8), red, -0.023, 0.238, 0.028, stick)
  mesh(new T.CylinderGeometry(0.017, 0.018, 0.021, 10), metal, 0.017, 0.25, -0.016, stick)
  mesh(new RoundedBoxGeometry(0.13, 0.135, 0.093, 2, 0.025), charcoal, 0, 0, 0, throttle)
  mesh(new T.CylinderGeometry(0.037, 0.037, 0.164, 16), black, 0, 0.058, 0, throttle).rotateZ(
    Math.PI / 2,
  )
  mesh(new T.SphereGeometry(0.012, 10, 6), red, 0.082, 0.066, 0.017, throttle)
  for (const [i, x] of [-0.037, 0.005, 0.043].entries()) {
    mesh(new T.CylinderGeometry(0.011, 0.013, 0.012, 10), i ? metal : red, x, 0.094, 0, throttle)
  }
  mesh(new RoundedBoxGeometry(0.043, 0.024, 0.016, 1, 0.005), metal, 0.001, 0.195, 0.054, stick)
  mesh(new T.CylinderGeometry(0.011, 0.014, 0.012, 10), black, 0.001, 0.195, 0.066, stick).rotation.x =
    Math.PI / 2
  mesh(new RoundedBoxGeometry(0.028, 0.039, 0.023, 1, 0.006), red, -0.008, 0.167, -0.047, stick)
  // Gated throttle track with a recessed scale and a boot under the side stick.
  box(0.064, 0.012, 0.345, -0.329, -0.494, -0.25, metal, 0.004)
  box(0.034, 0.009, 0.318, -0.329, -0.486, -0.25, black, 0.003)
  for (let n = 0; n < 11; n++)
    box(n % 5 ? 0.011 : 0.019, 0.002, 0.003, -0.303, -0.487, -0.132 - n * 0.0241, pale)
  for (let i = 0; i < 5; i++)
    part(
      new T.CylinderGeometry(0.053 - i * 0.005, 0.056 - i * 0.005, 0.012, 16),
      0.353,
      -0.494 + i * 0.011,
      -0.165,
      i % 2 ? black : charcoal,
    )
  box(0.63, 0.128, 0.043, 0, -0.65, -0.682, charcoal, 0.012)
  for (const x of [-0.309, 0.309]) for (const y of [-0.695, -0.617]) bolt(x, y, -0.661, 0.004)
  const stripLight = new T.MeshBasicMaterial({ color: 0x171d1f })
  for (const s of [-1, 1]) {
    box(0.022, 0.017, 0.84, 0.511 * s, -0.297, -0.016, black, 0.003)
    box(0.006, 0.007, 0.822, 0.498 * s, -0.298, -0.016, stripLight)
    box(0.168, 0.004, 0.008, 0.359 * s, -0.234, -0.645, stripLight)
  }
  const strip = surface(1024, 128)
  strip.g.fillStyle = '#172228'
  strip.g.fillRect(0, 0, 1024, 128)
  strip.g.fillStyle = '#ede9d1'
  strip.g.textAlign = 'center'
  strip.g.font = 'bold 29px monospace'
  ;['gear', 'airbrake', 'assist', 'brakes'].forEach((a, i) => {
    const x = (i - 1.5) * 0.15
    strip.g.fillStyle = '#080e10'
    strip.g.fillRect(256 * i + 30, 52, 196, 63)
    strip.g.fillStyle = '#a5afae'
    strip.g.fillRect(256 * i + 9, 13, 2, 100)
    strip.g.fillStyle = '#ede9d1'
    strip.g.fillText(['GEAR', 'SPD BRK', 'ASSIST', 'BRAKES'][i], 128 + 256 * i, 27)
    const obj = mesh(
      new RoundedBoxGeometry(0.102, 0.041, 0.024, 1, 0.005),
      new T.MeshStandardMaterial({ color: 0x343a3b }),
      x,
      -0.668,
      -0.642,
    )
    obj.name = a
    obj.userData.action = a
    buttons.push(obj)
  })
  const legends = new T.MeshBasicMaterial({ map: strip.tex })
  mesh(new T.PlaneGeometry(0.6, 0.111), legends, 0, -0.649, -0.659)
  batch('Airframe and instrument panel')
  let prev = -1
  // Emissive spill on cockpit finishes stays local to the aircraft and avoids
  // adding dynamic point lights to the terrain and clouds.
  function refresh() {
    refreshConsoles()
    const { switches: sw, dials, night } = controls
    const level = dials.flood / 4
    stripLight.color.setHex(0xff9641).multiplyScalar(level * 1.35 + 0.008)
    for (const [m, w] of [
      [black, 0.018],
      [charcoal, 0.046],
      [metal, 0.085],
      [pale, 0.16],
    ] as const)
      m.emissive.setHex(0xff9954).multiplyScalar(w * level)
    legends.color.setHex(!sw.panel ? 0x686b78 : night ? 0xffba78 : 0xffffff)
    for (const [i, pad] of pads.entries()) pad.layers.mask = (i < 3 ? sw.leftMfd : sw.rightMfd) ? 1 : 0
    prev = -1
  }
  refresh()
  function setNight(enabled: boolean) {
    if (controls.night === enabled) return
    daylight.value = enabled ? 0.09 : 1
    controls.setNight(enabled)
    refresh()
  }
  function reset() {
    controls.reset()
    refresh()
  }
  function select(action: string) {
    if (!instrument.controls.select(action)) return false
    refresh()
    return true
  }
  const switches = buttons.filter(
    (b) => !fixedSwitches.has(b) && b instanceof T.Mesh && b.material !== touch,
  )
  function update(
    s: FlightState,
    c: ControlInput,
    force = false,
    gate?: Point,
    germany?: HTMLImageElement,
  ) {
    stick.rotation.set(c.pitch * 0.28, 0, -c.roll * 0.32)
    throttle.position.set(-0.329, -0.416, -0.132 - c.throttle * 0.241)
    display.draw(s, gate)
    if (force || Math.abs(s.time - prev) > 0.095) {
      prev = s.time
      instrument.display(s, c, gate, germany)
      annunciate(s)
      updateData(s, !!germany)
      switches.forEach((b, i) => {
        const lit = controls.switches.lampTest || [s.gear, s.airbrake, c.assist, c.brakes][i]
        ;((b as T.Mesh).material as T.MeshStandardMaterial).emissive.setHex(lit ? 0x158d47 : 0)
      })
    }
  }
  return {
    root,
    update,
    stick,
    throttle,
    buttons,
    select,
    controls,
    setNight,
    reset,
    sun: glass.sun.value,
  }
}
