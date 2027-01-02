import * as T from 'three'
import type { CockpitKit } from './kit'
import type { Avionics } from './avionics'
import { surface } from './displays'
import type { Display, Scene } from './refresh'

export function approachLight(aoa: number, gear: number) {
  if (gear < 0.95) return -1
  const degrees = (aoa * 180) / Math.PI
  return degrees > 14 ? 0 : degrees < 11 ? 2 : 1
}

// Pilot-eye coordinates in metres. The indexer sits outside the HUD glass,
// the data display above the right MFD. Both share a single emissive atlas.
export function instruments({ box, part, black, metal, charcoal }: CockpitKit, controls: Avionics) {
  const { g, tex } = surface(1024, 320, 'DED')
  const material = new T.MeshBasicMaterial({ map: tex })
  function face(x: number, y: number, z: number, w: number, h: number, start: number, end: number) {
    const geo = new T.PlaneGeometry(w, h)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, (start + uv.getX(i) * (end - start)) / 1024)
    part(geo, x, y, z, material)
  }
  const x = 0.385,
    y = -0.132
  box(0.245, 0.099, 0.149, x, y, -0.762, black, 0.012)
  box(0.23, 0.084, 0.013, x, y, -0.686, charcoal, 0.008)
  box(0.216, 0.076, 0.006, x, y, -0.678, black, 0.004)
  face(x, y, -0.674, 0.206, 0.068, 1, 909)
  box(0.247, 0.009, 0.176, x, y + 0.05, -0.751, charcoal, 0.004)
  for (const side of [-1, 1]) {
    for (const dy of [-0.034, 0.034])
      part(
        new T.CylinderGeometry(0.004, 0.004, 0.004, 8),
        x + side * 0.109,
        y + dy,
        -0.678,
        metal,
        Math.PI / 2,
      )
  }
  box(0.039, 0.104, 0.062, -0.265, -0.072, -0.759, black, 0.007)
  face(-0.265, -0.072, -0.727, 0.031, 0.092, 914, 1023)
  const full = Array<string>(5).fill('8'.repeat(24))
  const shown = ({ s }: Scene) => {
    const { lines, field } = controls.ufc.screen()
    return {
      lines: controls.switches.lampTest ? full : lines,
      field: controls.switches.lampTest ? undefined : field,
      light: approachLight(s.aoa, s.gearPosition),
    }
  }
  // Every character has its own cell, so columns line up in any font.
  const left = 24,
    cell = 36,
    pitch = 62
  function paint(scene: Scene) {
    const test = controls.switches.lampTest
    const { lines, field, light } = shown(scene)
    const ink = controls.night ? '#61c889' : '#82ff9d'
    g.fillStyle = '#06110f'
    g.fillRect(0, 0, 1024, 320)
    g.font = 'bold 60px monospace'
    g.textBaseline = 'middle'
    const words = (text: string, line: number, from = 0) => {
      for (const { 0: word, index } of text.matchAll(/\S+/g))
        g.fillText(word, left + (from + index) * cell, 38 + line * pitch, word.length * cell)
    }
    g.fillStyle = ink
    g.shadowColor = '#36fa80'
    g.shadowBlur = controls.night ? 10 : 4
    lines.forEach((text, i) => words(text, i))
    if (field) {
      // The active field is dark on light.
      const { line, start, length } = field
      g.fillRect(left + start * cell - 5, 7 + line * pitch, length * cell + 10, 57)
      g.shadowBlur = 0
      g.fillStyle = '#06110f'
      words(lines[line].slice(start, start + length), line, start)
    }
    for (const [i, symbol] of ['⌄', '○', '⌃'].entries()) {
      const on = test || light === i
      g.fillStyle = on ? ['#ff6551', '#75ff83', '#ffbf49'][i] : '#28312f'
      g.shadowColor = g.fillStyle
      g.shadowBlur = on ? 13 : 0
      g.font = 'bold 94px sans-serif'
      g.textAlign = 'center'
      g.fillText(symbol, 968, 53 + i * 105, 86)
    }
    g.textAlign = 'left'
    g.shadowBlur = 0
    tex.needsUpdate = true
  }
  const display: Display<Scene> = {
    interval: 0.095,
    settings: () => [controls.ufc.version, controls.switches.lampTest, controls.night].join(),
    content(scene) {
      const { lines, field, light } = shown(scene)
      return lines.join('|') + light + !!field
    },
    paint,
  }
  return { tex, display }
}
