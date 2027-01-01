import type { FlightState, Quality } from './contracts'
import type { DepthMode } from './render/depth'

export const EXPORT_VERSION = 2 as const
export const FRAME_BUDGET_SECONDS = 1 / 72
export const FRAME_BUDGET_MS = 1000 / 72
// 1 ms classes 0..99 ([i, i + 1) ms) plus index 100 as overflow (>= 100 ms).
export const HISTOGRAM_BUCKETS = 100
export const MAX_STORED_FLIGHTS = 20
export const MAX_STORED_BYTES = 4 * 1024 * 1024
export const MAX_SAVED_FRAMES = 180

export interface Sample {
  time: number
  fps: number
  drawCalls: number
  triangles: number
  frames: number
  overBudget: number
}

export interface FrameSummary {
  frames: number
  inBudget: number
  inBudgetRatio: number | null
  p95Ms: number | null
  bucketMs: number
  overflowMs: number
  histogram: number[]
}

// Store bounded traces locally. Browser storage may be disabled in private mode.
export interface Trace {
  mission: string
  model: string
  quality: Quality
  xr: boolean
  depth: DepthMode
  recordedAt?: string
  frames: FlightState[]
  metrics: Sample[]
  summary?: FrameSummary
}

export interface TraceExport {
  version: typeof EXPORT_VERSION
  exportedAt: string
  budgetMs: number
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

function summaryFromMetrics(metrics: Sample[]): FrameSummary {
  let frames = 0
  let over = 0
  for (const m of metrics) {
    if (
      m &&
      Number.isSafeInteger(m.frames) &&
      m.frames > 0 &&
      Number.isSafeInteger(m.overBudget) &&
      m.overBudget >= 0 &&
      m.overBudget <= m.frames
    ) {
      frames += m.frames
      over += m.overBudget
    }
  }
  const inBudget = frames - over
  return {
    frames,
    inBudget,
    inBudgetRatio: frames > 0 ? inBudget / frames : null,
    p95Ms: null,
    bucketMs: 1,
    overflowMs: HISTOGRAM_BUCKETS,
    histogram: [],
  }
}

function normalizeSummary(raw: unknown, metrics: Sample[]): FrameSummary {
  if (!raw || typeof raw !== 'object') return summaryFromMetrics(metrics)
  const obj = raw as Record<string, unknown>
  const bucketMs = typeof obj.bucketMs === 'number' && obj.bucketMs > 0 ? obj.bucketMs : 1
  const overflowMs =
    typeof obj.overflowMs === 'number' && obj.overflowMs > 0 ? obj.overflowMs : HISTOGRAM_BUCKETS
  const histogram = Array.isArray(obj.histogram)
    ? obj.histogram.map((n) => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : 0))
    : []
  const frames =
    typeof obj.frames === 'number' && Number.isSafeInteger(obj.frames) && obj.frames >= 0
      ? obj.frames
      : summaryFromMetrics(metrics).frames
  const inBudget =
    typeof obj.inBudget === 'number' &&
    Number.isSafeInteger(obj.inBudget) &&
    obj.inBudget >= 0 &&
    obj.inBudget <= frames
      ? obj.inBudget
      : Math.min(frames, summaryFromMetrics(metrics).inBudget)
  const inBudgetRatio = frames > 0 ? inBudget / frames : null
  const p95Ms =
    histogram.length > 0
      ? percentile95(histogram, bucketMs, overflowMs)
      : typeof obj.p95Ms === 'number' && Number.isFinite(obj.p95Ms)
        ? obj.p95Ms
        : null
  return { frames, inBudget, inBudgetRatio, p95Ms, bucketMs, overflowMs, histogram }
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
  return {
    mission: obj.mission,
    model: typeof obj.model === 'string' ? obj.model : '',
    quality: (obj.quality as Quality) ?? 'Balanced',
    xr: Boolean(obj.xr),
    depth: (obj.depth as DepthMode) ?? 'logarithmic',
    ...(typeof obj.recordedAt === 'string' ? { recordedAt: obj.recordedAt } : {}),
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
    budgetMs: FRAME_BUDGET_MS,
    flights,
  }
}

export class Recorder {
  readonly metrics: Sample[] = []
  readonly frames: FlightState[] = []
  private readonly histogram = new Uint32Array(HISTOGRAM_BUCKETS + 1)
  private since = -1
  private count = 0
  private slow = 0
  private totalFrames = 0
  private inBudgetFrames = 0
  private paused = false
  private skipNext = false
  private savedFrames = -1
  private savedSamples = -1

  record(s: FlightState) {
    if (s.crashed || !this.frames.length || s.time - this.frames.at(-1)!.time >= 0.05) {
      this.frames.push(s)
      if (this.frames.length > 3600) this.frames.splice(0, 300)
    }
  }

  sample(now: number, dt: number, time: number, calls: number, triangles: number) {
    if (this.paused) return
    if (this.skipNext) {
      this.skipNext = false
      return
    }
    if (!Number.isFinite(dt) || dt < 0) return
    this.totalFrames++
    if (dt > FRAME_BUDGET_SECONDS) this.slow++
    else this.inBudgetFrames++
    this.histogram[bucketIndex(dt * 1000)]++
    if (this.since < 0) this.since = now
    this.count++
    if (now - this.since < 1000) return
    const mark = {
      time,
      fps: Math.round((this.count * 1000) / (now - this.since)),
      drawCalls: calls,
      triangles,
      frames: this.count,
      overBudget: this.slow,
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
    return {
      frames: this.totalFrames,
      inBudget: this.inBudgetFrames,
      inBudgetRatio: this.totalFrames > 0 ? this.inBudgetFrames / this.totalFrames : null,
      p95Ms: percentile95(this.histogram, 1, HISTOGRAM_BUCKETS),
      bucketMs: 1,
      overflowMs: HISTOGRAM_BUCKETS,
      histogram: Array.from(this.histogram),
    }
  }

  snapshot(
    mission: string,
    model: string,
    quality: Quality,
    xr: boolean,
    depth: DepthMode,
    recordedAt = new Date().toISOString(),
  ): Trace {
    return {
      mission,
      model,
      quality,
      xr,
      depth,
      recordedAt,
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
  ): Promise<boolean> {
    if (this.frames.length < 2) return Promise.resolve(false)
    if (this.savedFrames === this.frames.length && this.savedSamples === this.totalFrames) {
      return Promise.resolve(false)
    }
    this.savedFrames = this.frames.length
    this.savedSamples = this.totalFrames
    const entry = this.snapshot(mission, model, quality, xr, depth)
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
