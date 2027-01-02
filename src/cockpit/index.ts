import { annunciators } from './annunciators'
import { cockpitLayer, sunShadow } from '../aircraft/sunShadow'
import { panelLighting, wearTile } from './lighting'
import { displayFrames } from './bezels'
import { dialGlass } from './dialGlass'
import { frontPanels, panelFaces } from './front'
import { canopyWeather } from '../world/rain'
import { canopy, coaming, enamel, hudGlass, panelFinish } from './finish'
import type { Point } from '../missions/valley'
import { grips } from './hotas'
import { addPedals, addSeat } from './seat'
import { addConsoles } from './consoles'
import { instruments } from './dataEntry'
import { dataKeys, commands } from './avionics'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { FlightState, ControlInput } from '../contracts'
import { hud, cluster } from './displays'
import { refreshQueue, type Scene } from './refresh'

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
  const sun = { value: new T.Vector3(-0.6, 0.65, -0.5).normalize() }
  const lights = panelLighting()
  const wear = wearTile()
  const paint = (color: number) => enamel(color, grain, color === 0x515e67, sun, wear, lights)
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
    return group
  }
  const kit = { part, box, black, metal, charcoal, pale, red }
  addSeat(kit)
  // The seat comes first in its batches, so its vertices can be moved later.
  const seated = [...parts].map(
    ([m, geos]) => [m, geos.reduce((n, g) => n + g.attributes.position.count, 0)] as const,
  )
  addPedals(kit)
  const seatBatch = separateAssemblies ? batch('Seat and pedals') : undefined
  coaming(kit)
  const instrument = cluster()
  const controls = instrument.controls
  const data = instruments(kit, controls)
  const glass = canopy(instrument.tex, data.tex, grain, daylight, sun, instrument.screens)
  root.add(glass.mesh)
  // Light grey paint around the black panels, and the lettering of all of them.
  const rim = paint(0xe3e7df)
  const faces = panelFaces(controls)
  const refreshConsoles = addConsoles(kit, rim, root, buttons, controls, faces)
  if (separateAssemblies) batch('Side consoles')
  box(1.21, 0.13, 1.76, 0, -0.86, -0.25, black)
  box(1.36, 0.59, 0.22, 0, -0.51, -0.82, charcoal, 0.042)
  box(1.1, 0.39, 0.042, 0, -0.415, -0.69, black, 0.024)
  mesh(
    new T.PlaneGeometry(1.07, 0.401),
    panelFinish(instrument.tex, instrument.screens, daylight),
    0,
    -0.415,
    -0.665,
  )
  const updateMarkers = displayFrames(kit, controls)
  // The six lower softkeys accept hits on the illuminated legend and on
  // the raised bezel below it. Hit planes are not submitted for drawing.
  const pads: T.Mesh[] = []
  const touch = new T.MeshBasicMaterial({ visible: false })
  for (const [side, actions] of commands.entries()) {
    for (const [i, action] of actions.entries()) {
      const pad = mesh(
        mergeGeometries([
          new T.PlaneGeometry(0.088, 0.043).translate(0, -0.513, -0.662),
          new T.PlaneGeometry(0.046, 0.036).translate(0, -0.552, -0.637),
        ]),
        touch,
        (side ? 0.35 : -0.35) + (i - 1) * 0.092,
        0,
        0,
      )
      pad.userData.action = action
      pads.push(pad)
      buttons.push(pad)
    }
  }
  // The key labels use the same atlas as the panel. A separate cap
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
  // COM 1 on the top ICP row (first key from the left, same row as LIST).
  const com1Pad = mesh(new T.PlaneGeometry(0.047, 0.034), touch, px(765), py(56), -0.653)
  com1Pad.userData = { action: 'com1', label: 'COM 1 · Funken' }
  buttons.push(com1Pad)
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
  const front = frontPanels(kit, root, buttons, controls, faces, rim, dialGlass(daylight, lights))
  // Panel joints and recessed fasteners add scale around the instruments.
  for (const x of [-0.522, -0.18, 0.18, 0.522]) {
    box(0.0025, 0.345, 0.003, x, -0.415, -0.663, metal)
    for (const y of [-0.57, -0.26]) bolt(x, y, -0.661, 0.004)
  }
  // Sculpted glare shield and a recessed projector, above the instrument stack.
  box(0.5, 0.04, 0.32, 0, -0.197, -0.809, black, 0.017)
  box(0.44, 0.014, 0.28, 0, -0.17, -0.825, charcoal, 0.007)
  // Bulkhead behind the seat. It closes the gap behind the side consoles.
  box(0.99, 0.53, 0.065, 0, -0.504, 0.552, charcoal, 0.016)
  for (const side of [-1, 1]) {
    const k = side
    box(0.115, 0.47, 1.03, k * 0.582, -0.505, 0.085, charcoal, 0.027)
    box(0.03, 0.47, 0.6, k * 0.668, -0.505, -0.68, charcoal)
    box(0.24, 0.23, 1.044, k * 0.461, -0.612, 0.066, black, 0.017)
    box(0.09, 0.055, 1.07, k * 0.56, -0.247, 0.11, metal, 0.012)
    box(0.1, 0.02, 0.56, k * 0.6, -0.226, -0.68, metal, 0.006)
    box(0.052, 0.026, 1.68, k * 0.545, -0.212, -0.161, black, 0.009)
    box(0.432, 0.052, 0.36, k * 0.397, -0.219, -0.833, black, 0.015, -k * 0.1)
    box(0.397, 0.018, 0.35, k * 0.4, -0.187, -0.842, charcoal, 0.007, -k * 0.1)
    if (k > 0) box(0.04, 0.087, 0.17, k * 0.534, -0.158, -0.812, black, 0.012)
    // The warning lights take the right side, see front.ts.
    for (let j = 0; j < 7; j++)
      if (k < 0) bolt(k * (0.248 + j * 0.046), -0.205 - j * 0.0046, -0.65, 0.006)
    for (let i = 0; i < 13; i++) {
      const z = 0.465 - i * 0.085
      part(new T.CylinderGeometry(0.005, 0.005, 0.003, 8), k * 0.547, -0.198, z, metal)
      box(0.006, 0.001, 0.001, k * 0.547, -0.196, z, black)
    }
    // Recessed sidewall stiffeners and the canopy rail below the sill.
    box(0.012, 0.024, 0.9, k * 0.52, -0.297, 0.076, black, 0.003)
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
  const annunciate = annunciators(kit, controls, lights)
  for (const side of [-1, 1]) {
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
  // Gated throttle track with a recessed scale and a boot under the side stick.
  box(0.064, 0.012, 0.345, -0.329, -0.494, -0.25, metal, 0.004)
  box(0.034, 0.009, 0.318, -0.329, -0.486, -0.25, black, 0.003)
  for (const z of [-0.403, -0.094]) box(0.051, 0.025, 0.013, -0.329, -0.477, z, charcoal, 0.003)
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
  // Dark filler behind and below the auxiliary consoles, down to the floor.
  for (const k of [-1, 1]) box(0.29, 0.22, 0.26, k * 0.475, -0.72, -0.555, black)
  const stripLight = new T.MeshBasicMaterial({ color: 0x171d1f })
  for (const s of [-1, 1]) {
    box(0.022, 0.017, 0.775, 0.511 * s, -0.297, 0.0165, black, 0.003)
    box(0.006, 0.007, 0.757, 0.498 * s, -0.298, 0.0165, stripLight)
  }
  const frame = batch('Airframe and instrument panel')
  // Where the seat was built, to put it back exactly.
  const seat = seated.map(([material, count]) => {
    const mesh = (seatBatch ?? frame).children.find((o) => (o as T.Mesh).material === material) as T.Mesh
    const position = mesh.geometry.attributes.position as T.BufferAttribute
    return { geometry: mesh.geometry, position, built: position.array.slice(0, count * 3) }
  })
  let seatY = 0,
    seatZ = 0
  /** Shift of the seat in cockpit metres, for the seat settings of the headset. */
  function moveSeat(y: number, z: number) {
    if (y === seatY && z === seatZ) return
    seatY = y
    seatZ = z
    for (const { geometry, position, built } of seat) {
      for (let i = 0; i < built.length; i += 3)
        position.setXYZ(i / 3, built[i], built[i + 1] + y, built[i + 2] + z)
      position.needsUpdate = true
      geometry.boundingSphere = geometry.boundingBox = null
    }
  }
  const { stick, throttle } = grips(kit, batch)
  const refreshHud = refreshQueue([display.display])
  const refreshDisplays = refreshQueue([...instrument.displays, data.display])
  // After a restart the displays show the new flight at once.
  let restarted = false
  // Emissive spill on cockpit finishes stays local to the aircraft and avoids
  // adding dynamic point lights to the terrain and clouds.
  function refresh() {
    refreshConsoles()
    updateMarkers()
    const { switches: sw, dials } = controls
    const level = dials.flood / 4
    stripLight.color.setHex(0xff9641).multiplyScalar(level * 1.35 + 0.008)
    lights.refresh(controls)
    display.refresh()
    for (const [i, pad] of pads.entries()) pad.layers.mask = (i < 3 ? sw.leftMfd : sw.rightMfd) ? 1 : 0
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
    restarted = true
  }
  function select(action: string) {
    if (!instrument.controls.select(action)) return false
    refresh()
    return true
  }
  // Real shadows of the sills, glare shield and HUD frame that sweep across
  // the panels in a turn. Flight only, see aircraft/sunShadow.ts.
  function outdoors(renderer: T.WebGLRenderer) {
    const shadow = sunShadow({
      layer: cockpitLayer,
      centre: new T.Vector3(0, -0.36, -0.2),
      radius: 1.18,
      size: 1536,
      gain: 1.6,
    })
    const finishes = new Set<T.MeshStandardMaterial>()
    root.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) finishes.add(o.material)
    })
    for (const material of finishes) if (!material.transparent) shadow.receive(material)
    shadow.cast(root)
    return (scene: T.Scene, enabled: boolean) =>
      shadow.draw(
        renderer,
        scene,
        root,
        sun.value,
        enabled ? 0.92 * Math.min(1, sun.value.length()) : 0,
        false,
      )
  }
  let rain = 0
  /**
   * Call on every frame. The instruments, levers and warnings follow directly. The
   * HUD and the displays decide themselves when to draw, see refresh.ts.
   * `force` brings all of them up to date in this frame.
   */
  function update(
    s: FlightState,
    c: ControlInput,
    force = false,
    gate?: Point,
    germany?: HTMLImageElement,
    weaponHud?: import('../weapons/types').WeaponHudState,
  ) {
    stick.rotation.set(c.pitch * 0.064, 0, -c.roll * 0.064)
    throttle.position.set(-0.329, -0.41, -0.132 - c.throttle * 0.241)
    canopyWeather(glass.weather.value, rain, s)
    force ||= restarted
    restarted = false
    const busy = refreshHud(s.time, { force }, { s, gate, weaponHud })
    const taken = annunciate(s, c)
    const scene: Scene = { s, c, gate, germany }
    front.update(scene)
    refreshDisplays(s.time, { force, busy, taken }, scene)
  }
  return {
    moveSeat,
    root,
    update,
    stick,
    throttle,
    buttons,
    select,
    controls,
    setNight,
    reset,
    outdoors,
    flatten() {
      instrument.flatten()
      front.flatten()
    },
    sun: sun.value,
    /** Direction to a strike in world axes and its light at the cockpit, 0 to 1. */
    flash: glass.flash.value,
    /** Rain on the ground below, 0 to 1. */
    setRain(amount: number) {
      rain = amount
    },
  }
}
