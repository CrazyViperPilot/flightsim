import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Bake indexed rigid parts with vertex colours. Model axes and units are defined by the caller.
export function model() {
  const parts: T.BufferGeometry[] = []
  function part(geo: T.BufferGeometry, color: number) {
    const c = new T.Color(color)
    const rgb = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(geo)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    yaw = 0,
    tilt = 0,
  ) {
    part(new T.BoxGeometry(w, h, d).rotateY(yaw).rotateZ(tilt).translate(x, y, z), color)
  }
  function wheel(x: number, y: number, z: number, r: number) {
    part(new T.CylinderGeometry(r, r, 0.35, 10).rotateX(Math.PI / 2).translate(x, y, z), 0x152637)
  }
  function finish() {
    const geo = mergeGeometries(parts, false)!
    parts.forEach((p) => p.dispose())
    return geo
  }
  return { part, box, wheel, finish }
}
