import * as T from 'three'
import { gearLabel, type Avionics } from './avionics'
import { surface } from './displays'
import type { CockpitKit } from './kit'
import type { ControlInput, FlightState } from '../contracts'
import { signals } from './signals'
import type { PanelLighting } from './lighting'

// Keep the two existing warning windows on one atlas. Replace its pixels
// only when a legend or the lighting changes.
export function annunciators(
  { box, part, black, charcoal, metal }: CockpitKit,
  controls: Avionics,
  lights: PanelLighting,
) {
  const { g, tex } = surface(768, 128, 'Warnings')
  const lens = new T.MeshBasicMaterial({ map: tex })
  for (const [i, x] of [-0.33, -0.451].entries()) {
    box(0.116, 0.046, 0.061, x, -0.148, -0.75, black, 0.006)
    box(0.106, 0.041, 0.006, x, -0.148, -0.719, charcoal, 0.003)
    box(0.101, 0.036, 0.004, x, -0.148, -0.715, black, 0.002)
    const face = new T.PlaneGeometry(0.096, 0.032)
    const uv = face.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) * 0.5)
    part(face, x, -0.148, -0.7128, lens)
    for (const side of [-1, 1]) {
      part(
        new T.CylinderGeometry(0.0025, 0.0029, 0.002, 10),
        x + side * 0.054,
        -0.148,
        -0.718,
        metal,
        Math.PI / 2,
      )
      box(0.003, 0.0008, 0.0006, x + side * 0.054, -0.148, -0.7169, black, 0, side * 0.7)
    }
  }
  let previous = ''
  // A warning must not wait for its turn. Returns whether the legends changed.
  return (s: FlightState, c: ControlInput) => {
    const test = controls.switches.lampTest
    const caution = signals(s, c, controls).master
    const status = test ? 'LAMP TEST' : s.brakePosition > 0.015 ? 'SPD BRK' : gearLabel(s.gearPosition)
    const night = controls.night
    const state = Number(caution) + status + night
    if (state === previous) return false
    previous = state
    lights.caution.value = Number(caution)
    g.textAlign = 'center'
    g.font = 'bold 49px monospace'
    for (const i of [0, 1]) {
      const x = i * 384 + 192
      const face = g.createRadialGradient(x, 56, 18, x, 66, 201)
      // Keep the centre darker than the lit lettering, even during lamp test.
      const amber = night ? '#a44709' : '#c85809'
      face.addColorStop(0, i ? '#19332e' : caution ? amber : night ? '#131315' : '#382c22')
      if (!i && caution) face.addColorStop(0.78, night ? '#ba4c06' : '#dc6508')
      face.addColorStop(1, i ? '#081612' : caution ? '#682104' : '#0a0b0c')
      g.fillStyle = face
      g.fillRect(x - 192, 0, 384, 128)
      g.fillStyle = i
        ? night
          ? '#76d4a9'
          : '#bbffda'
        : caution
          ? '#fff5cb'
          : night
            ? '#655449'
            : '#a0937f'
      g.shadowColor = i ? '#6dffc6' : '#ffe089'
      g.shadowBlur = i || caution ? (night ? 2 : 4) : 0
      if (!i && caution) {
        g.strokeStyle = '#53210b'
        g.lineWidth = 3
        g.strokeText('MASTER', x, 53)
        g.strokeText('CAUTION', x, 107)
      }
      g.fillText(i ? 'STATUS' : 'MASTER', x, 53)
      g.fillText(i ? status : 'CAUTION', x, 107)
      g.shadowBlur = 0
      const shine = g.createLinearGradient(0, 0, 0, 45)
      shine.addColorStop(0, night ? '#bde0ff1a' : '#e5f6ff44')
      shine.addColorStop(1, '#e5f6ff00')
      g.fillStyle = shine
      g.fillRect(x - 192, 0, 384, 45)
    }
    tex.needsUpdate = true
    return true
  }
}
