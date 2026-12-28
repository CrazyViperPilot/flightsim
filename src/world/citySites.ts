import type cities from './cities.json'

// Approximate focal coordinates (degrees), camera aim height and framing width
// in metres. Focal points are rounded for the map. Local models are
// hand drawn in east/up/south metres, with some details enlarged for visibility.
function site(name: string, lat: number, lon: number, aim: number, width: number, angle: number) {
  return {
    name,
    x: Math.round((lon - 10.5) * 70000),
    z: Math.round((51.2 - lat) * 111200),
    aim,
    width,
    angle,
  }
}
export const sites = {
  Berlin: site('Fernsehturm', 52.5208, 13.4095, 157, 790, 0.42),
  Hamburg: site('Elbphilharmonie', 53.5413, 9.9841, 54, 480, 0.14),
  München: site('Frauenkirche', 48.1386, 11.5736, 49, 430, -0.16),
  Köln: site('Kölner Dom', 50.9413, 6.9583, 67, 500, 0.06),
  Frankfurt: site('Bankenviertel', 50.1114, 8.6728, 115, 1300, -0.24),
  Stuttgart: site('Fernsehturm', 48.756, 9.1913, 100, 570, -0.5),
  Düsseldorf: site('Rheinturm', 51.2178, 6.7617, 112, 670, 0.61),
  Leipzig: site('Völkerschlachtdenkmal', 51.3124, 12.413, 38, 500, 0.4),
  Dortmund: site('Westfalenstadion', 51.4926, 7.4519, 36, 530, -0.06),
  Essen: site('Zeche Zollverein', 51.4865, 7.0431, 29, 510, 0.28),
  Bremen: site('Bremer Dom & Rathaus', 53.075, 8.8096, 42, 480, 0.46),
  Dresden: site('Frauenkirche', 51.0519, 13.7415, 42, 390, -0.25),
  Hannover: site('Neues Rathaus', 52.366, 9.7373, 41, 500, 0.19),
  Nürnberg: site('Kaiserburg', 49.4579, 11.0753, 24, 490, -0.16),
  Duisburg: site('Innenhafen', 51.4404, 6.7643, 23, 750, 0.03),
} satisfies Partial<Record<keyof typeof cities, ReturnType<typeof site>>>
export type City = keyof typeof sites
export const cityNames = Object.keys(sites) as City[]
export function nearbyCity(x: number, z: number) {
  let closest: City | undefined
  let distance = 16000
  for (const city of cityNames) {
    const s = sites[city],
      d = Math.hypot(s.x - x, s.z - z)
    if (d < distance) {
      distance = d
      closest = city
    }
  }
  return closest
}
