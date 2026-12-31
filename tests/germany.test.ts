import { turbineSites } from '../src/world/wind'
import { sites } from '../src/world/citySites'
import { coverBytes, landClass } from '../src/world/regionalCover'
import {
  airportCodes,
  airports,
  airportHint,
  fieldHeight,
  axis,
  depart,
  apronPlan,
  stripDistance,
  taxiOffset,
  apronOffset,
} from '../src/world/airports'
import {
  approachLandscape,
  landscapes,
  decodeHeight,
  bridgeApproach,
  lowFlights,
  berlinPass,
  forestPass,
  lakePass,
} from '../src/world/germany'
import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files, spawns } from '../src/simulation/model'
import { neutral } from '../src/contracts'
import { cities, coordinates, elevation, locationHint, margin, sampleCount } from '../src/world/germany'

const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)
it('covers every city, the Alps and the coast in the same coordinate system', () => {
  expect(heights.length).toBe(sampleCount)
  for (const [x, z] of Object.values(cities)) {
    expect(margin({ x, z: z + 9000 })).toBeGreaterThan(12000)
  }
  expect(coordinates({ x: cities.Berlin[0], z: cities.Berlin[1] })).toContain('52.524')
  expect(elevation(heights, -175000, -400000)).toBe(0)
  expect(elevation(heights, 33600, 420000)).toBeGreaterThan(1000)
  expect(locationHint({ x: 360000, z: 0 })).toContain('Umkehren')
})
it('uses the same two triangles per 500 m cell as the rendered ground', () => {
  const data = new Uint16Array(sampleCount)
  data.set([0, 10], 0)
  data.set([20, 40], 1601)
  expect(elevation(data, -399875, -511875)).toBeCloseTo(7.5)
  expect(elevation(data, -399625, -511625)).toBeCloseTo(27.5)
})
it('flies north over Germany outside the training area', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const start = { x: cities.Berlin[0], z: cities.Berlin[1] + 9000 }
    const model = initialize(
      sdk,
      files.map((file) => readFileSync('public/jsbsim/' + file, 'utf8')),
      'germany',
      false,
      { start, heights },
    )
    expect(model.read().y).toBeCloseTo(elevation(heights, start.x, start.z) + 1450, 0)
    const controls = { ...neutral(), throttle: spawns.germany[3] }
    for (let i = 0; i < 120 * 15; i++) model.step(controls)
    const s = model.read()
    expect(s.crashed).toBe(false)
    expect(s.z).toBeLessThan(start.z - 2500)
    expect(locationHint(s)).toContain('Berlin')
  } finally {
    sdk.destroy()
  }
})

it('rejects truncated scenery and anchors summit heights in metres', () => {
  expect(() => decodeHeight(new ArrayBuffer(sampleCount))).toThrow()
  expect(elevation(heights, 34000, 420000)).toBe(2962)
  expect(elevation(heights, 8000, -66500)).toBe(1141)
  expect(elevation(heights, -70000, 400500)).toBe(395)
  expect(elevation(heights, 203000, -147000)).toBeLessThan(60)
})
it('keeps all runway edges on the flight surface and each start aligned', () => {
  expect(airportCodes.length).toBe(29)
  let total = 0,
    maxError = 0
  for (const code of airportCodes) {
    const field = airports[code]
    const start = depart(code)
    expect(margin(start)).toBeGreaterThan(0)
    expect(airportHint({ ...start, grounded: true })).toContain(code)
    expect(fieldHeight({ ...start, y: field.height + 2 })).toBe(field.height)
    expect(fieldHeight({ ...start, y: field.height + 150 })).toBeUndefined()
    const { dx, dz, length } = axis(field.strips[0])
    expect(Math.sin((start.heading! * Math.PI) / 180)).toBeCloseTo(dx / length)
    expect(-Math.cos((start.heading! * Math.PI) / 180)).toBeCloseTo(dz / length)
    for (const strip of field.strips) {
      total++
      const { dx, dz, length } = axis(strip)
      for (const side of [-0.5, 0, 0.5])
        for (let i = 0; i <= 100; i++) {
          const x = strip.start[0] + (dx * i) / 100 - (side * strip.width * dz) / length
          const z = strip.start[1] + (dz * i) / 100 + (side * strip.width * dx) / length
          maxError = Math.max(maxError, Math.abs(elevation(heights, x, z) - field.height))
        }
    }
  }
  expect(total).toBe(41)
  expect(maxError).toBeLessThan(0.001)
})
it('takes off from Munich on the elevated runway, with the correct heading', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const start = depart('EDDM')
    const model = initialize(
      sdk,
      files.map((file) => readFileSync('public/jsbsim/' + file, 'utf8')),
      'germany',
      false,
      { start, heights },
    )
    const altitude = airports.EDDM.height
    const initial = model.read()
    expect(initial.y).toBeCloseTo(altitude + 1.68, 1)
    expect(initial.grounded && initial.gear).toBe(true)
    expect(initial.speed).toBeLessThan(0.1)
    expect(initial.heading).toBeCloseTo((start.heading! * Math.PI) / 180, 2)
    const controls = { ...neutral(), gear: true, throttle: 1 }
    for (let i = 0; i < 120 * 20; i++) {
      const s = model.read()
      if (s.speed > 77) controls.pitch = 1
      if (s.y > altitude + 15) break
      model.step(controls)
    }
    expect(model.read().crashed).toBe(false)
    expect(model.read().grounded).toBe(false)
    expect(model.read().y).toBeGreaterThan(altitude + 15)
  } finally {
    sdk.destroy()
  }
})
it('decodes regional land use including woodland, urban areas and runway exclusions', () => {
  const data = readFileSync('public/germany/cover.bin')
  expect(data.length).toBe(coverBytes)
  expect(data.some((b) => b === 85)).toBe(true)
  expect(data.some((b) => b === 170)).toBe(true)
  for (const code of airportCodes) {
    const start = depart(code)
    expect(landClass(data, start.x, start.z)).toBe(0)
  }
})

it('starts the scenic approaches south of their landmarks with terrain clearance', () => {
  for (const [name, [x, z]] of Object.entries(landscapes)) {
    const start = approachLandscape(name)
    expect(margin(start)).toBeGreaterThan(12000)
    expect(locationHint({ x, z })).toContain(name)
    const alt = elevation(heights, start.x, start.z) + (start.heightAGL ?? spawns.germany[0])
    for (let south = start.z; south >= z; south -= 250)
      expect(alt - elevation(heights, start.x, south)).toBeGreaterThan(300)
  }
})

it('flies the Speyer approach past the bridge with the gear up', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const start = approachLandscape(bridgeApproach)
    const model = initialize(
      sdk,
      files.map((file) => readFileSync('public/jsbsim/' + file, 'utf8')),
      'germany',
      false,
      { start, heights },
    )
    const initial = model.read()
    expect(initial.gear).toBe(false)
    expect(initial.y - elevation(heights, start.x, start.z)).toBeCloseTo(360, 0)
    const input = { ...neutral(), throttle: spawns.germany[3] }
    for (let i = 0; i < 120 * 20; i++) model.step(input)
    const s = model.read()
    expect(s.crashed).toBe(false)
    expect(s.z).toBeLessThan(landscapes[bridgeApproach][1])
    expect(locationHint(s)).toContain(bridgeApproach)
  } finally {
    sdk.destroy()
  }
})

it('keeps aprons level and clear of crossing runways, with the jet facing the first threshold', () => {
  for (const code of airportCodes) {
    const { centre, half, position, length } = apronPlan(code)
    const field = airports[code]
    const start = depart(code, true)
    expect(start.apron).toBe(true)
    expect(airportHint({ ...start, grounded: true })).toContain('Q/E')
    expect(fieldHeight({ ...start, y: field.height + 2 })).toBe(field.height)
    expect(stripDistance(start, field.strips[0])).toBeCloseTo(apronOffset)
    expect(Math.abs(depart(code).heading! - start.heading!)).toBeCloseTo(180)
    let clearance = Infinity,
      error = 0
    for (let i = 0; i <= 100; i++) {
      const taxi = position((length * i) / 100, taxiOffset)
      error = Math.max(error, Math.abs(elevation(heights, taxi.x, taxi.z) - field.height))
      for (const v of [140, apronOffset, 240, 310, 390]) {
        const p = position(centre - half + (2 * half * i) / 100, v)
        error = Math.max(error, Math.abs(elevation(heights, p.x, p.z) - field.height))
        for (const strip of field.strips)
          clearance = Math.min(clearance, stripDistance(p, strip) - strip.width / 2)
      }
    }
    expect(error, code).toBeLessThan(0.001)
    expect(clearance, code).toBeGreaterThan(30)
  }
})

it('holds the parked jet until throttle is applied, then taxis down the marked line', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const start = depart('EDDF', true)
    const model = initialize(
      sdk,
      files.map((file) => readFileSync('public/jsbsim/' + file, 'utf8')),
      'germany',
      false,
      { start, heights },
    )
    const controls = { ...neutral(), gear: true, throttle: 0 }
    for (let i = 0; i < 120 * 4; i++) model.step(controls)
    const stopped = model.read()
    expect(Math.hypot(stopped.x - start.x, stopped.z - start.z)).toBeLessThan(0.3)
    controls.throttle = 0.35
    for (let i = 0; i < 120 * 7; i++) model.step(controls)
    const taxi = model.read()
    expect(taxi.grounded && !taxi.crashed).toBe(true)
    expect(stripDistance(taxi, airports.EDDF.strips[0])).toBeCloseTo(apronOffset, 0)
    expect(taxi.z).toBeLessThan(start.z - 4)
  } finally {
    sdk.destroy()
  }
})

it.each([...lowFlights])('flies %s with terrain clearance and the gear up', async (name, start) => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(
      sdk,
      files.map((file) => readFileSync('public/jsbsim/' + file, 'utf8')),
      'germany',
      false,
      { start, heights },
    )
    const s = model.read()
    expect(s.gear).toBe(false)
    expect(s.y - elevation(heights, s.x, s.z)).toBeCloseTo(start.heightAGL, 0)
    const input = { ...neutral(), throttle: spawns.germany[3] }
    const farms = turbineSites(readFileSync('public/germany/cover.bin'), heights).filter(
      (site) => Math.hypot(site.x - start.x, site.z - start.z) < 8000,
    )
    let rotor = Infinity,
      clearance = Infinity,
      tower = Infinity
    const seconds = name === lakePass ? 35 : 18
    for (let i = 0; i < seconds * 120; i++) {
      model.step(input)
      if (i % 12) continue
      const { x, y, z } = model.read()
      clearance = Math.min(clearance, y - elevation(heights, x, z))
      for (const site of farms) rotor = Math.min(rotor, Math.hypot(site.x - x, site.z - z))
      tower = Math.min(tower, Math.hypot(sites.Berlin.x - x, sites.Berlin.z - z))
    }
    expect(model.read().crashed).toBe(false)
    expect(clearance).toBeGreaterThan(80)
    if (name === berlinPass) {
      expect(tower).toBeGreaterThan(245)
      expect(tower).toBeLessThan(330)
    } else if (name === lakePass) {
      expect(rotor).toBeGreaterThan(220)
      const a = (start.heading * Math.PI) / 180
      let overLake = 0
      for (let d = 0; d < 12000; d += 50) {
        const y = elevation(heights, start.x + d * Math.sin(a), start.z - d * Math.cos(a))
        if (d < 7600 && Math.abs(y - 603) < 0.01) overLake++
        expect(s.y - y).toBeGreaterThan(135)
      }
      expect(overLake).toBeGreaterThan(145)
    } else if (name === forestPass) {
      expect(rotor).toBeGreaterThan(220)
      const cover = readFileSync('public/germany/cover.bin')
      const a = (start.heading * Math.PI) / 180
      let stands = 0
      for (let d = 0; d < 3200; d += 100) {
        if (landClass(cover, start.x + d * Math.sin(a), start.z - d * Math.cos(a)) === 1) stands++
      }
      expect(stands).toBeGreaterThan(24)
    } else {
      expect(rotor).toBeGreaterThan(220)
      expect(rotor).toBeLessThan(1000)
    }
  } finally {
    sdk.destroy()
  }
})
