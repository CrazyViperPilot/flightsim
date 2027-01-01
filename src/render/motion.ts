// Turns unevenly arriving simulation states into an even picture. The worker
// posts one or two 120 Hz steps per timer tick, so arrival times say little
// about the time a state belongs to. The display runs on its own clock, slightly
// behind the simulation, and follows the average arrival instead of each one.
// Frame and arrival times in milliseconds, state times in seconds.
const delay = 20
const settle = 400
const kept = 24

export function displayClock<S extends { time: number }>(blend: (a: S, b: S, f: number) => S) {
  const states: S[] = []
  let offset: number | undefined,
    shown: number | undefined,
    lastFrame = 0
  function reset() {
    states.length = 0
    offset = shown = undefined
  }
  function current() {
    const newest = states[states.length - 1]
    if (!newest || shown === undefined || shown >= newest.time * 1000) return newest
    let i = states.length - 1
    while (i > 0 && states[i - 1].time * 1000 > shown) i--
    if (!i) return states[0]
    const a = states[i - 1],
      b = states[i]
    return blend(a, b, (shown / 1000 - a.time) / (b.time - a.time))
  }
  return {
    reset,
    /** Keeps the picture until the simulation continues after a pause. */
    hold() {
      offset = undefined
    },
    push(state: S, at: number) {
      const last = states[states.length - 1]
      if (last && state.time < last.time) reset()
      else if (last && state.time === last.time) states.pop()
      states.push(state)
      if (states.length > kept) states.shift()
      const measured = state.time * 1000 - at
      if (offset === undefined || Math.abs(measured - offset) > 100) offset = measured
      else offset += (measured - offset) * 0.01
    },
    /** State for a frame, or undefined before the first one has arrived. */
    sample(frame: number) {
      const newest = states[states.length - 1]
      if (!newest) return undefined
      if (offset !== undefined) {
        const target = frame + offset - delay
        if (shown === undefined) shown = target
        else {
          const dt = Math.max(0, frame - lastFrame),
            error = target - shown - dt
          // A long gap is a hitch or a pause. Catch up at once, never backwards.
          shown =
            Math.abs(error) > 100
              ? Math.max(shown, target)
              : Math.max(shown, shown + dt + error * (1 - Math.exp(-dt / settle)))
        }
        shown = Math.min(shown, newest.time * 1000)
      }
      lastFrame = frame
      return current()
    },
  }
}
