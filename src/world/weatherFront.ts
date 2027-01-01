// Rain fronts over Germany. World metres, +X east, +Z south, simulation time
// in seconds. Every value follows from position and time alone, so a replay
// meets the same front at the same place.

export type Weather = 'dry' | 'rain' | 'changeable'
/** Cloud cover and rain, 0 to 1 each. */
export type Conditions = { cover: number; rain: number }

// Drift of the cumulus in clouds.ts, metres per second towards east and south.
const wind = [6.4, 1.1]
// The bands run from west-south-west to east-north-east, as cold fronts do
// here. Most departures head north or east and meet them at a fair angle.
// The unit normal points across the band, towards south-south-east.
const across = [0.5, 0.8660254]
/** Distance from one front to the next, metres across the band. */
export const frontPeriod = 80000
// Moves the pattern until the first front lies ahead of the start over Berlin.
const offset = 36000
// Distance inside the edge, in metres, over which clouds and rain set in.
const clouds = [0, 4800],
  showers = [2800, 7600]
// From here inwards the rain exceeds 0.9 of its full strength.
const core = 6900

// The menu reads the options through this module, so it does without Three.js.
function smoothstep(x: number, from: number, to: number) {
  const f = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return f * f * (3 - 2 * f)
}

// Centre line and half width of a band, metres, at `s` along the front.
const bend = (s: number) => offset + 5200 * Math.sin(s / 21000 + 0.7) + 1300 * Math.sin(s / 6300 + 2.1)
const breadth = (s: number) => 9500 + 1100 * Math.sin(s / 12000 + 4) + 400 * Math.sin(s / 3100)

/** Metres inside the edge of the nearest band, negative in clear weather. */
function depth(x: number, z: number, time: number) {
  const east = x - wind[0] * time,
    south = z - wind[1] * time
  const u = east * across[0] + south * across[1],
    s = east * across[1] - south * across[0]
  const centre = u - bend(s)
  return breadth(s) - Math.abs(centre - frontPeriod * Math.floor(centre / frontPeriod + 0.5))
}

/** Number of the nearest band and the metres along it. Both drift with the wind. */
export function nearestFront(x: number, z: number, time: number) {
  const east = x - wind[0] * time,
    south = z - wind[1] * time
  const along = east * across[1] - south * across[0]
  const centre = east * across[0] + south * across[1] - bend(along)
  return { band: Math.floor(centre / frontPeriod + 0.5), along }
}

/** A place in the heavy rain of a band, `side` from -1 to 1 across its core. */
export function frontCore(band: number, along: number, side: number, time: number) {
  const u = bend(along) + band * frontPeriod + side * (breadth(along) - core)
  return {
    x: u * across[0] + along * across[1] + wind[0] * time,
    z: u * across[1] - along * across[0] + wind[1] * time,
  }
}

export function weatherAt(x: number, z: number, time: number, out: Conditions = { cover: 0, rain: 0 }) {
  const d = depth(x, z, time)
  out.cover = smoothstep(d, clouds[0], clouds[1])
  out.rain = smoothstep(d, showers[0], showers[1])
  return out
}

/** Share of the direct light lost at an altitude. Above the clouds it returns. */
export function gloomAt(cover: number, altitude: number) {
  return cover * (1 - smoothstep(altitude, 2050, 3900))
}

const float = (n: number) => (Number.isInteger(n) ? n + '.' : String(n))
/** `frontAt(xz, time)` returns cover and rain. The same outline as `depth`. */
export const frontShader = `
float frontDepth(float x,float z,float t){
  float east=x-${float(wind[0])}*t;
  float south=z-${float(wind[1])}*t;
  float s=east*${float(across[1])}-south*${float(across[0])};
  float centre=east*${float(across[0])}+south*${float(across[1])}-${float(offset)}
    -5200.*sin(s/21000.+.7)-1300.*sin(s/6300.+2.1);
  float width=9500.+1100.*sin(s/12000.+4.)+400.*sin(s/3100.);
  return width-abs(centre-${float(frontPeriod)}*floor(centre/${float(frontPeriod)}+.5));
}
vec2 frontAt(vec2 xz,float t){
  float d=frontDepth(xz.x,xz.y,t);
  return vec2(smoothstep(${clouds.map(float)},d),smoothstep(${showers.map(float)},d));
}
`

/** Weather from saved options, which held a rain switch before the front existed. */
export function storedWeather(options: { weather?: unknown; rain?: unknown }): Weather {
  const { weather, rain } = options
  if (weather === 'dry' || weather === 'rain' || weather === 'changeable') return weather
  return rain === true ? 'rain' : 'dry'
}
