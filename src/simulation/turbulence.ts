import { weatherAt, type Weather } from '../world/weatherFront'

const local = { rain: 0, cover: 0 }
const unit = (v: number) => Math.max(0, Math.min(1, v))

// Vertical gust, positive down in m/s. Fixed phases and unequal wavelengths
// keep the field continuous across map tiles and between physics ticks.
export function gust(x: number, z: number, t: number, y: number, ground: number, weather: Weather) {
  const fade = unit((y - ground - 3) / 60) * unit((5000 - y) / 1800)
  if (!fade) return 0
  const rain = weather === 'changeable' ? weatherAt(x, z, t, local).rain : weather === 'rain' ? 0.5 : 0
  const hills = unit(ground / 600) * unit(1 - (y - ground) / 900)
  // Storms occupy the heavy rain core, even with flash visuals disabled.
  const strength = 0.12 + 0.65 * hills + 1.4 * rain + 2.6 * rain ** 6
  return (
    fade *
    strength *
    (0.5 * Math.sin(x / 110 + z / 165 + t * 1.6 + 1.1) +
      0.3 * Math.sin(z / 62 - y / 77 - t * 2.7 + 3.4) +
      0.2 * Math.sin(x / 39 - z / 53 + t * 4.1 + 0.2))
  )
}
