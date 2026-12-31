// Trades sharpness for a steady frame rate. Input is the interval between
// frames in seconds, output a factor for the pixel ratio of the profile.
export const scaleSteps = [1, 0.88, 0.76, 0.66]
const windowSize = 45

export function adaptiveResolution() {
  let step = 0,
    total = 0,
    count = 0,
    calm = 0,
    patience = 6,
    before = 0,
    settle = 0,
    locked = false
  function clear() {
    total = count = 0
  }
  return {
    get scale() {
      return scaleSteps[step]
    },
    reset() {
      step = calm = before = settle = 0
      patience = 6
      locked = false
      clear()
    },
    /** Returns true when the drawing buffer has to be resized. */
    sample(interval: number) {
      // Tab switches, loading and shader compilation say nothing about load.
      if (interval <= 0 || interval > 0.25) return false
      if (settle > 0) {
        settle--
        return false
      }
      total += interval
      if (++count < windowSize) return false
      const mean = total / count
      clear()
      if (before) {
        // The last step down must pay off. If not, the processor is the limit
        // and a blurred picture would be the only result.
        const gain = before / mean
        before = 0
        if (gain < 1.06) {
          step--
          locked = true
          settle = 10
          return true
        }
      }
      if (mean > 1 / 50) {
        calm = 0
        if (locked || step === scaleSteps.length - 1) return false
        // A recent step up was too optimistic. Wait longer before the next.
        patience = Math.min(48, patience * 2)
        before = mean
        step++
        settle = 10
        return true
      }
      if (mean > 1 / 57 || step === 0) return false
      if (++calm < patience) return false
      calm = 0
      step--
      settle = 10
      return true
    },
  }
}
