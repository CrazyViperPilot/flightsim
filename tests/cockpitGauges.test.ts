import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { aperture } from '../src/aircraft/nozzle'
import { sampleState } from '../src/cockpit/inspection'
import {
  altitudeAngle,
  alphaTape,
  bearingTo,
  capacity,
  climbTape,
  clockAngles,
  dash,
  drums,
  engineGauges,
  fuelAngle,
  hidden,
  machNumber,
  nozzleAngle,
  oilAngle,
  rpmAngle,
  speedAngle,
  temperatureAngle,
} from '../src/cockpit/gauges'
import { readings, signals } from '../src/cockpit/signals'
import { avionics } from '../src/cockpit/avionics'
import { neutral, type ControlInput, type FlightState } from '../src/contracts'
import { files, initialize } from '../src/simulation/model'

const turn = 2 * Math.PI

describe('flight instruments', () => {
  it('places 400 kt at noon and stops the airspeed hand at the scale limits', () => {
    expect(speedAngle(400)).toBe(0)
    expect(speedAngle(200)).toBeCloseTo(-speedAngle(600))
    expect(speedAngle(-1)).toBe(speedAngle(0))
    expect(speedAngle(890)).toBe(speedAngle(800))
  })

  it('moves the altimeter hand through one turn per thousand feet, including below sea level', () => {
    expect(altitudeAngle(250)).toBeCloseTo(Math.PI / 2)
    expect(altitudeAngle(3609) - altitudeAngle(2609)).toBeCloseTo(turn)
    expect(altitudeAngle(-250)).toBeCloseTo(-Math.PI / 2)
  })

  it('derives the Mach number from true airspeed and the standard atmosphere', () => {
    expect(machNumber(340.3, 0)).toBeCloseTo(1, 2)
    expect(machNumber(295.07, 11000)).toBeCloseTo(1, 2)
    // Constant temperature above the tropopause.
    expect(machNumber(250, 15000)).toBeCloseTo(machNumber(250, 11000), 6)
  })

  it('limits the tapes for angle of attack and climb to their printed range', () => {
    expect(alphaTape(0)).toBe(0)
    expect(alphaTape((13 * Math.PI) / 180)).toBeCloseTo(13)
    expect(alphaTape(1)).toBe(32)
    expect(alphaTape(-1)).toBe(-5)
    expect(climbTape(0)).toBe(0)
    expect(climbTape(-2000 * 0.00508)).toBeCloseTo(-2)
    expect(climbTape(200)).toBe(6)
    expect(climbTape(-200)).toBe(-6)
  })

  it('rolls each counter digit only while the one to its right passes from nine to zero', () => {
    expect(drums(3609, 5)).toEqual([0, 3, 6, 0, 9])
    const [, , , tens, ones] = drums(3609.5, 5)
    expect(ones).toBeCloseTo(9.5)
    expect(tens).toBeCloseTo(0.5)
    expect(drums(99999.9, 5).every((d) => d >= 0 && d < 10)).toBe(true)
    // Below sea level the counter shows the amount, as the dial does.
    expect(drums(-12, 3)).toEqual([0, 1, 2])
  })

  it('points to the runway relative to the nose and gives the distance in nautical miles', () => {
    const s = { x: 1852, z: 0, heading: 0 }
    expect(bearingTo(s, { x: 0, z: 0 })).toEqual({ angle: -Math.PI / 2, miles: 1 })
    expect(bearingTo({ ...s, heading: -Math.PI / 2 }, { x: 0, z: 0 }).angle).toBeCloseTo(0)
    // North is -Z.
    expect(bearingTo({ x: 0, z: 1852, heading: 0 }, { x: 0, z: 0 }).angle).toBeCloseTo(0)
  })

  it('runs the clock on flight time', () => {
    expect(clockAngles(0)).toEqual([0, 0, 0])
    const [hour, minute, second] = clockAngles(3600 + 15 * 60 + 30)
    expect(hour).toBeCloseTo((turn * 1.2583) / 12, 3)
    expect(minute).toBeCloseTo((turn * 15.5) / 60)
    expect(second).toBeCloseTo(turn / 2)
  })
})

describe('engine instruments', () => {
  const at = (rpm: number, throttle: number) => engineGauges({ rpm, throttle })

  it('derives the oil pressure from the revolutions', () => {
    expect(at(0, 0).oil).toBe(0)
    expect(at(0.53, 0).oil).toBeCloseTo(15)
    expect(at(1, 0.8).oil).toBeCloseTo(65)
    expect(at(0.7, 0).oil).toBeGreaterThan(at(0.6, 0).oil)
  })

  it('shows the nozzle of the aircraft model, open at idle and in burner', () => {
    for (const [rpm, throttle] of [
      [0.53, 0],
      [0.9, 0.7],
      [1, 1],
    ])
      expect(at(rpm, throttle).nozzle).toBeCloseTo(100 * aperture(rpm, throttle))
    expect(at(0.97, 0.8).nozzle).toBeLessThan(10)
    expect(at(1, 1).nozzle).toBeCloseTo(100)
  })

  it('raises the turbine temperature with revolutions and burner', () => {
    expect(at(0, 0).temperature).toBeCloseTo(15)
    expect(at(0.53, 0).temperature).toBeCloseTo(450)
    expect(at(1, 0.8).temperature).toBeCloseTo(850)
    expect(at(1, 1).temperature).toBeCloseTo(930)
  })

  it('moves every hand clockwise and stops it at both ends of the scale', () => {
    for (const [angle, low, high] of [
      [oilAngle, 0, 100],
      [nozzleAngle, 0, 100],
      [rpmAngle, 0, 110],
      [temperatureAngle, 200, 1200],
      [fuelAngle, 0, capacity],
    ] as const) {
      expect(angle(low)).toBeLessThan(angle((low + high) / 2))
      expect(angle((low + high) / 2)).toBeLessThan(angle(high))
      expect(angle(low - 300)).toBe(angle(low))
      expect(angle(high * 2)).toBe(angle(high))
      // Less than a full turn, so no two values share a place.
      expect(angle(high) - angle(low)).toBeLessThan(turn * 0.95)
    }
  })

  it('weighs the fuel as the flight model does', async () => {
    const xml = await readFile('public/jsbsim/f16.xml', 'utf8')
    const pounds = [...xml.matchAll(/<contents unit="LBS">\s*([\d.]+)/g)].reduce((n, m) => n + +m[1], 0)
    expect(capacity).toBe(pounds)
  })
})

describe('warning lights', () => {
  const flying: FlightState = { ...sampleState(), gearPosition: 0, gear: false, rpm: 0.8 }
  const input = { ...neutral(), assist: true }
  const lit = (s: Partial<FlightState>, actions: string[] = [], c: Partial<ControlInput> = {}) => {
    const controls = avionics()
    for (const a of actions) controls.select(a)
    return Object.entries(signals({ ...flying, ...s }, { ...input, ...c }, controls))
      .filter(([name, on]) => on && name !== 'assist')
      .map(([name]) => name)
  }

  it('stay dark in normal flight', () => {
    expect(lit({})).toEqual([])
  })

  it('light for each state the simulator knows, and no other', () => {
    expect(lit({ rpm: 0.45 })).toEqual(['engine', 'master'])
    expect(lit({ rpm: 0.2 })).toEqual(['engine', 'oil', 'master'])
    expect(lit({ fuel: 0.14 })).toEqual(['fuel', 'master'])
    expect(lit({ aoa: 0.4 })).toEqual(['alpha', 'master'])
    expect(lit({ g: 9.2 })).toEqual(['overload', 'master'])
    expect(lit({ crashed: true })).toEqual(['master'])
    expect(lit({ gearPosition: 0.5 })).toEqual(['transit'])
    expect(lit({ brakePosition: 0.4 })).toEqual(['airbrake'])
    expect(lit({ grounded: true, gearPosition: 1, gear: true })).toEqual(['gear', 'steering'])
    expect(lit({}, ['hud'])).toEqual(['hudOff'])
    expect(lit({}, ['rightMfd'])).toEqual(['mfdOff'])
    expect(lit({}, ['position'])).toEqual(['lightsOff'])
    expect(lit({}, ['landing'])).toEqual(['landing'])
    expect(signals(flying, input, avionics()).assist).toBe(true)
    expect(lit({}, [], { brakes: true })).toEqual(['brakes'])
    expect(lit({}, [], { assist: false })).toEqual(['assistOff'])
    expect(lit({}, ['fuelTest'])).toEqual(['fuel'])
  })

  it('warn of a landing without gear only low, slow and sinking', () => {
    const sinking = { speed: 85, y: 900, verticalSpeed: -3 }
    expect(lit(sinking)).toEqual(['config', 'master'])
    expect(lit({ ...sinking, gearPosition: 1, gear: true })).toEqual(['gear'])
    expect(lit({ ...sinking, speed: 110 })).toEqual([])
    expect(lit({ ...sinking, y: 3300 })).toEqual([])
    expect(lit({ ...sinking, verticalSpeed: -0.5 })).toEqual([])
  })

  it('all light in the lamp test', () => {
    const controls = avionics()
    controls.select('lampTest')
    expect(Object.values(signals(flying, neutral(), controls)).every(Boolean)).toBe(true)
  })

  it('raise no engine alarm when a mission starts or at idle', async () => {
    const data = await Promise.all(files.map((path) => readFile('public/jsbsim/' + path, 'utf8')))
    for (const spawn of ['runway', 'apron', 'air', 'approach', 'valley'] as const) {
      const sdk = await JSBSimSdk.create({
        moduleUrl: wasmModuleUrl,
        wasmUrl: wasmBinaryUrl,
        log: { console: false },
      })
      const model = initialize(sdk, data, spawn)
      const input = { ...neutral(), throttle: 0, gear: spawn !== 'air' && spawn !== 'valley' }
      for (let i = 0; i <= 600; i++) {
        if (i % 30 === 0) {
          const s = model.read()
          if (s.crashed) break
          const { engine, oil } = signals(s, input, avionics())
          expect([engine, oil], `${spawn} ${i / 120} s, ${s.rpm}`).toEqual([false, false])
        }
        model.step(input)
      }
      sdk.destroy()
    }
  }, 60000)
})

describe('instrument readings', () => {
  const s = { ...sampleState(), x: 0, z: 1852, heading: 0, y: 3609 * 0.3048, rpm: 0.9 }
  const scene = { s, c: neutral() }

  it('follow the flight state', () => {
    const r = readings(scene, avionics())
    expect(r.speed).toBeCloseTo(speedAngle(311), 1)
    expect(r.altitude).toBeCloseTo(altitudeAngle(3609))
    expect([r.altitude5, r.altitude4, r.altitude3].map((d) => Math.floor(d))).toEqual([0, 3, 6])
    expect(r.rpm).toBe(rpmAngle(90))
    expect(r.fuel).toBe(fuelAngle(0.83 * capacity))
    expect(r.card).toBeCloseTo(0)
    expect(readings({ ...scene, s: { ...s, heading: 1 } }, avionics()).card).toBe(-1)
  })

  it('point to the next gate before the runway and to nothing on the map of Germany', () => {
    expect(readings(scene, avionics()).bearing).toBeCloseTo(0)
    const gate = readings({ ...scene, gate: [1852, 0, 1852] }, avionics())
    expect(gate.bearing).toBeCloseTo(Math.PI / 2)
    expect([gate.miles3, gate.miles2, gate.miles1].map(Math.round)).toEqual([0, 0, 1])
    const away = readings({ ...scene, germany: {} as HTMLImageElement }, avionics())
    expect(away.bearing).toBe(hidden)
    expect([away.miles3, away.miles2, away.miles1]).toEqual([dash, dash, dash])
  })

  it('show the test value on the fuel gauge only while its selector is set', () => {
    const controls = avionics()
    const normal = readings(scene, controls)
    controls.select('fuelTest')
    const test = readings(scene, controls)
    expect(test.fuel).toBe(fuelAngle(2000))
    expect([test.fuel5, test.fuel4, test.fuel3]).toEqual([0, 2, 0])
    const changed = Object.keys(normal).filter((k) => normal[k as 'fuel'] !== test[k as 'fuel'])
    expect(changed.sort()).toEqual(['fuel', 'fuel3', 'fuel4', 'fuelLamp'])
    controls.select('restore')
    expect(readings(scene, controls).fuel).toBe(normal.fuel)
  })

  it('tell the three states of the gear lamps', () => {
    const lamp = (gearPosition: number) =>
      readings({ ...scene, s: { ...s, gearPosition } }, avionics()).gearLamp
    expect([lamp(0), lamp(0.5), lamp(1)]).toEqual([0, 2, 1])
  })
})
