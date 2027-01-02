import type { FlightState, Quality } from './contracts'
import type { DepthMode } from './render/depth'
import type { GroundVariant } from './world/groundShader'

export const EXPORT_VERSION = 3 as const
export const DEFAULT_TARGET_HZ = 72
export const LATE_FRAME_MULTIPLIER = 1.5
export const TARGET_ON_TIME_RATIO = 0.95
// 1 ms classes 0..99 ([i, i + 1) ms) plus index 100 as overflow (>= 100 ms).
export const HISTOGRAM_BUCKETS = 100
export const MAX_STORED_FLIGHTS = 20
export const MAX_STORED_BYTES = 4 * 1024 * 1024
export const MAX_SAVED_FRAMES = 180
const MAX_FRAME_RATE_HISTORY = 32

export interface Sample {
  time: number
  fps: number
  drawCalls: number
  triangles: number
  frames: number
  /** Late frames (> 1.5x target interval) within this 1 s window. */
  overBudget: number
  /** Reported XR session frameRate in Hz during this window, or null if absent. */
  frameRate?: number | null
}

export interface FrameSummary {
  /** Total non-paused frame intervals measured for this flight. */
  frames: number
  /** Exact count of late frames (interval > 1.5x target interval), or null for v1/v2 traces. */
  lateFrames: number | null
  /** Exact count of on-time frames (frames - lateFrames), or null for v1/v2 traces. */
  onTimeFrames: number | null
  /** Exact share of on-time frames in [0, 1], or null if unavailable or frames === 0. */
  onTimeRatio: number | null
  /** Multiplier applied to target interval (1.5). */
  lateMultiplier: number
  /** 95th percentile frame interval in ms (upper bound of 1 ms class, 100 = >= 100 ms), or null. */
  p95Ms: number | null
  /** Width of each histogram class in ms (1). */
  bucketMs: number
  /** Lower bound in ms of the final overflow class (100, i.e. >= 100 ms). */
  overflowMs: number
  /** Frame interval counts per 1 ms class [0..99] plus >= 100 ms at index 100, or null for v1 traces. */
  histogram: number[] | null
  /** 95th percentile CPU time of render() in ms (without GPU time), or null if unavailable. */
  cpuP95Ms: number | null
  /** CPU render() time counts per 1 ms class [0..99] plus >= 100 ms at index 100 (without GPU time), or null. */
  cpuHistogram: number[] | null
}

// Older recordings omit the switch and play without display smoke.
export type RecordedFrame = FlightState & { smoke?: boolean }

export interface Trace {
  mission: string
  model: string
  quality: Quality
  xr: boolean
  depth: DepthMode
  /** Germany terrain shader variant ('full' | 'lite'), or null if not applicable / legacy trace. */
  ground?: GroundVariant | null
  recordedAt?: string
  /** Reported XR session frameRate in Hz (last reported value), or null if unavailable. */
  frameRate?: number | null
  /** Chronological sequence of distinct reported XR frameRates seen during the flight. */
  frameRates?: number[]
  /** True if the reported XR frameRate changed during the flight. */
  frameRateChanged?: boolean
  frames: RecordedFrame[]
  metrics: Sample[]
  summary?: FrameSummary
}

export interface TraceExport {
  version: typeof EXPORT_VERSION
  exportedAt: string
  defaultTargetHz: number
  lateMultiplier: number
  flights: Trace[]
}

export interface StorageBackend {
  get(key: 'traces' | 'last'): Promise<unknown>
  put(key: 'traces' | 'last', value: unknown): Promise<void>
  delete(key: 'traces' | 'last'): Promise<void>
}

export interface StorageLimits {
  maxFlights?: number
  maxBytes?: number
  maxFrames?: number
}

const encoder = new TextEncoder()
const byteLength = (text: string) => encoder.encode(text).byteLength

export function bucketIndex(ms: number): number {
  if (ms <= 0) return 0
  if (ms >= HISTOGRAM_BUCKETS) return HISTOGRAM_BUCKETS
  return Math.min(HISTOGRAM_BUCKETS, Math.floor(ms + 1e-9))
}

export function percentile95(
  histogram: ArrayLike<number>,
  bucketMs = 1,
  overflowMs = HISTOGRAM_BUCKETS,
): number | null {
  let total = 0
  for (let i = 0; i < histogram.length; i++) {
    const count = histogram[i]
    if (Number.isFinite(count) && count > 0) total += count
  }
  if (total === 0) return null
  // Exact integer ceil(0.95 * total) without binary floating-point rounding drift.
  const target = Math.floor((total * 95 + 99) / 100)
  let seen = 0
  for (let i = 0; i < histogram.length; i++) {
    const count = histogram[i]
    if (Number.isFinite(count) && count > 0) seen += count
    if (seen >= target) {
      return i >= overflowMs ? overflowMs : (i + 1) * bucketMs
    }
  }
  return overflowMs
}

export function compactFrames(frames: FlightState[], limit = MAX_SAVED_FRAMES): FlightState[] {
  if (limit <= 0) return []
  if (frames.length <= limit) return frames.slice()
  if (limit === 1) return [frames[frames.length - 1]]
  const out: FlightState[] = []
  const last = frames.length - 1
  for (let i = 0; i < limit; i++) {
    out.push(frames[Math.round((i * last) / (limit - 1))])
  }
  return out
}

function validFrameRate(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function sanitizeHistogram(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  return raw.map((n) => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : 0))
}

function framesFromMetrics(metrics: Sample[]): number {
  let frames = 0
  for (const m of metrics) {
    if (m && Number.isSafeInteger(m.frames) && m.frames > 0) frames += m.frames
  }
  return frames
}

function normalizeSummary(raw: unknown, metrics: Sample[]): FrameSummary {
  if (!raw || typeof raw !== 'object') {
    // Legacy v1 recording: only total frame count from metrics is known; never estimate missing values.
    return {
      frames: framesFromMetrics(metrics),
      lateFrames: null,
      onTimeFrames: null,
      onTimeRatio: null,
      lateMultiplier: LATE_FRAME_MULTIPLIER,
      p95Ms: null,
      bucketMs: 1,
      overflowMs: HISTOGRAM_BUCKETS,
      histogram: null,
      cpuP95Ms: null,
      cpuHistogram: null,
    }
  }
  const obj = raw as Record<string, unknown>
  const bucketMs = typeof obj.bucketMs === 'number' && obj.bucketMs > 0 ? obj.bucketMs : 1
  const overflowMs =
    typeof obj.overflowMs === 'number' && obj.overflowMs > 0 ? obj.overflowMs : HISTOGRAM_BUCKETS
  const lateMultiplier =
    typeof obj.lateMultiplier === 'number' && obj.lateMultiplier > 0
      ? obj.lateMultiplier
      : LATE_FRAME_MULTIPLIER
  const histogram = sanitizeHistogram(obj.histogram)
  const cpuHistogram = sanitizeHistogram(obj.cpuHistogram)
  const frames =
    typeof obj.frames === 'number' && Number.isSafeInteger(obj.frames) && obj.frames >= 0
      ? obj.frames
      : framesFromMetrics(metrics)
  // v2 traces used the old <= 1000/72 ms budget and do not have lateFrames; keep null instead of estimating.
  const lateFrames =
    typeof obj.lateFrames === 'number' &&
    Number.isSafeInteger(obj.lateFrames) &&
    obj.lateFrames >= 0 &&
    obj.lateFrames <= frames
      ? obj.lateFrames
      : null
  const onTimeFrames = lateFrames !== null ? frames - lateFrames : null
  const onTimeRatio = onTimeFrames !== null && frames > 0 ? onTimeFrames / frames : null
  const p95Ms =
    histogram !== null
      ? percentile95(histogram, bucketMs, overflowMs)
      : typeof obj.p95Ms === 'number' && Number.isFinite(obj.p95Ms)
        ? obj.p95Ms
        : null
  const cpuP95Ms =
    cpuHistogram !== null
      ? percentile95(cpuHistogram, bucketMs, overflowMs)
      : typeof obj.cpuP95Ms === 'number' && Number.isFinite(obj.cpuP95Ms)
        ? obj.cpuP95Ms
        : null
  return {
    frames,
    lateFrames,
    onTimeFrames,
    onTimeRatio,
    lateMultiplier,
    p95Ms,
    bucketMs,
    overflowMs,
    histogram,
    cpuP95Ms,
    cpuHistogram,
  }
}

export function normalizeTrace(raw: unknown): Trace | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const obj = raw as Record<string, unknown>
  if (typeof obj.mission !== 'string' || !Array.isArray(obj.frames) || !Array.isArray(obj.metrics)) {
    return undefined
  }
  const metrics = obj.metrics as Sample[]
  const frames = obj.frames as FlightState[]
  const summary = normalizeSummary(obj.summary, metrics)
  if (frames.length === 0 && metrics.length === 0 && summary.frames === 0) return undefined
  const frameRate = validFrameRate(obj.frameRate)
  const frameRates = Array.isArray(obj.frameRates)
    ? obj.frameRates.map(validFrameRate).filter((n): n is number => n !== null)
    : frameRate !== null
      ? [frameRate]
      : []
  const frameRateChanged =
    typeof obj.frameRateChanged === 'boolean'
      ? obj.frameRateChanged || frameRates.length > 1
      : frameRates.length > 1
  const ground: GroundVariant | null = obj.ground === 'full' || obj.ground === 'lite' ? obj.ground : null
  return {
    mission: obj.mission,
    model: typeof obj.model === 'string' ? obj.model : '',
    quality: (obj.quality as Quality) ?? 'Balanced',
    xr: Boolean(obj.xr),
    depth: (obj.depth as DepthMode) ?? 'logarithmic',
    ground,
    ...(typeof obj.recordedAt === 'string' ? { recordedAt: obj.recordedAt } : {}),
    frameRate,
    frameRates,
    frameRateChanged,
    frames,
    metrics,
    summary,
  }
}

export function parseExport(raw: unknown): Trace[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.map(normalizeTrace).filter((t): t is Trace => t !== undefined)
  }
  if (typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).flights)) {
    return ((raw as Record<string, unknown>).flights as unknown[])
      .map(normalizeTrace)
      .filter((t): t is Trace => t !== undefined)
  }
  const single = normalizeTrace(raw)
  return single ? [single] : []
}

export function trimTraces(traces: Trace[], limits: StorageLimits = {}): Trace[] {
  const maxFlights = Math.max(1, limits.maxFlights ?? MAX_STORED_FLIGHTS)
  const maxBytes = Math.max(512, limits.maxBytes ?? MAX_STORED_BYTES)
  const maxFrames = limits.maxFrames ?? MAX_SAVED_FRAMES
  const kept = traces
    .slice(-maxFlights)
    .map((t) => (t.frames.length > maxFrames ? { ...t, frames: compactFrames(t.frames, maxFrames) } : t))
  const sizes = kept.map((t) => byteLength(JSON.stringify(t)))
  let total = sizes.reduce((sum, n) => sum + n, 0)
  while (kept.length > 1 && total > maxBytes) {
    kept.shift()
    total -= sizes.shift()!
  }
  if (kept.length === 1 && total > maxBytes) {
    let candidate = kept[0]
    if (candidate.frames.length > 2) {
      candidate = { ...candidate, frames: [candidate.frames[0], candidate.frames.at(-1)!] }
    }
    if (byteLength(JSON.stringify(candidate)) > maxBytes && candidate.frames.length > 0) {
      candidate = { ...candidate, frames: [] }
    }
    if (byteLength(JSON.stringify(candidate)) > maxBytes && candidate.metrics.length > 0) {
      const base = byteLength(JSON.stringify({ ...candidate, metrics: [] }))
      const avg = Math.max(1, (byteLength(JSON.stringify(candidate)) - base) / candidate.metrics.length)
      const allow = Math.max(0, Math.floor((maxBytes - base) / avg))
      candidate = { ...candidate, metrics: candidate.metrics.slice(-allow) }
      while (candidate.metrics.length > 0 && byteLength(JSON.stringify(candidate)) > maxBytes) {
        candidate = { ...candidate, metrics: candidate.metrics.slice(1) }
      }
    }
    kept[0] = candidate
  }
  return kept
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(Error('IndexedDB unavailable'))
      return
    }
    const db = indexedDB.open('viper', 1)
    db.onupgradeneeded = () => {
      if (!db.result.objectStoreNames.contains('replay')) db.result.createObjectStore('replay')
    }
    db.onerror = () => reject(db.error)
    db.onsuccess = () => resolve(db.result)
  })
}

const indexedDbStore: StorageBackend = {
  async get(key) {
    const db = await openDatabase()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('replay', 'readonly')
      const req = tx.objectStore('replay').get(key)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      tx.oncomplete = () => db.close()
      tx.onerror = () => db.close()
      tx.onabort = () => db.close()
    })
  },
  async put(key, value) {
    const db = await openDatabase()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('replay', 'readwrite')
      const req = tx.objectStore('replay').put(value, key)
      req.onerror = () => reject(req.error)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    })
  },
  async delete(key) {
    const db = await openDatabase()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('replay', 'readwrite')
      const req = tx.objectStore('replay').delete(key)
      req.onerror = () => reject(req.error)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    })
  },
}

let pending: Promise<unknown> = Promise.resolve()
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = pending.then(work, work)
  pending = next.catch(() => {})
  return next
}

async function readStoredTraces(
  store: StorageBackend,
): Promise<{ traces: Trace[]; hadLegacy: boolean }> {
  const rawList = await store.get('traces')
  const list = parseExport(rawList)
  if (list.length > 0) return { traces: list, hadLegacy: false }
  const legacy = normalizeTrace(await store.get('last'))
  if (legacy) return { traces: [legacy], hadLegacy: true }
  return { traces: [], hadLegacy: false }
}

export async function loadTraces(store?: StorageBackend): Promise<Trace[]> {
  if (store) return (await readStoredTraces(store)).traces
  await pending
  return (await readStoredTraces(indexedDbStore)).traces
}

export async function buildExport(store?: StorageBackend): Promise<TraceExport | undefined> {
  const flights = await loadTraces(store)
  if (!flights.length) return undefined
  return {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    defaultTargetHz: DEFAULT_TARGET_HZ,
    lateMultiplier: LATE_FRAME_MULTIPLIER,
    flights,
  }
}

export class Recorder {
  readonly metrics: Sample[] = []
  readonly frames: RecordedFrame[] = []
  // The 300 evicted samples cover at least 15 seconds at the 20 Hz limit.
  smokeLeadIn?: RecordedFrame[]
  private readonly histogram = new Uint32Array(HISTOGRAM_BUCKETS + 1)
  private readonly cpuHistogram = new Uint32Array(HISTOGRAM_BUCKETS + 1)
  private readonly rateHistory: number[] = []
  private since = -1
  private count = 0
  private slow = 0
  private totalFrames = 0
  private lateFrames = 0
  private cpuFrames = 0
  private lastFrameRate: number | null = null
  private rateChanged = false
  private paused = false
  private skipNext = false
  private savedFrames = -1
  private savedSamples = -1

  record(s: FlightState, smoke = false) {
    if (s.crashed || !this.frames.length || s.time - this.frames.at(-1)!.time >= 0.05) {
      this.frames.push(smoke ? { ...s, smoke: true } : s)
      if (this.frames.length > 3600) {
        const previous = this.frames.splice(0, 300)
        this.smokeLeadIn = previous.some((frame) => frame.smoke) ? previous : undefined
      }
    }
  }

  sample(
    now: number,
    dt: number,
    time: number,
    calls: number,
    triangles: number,
    cpuMs?: number,
    frameRate?: number | null,
  ) {
    if (this.paused) return
    if (this.skipNext) {
      this.skipNext = false
      return
    }
    if (!Number.isFinite(dt) || dt < 0) return
    const hz =
      typeof frameRate === 'number' && Number.isFinite(frameRate) && frameRate > 0 ? frameRate : null
    if (hz !== null && this.lastFrameRate !== hz) {
      if (this.lastFrameRate !== null) this.rateChanged = true
      this.lastFrameRate = hz
      if (this.rateHistory.length < MAX_FRAME_RATE_HISTORY) this.rateHistory.push(hz)
    }
    const targetHz = hz ?? DEFAULT_TARGET_HZ
    this.totalFrames++
    if (dt > LATE_FRAME_MULTIPLIER / targetHz) {
      this.slow++
      this.lateFrames++
    }
    this.histogram[bucketIndex(dt * 1000)]++
    if (typeof cpuMs === 'number' && Number.isFinite(cpuMs) && cpuMs >= 0) {
      this.cpuFrames++
      this.cpuHistogram[bucketIndex(cpuMs)]++
    }
    if (this.since < 0) this.since = now
    this.count++
    if (now - this.since < 1000) return
    const mark: Sample = {
      time,
      fps: Math.round((this.count * 1000) / (now - this.since)),
      drawCalls: calls,
      triangles,
      frames: this.count,
      overBudget: this.slow,
      frameRate: hz,
    }
    this.metrics.push(mark)
    if (this.metrics.length > 3600) this.metrics.shift()
    this.since = now
    this.slow = this.count = 0
    return mark
  }

  pause(value: boolean) {
    if (value) {
      this.paused = true
      this.skipNext = false
    } else {
      if (this.paused) this.skipNext = true
      this.paused = false
    }
    this.resetInterval()
  }

  resetInterval() {
    this.since = -1
    this.count = this.slow = 0
  }

  summary(): FrameSummary {
    const onTimeFrames = this.totalFrames - this.lateFrames
    return {
      frames: this.totalFrames,
      lateFrames: this.lateFrames,
      onTimeFrames,
      onTimeRatio: this.totalFrames > 0 ? onTimeFrames / this.totalFrames : null,
      lateMultiplier: LATE_FRAME_MULTIPLIER,
      p95Ms: percentile95(this.histogram, 1, HISTOGRAM_BUCKETS),
      bucketMs: 1,
      overflowMs: HISTOGRAM_BUCKETS,
      histogram: Array.from(this.histogram),
      cpuP95Ms: this.cpuFrames > 0 ? percentile95(this.cpuHistogram, 1, HISTOGRAM_BUCKETS) : null,
      cpuHistogram: this.cpuFrames > 0 ? Array.from(this.cpuHistogram) : null,
    }
  }

  snapshot(
    mission: string,
    model: string,
    quality: Quality,
    xr: boolean,
    depth: DepthMode,
    recordedAt = new Date().toISOString(),
    ground: GroundVariant | null = null,
  ): Trace {
    return {
      mission,
      model,
      quality,
      xr,
      depth,
      ground,
      recordedAt,
      frameRate: this.lastFrameRate,
      frameRates: this.rateHistory.slice(),
      frameRateChanged: this.rateChanged,
      frames: compactFrames(this.frames, MAX_SAVED_FRAMES),
      metrics: this.metrics.slice(),
      summary: this.summary(),
    }
  }

  save(
    mission: string,
    model: string,
    quality: Quality,
    xr: boolean,
    depth: DepthMode,
    store?: StorageBackend,
    limits?: StorageLimits,
    ground: GroundVariant | null = null,
  ): Promise<boolean> {
    if (this.frames.length < 2) return Promise.resolve(false)
    if (this.savedFrames === this.frames.length && this.savedSamples === this.totalFrames) {
      return Promise.resolve(false)
    }
    this.savedFrames = this.frames.length
    this.savedSamples = this.totalFrames
    const entry = this.snapshot(mission, model, quality, xr, depth, undefined, ground)
    const run = async () => {
      const target = store ?? indexedDbStore
      const { traces, hadLegacy } = await readStoredTraces(target)
      const next = trimTraces([...traces, entry], limits)
      await target.put('traces', next)
      if (hadLegacy) await target.delete('last')
      return true
    }
    return (store ? run() : serialize(run)).catch(() => false)
  }
}

export async function exportTrace(store?: StorageBackend): Promise<boolean> {
  const bundle = await buildExport(store)
  if (!bundle) return false
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle)], { type: 'application/json' }))
  a.download = 'viper-telemetrie.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return true
}
