import type { FlightState } from '../contracts'

export const formationId = 8
// The usual free-flight power would overtake the leader before scoring starts.
export const formationThrottle = 0.22
const duration = 180,
  join = 15,
  speed = 160
// Quintic easing keeps turn rate and roll rate continuous at the straight legs.
function transition(time: number, start: number, length: number, change: number) {
  const u = Math.min(1, Math.max(0, (time - start) / length))
  return {
    value: change * u ** 3 * (10 + u * (6 * u - 15)),
    rate: (change * 30 * u * u * (1 - u) ** 2) / length,
  }
}
function course(t: number) {
  const out = transition(t, 20, 72, 1.48)
  const back = transition(t, 103, 64, -1.02)
  return { heading: out.value + back.value, turn: out.rate + back.rate }
}
// Integrate horizontal velocity at fixed midpoints once. A seek never depends on
// frame rate or on how many previous frames were drawn. SI, north along -Z.
const hz = 10
const track = [{ x: 22, z: 5356 }]
for (let i = 0; i < duration * hz; i++) {
  const { heading } = course((i + 0.5) / hz)
  track.push({
    x: track[i].x + (speed * Math.sin(heading)) / hz,
    z: track[i].z - (speed * Math.cos(heading)) / hz,
  })
}
export function leaderAt(time: number) {
  const t = Math.max(0, Math.min(duration, time))
  const i = Math.min(track.length - 2, Math.floor(t * hz)),
    f = t * hz - i
  const { heading, turn } = course(t)
  const climb = transition(t, 16, 65, 1120),
    descend = transition(t, 100, 72, -1100)
  const verticalSpeed = climb.rate + descend.rate
  return {
    x: track[i].x + (track[i + 1].x - track[i].x) * f,
    z: track[i].z + (track[i + 1].z - track[i].z) * f,
    y: 1106 + climb.value + descend.value,
    heading,
    pitch: 0.045 + Math.atan2(verticalSpeed, speed),
    roll: Math.atan((speed * turn) / 9.81),
    verticalSpeed,
    speed: Math.hypot(speed, verticalSpeed),
  }
}
export function station(p: ReturnType<typeof leaderAt>) {
  const c = Math.cos(p.heading),
    s = Math.sin(p.heading)
  return { x: p.x - 22 * c - 44 * s, y: p.y - 6, z: p.z - 22 * s + 44 * c }
}
function deviation(s: FlightState) {
  const lead = leaderAt(s.time),
    goal = station(lead)
  const dx = goal.x - s.x,
    dz = goal.z - s.z
  const sin = Math.sin(lead.heading),
    cos = Math.cos(lead.heading)
  return {
    forward: dx * sin - dz * cos,
    up: goal.y - s.y,
    right: dx * cos + dz * sin,
    distance: Math.hypot(lead.x - s.x, lead.y - s.y, lead.z - s.z),
    error: Math.hypot(dx, goal.y - s.y, dz),
  }
}
export function formationHint(s: FlightState, vr: boolean) {
  const { forward, up, right, distance } = deviation(s)
  const cue = (value: number, positive: string, negative: string) => {
    const m = Math.round(Math.abs(value))
    if (!m) return vr ? '0' : '0 m'
    const dir = value > 0 ? positive : negative
    return vr ? dir + m : m + ' m ' + dir
  }
  const clock = Math.max(0, Math.ceil(s.time < join ? join - s.time : duration - s.time))
  if (vr)
    return (
      (distance < 28 ? 'ABSTAND! ' : s.time < join ? 'AN ' : '') +
      clock +
      's ' +
      cue(forward, 'V', 'Z') +
      ' · ' +
      cue(up, '↑', '↓') +
      ' · ' +
      cue(right, '→', '←') +
      ' m'
    )
  return (
    'Formation · ' +
    (distance < 28 ? 'Abstand erhöhen! ' : s.time < join ? 'Aufschließen ' : '') +
    clock +
    ' s · Abstand ' +
    cue(forward, 'vor', 'zurück') +
    ' · Höhe ' +
    cue(up, 'hoch', 'runter') +
    ' · Seite ' +
    cue(right, 'rechts', 'links')
  )
}

export class Formation {
  private last?: { time: number; error: number }
  private integral = 0
  step(s: FlightState) {
    const { distance, error } = deviation(s)
    if (distance < 18)
      return { title: 'Zu nah am Führungsflugzeug', text: 'Halte mindestens 18 m Abstand.', score: 0 }
    const last = this.last
    if (last && s.time <= last.time) return
    this.last = { time: s.time, error }
    // Clip the first and last trapezoid at the scoring boundaries.
    if (last && s.time > join) {
      const from = Math.max(join, last.time),
        to = Math.min(duration, s.time)
      const rate = (error - last.error) / (s.time - last.time)
      this.integral += (to - from) * (last.error + rate * ((from + to) / 2 - last.time))
    }
    if (s.time < duration) return
    const mean = this.integral / (duration - join)
    return {
      title: 'Formationsflug beendet',
      text: 'Mittlere Abweichung von der Sollposition ' + mean.toFixed(1).replace('.', ',') + ' m.',
      score: Math.round(100 / (1 + mean / 50)),
    }
  }
}
