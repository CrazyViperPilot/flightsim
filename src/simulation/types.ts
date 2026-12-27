import type { ControlInput, Spawn } from '../contracts'
export type Simulation = {
  reset(spawn: Spawn): void
  input(c: ControlInput): void
  pause(paused: boolean): void
  dispose(): void
}
