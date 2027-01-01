import { describe, expect, it } from 'vitest'
import type { FlightState } from '../src/contracts'
import {
  EXPORT_VERSION,
  FRAME_BUDGET_MS,
  HISTOGRAM_BUCKETS,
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

  it('records 1 ms classes and counts exact 1000/72 ms budget share independently', () => {
    const r = new Recorder()
    let now = 100
    // 10 frames at 13.5 ms (in budget) and 10 frames at 13.95 ms (over budget)
    // All 20 land in bucket 13 ([13, 14) ms), proving budget share is counted directly.
    for (let i = 0; i < 10; i++) {
      now += 13.5
      r.sample(now, 0.0135, i * 0.0135, 30, 50000)
    }
    for (let i = 0; i < 10; i++) {
      now += 13.95
      r.sample(now, 0.01395, 0.2 + i * 0.01395, 30, 50000)
    }
    const summary = r.summary()
    expect(summary.frames).toBe(20)
    expect(summary.inBudget).toBe(10)
    expect(summary.inBudgetRatio).toBeCloseTo(0.5, 10)
    expect(summary.bucketMs).toBe(1)
    expect(summary.overflowMs).toBe(100)
    expect(summary.histogram).toHaveLength(101)
    expect(summary.histogram[13]).toBe(20)
    expect(summary.histogram.reduce((a, b) => a + b, 0)).toBe(20)
    expect(summary.p95Ms).toBe(14)
  })

  it('treats exactly 1/72 s as within budget and slightly above as over budget', () => {
    const r = new Recorder()
    r.sample(10, 1 / 72, 0.01, 20, 1000)
    r.sample(24, 1 / 72 + 1e-6, 0.02, 20, 1000)
    const summary = r.summary()
    expect(summary.frames).toBe(2)
    expect(summary.inBudget).toBe(1)
    expect(summary.inBudgetRatio).toBe(0.5)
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

    // 100 identical frames in [10, 11) ms -> upper bound 11 ms
    expect(fromMs(Array.from({ length: 100 }, () => 10.5))).toBe(11)

    // 95 frames at 10.5 ms, 5 frames at 25.5 ms -> 95th of 100 is in [10, 11) ms -> 11 ms
    expect(fromMs([...Array(95).fill(10.5), ...Array(5).fill(25.5)])).toBe(11)

    // 94 frames at 10.5 ms, 6 frames at 25.5 ms -> 95th of 100 is in [25, 26) ms -> 26 ms
    expect(fromMs([...Array(94).fill(10.5), ...Array(6).fill(25.5)])).toBe(26)

    // 20 frames across buckets 0..19 -> 19th value is in [18, 19) ms -> 19 ms
    expect(fromMs(Array.from({ length: 20 }, (_, i) => i + 0.5))).toBe(19)

    // 100 frames across buckets 1..99 plus 1 overflow -> 95th value is in [95, 96) ms -> 96 ms
    expect(fromMs(Array.from({ length: 100 }, (_, i) => i + 1.5))).toBe(96)

    // 19 frames at 12.5 ms + 1 huge outlier -> p95 stays 13 ms
    expect(fromMs([...Array(19).fill(12.5), 250])).toBe(13)

    // 18 frames at 12.5 ms + 2 huge outliers -> p95 lands in overflow class (100 ms)
    expect(fromMs([...Array(18).fill(12.5), 250, 400])).toBe(100)
  })
})

describe('pauses do not affect measurements', () => {
  it('excludes paused frames, pause gaps, and the immediate resume transition frame', () => {
    const r = new Recorder()
    let now = 1000
    for (let i = 0; i < 10; i++) {
      now += 10
      r.sample(now, 0.01, i * 0.01, 25, 40000)
    }

    r.pause(true)
    // Calls during pause must be ignored completely
    r.sample(now + 50, 0.05, 0.1, 25, 40000)
    r.sample(now + 60000, 60, 0.1, 25, 40000)

    r.pause(false)
    // First frame right after unpausing carries the resume boundary interval and is ignored
    r.sample(now + 60400, 0.4, 0.1, 25, 40000)

    // Normal frames after resume count again
    let after = now + 60400
    for (let i = 0; i < 10; i++) {
      after += 12
      r.sample(after, 0.012, 0.1 + i * 0.012, 25, 40000)
    }

    const summary = r.summary()
    expect(summary.frames).toBe(20)
    expect(summary.inBudget).toBe(20)
    expect(summary.inBudgetRatio).toBe(1)
    expect(summary.histogram[10]).toBe(10)
    expect(summary.histogram[12]).toBe(10)
    expect(summary.histogram[50]).toBe(0)
    expect(summary.histogram[100]).toBe(0)
    expect(summary.p95Ms).toBe(13)
    // The 60 s pause must not produce a bogus low-FPS metrics sample
    expect(r.metrics).toHaveLength(0)
  })
})

describe('legacy recordings remain readable', () => {
  const legacyTrace = {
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

  it('loads and exports legacy single-flight records from IndexedDB key "last"', async () => {
    const store = memoryStore({ last: legacyTrace })
    const traces = await loadTraces(store)
    expect(traces).toHaveLength(1)
    expect(traces[0].mission).toBe('Freiflug')
    expect(traces[0].summary?.frames).toBe(142)
    expect(traces[0].summary?.inBudget).toBe(135)
    expect(traces[0].summary?.inBudgetRatio).toBeCloseTo(135 / 142, 10)
    expect(traces[0].summary?.p95Ms).toBeNull()
    expect(traces[0].summary?.histogram).toEqual([])

    const exported = await buildExport(store)
    expect(exported?.version).toBe(EXPORT_VERSION)
    expect(exported?.budgetMs).toBeCloseTo(FRAME_BUDGET_MS, 10)
    expect(exported?.flights).toHaveLength(1)
  })

  it('preserves a legacy recording when saving a new flight', async () => {
    const store = memoryStore({ last: legacyTrace })
    const r = new Recorder()
    r.record(frameAt(0))
    r.record(frameAt(0.1))
    r.sample(10, 0.012, 0.01, 20, 30000)
    r.sample(22, 0.012, 0.02, 20, 30000)
    await r.save('Tiefflug', 'JSBSim', 'Performance', true, 'logarithmic', store)

    const traces = await loadTraces(store)
    expect(traces).toHaveLength(2)
    expect(traces[0].mission).toBe('Freiflug')
    expect(traces[0].summary?.p95Ms).toBeNull()
    expect(traces[1].mission).toBe('Tiefflug')
    expect(traces[1].summary?.p95Ms).toBe(13)
    expect(traces[1].summary?.inBudgetRatio).toBe(1)
  })

  it('parses both legacy single-flight JSON and v2 multi-flight JSON exports', () => {
    const fromLegacy = parseExport(legacyTrace)
    expect(fromLegacy).toHaveLength(1)
    expect(fromLegacy[0].summary?.inBudget).toBe(135)
    expect(fromLegacy[0].summary?.p95Ms).toBeNull()

    const fromV2 = parseExport({
      version: EXPORT_VERSION,
      exportedAt: '2027-01-01T16:00:00.000Z',
      budgetMs: FRAME_BUDGET_MS,
      flights: [legacyTrace],
    })
    expect(fromV2).toHaveLength(1)
    expect(fromV2[0].mission).toBe('Freiflug')
  })
})

describe('multiple flights, restarts, and storage bounds', () => {
  it('stores multiple flights across restarts and exports them in one bundle without duplicates', async () => {
    const store = memoryStore()

    const first = new Recorder()
    first.record(frameAt(0))
    first.record(frameAt(0.1))
    for (let i = 0; i < 20; i++) first.sample(100 + i * 12, 0.012, i * 0.012, 28, 42000)
    await first.save('Freiflug', 'JSBSim', 'Performance', true, 'reversed', store)
    // Saving the same finished flight a second time (e.g. finish -> restart/exit) must not duplicate it
    await first.save('Freiflug', 'JSBSim', 'Performance', true, 'reversed', store)

    // Simulated restart: fresh Recorder instance
    const second = new Recorder()
    second.record(frameAt(0))
    second.record(frameAt(0.1))
    for (let i = 0; i < 18; i++) second.sample(100 + i * 13, 0.013, i * 0.013, 35, 60000)
    for (let i = 0; i < 2; i++) second.sample(400 + i * 20, 0.02, 0.3 + i * 0.02, 35, 60000)
    await second.save('Freiflug', 'JSBSim', 'Ultra', true, 'reversed', store)

    const bundle = await buildExport(store)
    expect(bundle).toBeDefined()
    expect(bundle!.version).toBe(EXPORT_VERSION)
    expect(bundle!.flights).toHaveLength(2)
    expect(bundle!.flights[0].quality).toBe('Performance')
    expect(bundle!.flights[0].summary?.p95Ms).toBe(13)
    expect(bundle!.flights[0].summary?.inBudgetRatio).toBe(1)
    expect(bundle!.flights[1].quality).toBe('Ultra')
    expect(bundle!.flights[1].summary?.p95Ms).toBe(21)
    expect(bundle!.flights[1].summary?.inBudgetRatio).toBeCloseTo(0.9, 10)
  })

  it('caps stored flight count and byte size and compacts persisted frames without altering replay frames', async () => {
    const r = new Recorder()
    for (let i = 0; i < 600; i++) r.record(frameAt(i * 0.1))
    r.sample(10, 0.011, 0.01, 20, 20000)
    const snap = r.snapshot('Freiflug', 'JSBSim', 'Balanced', false, 'reversed')
    // In-memory replay frames stay intact
    expect(r.frames).toHaveLength(600)
    // Persisted snapshot compacts frames while keeping start and end
    expect(snap.frames).toHaveLength(MAX_SAVED_FRAMES)
    expect(snap.frames[0].time).toBe(0)
    expect(snap.frames.at(-1)!.time).toBeCloseTo(59.9, 5)
    expect(compactFrames([frameAt(0), frameAt(1)], 10)).toHaveLength(2)

    // Flight count limit
    const many: Trace[] = Array.from({ length: 10 }, (_, i) => ({
      ...snap,
      mission: 'Flight ' + i,
      frames: [frameAt(0), frameAt(1)],
    }))
    const byCount = trimTraces(many, { maxFlights: 4, maxBytes: 10_000_000 })
    expect(byCount).toHaveLength(4)
    expect(byCount.map((t) => t.mission)).toEqual(['Flight 6', 'Flight 7', 'Flight 8', 'Flight 9'])

    // Storage byte limit evicts oldest flights to stay under budget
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
