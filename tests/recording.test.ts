import { describe, expect, it } from 'vitest'
import type { FlightState } from '../src/contracts'
import {
  DEFAULT_TARGET_HZ,
  EXPORT_VERSION,
  HISTOGRAM_BUCKETS,
  LATE_FRAME_MULTIPLIER,
  MAX_SAVED_FRAMES,
  Recorder,
  bucketIndex,
  buildExport,
  compactFrames,
  loadTraces,
  parseExport,
  percentile95,
  trimTraces,
  type StorageBackend,
  type Trace,
} from '../src/recording'

const frameAt = (time: number): FlightState =>
  ({
    time,
    x: time * 200,
    y: 500,
    z: -time * 50,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 205,
    verticalSpeed: 0,
    aoa: 0.04,
    g: 1,
    fuel: 0.8,
    rpm: 0.78,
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
    throttle: 0.65,
    airbrake: false,
  }) as FlightState

function memoryStore(initial: Record<string, unknown> = {}): StorageBackend {
  const data = new Map<string, unknown>(Object.entries(initial))
  return {
    get: async (key) => {
      const value = data.get(key)
      return value === undefined ? undefined : structuredClone(value)
    },
    put: async (key, value) => {
      data.set(key, structuredClone(value))
    },
    delete: async (key) => {
      data.delete(key)
    },
  }
}

describe('recording histogram bucket boundaries', () => {
  it('maps 1 ms class boundaries and overflow class deterministically', () => {
    expect(HISTOGRAM_BUCKETS).toBe(100)
    expect(bucketIndex(-1)).toBe(0)
    expect(bucketIndex(0)).toBe(0)
    expect(bucketIndex(0.999)).toBe(0)
    expect(bucketIndex(1)).toBe(1)
    expect(bucketIndex(13.888)).toBe(13)
    expect(bucketIndex(13.999)).toBe(13)
    expect(bucketIndex(14)).toBe(14)
    // 0.057 * 1000 is 56.99999999999999 in IEEE 754; must still map to class 57.
    expect(bucketIndex(0.057 * 1000)).toBe(57)
    expect(bucketIndex(99.999)).toBe(99)
    expect(bucketIndex(100)).toBe(100)
    expect(bucketIndex(250)).toBe(100)
    expect(bucketIndex(5000)).toBe(100)
  })
})

describe('late frame counting (> 1.5x target interval) and XR frame rate', () => {
  it('rates steady 72 Hz with +-1 ms jitter as at least 99% on time', () => {
    const r = new Recorder()
    const targetMs = 1000 / 72
    const jitter = [-1, -0.5, 0, 0.5, 1]
    let now = 100
    for (let i = 0; i < 200; i++) {
      const ms = targetMs + jitter[i % jitter.length]
      now += ms
      r.sample(now, ms / 1000, now / 1000, 30, 50000, 5.2, 72)
    }
    const summary = r.summary()
    expect(summary.frames).toBe(200)
    expect(summary.lateFrames).toBe(0)
    expect(summary.onTimeFrames).toBe(200)
    expect(summary.onTimeRatio).toBeGreaterThanOrEqual(0.99)
    expect(summary.lateMultiplier).toBe(LATE_FRAME_MULTIPLIER)
    expect(summary.histogram).toHaveLength(101)
    expect(summary.histogram!.reduce((a, b) => a + b, 0)).toBe(200)
  })

  it('rates steady 36 Hz at 72 Hz target as 0% on time', () => {
    const r = new Recorder()
    const ms = 1000 / 36
    let now = 0
    for (let i = 0; i < 100; i++) {
      now += ms
      r.sample(now, ms / 1000, now / 1000, 30, 50000, 9.5, 72)
    }
    const summary = r.summary()
    expect(summary.frames).toBe(100)
    expect(summary.lateFrames).toBe(100)
    expect(summary.onTimeFrames).toBe(0)
    expect(summary.onTimeRatio).toBe(0)
  })

  it('rates every tenth frame with double duration as 90% on time', () => {
    const r = new Recorder()
    const targetMs = 1000 / 72
    let now = 0
    for (let i = 1; i <= 100; i++) {
      const ms = i % 10 === 0 ? targetMs * 2 : targetMs
      now += ms
      r.sample(now, ms / 1000, now / 1000, 30, 50000)
    }
    const summary = r.summary()
    expect(summary.frames).toBe(100)
    expect(summary.lateFrames).toBe(10)
    expect(summary.onTimeFrames).toBe(90)
    expect(summary.onTimeRatio).toBeCloseTo(0.9, 10)
  })

  it('uses exact 1.5x threshold boundary without deriving from 1 ms classes', () => {
    const r = new Recorder()
    // At 72 Hz, 1.5x target interval is 20.8333... ms.
    // Both 20.5 ms (on time) and 20.9 ms (late) fall in 1 ms bucket 20.
    r.sample(10, 0.0205, 0.02, 20, 1000)
    r.sample(31, 0.0209, 0.04, 20, 1000)
    r.sample(52, 1.5 / 72, 0.06, 20, 1000)
    r.sample(73, 1.5 / 72 + 1e-6, 0.08, 20, 1000)
    const summary = r.summary()
    expect(summary.frames).toBe(4)
    expect(summary.histogram![20]).toBe(4)
    expect(summary.lateFrames).toBe(2)
    expect(summary.onTimeFrames).toBe(2)
    expect(summary.onTimeRatio).toBe(0.5)
  })

  it('uses reported 90 Hz XR frameRate for the target interval and detects mid-flight rate changes', () => {
    const steady90 = new Recorder()
    let now = 0
    // 18 ms is > 1.5 * (1000/90) = 16.67 ms (late at 90 Hz), while 11.11 +- 1 ms is on time.
    for (let i = 0; i < 18; i++) {
      const ms = 1000 / 90 + (i % 2 === 0 ? -0.8 : 0.8)
      now += ms
      steady90.sample(now, ms / 1000, now / 1000, 20, 1000, 4.1, 90)
    }
    for (let i = 0; i < 2; i++) {
      now += 18
      steady90.sample(now, 0.018, now / 1000, 20, 1000, 4.1, 90)
    }
    const snap90 = steady90.snapshot('Freiflug', 'JSBSim', 'Balanced', true, 'reversed')
    expect(snap90.frameRate).toBe(90)
    expect(snap90.frameRates).toEqual([90])
    expect(snap90.frameRateChanged).toBe(false)
    expect(snap90.summary?.lateFrames).toBe(2)
    expect(snap90.summary?.onTimeFrames).toBe(18)
    expect(snap90.summary?.onTimeRatio).toBeCloseTo(0.9, 10)

    // Mid-flight switch from 72 Hz to 90 Hz: 18 ms is on time at 72 Hz, late at 90 Hz.
    const switched = new Recorder()
    now = 0
    for (let i = 0; i < 10; i++) {
      now += 18
      switched.sample(now, 0.018, now / 1000, 20, 1000, 5, 72)
    }
    for (let i = 0; i < 10; i++) {
      now += 18
      switched.sample(now, 0.018, now / 1000, 20, 1000, 5, 90)
    }
    const snapSwitched = switched.snapshot('Freiflug', 'JSBSim', 'Balanced', true, 'reversed')
    expect(snapSwitched.frameRate).toBe(90)
    expect(snapSwitched.frameRates).toEqual([72, 90])
    expect(snapSwitched.frameRateChanged).toBe(true)
    expect(snapSwitched.summary?.lateFrames).toBe(10)
    expect(snapSwitched.summary?.onTimeFrames).toBe(10)
    expect(snapSwitched.summary?.onTimeRatio).toBe(0.5)

    // Missing XR frameRate stores null and falls back to 72 Hz target.
    const noRate = new Recorder()
    noRate.sample(18, 0.018, 0.018, 20, 1000)
    const snapNoRate = noRate.snapshot('Freiflug', 'JSBSim', 'Balanced', false, 'reversed')
    expect(snapNoRate.frameRate).toBeNull()
    expect(snapNoRate.frameRates).toEqual([])
    expect(snapNoRate.frameRateChanged).toBe(false)
    expect(snapNoRate.summary?.lateFrames).toBe(0)
  })
})

describe('CPU render time histogram and p95', () => {
  it('measures render CPU time in 1 ms classes with overflow and p95', () => {
    const r = new Recorder()
    let now = 0
    for (let i = 0; i < 95; i++) {
      now += 13.9
      r.sample(now, 0.0139, now / 1000, 25, 40000, 4.3, 72)
    }
    for (let i = 0; i < 4; i++) {
      now += 13.9
      r.sample(now, 0.0139, now / 1000, 25, 40000, 11.7, 72)
    }
    now += 13.9
    r.sample(now, 0.0139, now / 1000, 25, 40000, 150, 72)

    const summary = r.summary()
    expect(summary.cpuHistogram).toHaveLength(101)
    expect(summary.cpuHistogram![4]).toBe(95)
    expect(summary.cpuHistogram![11]).toBe(4)
    expect(summary.cpuHistogram![100]).toBe(1)
    expect(summary.cpuP95Ms).toBe(5)
  })

  it('keeps CPU summary fields null when no CPU times were supplied', () => {
    const r = new Recorder()
    r.sample(14, 0.014, 0.014, 20, 1000)
    const summary = r.summary()
    expect(summary.cpuP95Ms).toBeNull()
    expect(summary.cpuHistogram).toBeNull()
  })
})

describe('p95 calculation on known series', () => {
  it('returns null for empty histograms', () => {
    expect(percentile95(new Uint32Array(101))).toBeNull()
  })

  it('computes p95 accurately on step and uniform series', () => {
    const fromMs = (values: number[]) => {
      const r = new Recorder()
      let now = 0
      for (const ms of values) {
        now += ms
        r.sample(now, ms / 1000, now / 1000, 10, 1000)
      }
      return r.summary().p95Ms
    }

    expect(fromMs(Array.from({ length: 100 }, () => 10.5))).toBe(11)
    expect(fromMs([...Array(95).fill(10.5), ...Array(5).fill(25.5)])).toBe(11)
    expect(fromMs([...Array(94).fill(10.5), ...Array(6).fill(25.5)])).toBe(26)
    expect(fromMs(Array.from({ length: 20 }, (_, i) => i + 0.5))).toBe(19)
    expect(fromMs(Array.from({ length: 100 }, (_, i) => i + 1.5))).toBe(96)
    expect(fromMs([...Array(19).fill(12.5), 250])).toBe(13)
    expect(fromMs([...Array(18).fill(12.5), 250, 400])).toBe(100)
  })
})

describe('pauses do not affect measurements', () => {
  it('excludes paused frames, pause gaps, and the immediate resume transition frame', () => {
    const r = new Recorder()
    let now = 1000
    for (let i = 0; i < 10; i++) {
      now += 10
      r.sample(now, 0.01, i * 0.01, 25, 40000, 3.2, 72)
    }

    r.pause(true)
    r.sample(now + 50, 0.05, 0.1, 25, 40000, 45, 72)
    r.sample(now + 60000, 60, 0.1, 25, 40000, 99, 72)

    r.pause(false)
    r.sample(now + 60400, 0.4, 0.1, 25, 40000, 80, 72)

    let after = now + 60400
    for (let i = 0; i < 10; i++) {
      after += 12
      r.sample(after, 0.012, 0.1 + i * 0.012, 25, 40000, 4.4, 72)
    }

    const summary = r.summary()
    expect(summary.frames).toBe(20)
    expect(summary.lateFrames).toBe(0)
    expect(summary.onTimeFrames).toBe(20)
    expect(summary.onTimeRatio).toBe(1)
    expect(summary.histogram![10]).toBe(10)
    expect(summary.histogram![12]).toBe(10)
    expect(summary.histogram![50]).toBe(0)
    expect(summary.histogram![100]).toBe(0)
    expect(summary.p95Ms).toBe(13)
    expect(summary.cpuHistogram![3]).toBe(10)
    expect(summary.cpuHistogram![4]).toBe(10)
    expect(summary.cpuHistogram![45]).toBe(0)
    expect(summary.cpuHistogram![80]).toBe(0)
    expect(summary.cpuP95Ms).toBe(5)
    expect(r.metrics).toHaveLength(0)
  })
})

describe('version 2 and legacy recordings remain readable without guessing missing fields', () => {
  const legacyV1Trace = {
    mission: 'Freiflug',
    model: 'JSBSim',
    quality: 'Balanced' as const,
    xr: true,
    depth: 'reversed' as const,
    frames: [frameAt(0), frameAt(1)],
    metrics: [
      { time: 1, fps: 72, drawCalls: 30, triangles: 50000, frames: 72, overBudget: 2 },
      { time: 2, fps: 70, drawCalls: 31, triangles: 51000, frames: 70, overBudget: 5 },
    ],
  }

  const v2Histogram = Array.from({ length: 101 }, (_, i) => (i === 13 ? 95 : i === 22 ? 5 : 0))
  const v2Export = {
    version: 2,
    exportedAt: '2027-01-01T16:10:00.000Z',
    budgetMs: 1000 / 72,
    flights: [
      {
        mission: 'Tiefflug',
        model: 'JSBSim',
        quality: 'Performance' as const,
        xr: true,
        depth: 'reversed' as const,
        recordedAt: '2027-01-01T16:05:00.000Z',
        frames: [frameAt(0), frameAt(1)],
        metrics: [{ time: 1, fps: 72, drawCalls: 28, triangles: 42000, frames: 100, overBudget: 50 }],
        summary: {
          frames: 100,
          inBudget: 50,
          inBudgetRatio: 0.5,
          p95Ms: 14,
          bucketMs: 1,
          overflowMs: 100,
          histogram: v2Histogram,
        },
      },
    ],
  }

  it('reads version 2 exports and keeps missing v3 fields null', () => {
    const flights = parseExport(v2Export)
    expect(flights).toHaveLength(1)
    const f = flights[0]
    expect(f.mission).toBe('Tiefflug')
    expect(f.frameRate).toBeNull()
    expect(f.frameRates).toEqual([])
    expect(f.frameRateChanged).toBe(false)
    expect(f.summary?.frames).toBe(100)
    expect(f.summary?.p95Ms).toBe(14)
    expect(f.summary?.histogram).toEqual(v2Histogram)
    // v2 did not measure >1.5x late frames or render CPU time; must remain null, not estimated.
    expect(f.summary?.lateFrames).toBeNull()
    expect(f.summary?.onTimeFrames).toBeNull()
    expect(f.summary?.onTimeRatio).toBeNull()
    expect(f.summary?.cpuP95Ms).toBeNull()
    expect(f.summary?.cpuHistogram).toBeNull()
  })

  it('loads legacy v1 records from IndexedDB key "last" without guessing missing fields', async () => {
    const store = memoryStore({ last: legacyV1Trace })
    const traces = await loadTraces(store)
    expect(traces).toHaveLength(1)
    expect(traces[0].mission).toBe('Freiflug')
    expect(traces[0].frameRate).toBeNull()
    expect(traces[0].summary?.frames).toBe(142)
    expect(traces[0].summary?.lateFrames).toBeNull()
    expect(traces[0].summary?.onTimeFrames).toBeNull()
    expect(traces[0].summary?.onTimeRatio).toBeNull()
    expect(traces[0].summary?.p95Ms).toBeNull()
    expect(traces[0].summary?.histogram).toBeNull()
    expect(traces[0].summary?.cpuP95Ms).toBeNull()
    expect(traces[0].summary?.cpuHistogram).toBeNull()

    const exported = await buildExport(store)
    expect(exported?.version).toBe(EXPORT_VERSION)
    expect(exported?.version).toBe(3)
    expect(exported?.defaultTargetHz).toBe(DEFAULT_TARGET_HZ)
    expect(exported?.lateMultiplier).toBe(LATE_FRAME_MULTIPLIER)
    expect(exported?.flights).toHaveLength(1)
  })

  it('preserves stored version 2 flights when saving a new version 3 flight', async () => {
    const store = memoryStore({ traces: v2Export.flights })
    const r = new Recorder()
    r.record(frameAt(0))
    r.record(frameAt(0.1))
    r.sample(14, 0.014, 0.014, 20, 30000, 4.2, 72)
    r.sample(28, 0.014, 0.028, 20, 30000, 4.8, 72)
    await r.save('Freiflug', 'JSBSim', 'Balanced', true, 'reversed', store)

    const traces = await loadTraces(store)
    expect(traces).toHaveLength(2)
    expect(traces[0].mission).toBe('Tiefflug')
    expect(traces[0].summary?.lateFrames).toBeNull()
    expect(traces[0].summary?.cpuP95Ms).toBeNull()
    expect(traces[0].summary?.p95Ms).toBe(14)
    expect(traces[1].mission).toBe('Freiflug')
    expect(traces[1].frameRate).toBe(72)
    expect(traces[1].summary?.lateFrames).toBe(0)
    expect(traces[1].summary?.onTimeRatio).toBe(1)
    expect(traces[1].summary?.cpuP95Ms).toBe(5)
  })
})

describe('multiple flights, restarts, and storage bounds', () => {
  it('stores multiple flights across restarts and exports them in one v3 bundle without duplicates', async () => {
    const store = memoryStore()

    const first = new Recorder()
    first.record(frameAt(0))
    first.record(frameAt(0.1))
    for (let i = 0; i < 20; i++) first.sample(100 + i * 14, 0.014, i * 0.014, 28, 42000, 3.5, 72)
    await first.save('Freiflug', 'JSBSim', 'Performance', true, 'reversed', store)
    await first.save('Freiflug', 'JSBSim', 'Performance', true, 'reversed', store)

    const second = new Recorder()
    second.record(frameAt(0))
    second.record(frameAt(0.1))
    for (let i = 0; i < 18; i++) second.sample(100 + i * 14, 0.014, i * 0.014, 35, 60000, 6.2, 72)
    for (let i = 0; i < 2; i++) second.sample(400 + i * 28, 0.028, 0.3 + i * 0.028, 35, 60000, 12.1, 72)
    await second.save('Freiflug', 'JSBSim', 'Ultra', true, 'reversed', store)

    const bundle = await buildExport(store)
    expect(bundle).toBeDefined()
    expect(bundle!.version).toBe(3)
    expect(bundle!.flights).toHaveLength(2)
    expect(bundle!.flights[0].quality).toBe('Performance')
    expect(bundle!.flights[0].frameRate).toBe(72)
    expect(bundle!.flights[0].summary?.p95Ms).toBe(15)
    expect(bundle!.flights[0].summary?.onTimeRatio).toBe(1)
    expect(bundle!.flights[0].summary?.cpuP95Ms).toBe(4)
    expect(bundle!.flights[1].quality).toBe('Ultra')
    expect(bundle!.flights[1].summary?.p95Ms).toBe(29)
    expect(bundle!.flights[1].summary?.lateFrames).toBe(2)
    expect(bundle!.flights[1].summary?.onTimeRatio).toBeCloseTo(0.9, 10)
    expect(bundle!.flights[1].summary?.cpuP95Ms).toBe(13)
  })

  it('caps stored flight count and byte size and compacts persisted frames without altering replay frames', async () => {
    const r = new Recorder()
    for (let i = 0; i < 600; i++) r.record(frameAt(i * 0.1))
    r.sample(14, 0.014, 0.014, 20, 20000, 3.1, 72)
    const snap = r.snapshot('Freiflug', 'JSBSim', 'Balanced', false, 'reversed')
    expect(r.frames).toHaveLength(600)
    expect(snap.frames).toHaveLength(MAX_SAVED_FRAMES)
    expect(snap.frames[0].time).toBe(0)
    expect(snap.frames.at(-1)!.time).toBeCloseTo(59.9, 5)
    expect(compactFrames([frameAt(0), frameAt(1)], 10)).toHaveLength(2)

    const many: Trace[] = Array.from({ length: 10 }, (_, i) => ({
      ...snap,
      mission: 'Flight ' + i,
      frames: [frameAt(0), frameAt(1)],
    }))
    const byCount = trimTraces(many, { maxFlights: 4, maxBytes: 10_000_000 })
    expect(byCount).toHaveLength(4)
    expect(byCount.map((t) => t.mission)).toEqual(['Flight 6', 'Flight 7', 'Flight 8', 'Flight 9'])

    const big = Array.from({ length: 6 }, (_, i) => ({
      ...snap,
      mission: 'Big ' + i,
    }))
    const singleSize = new TextEncoder().encode(JSON.stringify(big[0])).byteLength
    const maxBytes = Math.floor(singleSize * 2.5)
    const byBytes = trimTraces(big, { maxFlights: 10, maxBytes })
    expect(byBytes.length).toBeLessThanOrEqual(2)
    expect(byBytes.at(-1)!.mission).toBe('Big 5')
    const totalBytes = byBytes.reduce(
      (sum, t) => sum + new TextEncoder().encode(JSON.stringify(t)).byteLength,
      0,
    )
    expect(totalBytes).toBeLessThanOrEqual(maxBytes)
  })
})

describe('ground shader variant in telemetry export', () => {
  it('records full, lite, and null ground shader variants and preserves backwards compatibility', async () => {
    const store = memoryStore()

    const liteFlight = new Recorder()
    liteFlight.record(frameAt(0))
    liteFlight.record(frameAt(0.1))
    liteFlight.sample(14, 0.014, 0.014, 90, 680000, 7.2, 72)
    await liteFlight.save(
      'Deutschland',
      'JSBSim',
      'Balanced',
      true,
      'reversed',
      store,
      undefined,
      'lite',
    )

    const fullFlight = new Recorder()
    fullFlight.record(frameAt(0))
    fullFlight.record(frameAt(0.1))
    fullFlight.sample(28, 0.028, 0.028, 90, 680000, 8.9, 72)
    await fullFlight.save(
      'Deutschland',
      'JSBSim',
      'Balanced',
      true,
      'reversed',
      store,
      undefined,
      'full',
    )

    const trainingFlight = new Recorder()
    trainingFlight.record(frameAt(0))
    trainingFlight.record(frameAt(0.1))
    trainingFlight.sample(14, 0.014, 0.014, 70, 220000, 5.1, 72)
    await trainingFlight.save('Tiefflug', 'JSBSim', 'Balanced', true, 'reversed', store)

    const bundle = await buildExport(store)
    expect(bundle).toBeDefined()
    expect(bundle!.flights).toHaveLength(3)
    expect(bundle!.flights[0].ground).toBe('lite')
    expect(bundle!.flights[1].ground).toBe('full')
    expect(bundle!.flights[2].ground).toBeNull()

    // Legacy traces without ground or with unexpected values normalize safely to null.
    const parsed = parseExport([
      { ...bundle!.flights[0], ground: undefined },
      { ...bundle!.flights[0], ground: 'unknown' },
    ])
    expect(parsed).toHaveLength(2)
    expect(parsed[0].ground).toBeNull()
    expect(parsed[1].ground).toBeNull()
  })
})
