import * as T from 'three'
import type { CockpitKit } from './kit'
import type { Avionics } from './avionics'
import { gearLabel } from './avionics'
import { surface } from './displays'
import type { FlightState } from '../contracts'
import { coordinates } from '../world/germany'
import type { Display, Scene } from './refresh'

// Simplified five-line DED. Only use signals supplied by the simulator.
// Mission elapsed time is derived from the replay clock, never wall time.
export function dataLines(s: FlightState, page: Avionics['ded'], germany: boolean) {
  const num = (n: number) => Math.round(n).toString()
  const hdg = String(((Math.round((s.heading * 180) / Math.PI) % 360) + 360) % 360).padStart(3, '0')
  const elapsed = [3600, 60, 1]
    .map((scale, i) => String(Math.floor(s.time / scale) % (i ? 60 : 100)).padStart(2, '0'))
    .join(':')
  const speed = num(s.speed * 1.943844)
  const alt = num(s.y / 0.3048)
  const fuel = num(s.fuel * 100)
  switch (page) {
    case 'dedList':
      return ['       LIST', '5  CRUS     6  TIME', '8  FIX', '', 'RCL   RETURN TO NAV']
    case 'dedCruise':
      return [
        '       CRUS',
        'TAS     ' + speed + ' KT',
        'ALT   ' + alt + ' FT',
        'VSI   ' + num((s.verticalSpeed * 60) / 0.3048) + ' FPM',
        'FUEL    ' + fuel + ' %',
      ]
    case 'dedTime':
      return ['       TIME', '   MISSION ELAPSED', '      ' + elapsed, '', 'RCL   RETURN TO NAV']
    case 'dedFix':
      return [
        '       FIX',
        ...(germany
          ? coordinates(s).split(' · ')
          : ['EAST   ' + num(s.x) + ' M', 'NORTH  ' + num(-s.z) + ' M']),
        'ALT    ' + alt + ' FT',
        'HDG    ' + hdg,
      ]
    case 'dedNav':
      return [
        'NAV          HDG ' + hdg,
        'TAS ' + speed + ' KT',
        'ALT ' + alt + ' FT',
        'FUEL ' + fuel + '%    ' + gearLabel(s.gearPosition),
        'TIME      ' + elapsed,
      ]
  }
}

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
  const shown = ({ s, germany }: Scene) => ({
    lines: controls.switches.lampTest
      ? Array<string>(5).fill('88888888888888888888')
      : dataLines(s, controls.ded, !!germany),
    light: approachLight(s.aoa, s.gearPosition),
  })
  function paint(scene: Scene) {
    const test = controls.switches.lampTest
    const { lines, light } = shown(scene)
    g.fillStyle = '#06110f'
    g.fillRect(0, 0, 1024, 320)
    g.font = 'bold 61px monospace'
    g.textBaseline = 'middle'
    g.fillStyle = controls.night ? '#61c889' : '#82ff9d'
    g.shadowColor = '#36fa80'
    g.shadowBlur = controls.night ? 10 : 4
    lines.forEach((v, i) => g.fillText(v, 44, 35 + i * 62, 825))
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
    settings: () => [controls.ded, controls.switches.lampTest, controls.night].join(),
    content(scene) {
      const { lines, light } = shown(scene)
      return lines.join('|') + light
    },
    paint,
  }
  return { tex, display }
}
