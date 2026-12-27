import * as T from 'three'
import { bridge } from './bridgeLayout'
import { createWorld } from './index'
import { outdoorLighting } from './lighting'
import type { Day } from '../missions'

// Local origin at the parked jet's reference point, facing west. World metres.
const stand = new T.Vector3(191, 21.75, 765)
export const tourViews = ['apron', 'tower', 'runway', 'valley', 'bridge'] as const
export type TourView = (typeof tourViews)[number]
export function isTourView(id: string): id is TourView {
  return tourViews.some((v) => v === id)
}
const views: Record<TourView, { focus: number[]; eye: number[]; min: number; max: number }> = {
  apron: { focus: [189.3, 22.2, 765], eye: [175, 24.3, 781], min: 10, max: 95 },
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
  const target = new T.Vector3().fromArray(focus).sub(stand)
  const offset = new T.Vector3().fromArray(eye).sub(stand).sub(target)
  offset.multiplyScalar(T.MathUtils.clamp((view === 'apron' ? 1.54 : 1) / aspect, 1, 3.8))
  return { target, eye: target.clone().add(offset), min, max }
}
export function airportTour() {
  const scene = new T.Scene()
  const world = createWorld(scene)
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
    configure(mode: Day, view: TourView, cameraZ: number, time: number) {
      if (mode !== light) {
        world.setDay(mode)
        outdoorLighting(sun, ambient, mode)
        light = mode
      }
      sun.castShadow = contact.visible = view === 'apron' && mode !== 'night'
      world.update(stand.x, stand.y, stand.z, time, stand.z + cameraZ)
    },
  }
}
