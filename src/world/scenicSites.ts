import { mountains } from './mountainSites'
import type { Departure } from './germany'

// Approximate geographic centres. The local +Z axis points out from the quay.
// Yaw in radians, approach heading in degrees, all other dimensions in metres.
function site(
  lat: number,
  lon: number,
  angle: number,
  heading: number,
  aim: number,
  width: number,
  view: 'Hafenblick' | 'Leuchtturmblick' | 'Industrieblick',
) {
  return {
    x: Math.round((lon - 10.5) * 70000),
    z: Math.round((51.2 - lat) * 111200),
    angle,
    heading,
    aim,
    width,
    view,
  }
}
export const scenery = {
  ...mountains,
  'Burchardkai · Hamburg': site(53.53, 9.911, 2.4, 244, 39, 645, 'Hafenblick'),
  'Containerterminal · Bremerhaven': site(53.585, 8.53, -1.11, 28, 39, 695, 'Hafenblick'),
  Westerheversand: site(54.373, 8.639, -0.23, 12, 23, 149, 'Leuchtturmblick'),
  'Roter Sand': site(53.853, 8.08, 0.3, 25, 20, 106, 'Leuchtturmblick'),
  Warnemünde: site(54.181, 12.085, 0.18, 345, 17, 116, 'Leuchtturmblick'),
  'Kap Arkona': site(54.679, 13.434, 0.18, 12, 19, 152, 'Leuchtturmblick'),
  'Kraftwerk · Niederaußem': site(50.993, 6.669, 0.22, 0, 124, 865, 'Industrieblick'),
  'Stahlwerk · Duisburg': site(51.49, 6.733, -0.17, 12, 62, 656, 'Industrieblick'),
}
export type Scenic = keyof typeof scenery
export const scenicNames = Object.keys(scenery) as Scenic[]
export function approachScenic(name: Scenic): Departure {
  const target = scenery[name]
  const { x, z, heading, view } = target
  const light = view === 'Leuchtturmblick'
  const a = (heading * Math.PI) / 180
  const side = 'alt' in target ? 300 : light ? 250 : 480
  return {
    x: Math.round(x - 5000 * Math.sin(a) - side * Math.cos(a)),
    z: Math.round(z + 5000 * Math.cos(a) - side * Math.sin(a)),
    heading,
    scenic: name,
    heightAGL: 'alt' in target ? target.alt : light ? 310 : view === 'Hafenblick' ? 440 : 610,
  }
}

// Cut a small berth along the generalised riverbank. Keep the 3D quay,
// moored vessel and the water mask in the same local coordinate system.
export function paintBerths(g: CanvasRenderingContext2D, east: number, south: number) {
  for (const name of scenicNames) {
    const s = scenery[name]
    if (s.view !== 'Hafenblick' || Math.hypot(s.x - east, s.z - south) > 19000) continue
    g.save()
    g.translate(s.x, s.z)
    g.rotate(-s.angle)
    g.fillStyle = '#00f'
    g.fillRect(-265, -5, 530, 155)
    g.fillStyle = '#7d6a00'
    g.fillRect(-254, -353, 508, 160)
    g.fillStyle = '#777'
    g.fillRect(-260, -200, 520, 201)
    g.restore()
  }
}
