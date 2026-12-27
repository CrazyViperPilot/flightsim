import * as T from 'three'
import { surface } from '../cockpit/displays'
import type { FlightState } from '../contracts'

/** Inexpensive approximation on the flat 20 m airfield. The terrain is shifted
 * relative to the jet. Fade the footprint before the valley or a steep bank. */
export function landingLight(scene: T.Scene) {
  const { g, tex } = surface(128, 256)
  g.scale(1, 2)
  const spot = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  spot.addColorStop(0, '#fff6dcdd')
  spot.addColorStop(0.34, '#fff6dc83')
  spot.addColorStop(1, '#fff6dc00')
  g.fillStyle = spot
  g.fillRect(0, 0, 128, 128)
  const mat = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const pool = new T.Mesh(new T.PlaneGeometry(24, 78), mat)
  pool.geometry.rotateX(-Math.PI / 2)
  scene.add(pool)
  return (s: FlightState, on: boolean, night: boolean) => {
    const height = s.y - 20
    pool.visible =
      on &&
      s.gearPosition >= 0.95 &&
      height < 65 &&
      height > 0 &&
      Math.abs(s.x) < 300 &&
      s.z > -1800 &&
      s.z < 7200 &&
      Math.abs(s.roll) < 0.52 &&
      Math.abs(s.pitch) < 0.35
    if (!pool.visible) return
    mat.opacity =
      (night ? 0.63 : 0.085) *
      (1 - T.MathUtils.smoothstep(height, 5, 65)) *
      (1 - T.MathUtils.smoothstep(Math.abs(s.roll), 0.16, 0.52))
    const offset = 45 + height * 1.1
    pool.rotation.y = -s.heading
    pool.position.set(Math.sin(s.heading) * offset, 0.102 - height, -Math.cos(s.heading) * offset)
  }
}
