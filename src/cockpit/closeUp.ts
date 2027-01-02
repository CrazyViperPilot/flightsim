import * as T from 'three'

// A closer look at the keypad and the data display, for a screen. Only the
// camera moves. In metres from the design eye, for a vertical angle of 64°.
const centre = new T.Vector3(0.152, -0.276, -0.664)
const half = { width: 0.35, height: 0.196 }
const slope = Math.tan((32 * Math.PI) / 180)
const fade = 0.25

export function closeUpPose(aspect: number) {
  const distance = Math.max(half.height / slope, half.width / (slope * aspect)) * 1.04
  return {
    position: centre.clone().add(new T.Vector3(0, 0, distance)),
    rotation: new T.Quaternion(),
  }
}

/** Moves the camera between its own pose and the close one within a quarter of a second. */
export function closeUp() {
  let share = 0
  return {
    on: false,
    apply(camera: T.PerspectiveCamera, seconds: number) {
      share = T.MathUtils.clamp(share + ((this.on ? 1 : -1) * seconds) / fade, 0, 1)
      if (!share) return
      const { position, rotation } = closeUpPose(camera.aspect)
      const f = T.MathUtils.smoothstep(share, 0, 1)
      camera.position.lerp(position, f)
      camera.quaternion.slerp(rotation, f)
    },
    /** Without the way back, for a change of the view. */
    reset() {
      this.on = false
      share = 0
    },
  }
}
