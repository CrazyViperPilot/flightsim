import * as T from 'three'

// A closer look at the keypad and the data display, for a screen. Only the
// camera changes. In metres from the design eye.
const x = 0.152
const z = -0.653
const width = 0.72
const top = -0.092
const bottom = -0.46
/** Pixels at the top and bottom that the buttons and the flight data of the page cover. */
const covered = { top: 65, bottom: 35 }
/** Further back the seat would be in the way. Narrow screens get a wider angle instead. */
const farthest = 0.62
const angle = T.MathUtils.degToRad(64)
const fade = 0.25

/** `pixels` is the height of the picture. The angle `fov` is vertical, in degrees. */
export function closeUpPose(aspect: number, pixels: number) {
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

/** Moves the camera between its own pose and the close one within a quarter of a second. */
export function closeUp(camera: T.PerspectiveCamera) {
  const { fov } = camera
  let share = 0
  function zoom(to: number) {
    if (camera.fov === to) return
    camera.fov = to
    camera.updateProjectionMatrix()
  }
  return {
    on: false,
    /** Call it after the camera has taken its own pose. */
    apply(seconds: number, pixels: number) {
      share = T.MathUtils.clamp(share + ((this.on ? 1 : -1) * seconds) / fade, 0, 1)
      const near = closeUpPose(camera.aspect, pixels)
      const f = T.MathUtils.smoothstep(share, 0, 1)
      if (f) {
        camera.position.lerp(near.position, f)
        camera.quaternion.slerp(near.rotation, f)
      }
      zoom(T.MathUtils.lerp(fov, near.fov, f))
    },
    /** Without the way back, for a change of the view. */
    reset() {
      this.on = false
      share = 0
      zoom(fov)
    },
  }
}
