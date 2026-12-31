import * as T from 'three'

// The logarithmic depth buffer (see render/depth.ts) writes depth in the
// fragment shader, which switches off early depth rejection on the GPU.
// Without help, the expensive ground, city and cloud shaders also run for
// every pixel behind the panel. The reversed buffer still saves the vertices.
// The upper rim of the cockpit tub, in metres relative to the pilot eye, tells
// which rows of the picture show nothing but the cockpit.
const rim: T.Vector3[] = []
function edge(from: [number, number, number], to: [number, number, number]) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to)
  const steps = Math.ceil(a.distanceTo(b) / 0.02)
  for (let i = 0; i <= steps; i++) rim.push(a.clone().lerp(b, i / steps))
}
// Slightly below the glare shield and the canopy sills in cockpit/index.ts.
edge([-0.54, -0.215, -0.98], [0.54, -0.215, -0.98])
for (const side of [-0.56, 0.56]) edge([side, -0.215, -0.98], [side, -0.215, 0.6])

const columns = 32
const highest = new Float32Array(columns)
const view = new T.Matrix4(),
  point = new T.Vector4()

/**
 * Share of the picture height, from the bottom, that is entirely covered by the
 * cockpit. `camera` and `cockpit` need current world matrices. Returns 0 unless
 * the rim spans the full width, for example when looking up or back.
 */
export function coveredRows(camera: T.PerspectiveCamera, cockpit: T.Object3D) {
  highest.fill(Infinity)
  view
    .copy(camera.matrixWorld)
    .invert()
    .premultiply(camera.projectionMatrix)
    .multiply(cockpit.matrixWorld)
  for (const p of rim) {
    point.set(p.x, p.y, p.z, 1).applyMatrix4(view)
    if (point.w < 0.05) continue
    const column = Math.floor((point.x / point.w + 1) * 0.5 * columns)
    if (column < 0 || column >= columns) continue
    highest[column] = Math.min(highest[column], point.y / point.w)
  }
  let row = Infinity
  for (const y of highest) row = Math.min(row, y)
  // An empty column stays at Infinity. Require all of them.
  for (const y of highest) if (y === Infinity) return 0
  return T.MathUtils.clamp((row + 1) / 2 - 0.004, 0, 1)
}
