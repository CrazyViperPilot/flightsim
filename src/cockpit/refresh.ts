import type { FlightState, ControlInput } from '../contracts'
import type { Point } from '../missions/valley'
import type { WeaponHudState } from '../weapons/types'
import type { Craft } from './radar'
import type { Navigation } from './ufc'

/** What the pilot sees on the displays at one moment. */
export interface Scene {
  s: FlightState
  c: ControlInput
  gate?: Point
  germany?: HTMLImageElement
  /** Entries of the up-front controls. */
  nav?: Navigation
  weaponHud?: WeaponHudState
  /** All other aircraft in the air, asked for only when the radar looks. */
  traffic?: () => readonly Craft[]
  /** Height of the ground in metres. */
  ground?: (x: number, z: number) => number
}
export interface Display<View> {
  /** Shortest time between two scheduled pictures in seconds. */
  interval: number
  /**
   * Switches, dials and night lighting. A change shows in the same frame. If it
   * concerns several displays, they follow one per frame.
   */
  settings(view: View): string
  /** Everything else on the display, rounded to what the eye can see. */
  content(view: View): string
  paint(view: View): void
}
export interface Turn {
  /** Bring every display up to date, for example after a restart. */
  force?: boolean
  /** Another texture of the cockpit has already been redrawn in this frame. */
  taken?: boolean
  /** The HUD has been redrawn. Wait for a quieter frame where there is one. */
  busy?: boolean
}

/**
 * Painting a canvas, copying it to the graphics card and building its mipmaps
 * all fall into one frame. Hand out one turn per frame, to the display that has
 * waited longest in relation to its interval, and only if its picture changes.
 * `time` is the time of the simulation in seconds.
 */
export function refreshQueue<View = undefined>(displays: Display<View>[]) {
  const shown = displays.map((display) => ({ display, settings: '', content: '', time: 0 }))
  let last: number | undefined
  let wasBusy = false
  /** Returns whether a display has been painted. */
  return (time: number, turn: Turn = {}, view = undefined as View) => {
    // The first picture, a seek in the recording, the way back from outside.
    const all = turn.force || last === undefined || Math.abs(time - last) > 0.5
    const first = last === undefined
    last = time
    // Below about 30 Hz every frame carries the HUD and waiting is pointless.
    const wait = turn.busy && !wasBusy ? 2 : 1
    wasBusy = !!turn.busy
    let painted = false
    for (const item of shown) {
      if (painted && !all) break
      const settings = item.display.settings(view)
      if (!all && settings === item.settings) continue
      const content = item.display.content(view)
      item.time = time
      if (!first && settings === item.settings && content === item.content) continue
      item.settings = settings
      item.content = content
      item.display.paint(view)
      painted = true
    }
    if (all || painted || turn.taken) return painted
    const age = (item: (typeof shown)[number]) => Math.abs(time - item.time) / item.display.interval
    const due = shown.filter((item) => age(item) >= wait).sort((a, b) => age(b) - age(a))
    for (const item of due) {
      item.time = time
      const content = item.display.content(view)
      if (content === item.content) continue
      item.content = content
      item.display.paint(view)
      return true
    }
    return false
  }
}

/** Rounds a length, an angle or the like to multiples of `step` for a content key. */
export const steps = (value: number, step: number) => Math.round(value / step)
