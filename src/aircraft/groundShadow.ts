import * as T from 'three'
import { surface } from '../cockpit/displays'
import type { FlightState } from '../contracts'
import type { Day } from '../missions'
import { lightDirection } from '../world/lighting'

// Planform stations from tools/aircraft.py, metres in body X/Z about the JSBSim datum.
// Project a single textured quad onto the flat airfield, avoiding another scene pass in XR.
export function groundShadow(scene: T.Scene) {
  const { g, tex } = surface(256, 256)
  g.translate(128, 128)
  g.scale(12.8, 12.8)
  const outline = [
    [0, -8.6],
    [0.35, -7.3],
    [0.64, -4.65],
    [1, -2.45],
    [1.33, -1.51],
    [4.94, 1.52],
    [5, 2.81],
    [1.26, 3.3],
    [2.91, 4.6],
    [2.78, 6],
    [1.12, 5.45],
    [0.64, 4.92],
    [0.54, 5.84],
    [0, 5.84],
  ]
  g.beginPath()
  for (const [x, z] of outline) g.lineTo(x, z)
  for (const [x, z] of outline.reverse()) g.lineTo(-x, z)
  g.closePath()
  g.fillStyle = '#09111b'
  g.filter = 'blur(1.6px)'
  g.fill()
  const mat = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  mat.forceSinglePass = true
  const mesh = new T.Mesh(new T.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), mat)
  mesh.matrixAutoUpdate = false
  scene.add(mesh)
  const projection = new T.Matrix4()
  const rotation = new T.Euler()
  let opacity = 0
  return {
    configure(mode: Day) {
      const sun = lightDirection(mode)
      opacity = mode === 'night' ? 0 : mode === 'overcast' ? 0.19 : mode === 'sunset' ? 0.36 : 0.52
      projection.makeShear(0, 0, -sun.x / sun.y, -sun.z / sun.y, 0, 0)
      projection.elements[5] = 0
    },
    update(s: FlightState, ground: number | undefined) {
      const h = ground === undefined ? Infinity : s.y - ground - 0.11
      mesh.visible = opacity > 0 && h > 0 && h < 42
      if (!mesh.visible) return
      mat.opacity = opacity * (1 - T.MathUtils.smoothstep(h, 3, 42))
      mesh.matrix
        .makeRotationFromEuler(rotation.set(s.pitch, -s.heading, -s.roll, 'YXZ'))
        .premultiply(projection)
      mesh.matrix.setPosition(h * projection.elements[4], -h, h * projection.elements[6])
      mesh.matrixWorldNeedsUpdate = true
    },
  }
}
