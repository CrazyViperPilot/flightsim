import { expect, it } from 'vitest'
import { adaptiveResolution, scaleSteps } from '../src/render/resolution'

// A display at 60 Hz in front of a GPU whose frame time follows the pixels.
function run(
  control: ReturnType<typeof adaptiveResolution>,
  seconds: number,
  frame: (scale: number) => number,
) {
  let resizes = 0
  for (let t = 0; t < seconds;) {
    const interval = Math.max(1 / 60, frame(control.scale))
    if (control.sample(interval)) resizes++
    t += interval
  }
  return resizes
}

it('keeps full resolution while the frame rate is steady', () => {
  const control = adaptiveResolution()
  expect(run(control, 60, () => 0.009)).toBe(0)
  expect(control.scale).toBe(1)
})

it('reduces pixels under GPU load and returns when the load is gone', () => {
  const control = adaptiveResolution()
  run(control, 20, (s) => 0.03 * s * s)
  expect(control.scale).toBeLessThan(1)
  expect(0.03 * control.scale ** 2).toBeLessThan(1 / 50)
  run(control, 200, () => 0.006)
  expect(control.scale).toBe(1)
})

it('returns to the sharp picture when fewer pixels do not help', () => {
  const control = adaptiveResolution()
  expect(run(control, 60, () => 0.04)).toBe(2)
  expect(control.scale).toBe(1)
})

it('ignores pauses and never leaves the permitted range', () => {
  const control = adaptiveResolution()
  for (let i = 0; i < 200; i++) expect(control.sample(2)).toBe(false)
  run(control, 60, (s) => 0.2 * s * s)
  expect(control.scale).toBe(scaleSteps.at(-1))
  control.reset()
  expect(control.scale).toBe(1)
})
