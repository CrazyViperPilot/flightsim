import type { PanelLighting } from './lighting'
import { dialCover, dialFace, dialGlass } from './dialGlass'
import * as T from 'three'
import type { FlightState } from '../contracts'
import type { CockpitKit } from './kit'
import type { Avionics } from './avionics'
import { surface } from './displays'
import { steps, type Display, type Scene } from './refresh'

const turn = Math.PI * 2
// Positive dial angles run clockwise from twelve o'clock. One full turn of
// the altimeter hand is 1,000 feet, including below sea level.
export const speedAngle = (knots: number) => (T.MathUtils.clamp(knots / 800, 0, 1) - 0.5) * 5.3
export const altitudeAngle = (feet: number) => (feet / 1000) * turn

// Metres from the pilot's eye. Dials sit inside the centre panel's 210 px bays.
export function standby(
  kit: CockpitKit,
  root: T.Group,
  controls: Avionics,
  day: { value: number },
  lights: PanelLighting,
) {
  const { part, box, metal, black, charcoal } = kit
  // Paint the outer scales once. Only the small attitude face is uploaded in flight.
  const scales = surface(768, 384, 'Dials')
  const { g, tex } = surface(384, 384, 'Attitude')
  const hands = new T.Vector4()
  const dial = dialFace(scales.tex, hands)
  const glass = dialGlass(day, lights)
  const attitude = new T.MeshBasicMaterial({ map: tex })
  const ivory = new T.MeshBasicMaterial()
  const pointerColor = new T.Color(0xfff6d5)
  const ink = '#f0efdc'
  const y = -0.415 - (196 * 0.401) / 768
  const needles: T.Mesh[] = []
  const label = (s: string, x: number, y: number, size: number, color = ink) => {
    g.font = 'bold ' + size + 'px monospace'
    g.fillStyle = color
    g.fillText(s, x, y)
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  function tick(angle: number, r: number, length: number, width: number, color = ink) {
    g.save()
    g.rotate(angle)
    g.fillStyle = color
    g.fillRect(-width / 2, -r, width, length)
    g.restore()
  }
  const shade = g.createRadialGradient(0, -38, 40, 0, 0, 194)
  shade.addColorStop(0, 'rgba(109,158,180,0.07)')
  shade.addColorStop(0.83, 'rgba(0,0,0,0)')
  shade.addColorStop(1, 'rgba(0,0,0,0.84)')
  for (let i = 0; i < 3; i++) {
    const x = ((815 + 210 * i - 1024) * 1.07) / 2048
    box(0.107, 0.108, 0.011, x, y, -0.66, charcoal, 0.009)
    part(new T.CylinderGeometry(0.053, 0.053, 0.012, 56), x, y, -0.658, black, Math.PI / 2)
    part(new T.TorusGeometry(0.051, 0.003, 8, 56), x, y, -0.65, metal)
    part(new T.TorusGeometry(0.047, 0.003, 8, 56), x, y, -0.647, black)
    for (const dx of [-0.045, 0.045])
      for (const dy of [-0.045, 0.045]) {
        part(new T.CylinderGeometry(0.004, 0.004, 0.004, 10), x + dx, y + dy, -0.653, metal, Math.PI / 2)
        box(0.005, 0.001, 0.001, x + dx, y + dy, -0.6507, black, 0, dx * 34)
      }
    part(dialCover(), x, y, -0.646, glass)
    // The gasket sits just outside the clear aperture.
    part(new T.TorusGeometry(0.0447, 0.00086, 6, 56), x, y, -0.6456, metal)
    const face = new T.CircleGeometry(0.048, 56)
    if (i === 1) {
      part(face, x, y, -0.651, attitude)
      continue
    }
    const uv = face.attributes.uv
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i / 2 + uv.getX(k)) / 2)
    part(face, x, y, -0.651, dial)
    g.save()
    g.translate(192, 192)
    const enamel = g.createRadialGradient(0, -58, 12, 0, 0, 181)
    enamel.addColorStop(0, '#21272a')
    enamel.addColorStop(0.72, '#11171a')
    enamel.addColorStop(1, '#050709')
    g.fillStyle = enamel
    g.fillRect(-192, -192, 384, 384)
    const speed = i === 0
    for (let n = 0; n <= (speed ? 80 : 49); n++) {
      const angle = speed ? speedAngle(n * 10) : altitudeAngle(n * 20)
      const major = n % (speed ? 10 : 5) === 0
      tick(angle, 175, major ? 27 : n % 5 ? 11 : 19, major ? 6 : 3)
      if (major) label(String(speed ? n / 10 : n / 5), 121 * Math.sin(angle), -121 * Math.cos(angle), 39)
    }
    label(speed ? 'TAS' : 'ALT', 0, -64, 28)
    label(speed ? 'KNOTS' : 'FEET', 0, 50, 24)
    label('×100', 0, 77, 18, '#c7cdbc')
    g.fillStyle = shade
    g.fillRect(-192, -192, 384, 384)
    g.restore()
    scales.g.drawImage(g.canvas, i * 192, 0)
    // Actual pivoting meshes keep the hands smooth between texture refreshes.
    const hand = new T.Shape()
    hand.moveTo(-0.002, -0.009)
    hand.lineTo(-0.0014, 0.033)
    hand.lineTo(0, 0.041)
    hand.lineTo(0.0014, 0.033)
    hand.lineTo(0.002, -0.009)
    hand.closePath()
    const pointer = new T.Mesh(
      new T.ExtrudeGeometry(hand, { depth: 0.0008, bevelEnabled: false }),
      ivory,
    )
    pointer.position.set(x, y, -0.6495)
    pointer.name = speed ? 'Airspeed needle' : 'Altimeter needle'
    needles.push(pointer)
    root.add(pointer)
    part(new T.CylinderGeometry(0.005, 0.005, 0.004, 16), x, y, -0.647, black, Math.PI / 2)
    part(new T.CylinderGeometry(0.0025, 0.0025, 0.001, 12), x, y, -0.644, metal, Math.PI / 2)
  }

  function horizon(roll: number, pitch: number) {
    g.save()
    g.translate(192, 192)
    g.fillStyle = '#111619'
    g.fillRect(-192, -192, 384, 384)
    g.save()
    g.beginPath()
    g.arc(0, 0, 150, 0, turn)
    g.clip()
    g.rotate(-roll)
    g.translate(0, (pitch * 5 * 180) / Math.PI)
    const sky = g.createLinearGradient(0, -195, 0, 0)
    sky.addColorStop(0, '#154068')
    sky.addColorStop(1, '#589bc1')
    g.fillStyle = sky
    g.fillRect(-154, -660, 308, 660)
    const earth = g.createLinearGradient(0, 0, 0, 195)
    earth.addColorStop(0, '#ae7046')
    earth.addColorStop(1, '#532e1c')
    g.fillStyle = earth
    g.fillRect(-154, 0, 308, 660)
    g.fillStyle = ink
    for (let angle = -90; angle <= 90; angle += 5) {
      const yy = -angle * 5,
        w = angle === 0 ? 153 : angle % 10 ? 25 : 55
      g.fillRect(-w, yy - 2, 2 * w, 4)
      if (angle && angle % 10 === 0) label(String(Math.abs(angle)), 79, yy, 21)
    }
    g.restore()
    const inset = g.createRadialGradient(0, 6, 89, 0, 0, 150)
    inset.addColorStop(0, 'rgba(0,0,0,0)')
    inset.addColorStop(1, 'rgba(0,0,0,.59)')
    g.fillStyle = inset
    g.beginPath()
    g.arc(0, 0, 150, 0, turn)
    g.fill()
    for (const deg of [-90, -60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60, 90])
      tick((deg * turn) / 360, deg % 30 ? 164 : 176, deg % 30 ? 12 : 24, deg % 30 ? 4 : 6)
    g.save()
    g.rotate(-roll)
    g.fillStyle = '#ffcb53'
    g.beginPath()
    g.moveTo(0, -151)
    g.lineTo(-12, -124)
    g.lineTo(12, -124)
    g.fill()
    g.restore()
    g.fillStyle = shade
    g.fillRect(-192, -192, 384, 384)
    for (const [w, color] of [
      [15, '#2d210d'],
      [8, '#ffcb53'],
    ] as const) {
      g.strokeStyle = color
      g.lineWidth = w
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(-115, 0)
      for (const [x, y] of [
        [-42, 0],
        [-24, 22],
        [0, 0],
        [24, 22],
        [42, 0],
        [115, 0],
      ])
        g.lineTo(x, y)
      g.stroke()
    }
    g.restore()
    tex.needsUpdate = true
  }
  const display: Display<Scene> = {
    interval: 0.033,
    settings: () => '',
    // A quarter of a pixel at the rim of the ball and along the pitch ladder.
    content: ({ s }) => steps(s.roll, 1 / 600) + ',' + steps(s.pitch, 1 / 1146),
    paint: ({ s }) => horizon(s.roll, s.pitch),
  }
  function update(s: FlightState) {
    needles[0].rotation.z = -speedAngle(s.speed * 1.943844)
    needles[1].rotation.z = -altitudeAngle(s.y / 0.3048)
    const speed = -needles[0].rotation.z,
      alt = -needles[1].rotation.z
    hands.set(Math.sin(speed), Math.cos(speed), Math.sin(alt), Math.cos(alt))
    const light = !controls.switches.gauges ? 0x65696b : controls.night ? 0xffbe7d : 0xffffff
    dial.color.setHex(light)
    ivory.color.setHex(light).multiply(pointerColor)
    attitude.color.copy(dial.color)
  }
  return { update, display }
}
