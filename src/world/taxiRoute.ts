import * as T from 'three'
import { taxi } from '../missions/taxi'

// One draw call on the 20 m airfield. Chevrons follow tangent quarter circles.
export function taxiRoute() {
  const { stand, start, lane, turn, stop, radius } = taxi
  const vertices: number[] = []
  const colors: number[] = []
  const cyan = new T.Color(0x36faff),
    gold = new T.Color(0xffb52a)
  function quad(x: number, z: number, a: number, points: number[][], color: T.Color) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [u, v] = points[i]
      vertices.push(x + u * Math.cos(a) - v * Math.sin(a), 20.118, z + u * Math.sin(a) + v * Math.cos(a))
      colors.push(color.r, color.g, color.b)
    }
  }
  function arrow(x: number, z: number, a: number) {
    for (const side of [-1, 1])
      quad(
        x,
        z,
        a,
        [
          [1.5, 0],
          [0.25, 0],
          [-1.6, side * 1.95],
          [-0.35, side * 1.95],
        ],
        cyan,
      )
  }
  for (let x = stand - 9; x > lane + radius; x -= 7) arrow(x, start, Math.PI)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 6
    arrow(lane + radius - radius * Math.sin(a), start + radius - radius * Math.cos(a), Math.PI - a)
    arrow(lane - radius + radius * Math.cos(a), turn - radius + radius * Math.sin(a), Math.PI / 2 + a)
  }
  for (let z = start + radius + 7; z < turn - radius - 4; z += 7) arrow(lane, z, Math.PI / 2)
  arrow(lane - radius - 6, turn, Math.PI)
  for (let i = 0; i < 4; i++)
    quad(
      stop,
      turn,
      (i * Math.PI) / 2,
      [
        [-6, -6],
        [6, -6],
        [6, -5.45],
        [-6, -5.45],
      ],
      gold,
    )
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
}
