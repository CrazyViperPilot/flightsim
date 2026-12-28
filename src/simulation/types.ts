import type { GermanyFlight } from '../world/germany'
import type { ControlInput, Spawn } from '../contracts'
export type Simulation = {
  reset(spawn: Spawn, demo?: boolean, germany?: GermanyFlight): void
  input(c: ControlInput): void
  pause(paused: boolean): void
  dispose(): void
}
