import * as T from 'three'

/** One translucent surface that lies on whatever the pilot points at. */
export function highlight(root: T.Object3D) {
  const glow = new T.Mesh<T.BufferGeometry, T.Material>(
    new T.PlaneGeometry(0.047, 0.041),
    new T.MeshBasicMaterial({
      color: 0xa9f5cb,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  )
  glow.name = 'Key highlight'
  glow.visible = false
  // On the panel, never in front of the eye.
  glow.position.set(0, -0.415, -0.65)
  root.add(glow)
  const shapes = new Map<T.Object3D, { shape: T.BufferGeometry; at: T.Vector3 }>()
  return {
    /** What to light up for a touch field: a surface and its centre. */
    add(pad: T.Object3D, shape: T.BufferGeometry, at = pad.position) {
      shapes.set(pad, { shape, at })
    },
    /** Highlights the key behind a touch field, or none. `shift` moves the light in metres. */
    show(pad?: T.Object3D, shift?: readonly [x: number, y: number]) {
      const entry = pad && shapes.get(pad)
      glow.visible = !!entry
      if (!entry) return
      glow.geometry = entry.shape
      glow.position.copy(entry.at)
      if (shift) {
        glow.position.x += shift[0]
        glow.position.y += shift[1]
      }
    },
  }
}
export type Highlight = ReturnType<typeof highlight>
