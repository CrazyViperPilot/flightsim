import * as T from 'three'

// A closer look at the keypad with the data display or at one of the two screens,
// for a flat display. Only the camera changes. In metres from the design eye.

export const closeUps = ['keypad', 'left', 'right'] as const
export type CloseUp = (typeof closeUps)[number]
type Area = {
  /** Middle, and the plane of the keys. */
  x: number
  z: number
  width: number
  top: number
  bottom: number
  /** Further back the seat or the grips would be in the way. Narrow screens get a wider angle. */
  farthest: number
}
const screen = { z: -0.637, width: 0.375, top: -0.212, bottom: -0.58, farthest: 0.2 }
const areas: Record<CloseUp, Area> = {
  keypad: { x: 0.152, z: -0.653, width: 0.72, top: -0.092, bottom: -0.46, farthest: 0.62 },
  left: { x: -0.35, ...screen },
  right: { x: 0.35, ...screen },
}
/** Pixels at the top and bottom that the buttons and the flight data of the page cover. */
const covered = { top: 65, bottom: 35 }
const angle = T.MathUtils.degToRad(64)
const fade = 0.25

/** `pixels` is the height of the picture. The angle `fov` is vertical, in degrees. */
export function closeUpPose(aspect: number, pixels: number, target: CloseUp = 'keypad') {
  const { x, z, width, top, bottom, farthest } = areas[target]
  const rows = Math.max(300, pixels)
  const free = rows - covered.top - covered.bottom
  const height = Math.max(((top - bottom) * rows) / free, width / aspect)
  const distance = Math.min(farthest, height / 2 / Math.tan(angle / 2))
  const middle = (covered.top + free / 2) / rows
  return {
    position: new T.Vector3(x, (top + bottom) / 2 + height * (middle - 0.5), z + distance),
    rotation: new T.Quaternion(),
    fov: T.MathUtils.radToDeg(2 * Math.atan(height / 2 / distance)),
  }
}

/** Moves the camera between its own pose and the close ones within a quarter of a second. */
export function closeUp(camera: T.PerspectiveCamera) {
  const { fov } = camera
  const now = () => ({
    position: camera.position.clone(),
    rotation: camera.quaternion.clone(),
    fov: camera.fov,
  })
  let shown: CloseUp | undefined
  let last: ReturnType<typeof now> | undefined
  // Where the current move began, and how much of it is done.
  let from = last
  let share = 1
  function zoom(to: number) {
    if (camera.fov === to) return
    camera.fov = to
    camera.updateProjectionMatrix()
  }
  return {
    view: undefined as CloseUp | undefined,
    /** Call it after the camera has taken its own pose. */
    apply(seconds: number, pixels: number) {
      if (this.view !== shown) {
        from = last ?? { ...now(), fov }
        share = 0
        shown = this.view
      }
      share = Math.min(1, share + seconds / fade)
      if (!shown && share === 1) {
        zoom(fov)
        last = undefined
        return
      }
      const to = shown ? closeUpPose(camera.aspect, pixels, shown) : { ...now(), fov }
      const f = T.MathUtils.smoothstep(share, 0, 1)
      if (share === 1) {
        camera.position.copy(to.position)
        camera.quaternion.copy(to.rotation)
      } else {
        camera.position.lerpVectors(from!.position, to.position, f)
        camera.quaternion.slerpQuaternions(from!.rotation, to.rotation, f)
      }
      zoom(T.MathUtils.lerp(from!.fov, to.fov, f))
      last = now()
    },
    /** Without the way back, for a change of the view. */
    reset() {
      this.view = shown = last = undefined
      share = 1
      zoom(fov)
    },
  }
}
