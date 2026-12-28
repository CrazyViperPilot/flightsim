import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { approachCity, elevation, cities } from '../src/world/germany'
import { cityNames, sites, nearbyCity } from '../src/world/citySites'
import { landmark } from '../src/world/landmarks'
const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)
it('retains the original approaches outside the landmark cities', () => {
  const [x, z] = cities.Kiel
  expect(approachCity('Kiel')).toEqual({ x, z: z + 9000 })
  expect(nearbyCity(x, z)).toBeUndefined()
})
it.each(cityNames)('%s has an unobstructed approach and a framed, finite model', (city) => {
  const start = approachCity(city)
  const site = sites[city]
  const [x, z] = cities[city]
  expect(Math.hypot(x - site.x, z - site.z)).toBeLessThan(5000)
  expect(start.city).toBe(city)
  const y = elevation(heights, start.x, start.z) + 650
  for (let i = 0; i <= 6000; i += 200) {
    expect(nearbyCity(start.x, start.z - i)).toBe(city)
    expect(y - elevation(heights, start.x, start.z - i)).toBeGreaterThan(300)
  }
  const { mesh } = landmark(city)
  const bounds = mesh.geometry.boundingBox!
  expect(Number.isFinite(bounds.min.length() + bounds.max.length())).toBe(true)
  expect(bounds.min.y).toBeLessThan(0)
  expect(bounds.max.y).toBeGreaterThan(site.aim)
  expect(bounds.max.y).toBeLessThan(site.aim + site.width / 3)
  expect(mesh.geometry.attributes.position.count).toBe(mesh.geometry.attributes.color.count)
  mesh.geometry.dispose()
  mesh.material.dispose()
})
