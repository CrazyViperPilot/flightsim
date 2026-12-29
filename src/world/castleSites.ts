import type { Departure } from './germany'

// Approximate landmark centres. All remaining dimensions in projected metres.
// Aim above the rocky plinth, not at the coarse 500 m terrain surface.
function site(lat: number, lon: number, angle: number, base: number, aim: number, width: number) {
  return {
    x: Math.round((lon - 10.5) * 70000),
    z: Math.round((51.2 - lat) * 111200),
    angle,
    base,
    aim: base + aim,
    width,
  }
}
export const castles = {
  'Schloss Neuschwanstein': site(47.5576, 10.7498, -0.25, 43, 33, 276),
  'Burg Hohenzollern': site(48.3232, 8.967, 0.53, 36, 23, 288),
  Wartburg: site(50.9664, 10.3066, -0.46, 21, 19, 278),
  'Burg Eltz': site(50.205, 7.3368, 0.32, 23, 24, 164),
}
export type Castle = keyof typeof castles
export const castleNames = Object.keys(castles) as Castle[]
export function approachCastle(name: Castle): Departure {
  const { x, z } = castles[name]
  // Approach Neuschwanstein through the mountain pass towards the foothills.
  if (name === 'Schloss Neuschwanstein') return { x: x - 2450, z: z + 4500, heading: 25, heightAGL: 680 }
  return { x: x - 385, z: z + 5000, heightAGL: 540 }
}
