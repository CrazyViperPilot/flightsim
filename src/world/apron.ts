import * as T from 'three'
import { airports, apronPlan, apronOffset, taxiOffset, type AirportCode } from './airports'
import { serviceRoad } from './airportRoutes'
import { hash } from './height'
import { flushCanvas, paintCanvas, stripTexture } from './stripTexture'

type Plan = ReturnType<typeof apronPlan>
type Lamp = (u: number, y: number, v: number, color: number) => void

// Local X runs along the runway, Z points from the runway to the terminal.
// Both paint and models use metres from the first threshold, Y above field level.
// Yields between steps, true where the next one belongs in another frame.
function* pavement(plan: Plan, gates: number[], lamp: Lamp) {
  const { length, half, centre, side } = plan
  const g = paintCanvas(length > 2100 ? 4096 : 2048, 1024)
  const { canvas } = g
  const depth = 400,
    taxi = taxiOffset
  // Allocating 16 MB takes a few milliseconds.
  flushCanvas(g)
  yield true
  g.scale(canvas.width / length, canvas.height / depth)
  const yellow = '#ffcc37'
  const first = 70,
    last = length - first
  const links = [first, length * 0.32, length * 0.68, last]
  function lane(width: number, color: string) {
    g.lineWidth = width
    g.strokeStyle = color
    g.beginPath()
    g.moveTo(first, 0)
    g.lineTo(first, taxi - 32)
    g.arcTo(first, taxi, first + 32, taxi, 32)
    g.lineTo(last - 32, taxi)
    g.arcTo(last, taxi, last, 0, 32)
    g.lineTo(last, 0)
    for (const x of links.slice(1, -1)) {
      for (const sign of [-1, 1]) {
        g.moveTo(x, 0)
        g.arcTo(x, taxi, x + sign * 40, taxi, 32)
      }
    }
    g.stroke()
  }
  for (const [width, color] of [
    [32, '#696862'],
    [25, '#494c50'],
  ] as const) {
    lane(width, color)
    flushCanvas(g)
    yield
  }
  // Concrete slab joints, service road, clear zone and taxi lane.
  const west = centre - half,
    east = centre + half
  g.fillStyle = '#777978'
  g.fillRect(west, 140, 2 * half, 247)
  flushCanvas(g)
  yield
  for (let u = west, n = 1; u < east - 1; u += 10, n++) {
    for (let v = 140; v < 380; v += 10) {
      g.fillStyle = 'rgba(220,219,207,' + (0.34 + 0.22 * hash(u, v)) + ')'
      g.fillRect(u, v, Math.min(east - u, 9.78), 9.78)
    }
    if (n % 8) continue
    flushCanvas(g)
    yield
  }
  // Paint the same closed route the service vehicles follow.
  const road = serviceRoad(plan)
  g.beginPath()
  for (let d = 0; d < road.length; d += 2) {
    const p = road.at(d)
    g.lineTo(p.x, p.z)
  }
  g.closePath()
  for (const [w, color] of [
    [9, '#ebeadc'],
    [8, '#565d62'],
  ] as const) {
    g.strokeStyle = color
    g.lineWidth = w
    g.stroke()
  }
  g.strokeStyle = '#e7e5d7'
  g.lineWidth = 0.55
  g.setLineDash([4, 5])
  g.stroke()
  g.setLineDash([])
  flushCanvas(g)
  yield
  g.fillStyle = '#606366'
  g.fillRect(west, 298, 2 * half, 12)
  g.fillStyle = '#f6eddc'
  for (let u = west + 2; u < east - 4; u += 9) {
    g.fillRect(u, 304, 4, 0.65)
  }
  g.fillRect(west + 12, 220, 2 * half - 24, 0.7)
  g.fillRect(west, 297, 2 * half, 0.7)
  for (const x of links) {
    g.fillStyle = '#ffc739'
    for (const v of [60, 62]) {
      g.fillRect(x - 12, v, 24, 0.75)
      for (let i = -12; i < 12; i += 4) g.fillRect(x + i, v - 4, 2, 0.75)
    }
  }
  lane(1.05, yellow)
  flushCanvas(g)
  yield
  g.beginPath()
  for (const side of [-1, 1]) {
    const x = centre + side * (half - 25)
    g.moveTo(x + side * 44, taxi)
    g.bezierCurveTo(x - side * 30, taxi, x + side * 30, apronOffset, x - side * 44, apronOffset)
    g.lineTo(centre, apronOffset)
  }
  g.stroke()
  for (const [i, x] of gates.entries()) {
    g.strokeStyle = '#c95240'
    g.lineWidth = 0.7
    g.strokeRect(x - 24, 235, 48, 58)
    g.strokeStyle = yellow
    g.lineWidth = 1.1
    g.beginPath()
    g.moveTo(x + 30, apronOffset)
    g.arcTo(x, apronOffset, x, 268, 29)
    g.lineTo(x, 282)
    g.stroke()
    g.fillStyle = '#332f29'
    g.fillRect(x - 6, 221, 12, 9)
    g.fillStyle = yellow
    g.font = 'bold 8px sans-serif'
    g.textAlign = 'center'
    g.save()
    g.translate(x, 225.5)
    g.scale(side, 1)
    g.rotate(Math.PI)
    g.fillText('A' + (i + 1), 0, 2.5, 11)
    g.restore()
    // Contact shadows of jetways and parked aircraft.
    g.fillStyle = '#18223455'
    g.fillRect(x - 14, 280, 6, 36)
    if (i % 3 !== 0) {
      g.beginPath()
      g.ellipse(x, 267, 3.8, 22, 0, 0, Math.PI * 2)
      g.fill()
      g.fillRect(x - 17, 263, 34, 4)
    }
    flushCanvas(g)
    yield
  }
  g.fillStyle = '#19233455'
  g.fillRect(west + 12, 309, half * 2 - 24, 52)
  for (let u = first + 35; u < last - 30; u += 30) {
    if (links.some((x) => Math.abs(u - x) < 29)) continue
    for (const v of [taxi - 13, taxi + 13]) {
      if (v < taxi || u < west || u > east) lamp(u, 0.45, v, 0x327eff)
    }
    lamp(u, 0.22, taxi, 0x47ffc4)
  }
  for (const u of links)
    for (const v of [45, 73, 97]) for (const d of [-13, 13]) lamp(u + d, 0.4, v, 0x327eff)
  const paint = stripTexture(canvas.width, canvas.height, {
    anisotropy: 8,
    colorSpace: T.SRGBColorSpace,
  })
  yield* paint.read(g)
  // Bake apron floodlights at a lower resolution than the lane markings.
  const glow = paintCanvas(canvas.width / 2, canvas.height / 2)
  const pools = glow.canvas
  glow.scale(pools.width / length, pools.height / depth)
  glow.fillStyle = '#565458'
  glow.fillRect(0, 0, length, depth)
  for (let x = west + 20; x < east; x += 84) {
    const light = glow.createRadialGradient(x, 267, 0, x, 267, 81)
    light.addColorStop(0, '#ffecbe')
    light.addColorStop(1, '#ffdfaa00')
    glow.fillStyle = light
    glow.fillRect(x - 82, 185, 164, 164)
    flushCanvas(glow)
    yield
  }
  glow.globalCompositeOperation = 'multiply'
  // One large picture, clipped into bands to share the work between frames.
  glow.resetTransform()
  for (let y = 0; y < pools.height; y += 64) {
    glow.save()
    glow.beginPath()
    glow.rect(0, y, pools.width, 64)
    glow.clip()
    glow.drawImage(canvas, 0, 0, pools.width, pools.height)
    glow.restore()
    flushCanvas(glow)
    yield
  }
  const light = stripTexture(pools.width, pools.height, { colorSpace: T.SRGBColorSpace })
  yield* light.read(glow)
  const geo = new T.PlaneGeometry(length, depth, Math.ceil(length / 100), 4)
    .rotateX(-Math.PI / 2)
    .translate(length / 2, 0.05, depth / 2)
  return new T.Mesh(
    geo,
    new T.MeshLambertMaterial({ map: paint.map, emissiveMap: light.map, alphaTest: 0.45 }),
  )
}

// The terminal, tower, jet bridges and service vehicles share a single batch
// of solid shapes. Glazing is separate so it can light up at dusk.
// The caller runs the steps, all at once or spread over frames.
export function* addApron(group: T.Group, code: AirportCode, lamp: Lamp) {
  const plan = apronPlan(code)
  const { centre, half } = plan
  const gates = Array.from({ length: plan.gates }, (_, i) => centre + 62 * (i - (plan.gates - 1) / 2))
  const ground = yield* pavement(plan, gates, lamp)
  group.add(ground)
  yield
  const solid = new T.MeshLambertMaterial(),
    glass = new T.MeshLambertMaterial({ color: 0x32607a })
  const block = new T.BoxGeometry(),
    round = new T.SphereGeometry(0.5, 16, 10)
  const steel = 0x9ca8af,
    white = 0xe6e8e5,
    slate = 0x394857,
    orange = 0xff952e
  const batches = [
    { geo: block, mat: solid },
    { geo: block, mat: glass },
    { geo: round, mat: solid },
  ].map((batch) => {
    const matrices: T.Matrix4[] = [],
      colors: number[] = []
    function add(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color = 0xffffff,
      yaw = 0,
      pitch = 0,
      roll = 0,
    ) {
      matrices.push(
        new T.Matrix4()
          .makeRotationFromEuler(new T.Euler(pitch, yaw, roll))
          .scale(new T.Vector3(w, h, d))
          .setPosition(x, y, z),
      )
      colors.push(color)
    }
    function* finish() {
      const mesh = new T.InstancedMesh(batch.geo, batch.mat, matrices.length)
      for (const [i, matrix] of matrices.entries()) {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(colors[i]))
        if (i % 400 === 399) yield
      }
      mesh.computeBoundingSphere()
      group.add(mesh)
      yield
    }
    return { add, finish }
  })
  const [{ add: box }, { add: window }, { add: oval }] = batches
  const span = gates.length * 62
  box(centre, 7, 336, span, 14, 44, slate)
  box(centre, 14, 336, span + 4, 2, 49, steel)
  window(centre, 9, 313.8, span, 8, 1)
  for (let d = -span / 2; d <= span / 2; d += 6) box(centre + d, 7, 313, 0.46, 14, 1.3, white)
  for (const [i, x] of gates.entries()) {
    // Raised roof sections, clerestory and jet bridge with a dogleg at the stand.
    box(x, 15.2, 336, 59, 0.8, 45, white)
    for (const d of [-12, 0, 12]) window(x + d, 15.7, 336, 6, 0.45, 35)
    box(x - 12, 5, 300, 4, 3.8, 32, steel)
    window(x - 12, 5, 300, 4.2, 1.65, 32)
    box(x - 7, 5, 283, 14, 3.7, 4, white, 0.42)
    box(x - 12, 2, 286, 2.4, 4, 3, slate)
    box(x - 12, 8, 286, 1, 1, 1, orange)
    // Baggage carts waiting beside the stands.
    for (let n = 0; n < 3; n++) box(x + 22, 1, 268 + n * 4, 2, 1.8, 3, n === 0 ? orange : steel)
    if (i % 3 === 0) continue
    const livery = [0x147687, 0xc64b34, 0x204983, 0xeba32a][i % 4]
    oval(x, 4, 268, 4.7, 4.9, 40, white)
    oval(x, 4.8, 285, 2.9, 1.4, 3, slate)
    box(x, 7.3, 251, 0.65, 9, 5, livery, 0, -0.45)
    for (const sign of [-1, 1]) {
      box(x + sign * 9, 3.25, 265, 20, 0.62, 4, steel, sign * 0.42)
      box(x + sign * 17.9, 4, 261, 0.33, 1.9, 2.3, livery)
      box(x + sign * 4, 5.1, 252, 9, 0.4, 2.25, white, sign * 0.44)
      oval(x + sign * 6, 2.1, 269, 2.6, 2.6, 5.5, livery)
      oval(x + sign * 6, 2.1, 267, 1.9, 1.9, 1.2, slate)
      box(x + sign * 2, 1.3, 267, 0.7, 2.5, 1.7, slate)
      for (let n = -12; n <= 12; n += 1.3)
        box(x + sign * 2.28 * Math.sqrt(1 - (n * n) / 400), 4.3, 268 + n, 0.15, 0.46, 0.53, slate)
    }
    yield
  }
  // Higher departures hall, airport name on the apron-facing façade.
  window(centre, 20, 332, 94, 12, 42)
  box(centre, 26, 332, 100, 1.8, 49, white)
  box(centre, 16, 332, 100, 1.4, 49, white)
  // Local architectural motifs, simplified to keep the roofline readable
  // on approach. All variants stay within the same protected building area.
  if (code === 'EDDM') {
    // Suspended canopy over the central hall, with blue support masts.
    for (const d of [-48, 48]) {
      for (const v of [313, 353]) {
        box(centre + d, 31, v, 1.5, 26, 1.5, 0x2175ac)
        for (const s of [-1, 1]) {
          box(centre + d + s * 10, 37, v, 24, 0.52, 0.52, white, 0, 0, -s * 0.54)
        }
      }
    }
    for (let i = -6; i <= 6; i++) {
      const dz = i * 3.5
      box(centre, 28 + dz * dz * 0.009, 333 + dz, 132, 0.7, 3.8, white, 0, -dz * 0.018)
    }
  } else if (code === 'EDDF') {
    // Barrel vaults with raised glass strips.
    for (const x of [centre - 96, centre, centre + 96]) {
      const base = x === centre ? 27 : 16
      for (let i = -5; i <= 5; i++) {
        const a = i * 0.19
        box(
          x,
          base + 26 * Math.cos(a) - 14,
          333 + 26 * Math.sin(a),
          90,
          1.1,
          5.25,
          i % 4 === 0 ? 0x729bad : white,
          0,
          a,
        )
      }
    }
  } else if (code === 'EDDB') {
    box(centre, 27.5, 332, 184, 2.4, 61, 0x975139)
    box(centre, 20, 333, 168, 10, 37, 0x643d35)
    for (let x = -90; x <= 90; x += 9) box(centre + x, 13, 306, 1, 26, 1, 0x8c4430)
  }
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 96
  const g = canvas.getContext('2d')!
  g.fillStyle = '#102d46'
  g.fillRect(0, 0, 1024, 96)
  g.font = 'bold 68px sans-serif'
  g.textAlign = 'center'
  g.fillStyle = '#ffc53e'
  g.fillText(code, 126, 73)
  g.fillStyle = 'white'
  g.fillText(airports[code].name.toUpperCase(), 618, 73, 750)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const sign = new T.Mesh(new T.PlaneGeometry(90, 8.5), new T.MeshBasicMaterial({ map }))
  sign.position.set(centre, 21, code === 'EDDB' ? 305 : 310.8)
  sign.rotation.y = Math.PI
  sign.scale.x = plan.side
  group.add(sign)
  const tower = centre - half + 57,
    h = 32 + plan.gates * 3
  box(tower, h / 2, 320, 10, h, 12, white)
  box(tower, h / 2, 313.8, 4, h, 1, slate)
  box(tower, h - 2, 320, 16, 6, 16, steel)
  box(tower, h, 320, 22, 1.8, 22, slate)
  window(tower, h + 3, 320, 19, 5, 19)
  box(tower, h + 6, 320, 22, 1.5, 22, white)
  box(tower, h + 13, 320, 0.65, 14, 0.65, orange)
  oval(tower + 5, h + 9, 320, 5, 5, 5, white)
  lamp(tower, h + 20, 320, 0xff3220)
  const hangar = centre + half - 48
  box(hangar, 10, 332, 76, 20, 54, steel)
  box(hangar, 20, 332, 79, 2, 57, white)
  for (const d of [-18, 18]) {
    box(hangar + d, 8, 305, 34, 16, 1, slate)
    window(hangar + d, 11, 304, 32, 3, 1)
    box(hangar + d, 17, 304, 34, 1, 1, orange)
  }
  for (let x = centre - half + 20; x < centre + half; x += 84) {
    box(x, 12, 296, 0.52, 24, 0.52, slate)
    box(x, 24, 296, 6, 1.4, 1, steel)
    for (const d of [-2, 0, 2]) lamp(x + d, 24, 295, 0xffe6ae)
  }
  for (const batch of batches) yield* batch.finish()
  return (lit: boolean) => {
    glass.emissive.setHex(lit ? 0xeabc72 : 0)
    ground.material.emissive.setHex(lit ? 0xbfbcb8 : 0)
  }
}
