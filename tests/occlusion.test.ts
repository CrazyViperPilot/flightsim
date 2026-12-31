import { expect, it } from 'vitest'
import * as T from 'three'
import { coveredRows } from '../src/cockpit/occlusion'

function covered(pitch: number, yaw = 0, attitude = new T.Euler()) {
  const cockpit = new T.Group(),
    camera = new T.PerspectiveCamera(64, 16 / 9, 0.05, 60000)
  cockpit.rotation.copy(attitude)
  cockpit.add(camera)
  camera.position.y = 0.056
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  cockpit.updateMatrixWorld(true)
  return coveredRows(camera, cockpit)
}

it('leaves out only rows that lie below the cockpit rim', () => {
  const ahead = covered(-0.16)
  expect(ahead).toBeGreaterThan(0.15)
  expect(ahead).toBeLessThan(0.25)
  expect(covered(-0.6)).toBeGreaterThan(ahead)
  expect(covered(-1.3)).toBe(1)
  expect(covered(0.6)).toBe(0)
  expect(covered(-0.16, Math.PI)).toBe(0)
})

it('depends on the head pose and not on the attitude of the aircraft', () => {
  const rolled = covered(-0.4, 0.3, new T.Euler(0.4, 2, -1.2, 'YXZ'))
  expect(rolled).toBeCloseTo(covered(-0.4, 0.3), 3)
})
