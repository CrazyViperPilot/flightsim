import * as T from 'three'
import { bridge } from './bridgeLayout'
import { createWorld } from './index'
import { outdoorLighting } from './lighting'
import type { Day } from '../missions'

// Local origin at the parked jet's reference point, facing west. World metres.
const stand = new T.Vector3(191, 21.75, 765)
// The airborne inspection uses its own floating origin to retain sub-metre precision.
const alpine = new T.Vector3(-450, 3690, 6250)
// Model viewer only. A coordinated level turn with a fixed horizon. The
// aircraft stays near the camera origin, the terrain moves beneath the model.
export const lapDuration = 132
export function alpinePose(seconds: number) {
  const rate = (2 * Math.PI) / lapDuration
  const speed = 158
  const radius = speed / rate
  const yaw = 3 + rate * seconds
  return {
    x: alpine.x + radius * (Math.cos(yaw) - Math.cos(3)),
    y: alpine.y,
    z: alpine.z - radius * (Math.sin(yaw) - Math.sin(3)),
    bank: Math.atan((speed * rate) / 9.81),
    yaw,
  }
}
export const tourViews = ['apron', 'tower', 'runway', 'village', 'valley', 'bridge', 'alpine'] as const
export type TourView = (typeof tourViews)[number]
export function isTourView(id: string): id is TourView {
  return tourViews.some((v) => v === id)
}
const views: Record<TourView, { focus: number[]; eye: number[]; min: number; max: number }> = {
  apron: { focus: [189.3, 22.2, 765], eye: [175, 24.3, 781], min: 10, max: 95 },
  alpine: {
    focus: [alpine.x, alpine.y, alpine.z],
    eye: [alpine.x + 19.8, alpine.y + 3.7, alpine.z + 14.5],
    min: 10,
    max: 98,
  },
  village: { focus: [-477, 27, 42], eye: [-516, 59, 107], min: 29, max: 740 },
  tower: { focus: [-114, 43, 690], eye: [-195, 71, 774], min: 42, max: 310 },
  runway: { focus: [30, 20, 925], eye: [-194, 211, 1940], min: 440, max: 4800 },
  bridge: {
    focus: [bridge.x, 32, bridge.z],
    eye: [bridge.x + 119, 87, bridge.z + 149],
    min: 32,
    max: 960,
  },
  valley: { focus: [-302, 156, -5550], eye: [-23, 488, -4500], min: 480, max: 3400 },
}
export function tourPose(view: TourView, aspect: number) {
  const { focus, eye, min, max } = views[view]
  const origin = view === 'alpine' ? alpine : stand
  const target = new T.Vector3().fromArray(focus).sub(origin)
  const offset = new T.Vector3().fromArray(eye).sub(origin).sub(target)
  offset.multiplyScalar(
    T.MathUtils.clamp((view === 'apron' || view === 'alpine' ? 1.54 : 1) / aspect, 1, 3.8),
  )
  return { target, eye: target.clone().add(offset), min, max }
}
export function airportTour(invalidate?: () => void) {
  const scene = new T.Scene()
  const world = createWorld(scene, invalidate)
  world.quality('Balanced')
  const sun = new T.DirectionalLight()
  const ambient = new T.HemisphereLight()
  scene.add(sun, ambient)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, bottom: -11, top: 11, near: 0.2, far: 66 })
  sun.shadow.normalBias = 0.016
  sun.shadow.bias = -0.00015
  const contact = new T.Mesh(
    new T.PlaneGeometry(53, 53),
    new T.ShadowMaterial({ opacity: 0.55, depthWrite: false }),
  )
  contact.rotateX(-Math.PI / 2)
  contact.position.set(14, 20.097 - stand.y, 11)
  contact.receiveShadow = true
  scene.add(contact)
  let light: Day | undefined
  return {
    scene,
    configure(mode: Day, view: TourView, camera: T.Vector3, time: number) {
      if (mode !== light) {
        world.setDay(mode)
        outdoorLighting(sun, ambient, mode)
        light = mode
      }
      contact.visible = view === 'apron' && mode !== 'night'
      sun.castShadow = contact.visible || (view === 'alpine' && mode !== 'night')
      const origin = view === 'alpine' ? alpinePose(time) : stand
      world.update(origin.x, origin.y, origin.z, time, camera)
      return origin
    },
  }
}
