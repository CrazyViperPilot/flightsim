import { dams } from './highlands.json'

// Coordinates and heights in metres on the national grid, local +Z downhill.
// Start 5 km out on the stated heading, offset 300 m from the centreline.
function site(
  x: number,
  z: number,
  angle: number,
  heading: number,
  alt: number,
  aim: number,
  width: number,
  view: 'Gipfelblick' | 'Wasserfallblick' | 'Dorfblick' | 'Staumauerblick',
) {
  return { x, z, angle, heading, alt, aim, width, view }
}
function dam(key: keyof typeof dams, heading: number) {
  const d = dams[key]
  return site(d.x, d.z, (d.angle * Math.PI) / 180, heading, 540, -6, d.span * 1.54, 'Staumauerblick')
}
export const mountains = {
  'Gipfelstation · Zugspitze': site(34000, 420000, -3.04, 175, 2450, 9, 314, 'Gipfelblick'),
  Röthbachfall: site(175250, 411125, -2.41, 138, 1690, 138, 696, 'Wasserfallblick'),
  'Todtnauer Wasserfall': site(-179480, 373298, -0.14, 8, 970, 36, 279, 'Wasserfallblick'),
  'Ramsau bei Berchtesgaden': site(167825, 399497, -1.36, 78, 540, 20, 395, 'Dorfblick'),
  Mittenwald: site(53270, 417890, -3.07, 176, 710, 18, 454, 'Dorfblick'),
  Edersee: dam('Edersee', 284),
  Möhnesee: dam('Möhnesee', 76),
  Schluchsee: dam('Schluchsee', 343),
}
export type Mountain = keyof typeof mountains
export const mountainNames = Object.keys(mountains) as Mountain[]

// Tie the water polygons and the village streets into the near-field raster.
// The final metres of the lake continue on a level mesh over the outlet.
export function paintMountains(g: CanvasRenderingContext2D, east: number, south: number) {
  for (const name of mountainNames) {
    const site = mountains[name]
    if (Math.abs(east - site.x) > 13500 || Math.abs(south - site.z) > 13500) continue
    g.save()
    g.translate(site.x, site.z)
    g.rotate(-site.angle)
    if (name in dams) {
      const d = dams[name as keyof typeof dams],
        w = d.span / 2
      g.fillStyle = '#00f'
      g.beginPath()
      g.moveTo(-w, 104)
      g.lineTo(-w, -68)
      g.quadraticCurveTo(-w, -245, -75, -320)
      g.lineTo(59, -320)
      g.quadraticCurveTo(w, -260, w, -73)
      g.lineTo(w, 104)
      g.fill()
      g.strokeStyle = '#0000dd'
      g.lineWidth = 28
      g.beginPath()
      g.moveTo(0, 151)
      g.quadraticCurveTo(8, 269, -91, 405)
      g.stroke()
    } else if (name === 'Todtnauer Wasserfall') {
      // The narrow wooded ravine is smaller than the regional land-cover cells.
      g.fillStyle = '#980000'
      g.beginPath()
      g.moveTo(-182, -71)
      g.bezierCurveTo(-200, -194, 62, -257, 183, -116)
      g.bezierCurveTo(322, 39, 85, 96, 59, 126)
      g.bezierCurveTo(-105, 190, -160, 22, -182, -71)
      g.fill()
    } else if (site.view === 'Dorfblick') {
      g.fillStyle = '#00ff00'
      g.beginPath()
      g.ellipse(0, 0, 208, 142, 0, 0, Math.PI * 2)
      g.fill()
      g.lineWidth = 9
      g.strokeStyle = '#ccc'
      for (const v of [-63, -21, 21, 63]) {
        g.beginPath()
        g.moveTo(-160, v)
        g.lineTo(165, v)
        g.stroke()
      }
      if (name === 'Ramsau bei Berchtesgaden') {
        g.strokeStyle = '#00f'
        g.lineWidth = 18
        g.beginPath()
        g.moveTo(-195, 26)
        g.bezierCurveTo(-81, 59, 46, 24, 185, 51)
        g.stroke()
      }
    }
    g.restore()
  }
}
