import type { FlightState } from '../contracts'
import { rangeCenter } from '../missions/range'
import { leaderAt, station } from '../missions/formation'
import { airports, airportCodes, axis, type Strip } from '../world/airports'

type State = Pick<
  FlightState,
  'x' | 'y' | 'z' | 'time' | 'heading' | 'grounded' | 'gear' | 'verticalSpeed'
>
type Mode = 'training' | 'germany' | 'formation' | 'range'
const phrases = {
  taxi: 'Rollfreigabe erteilt.',
  takeoff: 'Start frei, Bahn ',
  depart: 'Guten Flug!',
  land: 'Landung frei, Bahn ',
  around: 'Durchstarten! Fahrwerk prüfen.',
  welcome: 'Willkommen zurück!',
  position: 'Auf Position.',
  close: 'Zu nah! Abdrehen!',
  end: 'Ich drehe ab. Gut geflogen!',
  range: 'Schießplatz freigegeben.',
  hit: 'Treffer bestätigt.',
  clear: 'Platz leer.',
  traffic: 'Falcon 3 im Queranflug.',
  traffic2: 'Eagle 6, Bahn verlassen.',
  roger: 'Verstanden, Viper One.',
}
type Kind = keyof typeof phrases
export type Message = { kind: Kind; time: number; duration: number; text: string; clips: string[] }
export function runwayWords(name: string) {
  return Array.from(name, (c) => (c === 'L' ? 'left' : c === 'R' ? 'right' : c === 'C' ? 'center' : c))
}

function field(strip: Strip, height: number) {
  const { dx, dz, length } = axis(strip)
  return { ...strip, height, length, east: dx / length, south: dz / length }
}
const germany = airportCodes.flatMap((code) =>
  airports[code].strips.map((s) => field(s, airports[code].height)),
)
const training = [field({ low: '36', high: '18', width: 60, start: [0, 1500], finish: [0, -1500] }, 20)]

// Only simulation samples enter this timeline. Presentation never consumes events.
export class Radio {
  readonly log: Message[] = []
  private tick = 10
  private next = 0
  private answer = false
  private wasGrounded?: boolean
  private phase?: Kind
  private transition?: 'depart' | 'welcome'
  private traffic = 90
  private cursor = 0
  private hit = -Infinity
  private recent: Partial<Record<Kind, number>> = {}
  constructor(private mode: Mode) {}
  at(time: number) {
    let lo = 0,
      hi = this.log.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (this.log[mid].time <= time) lo = mid + 1
      else hi = mid
    }
    const m = this.log[lo - 1]
    if (m && time < m.time + m.duration) return m
  }
  canReply(call?: Message) {
    return !!call && call.kind !== 'roger' && !call.kind.startsWith('traffic')
  }
  reply() {
    if (this.canReply(this.log.at(-1))) this.answer = true
  }
  private say(time: number, kind: Kind, runway = '') {
    const speaker =
      kind === 'roger'
        ? 'Pilot'
        : kind.startsWith('traffic')
          ? 'Funk'
          : this.mode === 'formation'
            ? 'Flügelmann'
            : kind === 'range' || kind === 'hit' || kind === 'clear'
              ? 'Schießplatz'
              : 'Tower'
    const text = speaker + ' · ' + phrases[kind] + runway + (kind === 'takeoff' ? ' · Windstill' : '')
    const clips = [kind, ...runwayWords(runway)]
    if (kind === 'takeoff') clips.push('wind')
    const duration = kind === 'takeoff' ? 6 : kind === 'land' ? 4.5 : 3.5
    this.log.push({ kind, time, text, clips, duration })
    this.next = time + duration + 1
    this.answer = false
    this.recent[kind] = time
    if (kind !== 'roger' && !kind.startsWith('traffic')) this.phase = kind
  }
  step(s: State, events?: readonly { type: string; time: number }[], empty = false) {
    // Last target ends the mission immediately. The result screen carries the final line.
    if (this.mode === 'range' && empty) {
      if (this.phase === 'clear') return
      this.say(s.time, 'clear')
      return
    }
    if (s.time + 1e-8 < this.tick / 10) return
    const time = Math.floor(s.time * 10 + 1e-7) / 10
    this.tick = Math.round(time * 10) + 1
    const landed = this.wasGrounded === false && s.grounded
    const airborne = this.wasGrounded === true && !s.grounded
    this.wasGrounded = s.grounded
    if (landed) this.transition = 'welcome'
    if (airborne) this.transition = 'depart'
    if (time < this.next) return
    const ready = (kind: Kind, seconds = 25) => time - (this.recent[kind] ?? -Infinity) >= seconds
    if (this.mode === 'formation') {
      const lead = leaderAt(time),
        goal = station(lead)
      if (time >= 175) {
        if (this.phase !== 'end') return this.say(time, 'end')
      } else if (Math.hypot(s.x - lead.x, s.y - lead.y, s.z - lead.z) < 33) {
        if (this.phase !== 'close' && ready('close', 12)) return this.say(time, 'close')
      } else if (
        time <= 170 &&
        Math.hypot(s.x - goal.x, s.y - goal.y, s.z - goal.z) < 18 &&
        this.phase !== 'position' &&
        ready('position', 15)
      )
        return this.say(time, 'position')
    } else if (this.mode !== 'range') {
      const east = Math.sin(s.heading),
        south = -Math.cos(s.heading)
      let best = Infinity,
        runway = '',
        onStrip = false,
        approach = false,
        unsafe = false,
        near = false
      for (const f of this.mode === 'germany' ? germany : training) {
        const x = s.x - f.start[0],
          z = s.z - f.start[1]
        if (Math.abs(x) > 13000 || Math.abs(z) > 13000) continue
        const along = x * f.east + z * f.south,
          cross = Math.abs(x * f.south - z * f.east)
        const dot = east * f.east + south * f.south
        const before = dot >= 0 ? -along : along - f.length
        const distance = Math.hypot(cross, Math.max(0, -along, along - f.length))
        const altitude = s.y - f.height
        if (distance < 5000 && altitude < 1200) near = true
        const inbound =
          !s.grounded &&
          altitude < 600 &&
          altitude >= 0 &&
          before < 7500 &&
          before > -500 &&
          cross < 100 + Math.max(0, before) * 0.12 &&
          Math.abs(dot) > 0.94 &&
          s.verticalSpeed <= 1
        if (!inbound && (!s.grounded || distance > 450)) continue
        const score = cross + 1000 * (1 - Math.abs(dot)) + Math.max(0, before) * 0.01
        if (score >= best) continue
        best = score
        runway = dot >= 0 ? f.low : f.high
        onStrip = distance <= f.width / 2 && Math.abs(dot) > 0.94
        approach = inbound
        unsafe = inbound && !s.gear && altitude < 130 && before < 2200
      }
      if (unsafe) {
        if (this.phase !== 'around' && ready('around')) return this.say(time, 'around')
      } else if (approach && this.phase !== 'land' && this.phase !== 'around' && ready('land'))
        return this.say(time, 'land', runway)
      else if (s.grounded && runway) {
        if (this.transition === 'welcome') {
          this.transition = undefined
          if (ready('welcome')) return this.say(time, 'welcome')
        } else if (this.phase !== 'welcome' && onStrip && this.phase !== 'takeoff' && ready('takeoff'))
          return this.say(time, 'takeoff', runway)
        else if (!onStrip && !this.phase) return this.say(time, 'taxi')
      } else if (!s.grounded && this.transition === 'depart') {
        this.transition = undefined
        if (near && ready('depart')) return this.say(time, 'depart')
      }
      if (!approach && !s.grounded && (this.phase === 'land' || this.phase === 'around'))
        this.phase = undefined
      if (near && !this.answer && time >= this.traffic && !approach) {
        this.traffic = time + 135
        return this.say(time, ready('traffic', 200) ? 'traffic' : 'traffic2')
      }
    }
    // Free flight shares the same targets, but remains active after the last hit.
    if (this.mode === 'range' || events) {
      if (empty && this.recent.clear === undefined) return this.say(time, 'clear')
      const inRange =
        this.mode === 'range' ||
        (!s.grounded && Math.hypot(s.x - rangeCenter.x, s.z - rangeCenter.z) < 2500)
      if (!empty && inRange && this.recent.range === undefined) return this.say(time, 'range')
      while (events && this.cursor < events.length && events[this.cursor].time <= time) {
        const event = events[this.cursor++]
        if (event.type === 'hit') this.hit = event.time
      }
      if (!empty && this.hit > (this.recent.hit ?? -Infinity) && time - this.hit < 4 && ready('hit', 8))
        return this.say(time, 'hit')
    }
    if (this.answer) return this.say(time, 'roger')
  }
}
