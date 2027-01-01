import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { burner } from '../src/aircraft/exhaust'
import { FlightAudio, maxSources } from '../src/audio'
import { flightEvents, flightLevels, remember, silent, type Surroundings } from '../src/audio/levels'
import { loops, loopRate } from '../src/audio/synth'
import { neutral, type FlightState } from '../src/contracts'
import { files, initialize } from '../src/simulation/model'
import { terrainHeight } from '../src/world/height'

// Level cruise at 300 m above a flat ground at sea level.
const cruise: FlightState = {
  time: 10,
  x: 0,
  y: 300,
  z: 0,
  heading: 0,
  pitch: 0,
  roll: 0,
  speed: 160,
  verticalSpeed: 0,
  aoa: 0.035,
  g: 1,
  fuel: 1,
  rpm: 0.765,
  gearPosition: 0,
  noseCompression: 0,
  leftCompression: 0,
  rightCompression: 0,
  noseSteer: 0,
  noseSpin: 0,
  leftSpin: 0,
  rightSpin: 0,
  aileron: 0,
  elevator: 0,
  rudder: 0,
  brakePosition: 0,
  gear: false,
  grounded: false,
  crashed: false,
  throttle: 0.25,
  airbrake: false,
}
const parked = { ...cruise, y: 1.7, speed: 0, rpm: 0.53, throttle: 0, gearPosition: 1, grounded: true }
const quiet: Surroundings = { external: false, look: 0, burner: 0, rain: 0, ground: () => 0 }
function levels(change: Partial<FlightState> = {}, around: Partial<Surroundings> = {}, slowing = 0) {
  const s = { ...cruise, ...change }
  return flightLevels(silent(), s, { ...quiet, burner: burner(s.throttle, s.rpm), ...around }, slowing)
}
const engine = (l: ReturnType<typeof silent>) => Math.hypot(l.idle, l.thrust, l.burner)

describe('engine levels', () => {
  const idle = levels({ ...parked })
  const dry = levels({ rpm: 1, throttle: 0.85 })
  const wet = levels({ rpm: 1, throttle: 1 })
  it('grows from idle over dry thrust to full burner', () => {
    expect(engine(idle)).toBeGreaterThan(0.02)
    expect(engine(dry)).toBeGreaterThan(2 * engine(idle))
    expect(engine(wet)).toBeGreaterThan(1.2 * engine(dry))
    expect(idle.idle).toBeGreaterThan(idle.thrust)
    expect(dry.thrust).toBeGreaterThan(dry.idle)
  })
  it('lights the burner with the visible flame only', () => {
    expect(idle.burner).toBe(0)
    expect(dry.burner).toBe(0)
    // Full lever while the engine still spools up: no flame, no roar.
    expect(levels({ rpm: 0.85, throttle: 1 }).burner).toBe(0)
    const half = levels({ rpm: 1, throttle: 0.925 }).burner
    expect(half).toBeGreaterThan(0)
    expect(half).toBeLessThan(wet.burner)
  })
  it('raises the pitch with the revolutions', () => {
    let last = 0
    for (const rpm of [0.53, 0.7, 0.85, 1]) {
      const { spool } = levels({ rpm })
      expect(spool).toBeGreaterThan(last)
      last = spool
    }
  })
  it('falls silent after a crash', () => {
    const l = levels({ crashed: true, rpm: 1, throttle: 1 })
    expect(engine(l) + l.wind + l.whine + l.buffet).toBe(0)
  })
})

describe('inside and outside', () => {
  const inside = levels({ rpm: 1, throttle: 0.8 })
  const behind = levels({ rpm: 1, throttle: 0.8 }, { external: true, look: 0 })
  const ahead = levels({ rpm: 1, throttle: 0.8 }, { external: true, look: Math.PI })
  it('muffles the engine in the cockpit', () => {
    expect(engine(behind)).toBeGreaterThan(1.5 * engine(inside))
    expect(behind.engineTone).toBeGreaterThan(3 * inside.engineTone)
  })
  it('has ventilation and canopy noise in the cockpit only', () => {
    expect(inside.cabin).toBeGreaterThan(0)
    expect(inside.canopy).toBeGreaterThan(0)
    expect(behind.cabin + behind.canopy).toBe(0)
    expect(levels({ ...parked }).cabin).toBeGreaterThan(0)
  })
  it('whistles ahead of the jet and rumbles behind it', () => {
    expect(ahead.whine).toBeGreaterThan(1.5 * behind.whine)
    expect(behind.thrust).toBeGreaterThan(1.3 * ahead.thrust)
  })
  it('keeps the engine behind the seat when the pilot looks left', () => {
    expect(levels({}, { look: 1.2 }).enginePan).toBeLessThan(-0.3)
    expect(levels({}, { look: 1.2, external: true }).enginePan).toBe(0)
  })
})

describe('air', () => {
  it('follows the dynamic pressure instead of the speed alone', () => {
    expect(levels({ speed: 250 }).wind).toBeGreaterThan(1.5 * levels({ speed: 120 }).wind)
    expect(levels({ speed: 250, y: 9000 }).wind).toBeLessThan(0.8 * levels({ speed: 250 }).wind)
    expect(levels({ ...parked }).wind).toBe(0)
  })
  it('shakes only under high load or at a large angle of attack', () => {
    expect(levels().buffet).toBe(0)
    expect(levels({ g: 4.5, aoa: 0.13, speed: 220 }).buffet).toBe(0)
    expect(levels({ g: 7, aoa: 0.13, speed: 220 }).buffet).toBeGreaterThan(0.2)
    expect(levels({ g: 1.4, aoa: 0.4, speed: 90 }).buffet).toBeGreaterThan(0.1)
    // Final approach at 8 degrees, and the undefined angle of a parked jet.
    expect(levels({ aoa: 0.14, speed: 87, gearPosition: 1 }).buffet).toBe(0)
    expect(levels({ ...parked, aoa: -3 }).buffet).toBe(0)
  })
  it('hisses with the air brake extended in moving air', () => {
    expect(levels().airbrake).toBe(0)
    expect(levels({ brakePosition: 1 }).airbrake).toBeGreaterThan(
      levels({ brakePosition: 0.4 }).airbrake,
    )
    expect(levels({ ...parked, brakePosition: 1 }).airbrake).toBe(0)
  })
})

describe('landing gear and wheels', () => {
  it('runs the gear only while it travels', () => {
    expect(levels({ gearPosition: 0 }).gear).toBe(0)
    expect(levels({ gearPosition: 1 }).gear).toBe(0)
    expect(levels({ gearPosition: 0.5 }).gear).toBeGreaterThan(0)
  })
  it('rolls with the speed on the ground', () => {
    const roll = (speed: number, grounded = true) => levels({ ...parked, speed, grounded }).roll
    expect(roll(0)).toBe(0)
    expect(roll(60)).toBeGreaterThan(roll(10))
    expect(roll(60, false)).toBe(0)
  })
  it('brakes with the deceleration measured in JSBSim', () => {
    const brakes = (slowing: number, change = {}) =>
      levels({ ...parked, speed: 40, ...change }, {}, slowing).brakes
    expect(brakes(4)).toBeGreaterThan(0.1)
    // Free roll with the air brake out.
    expect(brakes(1.6)).toBe(0)
    expect(brakes(4, { speed: 0 })).toBe(0)
    expect(brakes(4, { grounded: false })).toBe(0)
  })
})

describe('surroundings', () => {
  it('drums on the canopy as hard as it rains', () => {
    expect(levels().rain).toBe(0)
    expect(levels({}, { rain: 1 }).rain).toBeGreaterThan(levels({}, { rain: 0.3 }).rain)
    expect(levels({}, { rain: 1, external: true }).rain).toBeLessThan(levels({}, { rain: 1 }).rain)
  })
  it('hears the second jet from its side, fading with the distance', () => {
    const second = (x: number, z = 0, more: Partial<Surroundings> = {}, visible = true) =>
      levels({}, { escort: { visible, position: { x, y: 0, z } }, ...more })
    expect(levels().escort).toBe(0)
    expect(second(32, 0, {}, false).escort).toBe(0)
    expect(second(32).escortPan).toBeGreaterThan(0.5)
    expect(second(-32).escortPan).toBeLessThan(-0.5)
    // Looking left puts a jet ahead on the right.
    expect(second(0, -40, { look: Math.PI / 2 }).escortPan).toBeGreaterThan(0.5)
    expect(second(32).escort).toBeGreaterThan(2 * second(200).escort)
    expect(second(4000).escort).toBeLessThan(0.01)
    expect(second(32, 0, { external: true }).escort).toBeGreaterThan(second(32).escort)
  })
})

describe('warnings', () => {
  it('sounds the stall tone in the air only', () => {
    expect(levels().stall).toBe(false)
    expect(levels({ aoa: 0.42 }).stall).toBe(true)
    expect(levels({ speed: 40 }).stall).toBe(true)
    expect(levels({ ...parked, aoa: -3 }).stall).toBe(false)
  })
  it('calls out a dive into the ground a few seconds ahead', () => {
    const dive = { speed: 200, verticalSpeed: -90 }
    expect(levels({ ...dive, y: 300 }).pullUp).toBe(true)
    expect(levels({ ...dive, y: 900 }).pullUp).toBe(false)
    expect(levels({ ...dive, y: 300, gearPosition: 1 }).pullUp).toBe(true)
    expect(levels({ ...dive, y: 300, crashed: true }).pullUp).toBe(false)
  })
  it('sees rising ground ahead on the present heading', () => {
    const ridge = { ground: (x: number) => (x > 500 ? 600 : 0) }
    expect(levels({ speed: 200, heading: Math.PI / 2 }, ridge).pullUp).toBe(true)
    expect(levels({ speed: 200, heading: -Math.PI / 2 }, ridge).pullUp).toBe(false)
  })
  it('stays quiet in low level flight', () => {
    expect(levels({ y: 12, speed: 205 }).pullUp).toBe(false)
  })
  it('stays quiet from the final approach of JSBSim to the full stop', async () => {
    const sdk = await JSBSimSdk.create({
      moduleUrl: wasmModuleUrl,
      wasmUrl: wasmBinaryUrl,
      log: { console: false },
    })
    try {
      const data = await Promise.all(files.map((f) => readFile('public/jsbsim/' + f, 'utf8')))
      const model = initialize(sdk, data, 'approach')
      const c = { ...neutral(), gear: true, throttle: 0.18 }
      const ground = (x: number, z: number) => Math.max(0, terrainHeight(x, z))
      const out = silent()
      let landed = false
      for (let i = 0; i < 120 * 100; i++) {
        const s = model.read()
        flightLevels(out, s, { ...quiet, ground })
        if (out.pullUp || out.stall) throw Error('Alarm at ' + s.time.toFixed(1) + ' s')
        if (s.grounded) {
          landed = true
          c.throttle = 0
          c.brakes = true
        }
        if (landed && s.speed < 1) break
        model.step(c)
      }
      expect(landed).toBe(true)
    } finally {
      sdk.destroy()
    }
  }, 15000)
})

describe('events between two frames', () => {
  const between = (a: Partial<FlightState>, b: Partial<FlightState>, flame = [0, 0]) => {
    const before = remember(undefined, { ...cruise, ...a }, flame[0])
    return flightEvents(before, { ...cruise, time: cruise.time + 1 / 60, ...b }, flame[1])
  }
  it('squeals on touchdown, harder with the sink rate', () => {
    const land = (sink: number) =>
      between({ speed: 80, verticalSpeed: -sink }, { speed: 80, grounded: true }).touchdown
    expect(land(1)).toBeGreaterThan(0)
    expect(land(4)).toBeGreaterThan(land(1))
    expect(between({ grounded: true }, { grounded: true }).touchdown).toBe(0)
    expect(between({ speed: 5 }, { speed: 5, grounded: true }).touchdown).toBe(0)
  })
  it('locks the gear at either end of its travel', () => {
    expect(between({ gearPosition: 0.99 }, { gearPosition: 1 }).locked).toBe(true)
    expect(between({ gearPosition: 0.01 }, { gearPosition: 0 }).locked).toBe(true)
    expect(between({ gearPosition: 0.4 }, { gearPosition: 0.5 }).locked).toBe(false)
    expect(between({ gearPosition: 1 }, { gearPosition: 1 }).locked).toBe(false)
  })
  it('lights up once as the flame appears', () => {
    expect(between({}, {}, [0, 0.05]).ignition).toBe(true)
    expect(between({}, {}, [0.05, 0.4]).ignition).toBe(false)
    expect(between({}, {}, [0.4, 0]).ignition).toBe(false)
  })
  it('recognises a restart and a jump in the replay, without other events', () => {
    const back = between({ time: 90, gearPosition: 0.5 }, { time: 0, gearPosition: 1, grounded: true })
    expect(back).toMatchObject({ jump: true, touchdown: 0, locked: false })
    expect(between({}, { time: 60 }).jump).toBe(true)
    expect(between({}, { x: 5000 }).jump).toBe(true)
    expect(between({}, {}).jump).toBe(false)
  })
})

describe('generated loops', () => {
  const generated = loops()
  it('have no step at the seam and stay within full scale', () => {
    for (const [name, data] of Object.entries(generated)) {
      let sum = 0,
        peak = 0
      for (let i = 1; i < data.length; i++) {
        sum += (data[i] - data[i - 1]) ** 2
        peak = Math.max(peak, Math.abs(data[i]))
      }
      const step = Math.sqrt(sum / data.length)
      expect(Math.abs(data[0] - data[data.length - 1]), name).toBeLessThan(5 * step)
      expect(peak, name).toBeLessThanOrEqual(1)
      expect(peak, name).toBeGreaterThan(0.1)
      expect(data.length / loopRate, name).toBeGreaterThan(0.25)
    }
  })
  it('are the same on every start', () => {
    expect(loops().thrust).toEqual(generated.thrust)
  })
})

// Just enough of Web Audio to count nodes and running sources in Node.js.
// The real graph is rendered in Chromium by tests/browser.spec.ts.
function fakeContext() {
  const log = { created: 0, running: new Set<object>(), started: [] as any[] }
  const param = () => ({
    value: 0,
    setTargetAtTime() {},
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    cancelScheduledValues() {},
  })
  const node = () => {
    log.created++
    const params = new Map<string, object>()
    const n: any = new Proxy(
      {
        connect: (to: object) => to,
        disconnect() {},
        start() {
          log.running.add(n)
          log.started.push(n)
        },
        stop() {
          log.running.delete(n)
        },
      },
      {
        get(target: any, key: string) {
          if (key in target) return target[key]
          if (!params.has(key)) params.set(key, param())
          return params.get(key)
        },
      },
    )
    return n
  }
  class Context {
    currentTime = 0
    sampleRate = 48000
    state = 'running'
    destination = {}
    resume = async () => {}
    suspend = async () => {}
    decodeAudioData = async () => ({ duration: 7, recorded: true })
    createBuffer = (_: number, length: number, sampleRate: number) => ({
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
      copyToChannel() {},
    })
    createGain = node
    createOscillator = node
    createBufferSource = node
    createBiquadFilter = node
    createStereoPanner = node
    createDynamicsCompressor = node
    createWaveShaper = node
  }
  vi.stubGlobal('AudioContext', Context)
  vi.stubGlobal('fetch', async () => {
    throw Error('blocked')
  })
  return log
}

describe('FlightAudio', () => {
  afterEach(() => void vi.unstubAllGlobals())
  function running() {
    const log = fakeContext(),
      audio = new FlightAudio()
    audio.start()
    audio.pause(false)
    return { log, audio }
  }
  it('creates nothing per frame in steady flight', () => {
    const { log, audio } = running()
    audio.update(cruise, quiet)
    const { created } = log
    for (let i = 1; i < 300; i++) audio.update({ ...cruise, time: 10 + i / 60, z: -i * 2.7 }, quiet)
    expect(log.created).toBe(created)
  })
  it('never exceeds the limit of simultaneous sources', () => {
    const { log, audio } = running()
    audio.update(cruise, quiet)
    for (let i = 1; i < 60; i++) {
      audio.thunder(900, 1, 0)
      audio.click()
      audio.update({ ...cruise, time: 10 + i / 60, grounded: i % 2 > 0, gearPosition: i % 2 }, quiet)
      expect(log.running.size).toBeLessThanOrEqual(maxSources)
    }
    expect(maxSources).toBeLessThanOrEqual(24)
  })
  it('cuts old one-shots after a restart', () => {
    const { log, audio } = running()
    audio.update(cruise, quiet)
    const steady = log.running.size
    audio.thunder(900, 1, 0)
    expect(log.running.size).toBe(steady + 1)
    audio.update({ ...cruise, time: 0 }, quiet)
    expect(log.running.size).toBe(steady)
  })
  it('starts no sound while paused', () => {
    const { log, audio } = running()
    audio.update(cruise, quiet)
    const steady = log.running.size
    audio.pause(true)
    audio.thunder(900, 1, 0)
    audio.click()
    expect(log.running.size).toBe(steady)
  })
  it('swaps the generated engine for the recordings within the source limit', async () => {
    const log = fakeContext(),
      audio = new FlightAudio()
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }))
    audio.start()
    audio.pause(false)
    const generated = log.running.size
    await new Promise((done) => setTimeout(done))
    const recorded = log.started.filter((s) => s.buffer.recorded)
    // Idle, thrust, burner and the second jet.
    expect(recorded).toHaveLength(4)
    expect(recorded.every((s) => s.loop)).toBe(true)
    // The periods cut by tools/engine-loops.mjs, whatever the decoder adds to the file.
    const periods = recorded.map((s) => +(s.loopEnd - s.loopStart).toFixed(3))
    expect(periods.sort()).toEqual([4.8, 5.8, 5.8, 6])
    expect(log.running.size).toBe(generated)
    audio.update(cruise, quiet)
  })
  it('still calls out the ground with blocked audio files', async () => {
    const { log, audio } = running()
    audio.update(cruise, quiet)
    await new Promise((done) => setTimeout(done))
    const before = log.started.length
    audio.update({ ...cruise, time: 10.02, verticalSpeed: -90 }, quiet)
    expect(log.started.length).toBe(before + 1)
  })
})
