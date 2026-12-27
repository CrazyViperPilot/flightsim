import * as T from 'three'
import { surface } from '../cockpit/displays'
import { bridge } from './bridgeLayout'
import { createBridge } from './bridge'
import { bridgeTraffic } from './traffic'
import type { Day } from '../missions'

// A static light mask keeps the river surface and the approach roads readable
// without per-frame shadow maps. The 20 m valley floor is flat at the crossing.
export function crossing(root: T.Group) {
  const structure = createBridge()
  const traffic = bridgeTraffic()
  const { g, tex } = surface(1024, 256)
  g.setTransform(1024 / 380, 0, 0, 256 / 95, 512, 128)
  g.filter = 'blur(3px)'
  g.fillStyle = '#061521a0'
  g.fillRect(-144, -8, 288, 16)
  g.fillStyle = '#09141e90'
  g.fillRect(-74, -9, 148, 18)
  const shade = new T.Mesh(
    new T.PlaneGeometry(380, 95).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  )
  const lamps: number[] = []
  for (const side of [-1, 1]) {
    for (let i = -6; i <= 6; i += 2)
      lamps.push(bridge.x + (bridge.trussHalf * i) / 6, bridge.top + 0.78, bridge.z + side * 7.25)
    for (let i = -7; i <= 7; i++)
      lamps.push(bridge.x + 20 * i, bridge.deckY + 1.3, bridge.z + side * 6.92)
  }
  const points = new T.BufferGeometry()
  points.setAttribute('position', new T.Float32BufferAttribute(lamps, 3))
  const lights = new T.Points(
    points,
    new T.PointsMaterial({ color: 0xffcb82, size: 3.1, sizeAttenuation: false }),
  )
  root.add(structure, shade, lights, traffic.cars)
  let night = false
  return {
    setDay(mode: Day) {
      night = mode === 'night'
      lights.visible = night || mode === 'sunset'
      shade.visible = !night
      const d = mode === 'sunset' ? 25 : 7
      shade.position.set(bridge.x + d, 20.06, bridge.z + d * 0.83)
      shade.material.opacity = mode === 'overcast' ? 0.25 : mode === 'sunset' ? 0.52 : 0.7
    },
    update(time: number, viewerZ: number) {
      traffic.update(time, viewerZ, night)
    },
  }
}
