import type { GermanyFlight } from '../world/germany'
import type { ControlInput, FlightState, Spawn } from '../contracts'
import type { Simulation } from './types'

export function createSimulation(
  onState: (s: FlightState) => void,
  onStatus: (message: string) => void,
): Simulation {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  let disposed = false
  worker.onerror = (e) => onStatus('Fehler: ' + e.message)
  worker.onmessage = (event: MessageEvent) => {
    if (disposed) return
    const m = event.data
    if (m.type === 'state') onState(m.state as FlightState)
    else if (m.type === 'status') onStatus(String(m.message))
  }
  return {
    reset(spawn: Spawn, demo?: boolean, germany?: GermanyFlight) {
      worker.postMessage({ type: 'reset', spawn, demo, germany })
    },
    input(c: ControlInput) {
      worker.postMessage({ type: 'input', value: c })
    },
    pause(paused: boolean) {
      worker.postMessage({ type: 'pause', value: paused })
    },
    dispose() {
      disposed = true
      worker.postMessage({ type: 'dispose' })
      worker.terminate()
    },
  }
}
