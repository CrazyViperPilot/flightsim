import { Euler, Quaternion, Vector3 } from 'three'
import type { FlightState } from '../contracts'

export const aerobaticsId = 10
const duration = 180,
  figureLimit = 35,
  hz = 24,
  deg = 180 / Math.PI
const names = ['Rolle', 'Looping', 'Messerflug', 'Immelmann', 'Überflug']
const shortCues = ['Vollgas ←/→', 'Vollgas ziehen', '90° · 1,5 s', '½ Looping']
const cues = [
  'Vollschub (W), ← oder → halten',
  'Waagerecht ausrichten, dann ↓ durchziehen',
  '← / → auf 90°, 1,5 s halten',
  '↓ halber Looping, dann halb rollen',
]
type Pose = Pick<FlightState, 'time' | 'x' | 'y' | 'z' | 'pitch' | 'roll' | 'heading' | 'grounded'>
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const knifeBankMin = 60,
  knifeBankMax = 120,
  knifePitchMax = 35,
  knifeCourseMax = 45,
  knifeDuration = 1.5,
  knifeGrace = 0.3

function courseDeltaDeg(a: Vector3, b: Vector3) {
  const ha = Math.hypot(a.x, a.z),
    hb = Math.hypot(b.x, b.z)
  if (ha < 1e-6 || hb < 1e-6) return 0
  return Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.z * b.z) / (ha * hb)))) * deg
}

// Resample orientation on a simulation-time grid. The short rotation in the
// previous body frame is continuous over both poles and the heading seam.
export class Aerobatics {
  readonly scores = [0, 0, 0, 0, 0]
  private index = 0
  private tick = 0
  private last?: Pose
  private e = new Euler(0, 0, 0, 'YXZ')
  private a = new Quaternion()
  private b = new Quaternion()
  private previous = new Quaternion()
  private pose = new Quaternion()
  private delta = new Quaternion()
  private forward = new Vector3()
  private right = new Vector3()
  private entry = new Vector3()
  private hintE = new Euler(0, 0, 0, 'YXZ')
  private hintQ = new Quaternion()
  private hintForward = new Vector3()
  private hintRight = new Vector3()
  private start = -1
  private figureSince = 0
  private height = 0
  private peak = 0
  private rotation = 0
  private halfRoll = 0
  private inverted = false
  private error = 0
  private entryZ = 0
  private feedbackUntil = 0
  private knifeHold = 0
  private knifeOut = 0
  private knifeSamples = 0
  private knifeOutliers = 0
  private knifeMaxCourse = 0
  private knifeCalm = 0

  hint(s: Pose, assist: boolean, vr: boolean) {
    const i = this.index
    if (i === 5) return 'Kunstflug beendet'
    const feedback =
      s.time < this.feedbackUntil && i
        ? names[i - 1] + (this.scores[i - 1] ? ' ' + this.scores[i - 1] : ' ausgelassen') + ' · '
        : ''
    const note = assist && s.time < 10 ? ' · Flughilfe ruht' : ''
    if (i === 2) {
      this.hintQ.setFromEuler(this.hintE.set(s.pitch, -s.heading, -s.roll))
      const nose = this.hintForward.set(0, 0, -1).applyQuaternion(this.hintQ)
      const wing = this.hintRight.set(1, 0, 0).applyQuaternion(this.hintQ)
      const up = nose.x * wing.z - nose.z * wing.x
      const bankDeg = Math.atan2(Math.abs(wing.y), up) * deg
      const pitchDeg = Math.asin(Math.max(-1, Math.min(1, nose.y))) * deg
      const courseDeg = this.start >= 0 ? courseDeltaDeg(this.entry, nose) : 0
      const rem = Math.max(0.1, Math.ceil(Math.max(0, knifeDuration - this.knifeHold) * 10 - 1e-6) / 10)
      const status =
        pitchDeg < -knifePitchMax
          ? 'Nase hoch'
          : pitchDeg > knifePitchMax
            ? 'Nase runter'
            : bankDeg < knifeBankMin
              ? 'weiter rollen'
              : bankDeg > knifeBankMax
                ? 'zurück rollen'
                : courseDeg > knifeCourseMax
                  ? 'nicht ziehen'
                  : 'halten ' + rem.toFixed(1).replace('.', ',') + ' s'
      const bankLabel = Math.round(bankDeg) + '°'
      if (vr) return feedback + names[i] + ' ' + bankLabel + ' ' + status + note
      return (
        feedback +
        names[i] +
        ' · ' +
        bankLabel +
        ' · ' +
        status +
        ' · ' +
        Math.max(0, Math.ceil(duration - s.time)) +
        ' s' +
        note
      )
    }
    const bearing = i === 4 ? (Math.round(Math.atan2(-s.x, s.z) * deg) + 360) % 360 : 0
    const extend = i === 3 && !this.inverted && this.rotation < 10 && Math.hypot(s.x, s.z) < 7500
    const cue = extend
      ? 'Erst geradeaus, dann ↓ und ½ Rolle'
      : i === 4
        ? Math.abs(s.z) < 1500 && Math.abs(s.x) < 110
          ? 'Gerade halten · unter 180 m'
          : 'Zur Bahn ' + String(bearing).padStart(3, '0') + '° · unter 180 m'
        : i === 3 && this.inverted && this.rotation > 162
          ? '← / → in Normallage'
          : cues[i]
    if (vr) {
      const short = extend
        ? 'Geradeaus, dann ↓'
        : i === 4
          ? '↘ ' + bearing + '° <180 m'
          : i === 3 && this.inverted && this.rotation > 162
            ? '½ Rolle'
            : shortCues[i]
      return feedback + names[i] + ' ' + short + (note || ' ' + Math.ceil(duration - s.time) + 's')
    }
    return (
      feedback + names[i] + ' · ' + cue + ' · ' + Math.max(0, Math.ceil(duration - s.time)) + ' s' + note
    )
  }

  get breakdown() {
    return names.map((name, i) => name + ' ' + this.scores[i]).join(' · ')
  }

  step(s: Pose) {
    const last = this.last
    if (last && s.time <= last.time) return
    this.b.setFromEuler(this.e.set(s.pitch, -s.heading, -s.roll))
    if (!last || s.time - last.time > 0.5 || s.grounded || last.grounded) {
      this.reset()
      this.previous.copy(this.b)
      this.tick = Math.floor(s.time * hz + 1e-7) + 1
    } else {
      while (this.tick / hz <= Math.min(s.time, duration) + 1e-8 && this.index < 5) {
        const t = this.tick++ / hz,
          f = clamp((t - last.time) / (s.time - last.time))
        this.pose.slerpQuaternions(this.a, this.b, f)
        if (this.index < 4 && this.start < 0 && t - this.figureSince >= figureLimit - 1e-8) {
          this.skip(t)
        }
        this.sample(
          t,
          s.y - last.y >= -8 * (s.time - last.time),
          last.x + (s.x - last.x) * f,
          last.y + (s.y - last.y) * f,
          last.z + (s.z - last.z) * f,
        )
        if (this.index < 4 && this.start < 0 && t - this.figureSince >= figureLimit - 1e-8) {
          this.skip(t)
        }
        this.previous.copy(this.pose)
      }
    }
    this.last = s
    this.a.copy(this.b)
    if (this.index === 5 || s.time >= duration - 1e-8)
      return {
        title: this.index === 5 ? 'Kunstflug geschafft' : 'Zeit abgelaufen',
        text: this.breakdown,
        score: Math.round(this.scores.reduce((a, b) => a + b, 0) / 5),
      }
  }
  private reset() {
    this.start = -1
    this.rotation = this.halfRoll = this.error = 0
    this.knifeHold =
      this.knifeOut =
      this.knifeSamples =
      this.knifeOutliers =
      this.knifeMaxCourse =
      this.knifeCalm =
        0
    this.inverted = false
  }
  private award(t: number, penalty: number) {
    this.scores[this.index++] = Math.max(1, Math.round(100 - penalty))
    this.figureSince = t
    this.feedbackUntil = t + 3
    this.reset()
  }
  private skip(t: number) {
    this.scores[this.index++] = 0
    this.figureSince = t
    this.feedbackUntil = t + 3
    this.reset()
  }
  private sample(t: number, recovered: boolean, x: number, y: number, z: number) {
    const nose = this.forward.set(0, 0, -1).applyQuaternion(this.pose)
    const wing = this.right.set(1, 0, 0).applyQuaternion(this.pose)
    const up = nose.x * wing.z - nose.z * wing.x
    const d = this.delta.copy(this.previous).invert().multiply(this.pose)
    // Quaternion log in degrees, with q and -q representing the same pose.
    const n = Math.hypot(d.x, d.y, d.z)
    const scale = n === 0 ? 0 : ((2 * deg * Math.atan2(n, Math.abs(d.w))) / n) * (d.w < 0 ? -1 : 1)
    const roll = -d.z * scale,
      pull = d.x * scale
    const i = this.index
    if (i === 2) {
      const bankDeg = Math.atan2(Math.abs(wing.y), up) * deg
      const pitchDeg = Math.asin(Math.max(-1, Math.min(1, nose.y))) * deg
      const attitudeValid =
        bankDeg >= knifeBankMin - 1e-6 &&
        bankDeg <= knifeBankMax + 1e-6 &&
        Math.abs(pitchDeg) <= knifePitchMax + 1e-6
      if (this.start < 0) {
        if (!attitudeValid) return
        this.start = t
        this.entry.copy(nose)
        this.height = this.peak = y
        this.entryZ = z
        this.knifeHold = 0
        this.knifeOut = 0
        this.knifeSamples = 1
        this.knifeOutliers = 0
        this.knifeMaxCourse = 0
        this.knifeCalm = 0
        this.error = Math.abs(bankDeg - 90)
        return
      }
      const courseDeg = courseDeltaDeg(this.entry, nose)
      if (!attitudeValid || courseDeg > knifeCourseMax + 1e-6) {
        this.knifeOut += 1 / hz
        const bankExcess = Math.max(0, Math.abs(bankDeg - 90) - 30)
        const pitchExcess = Math.max(0, Math.abs(pitchDeg) - knifePitchMax)
        const courseExcess = Math.max(0, courseDeg - knifeCourseMax)
        this.knifeOutliers += (bankExcess + pitchExcess + courseExcess) * 0.04
        if (this.knifeOut > knifeGrace + 1e-8) this.reset()
        return
      }
      this.knifeOut = 0
      this.knifeHold += 1 / hz
      this.knifeSamples++
      this.error += Math.abs(bankDeg - 90)
      this.knifeMaxCourse = Math.max(this.knifeMaxCourse, courseDeg)
      this.knifeCalm += Math.abs(roll) + Math.abs(pull)
      if (this.knifeHold >= knifeDuration - 1e-8) {
        const avgBankErr = this.error / this.knifeSamples
        const avgCalm = this.knifeCalm / Math.max(1, this.knifeSamples - 1)
        const altitude = Math.abs(y - this.height)
        const penalty =
          avgBankErr * 0.55 +
          this.knifeMaxCourse * 0.45 +
          altitude * 0.1 +
          Math.max(0, avgCalm - 0.15) * 4 +
          this.knifeOutliers
        this.award(t, penalty)
      }
      return
    }
    if (this.start < 0) {
      if (
        i !== 4 &&
        (up < 0.7 || Math.abs(nose.y) > 0.55 || (i === 0 ? Math.abs(roll) < 0.4 : pull < 0.12))
      )
        return
      this.start = t
      this.entry.copy(nose)
      this.height = this.peak = y
      this.entryZ = z
    }
    const age = t - this.start
    const alignment = this.entry.dot(nose)
    const altitude = Math.abs(y - this.height)
    if (i === 4) {
      // Training strip 18/36 at 20 m MSL. Require real travel along the strip.
      const agl = y - 20
      if (
        Math.abs(x) > 110 ||
        Math.abs(z) > 1500 ||
        agl < 3 ||
        agl > 180 ||
        Math.abs(nose.z) < 0.84 ||
        up < 0.6
      )
        return this.reset()
      this.error += Math.abs(x) * 0.32 + Math.abs(agl - 60) * 0.28 + 80 * (1 - Math.abs(nose.z))
      if (Math.abs(z - this.entryZ) >= 300) this.award(t, this.error / (Math.round(age * hz) + 1))
      return
    }
    if (age > (i === 0 ? 12 : 42)) return this.reset()
    if (i === 0) {
      if (this.rotation * roll < 0 && up > 0.88 && Math.abs(this.rotation) < 180) return this.reset()
      this.rotation += roll
      const angle = Math.abs(this.rotation)
      if (up < -0.55) this.inverted = true
      if (
        this.inverted &&
        angle >= 300 &&
        up > 0.48 &&
        alignment > 0.45 &&
        (angle >= 350 || Math.abs(roll) < 0.45)
      )
        this.award(t, Math.max(0, 349 - angle) * 0.7 + altitude * 0.09 + 90 * (1 - alignment))
      else if (angle > 410 || (age > 0.6 && angle < 10)) this.reset()
      return
    }
    this.rotation += pull
    this.peak = Math.max(y, this.peak)
    if (this.rotation < -10 || (age > 1 && this.rotation < 3) || this.rotation > 410) return this.reset()
    if (
      !this.inverted &&
      up < -0.55 &&
      alignment < -0.5 &&
      this.rotation > 125 &&
      this.peak - this.height > 200
    )
      this.inverted = true
    if (this.inverted && up > 0.85 && this.rotation < 290 && i === 1) return this.reset()
    if (i === 1) {
      if (
        this.inverted &&
        // Keep the pull cue while the jet is still diving towards the valley.
        this.rotation >= 315 &&
        recovered &&
        up > 0.5 &&
        alignment > 0.6 &&
        (this.rotation >= 352 || Math.abs(pull) < 0.12)
      )
        this.award(t, Math.max(0, 351 - this.rotation) * 0.7 + altitude * 0.052 + 80 * (1 - alignment))
    } else if (this.inverted) {
      this.halfRoll += roll
      const angle = Math.abs(this.halfRoll)
      if (this.rotation > 245 || angle > 240) return this.reset()
      if (
        angle >= 130 &&
        up > 0.5 &&
        alignment < -0.55 &&
        y - this.height > 150 &&
        (angle >= 170 || Math.abs(roll) < 0.45)
      )
        this.award(
          t,
          Math.max(0, 169 - angle) * 0.7 +
            80 * (1 + alignment) +
            Math.max(0, 800 - y + this.height) * 0.04,
        )
    }
  }
}
