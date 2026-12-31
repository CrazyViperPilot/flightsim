import type { FlightState, Quality } from './contracts'
import type { DepthMode } from './render/depth'

// Store one bounded trace locally. Browser storage may be disabled in private mode.
export interface Trace {
  mission: string
  model: string
  quality: Quality
  xr: boolean
  depth: DepthMode
  frames: FlightState[]
  metrics: Sample[]
}
interface Sample {
  time: number
  fps: number
  drawCalls: number
  triangles: number
  frames: number
  overBudget: number
}
function access(write?: Trace): Promise<Trace | undefined> {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open('viper', 1)
    db.onupgradeneeded = () => db.result.createObjectStore('replay')
    db.onerror = () => reject(db.error)
    db.onsuccess = () => {
      const store = db.result
        .transaction('replay', write ? 'readwrite' : 'readonly')
        .objectStore('replay')
      const request = write ? store.put(write, 'last') : store.get('last')
      request.onsuccess = () => resolve(write || request.result)
      request.onerror = () => reject(request.error)
      db.result.close()
    }
  })
}
export class Recorder {
  readonly metrics: Sample[] = []
  readonly frames: FlightState[] = []
  private since = 0
  private count = 0
  private slow = 0
  record(s: FlightState) {
    if (s.crashed || !this.frames.length || s.time - this.frames.at(-1)!.time >= 0.05) {
      this.frames.push(s)
      if (this.frames.length > 3600) this.frames.splice(0, 300)
    }
  }
  sample(now: number, dt: number, time: number, calls: number, triangles: number) {
    if (!this.since) this.since = now
    this.count++
    if (dt > 1 / 72) this.slow++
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
  resetInterval() {
    this.since = this.count = this.slow = 0
  }
  save(mission: string, model: string, quality: Quality, xr: boolean, depth: DepthMode) {
    if (this.frames.length < 2) return
    void access({
      frames: this.frames,
      metrics: this.metrics,
      mission,
      model,
      quality,
      xr,
      depth,
    }).catch(() => {})
  }
}
export async function exportTrace() {
  const trace = await access()
  if (!trace?.frames.length) return false
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(trace)], { type: 'application/json' }))
  a.download = 'viper-telemetrie.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return true
}
