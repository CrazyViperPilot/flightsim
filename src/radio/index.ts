import type { FlightState } from '../contracts'
import { rangeCenter } from '../missions/range'
import { leaderAt, station } from '../missions/formation'
import { airports, airportCodes, axis, type Strip } from '../world/airports'
import clips from './clips.json'

type State = Pick<
  FlightState,
  'x' | 'y' | 'z' | 'time' | 'heading' | 'grounded' | 'gear' | 'verticalSpeed'
> & { speed?: number }
export type Mode = 'training' | 'germany' | 'formation' | 'range'

const DEFAULT_SEED = 0x56495052
const AUTO_TAXI_DELAY = 15.0
const AUTO_TAKEOFF_DELAY = 18.0
const AUTO_LAND_DELAY = 10.0

const phrases = {
  taxi: 'Rollfreigabe erteilt, Bahn ',
  takeoff: 'Start frei, Bahn ',
  hold: 'Warten, Bahn ',
  depart: 'Guten Flug!',
  noticeTakeoff: 'Bitte nächstes Mal vorher Startfreigabe anfragen. Guten Flug!',
  land: 'Landung frei, Bahn ',
  cont: 'Anflug fortsetzen, Bahn ',
  lowpass: 'Tiefer Überflug frei, Bahn ',
  around: 'Durchstarten! Fahrwerk prüfen.',
  welcome: 'Willkommen zurück!',
  noticeLand: 'Bitte nächstes Mal vorher Landefreigabe anfragen. Willkommen zurück!',
  vacatedAck: 'Verstanden, rollen zum Vorfeld.',
  position: 'Auf Position.',
  close: 'Zu nah! Abdrehen!',
  end: 'Ich drehe ab. Gut geflogen!',
  range: 'Schießplatz freigegeben.',
  hit: 'Treffer bestätigt.',
  clear: 'Platz leer.',
  traffic: 'Falcon 3 im Queranflug.',
  traffic2: 'Eagle 6, Bahn verlassen.',
  reqTaxi: 'Erbitte Rollfreigabe, Bahn ',
  reqTakeoff: 'Startbereit, Bahn ',
  reqLand: 'Erbitte Landefreigabe, Bahn ',
  reqLowPass: 'Erbitte tiefen Überflug, Bahn ',
  reqVacate: 'Bahn ',
  rbTaxi: 'Rolle zu Bahn ',
  rbTakeoff: 'Start frei, Bahn ',
  rbLand: 'Landung frei, Bahn ',
  rbLowPass: 'Tiefer Überflug, Bahn ',
  rbHold: 'Warte, Bahn ',
  rbCont: 'Setze Anflug fort, Bahn ',
  rbAround: 'Starte durch, Viper One.',
  roger: 'Verstanden, Viper One.',
} as const
export type Kind = keyof typeof phrases

export type PromptKind =
  | 'reqTaxi'
  | 'reqTakeoff'
  | 'reqLand'
  | 'reqLowPass'
  | 'reqVacate'
  | 'rbTaxi'
  | 'rbTakeoff'
  | 'rbLand'
  | 'rbLowPass'
  | 'rbHold'
  | 'rbCont'
  | 'rbAround'
  | 'roger'

export type Prompt = {
  kind: PromptKind
  label: string
  runway: string
}

const promptLabels: Record<PromptKind, string> = {
  reqTaxi: 'Rollfreigabe anfragen',
  reqTakeoff: 'Startfreigabe anfragen',
  reqLand: 'Landefreigabe anfragen',
  reqLowPass: 'Tiefen Überflug anfragen',
  reqVacate: 'Bahn verlassen melden',
  rbTaxi: 'Rollfreigabe bestätigen',
  rbTakeoff: 'Startfreigabe bestätigen',
  rbLand: 'Landefreigabe bestätigen',
  rbLowPass: 'Überflug bestätigen',
  rbHold: 'Warten bestätigen',
  rbCont: 'Anflug bestätigen',
  rbAround: 'Durchstarten bestätigen',
  roger: 'Roger',
}

const requestSalts: Record<'reqTaxi' | 'reqTakeoff' | 'reqLand' | 'reqLowPass' | 'reqVacate', number> = {
  reqTaxi: 11,
  reqTakeoff: 23,
  reqLand: 37,
  reqLowPass: 53,
  reqVacate: 71,
}

export type Message = {
  kind: Kind
  time: number
  duration: number
  text: string
  clips: string[]
  runway?: string
}

export function runwayWords(name: string, pilot = false) {
  return Array.from(name, (c) => {
    const word = c === 'L' ? 'left' : c === 'R' ? 'right' : c === 'C' ? 'center' : c
    return pilot ? 'p' + word : word
  })
}

function unitHash(seed: number, tick: number, salt: number) {
  let h = (seed ^ Math.imul(tick, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

function clipDuration(keys: string[], margin: number, minimum: number) {
  let seconds = 0.17
  for (const k of keys) {
    const entry = clips[k as keyof typeof clips]
    seconds += (entry ? entry[1] : 16000) / 16000 + 0.035
  }
  return Math.max(minimum, Math.ceil((seconds + margin) * 10) / 10)
}

function field(strip: Strip, height: number) {
  const { dx, dz, length } = axis(strip)
  return { ...strip, height, length, east: dx / length, south: dz / length }
}
const germany = airportCodes.flatMap((code) =>
  airports[code].strips.map((s) => field(s, airports[code].height)),
)
const training = [field({ low: '36', high: '18', width: 60, start: [0, 1500], finish: [0, -1500] }, 20)]

type Situation = {
  runway: string
  onSurface: boolean
  onStrip: boolean
  holdShort: boolean
  nearField: boolean
  near: boolean
  approach: boolean
  approachZone: boolean
  lowPassZone: boolean
  unsafe: boolean
  before: number
  altitude: number
  grounded: boolean
  gear: boolean
  speed: number
  verticalSpeed: number
}

type PendingTower = {
  at: number
  request: 'reqTaxi' | 'reqTakeoff' | 'reqLand' | 'reqLowPass' | 'reqVacate'
  runway: string
  reqTick: number
}

type PendingFollowUp = {
  at: number
  kind: 'takeoff' | 'land' | 'lowpass'
  runway: string
  startedAt: number
}

type OpenReadback = {
  kind: Exclude<PromptKind, 'reqTaxi' | 'reqTakeoff' | 'reqLand' | 'reqLowPass' | 'reqVacate'>
  runway: string
  until: number
  priority: boolean
}

function isPilotKind(kind: Kind) {
  return kind === 'roger' || kind.startsWith('req') || kind.startsWith('rb')
}

// Only simulation samples enter this timeline. Presentation never consumes events.
export class Radio {
  readonly log: Message[] = []
  private tick = 1
  private next = 0
  private lastTime = 0
  private queued?: Prompt
  private openReadback?: OpenReadback
  private pendingTower?: PendingTower
  private pendingFollowUp?: PendingFollowUp
  private situation?: Situation
  private wasGrounded?: boolean
  private phase?: Kind
  private transition?: 'depart' | 'noticeTakeoff' | 'welcome' | 'noticeLand'
  private clearedTaxi = false
  private clearedTakeoff = false
  private clearedLand = false
  private clearedLowPass = false
  private noticed = false
  private needsVacate = false
  private postLanding = false
  private landedAt = -Infinity
  private landedRunway = ''
  private autoZone?: 'apron' | 'runway' | 'approach'
  private autoSince = 0
  private traffic = 90
  private cursor = 0
  private hit = -Infinity
  private recent: Partial<Record<Kind, number>> = {}
  constructor(
    private mode: Mode,
    private seed = DEFAULT_SEED,
  ) {}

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
    return !!this.prompt(call ? call.time : this.lastTime)
  }

  prompt(time = this.lastTime): Prompt | undefined {
    if (this.queued) return undefined
    if (this.mode === 'formation' || this.mode === 'range') {
      const open = this.openReadback
      if (open && time <= open.until) {
        return { kind: open.kind, label: promptLabels[open.kind], runway: open.runway }
      }
      return undefined
    }
    if (this.pendingTower) return undefined
    const open = this.openReadback
    if (open && open.priority && time <= open.until) {
      return { kind: open.kind, label: promptLabels[open.kind], runway: open.runway }
    }
    if (this.pendingFollowUp) return undefined
    const sit = this.situation
    if (sit) {
      if (sit.grounded && sit.nearField) {
        if (this.needsVacate && !sit.onSurface) {
          return {
            kind: 'reqVacate',
            label: promptLabels.reqVacate,
            runway: this.landedRunway || sit.runway,
          }
        }
        if (!this.clearedTakeoff && (sit.onSurface || sit.holdShort)) {
          const readyAfterLand =
            !this.postLanding || (!this.transition && time >= this.landedAt + 4 && sit.speed <= 15)
          if (readyAfterLand) {
            return { kind: 'reqTakeoff', label: promptLabels.reqTakeoff, runway: sit.runway }
          }
        }
        if (
          !sit.onSurface &&
          !sit.holdShort &&
          !this.clearedTaxi &&
          !this.clearedTakeoff &&
          !this.postLanding
        ) {
          return { kind: 'reqTaxi', label: promptLabels.reqTaxi, runway: sit.runway }
        }
      } else if (!sit.grounded) {
        if (sit.approachZone && !this.clearedLand) {
          return { kind: 'reqLand', label: promptLabels.reqLand, runway: sit.runway }
        }
        if (sit.lowPassZone && !this.clearedLowPass && !this.clearedLand) {
          return { kind: 'reqLowPass', label: promptLabels.reqLowPass, runway: sit.runway }
        }
      }
    }
    if (open && time <= open.until) {
      return { kind: open.kind, label: promptLabels[open.kind], runway: open.runway }
    }
    return undefined
  }

  transmit() {
    const action = this.prompt()
    if (!action) return false
    this.queued = action
    return true
  }

  reply() {
    this.transmit()
  }

  private inspect(s: State): Situation {
    const east = Math.sin(s.heading),
      south = -Math.cos(s.heading)
    let best = Infinity,
      runway = '',
      onSurface = false,
      onStrip = false,
      holdShort = false,
      nearField = false,
      approach = false,
      approachZone = false,
      lowPassZone = false,
      unsafe = false,
      near = false,
      bestBefore = Infinity,
      bestAlt = Infinity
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
      const appZone =
        !s.grounded &&
        s.gear &&
        altitude < 900 &&
        altitude >= 0 &&
        before < 10000 &&
        before > -500 &&
        cross < 250 + Math.max(0, before) * 0.16 &&
        Math.abs(dot) > 0.85
      const lpZone =
        !s.grounded &&
        !s.gear &&
        altitude < 600 &&
        altitude >= 15 &&
        before < 9000 &&
        before > -1200 &&
        cross < 350 + Math.max(0, before) * 0.16 &&
        Math.abs(dot) > 0.78
      const onGroundHere = s.grounded && distance <= 450
      if (!inbound && !appZone && !lpZone && !onGroundHere) continue
      const surf = s.grounded && cross <= f.width / 2 && along >= -20 && along <= f.length + 20
      const aligned = surf && Math.abs(dot) > 0.94
      const hold = s.grounded && !surf && distance <= f.width / 2 + 75
      const score = s.grounded
        ? (surf ? cross + 1000 * (1 - Math.abs(dot)) : 100 + distance)
        : cross + 1000 * (1 - Math.abs(dot)) + Math.max(0, before) * 0.01
      if (score >= best) continue
      best = score
      if (surf || inbound || appZone || lpZone) {
        runway = dot >= 0 ? f.low : f.high
      } else if (hold) {
        runway = along < f.length * 0.5 ? f.low : f.high
      } else {
        runway = dot < -0.5 ? f.low : dot > 0.5 ? f.high : along < f.length * 0.5 ? f.low : f.high
      }
      onSurface = surf
      onStrip = aligned
      holdShort = hold
      nearField = onGroundHere
      approach = inbound
      approachZone = appZone
      lowPassZone = lpZone
      unsafe = inbound && !s.gear && altitude < 130 && before < 2200 && !this.clearedLowPass
      bestBefore = before
      bestAlt = altitude
    }
    return {
      runway,
      onSurface,
      onStrip,
      holdShort,
      nearField,
      near,
      approach,
      approachZone,
      lowPassZone,
      unsafe,
      before: bestBefore,
      altitude: bestAlt,
      grounded: s.grounded,
      gear: s.gear,
      speed: s.speed ?? 0,
      verticalSpeed: s.verticalSpeed,
    }
  }

  private say(time: number, kind: Kind, runway = '', readbackLimit?: number) {
    const pilot = isPilotKind(kind)
    const speaker = pilot
      ? 'Pilot'
      : kind.startsWith('traffic')
        ? 'Funk'
        : this.mode === 'formation'
          ? 'Flügelmann'
          : kind === 'range' || kind === 'hit' || kind === 'clear'
            ? 'Schießplatz'
            : 'Tower'

    let body = phrases[kind] + runway
    if (kind === 'takeoff') body += ' · Windstill'
    else if (kind === 'reqVacate') body = 'Bahn ' + runway + ' verlassen.'
    else if (
      kind === 'taxi' ||
      kind === 'hold' ||
      kind === 'land' ||
      kind === 'cont' ||
      kind === 'lowpass' ||
      kind === 'reqTaxi' ||
      kind === 'reqTakeoff' ||
      kind === 'reqLand' ||
      kind === 'reqLowPass'
    ) {
      body += '.'
    } else if (
      kind === 'rbTaxi' ||
      kind === 'rbTakeoff' ||
      kind === 'rbLand' ||
      kind === 'rbLowPass' ||
      kind === 'rbHold' ||
      kind === 'rbCont'
    ) {
      body += ', Viper One.'
    }
    const text = speaker + ' · ' + body

    const msgClips: string[] = [kind]
    if (runway) msgClips.push(...runwayWords(runway, pilot))
    if (kind === 'takeoff') msgClips.push('wind')
    if (
      kind === 'rbTaxi' ||
      kind === 'rbTakeoff' ||
      kind === 'rbLand' ||
      kind === 'rbLowPass' ||
      kind === 'rbHold' ||
      kind === 'rbCont'
    ) {
      msgClips.push('pcall')
    }

    const isReq = kind.startsWith('req')
    const duration = clipDuration(msgClips, isReq ? 0.2 : pilot ? 0.4 : 0.6, isReq ? 2.2 : pilot ? 2.5 : 3.5)
    this.log.push({ kind, time, text, clips: msgClips, duration, ...(runway ? { runway } : {}) })
    this.next = Math.round((time + duration + 1) * 10) / 10
    this.queued = undefined
    this.recent[kind] = time
    if (kind === 'noticeTakeoff' || kind === 'noticeLand') this.noticed = true

    if (pilot) {
      this.openReadback = undefined
    } else if (!kind.startsWith('traffic')) {
      this.phase = kind
      const rbMap: Partial<Record<Kind, OpenReadback['kind']>> = {
        taxi: 'rbTaxi',
        takeoff: 'rbTakeoff',
        land: 'rbLand',
        lowpass: 'rbLowPass',
        hold: 'rbHold',
        cont: 'rbCont',
        around: 'rbAround',
      }
      const rbKind = rbMap[kind]
      if (rbKind) {
        const defaultUntil = Math.round((time + duration + 10) * 10) / 10
        this.openReadback = {
          kind: rbKind,
          runway,
          until: readbackLimit !== undefined ? Math.min(defaultUntil, readbackLimit) : defaultUntil,
          priority: true,
        }
      } else if (
        kind === 'position' ||
        kind === 'close' ||
        kind === 'end' ||
        kind === 'range' ||
        kind === 'hit' ||
        kind === 'clear' ||
        kind === 'depart' ||
        kind === 'welcome' ||
        kind === 'vacatedAck'
      ) {
        this.openReadback = {
          kind: 'roger',
          runway: '',
          until: Math.round((time + duration) * 10) / 10,
          priority: this.mode === 'formation' || this.mode === 'range',
        }
      } else {
        this.openReadback = undefined
      }
    }
    return duration
  }

  private transmitRequest(time: number, action: Prompt) {
    const req = action.kind as PendingTower['request']
    const duration = this.say(time, req, action.runway)
    if (req === 'reqVacate') this.needsVacate = false
    const reqTick = Math.round(time * 10)
    const delay = Math.round((1.0 + unitHash(this.seed, reqTick, requestSalts[req]) * 1.0) * 10) / 10
    const replyAt = Math.round((time + duration + delay) * 10) / 10
    this.pendingTower = { at: replyAt, request: req, runway: action.runway, reqTick }
    this.autoZone = undefined
  }

  private answerRequest(time: number, pending: PendingTower, sit: Situation) {
    this.pendingTower = undefined
    const rwy = pending.runway || sit.runway
    const salt = requestSalts[pending.request]
    if (pending.request === 'reqTaxi') {
      this.clearedTaxi = true
      this.say(time, 'taxi', rwy)
      return
    }
    if (pending.request === 'reqVacate') {
      this.needsVacate = false
      this.say(time, 'vacatedAck')
      return
    }
    if (pending.request === 'reqTakeoff') {
      if (unitHash(this.seed, pending.reqTick, salt + 17) < 0.3) {
        const wait = Math.round((8.0 + unitHash(this.seed, pending.reqTick, salt + 31) * 5.0) * 10) / 10
        const followAt = Math.round((time + wait) * 10) / 10
        this.pendingFollowUp = { at: followAt, kind: 'takeoff', runway: rwy, startedAt: time }
        this.say(time, 'hold', rwy, Math.round((followAt - 3.5) * 10) / 10)
        return
      }
      this.clearedTakeoff = true
      this.say(time, 'takeoff', rwy)
      return
    }
    if (pending.request === 'reqLand') {
      if (sit.before > 1800 && unitHash(this.seed, pending.reqTick, salt + 17) < 0.3) {
        const wait = Math.round((7.5 + unitHash(this.seed, pending.reqTick, salt + 31) * 4.5) * 10) / 10
        const followAt = Math.round((time + wait) * 10) / 10
        this.pendingFollowUp = { at: followAt, kind: 'land', runway: rwy, startedAt: time }
        this.say(time, 'cont', rwy, Math.round((followAt - 3.5) * 10) / 10)
        return
      }
      this.clearedLand = true
      this.say(time, 'land', rwy)
      return
    }
    if (pending.request === 'reqLowPass') {
      if (sit.before > 2200 && unitHash(this.seed, pending.reqTick, salt + 17) < 0.3) {
        const wait = Math.round((7.5 + unitHash(this.seed, pending.reqTick, salt + 31) * 4.5) * 10) / 10
        const followAt = Math.round((time + wait) * 10) / 10
        this.pendingFollowUp = { at: followAt, kind: 'lowpass', runway: rwy, startedAt: time }
        this.say(time, 'cont', rwy, Math.round((followAt - 3.5) * 10) / 10)
        return
      }
      this.clearedLowPass = true
      this.say(time, 'lowpass', rwy)
      return
    }
  }

  step(s: State, events?: readonly { type: string; time: number }[], empty = false) {
    // Last target ends the mission immediately. The result screen carries the final line.
    if (this.mode === 'range' && empty) {
      if (this.phase === 'clear') return
      this.say(s.time, 'clear')
      return
    }
    if (this.mode === 'training' || this.mode === 'germany') {
      if (!this.situation && s.time < 0.1) this.situation = this.inspect(s)
    }
    if (s.time + 1e-8 < this.tick / 10) return
    const time = Math.floor(s.time * 10 + 1e-7) / 10
    this.tick = Math.round(time * 10) + 1
    this.lastTime = time

    const landed = this.wasGrounded === false && s.grounded
    const airborne = this.wasGrounded === true && !s.grounded
    this.wasGrounded = s.grounded

    const sit = this.mode === 'training' || this.mode === 'germany' ? this.inspect(s) : undefined
    this.situation = sit

    if (sit) {
      if (landed) {
        this.pendingTower = undefined
        this.pendingFollowUp = undefined
        if (this.queued?.kind.startsWith('req')) this.queued = undefined
        if (sit.nearField) {
          this.transition = this.clearedLand || this.noticed ? 'welcome' : 'noticeLand'
          this.needsVacate = true
          this.postLanding = true
          this.landedAt = time
          this.landedRunway = sit.runway
        }
        this.clearedLand = false
        this.clearedLowPass = false
        this.clearedTakeoff = false
        this.clearedTaxi = false
        this.autoZone = undefined
      }
      if (airborne) {
        this.pendingTower = undefined
        this.pendingFollowUp = undefined
        if (this.queued?.kind.startsWith('req')) this.queued = undefined
        if (sit.near) {
          this.transition = this.clearedTakeoff || this.noticed ? 'depart' : 'noticeTakeoff'
        }
        this.clearedTaxi = false
        this.clearedTakeoff = false
        this.needsVacate = false
        this.postLanding = false
        this.autoZone = undefined
      }
      // Once vacated and later returning to runway/hold-short, post-landing lockout clears.
      if (this.postLanding && !this.needsVacate && sit.grounded && (sit.onSurface || sit.holdShort)) {
        this.postLanding = false
      }
      // Go-around or flying past the field resets approach clearances so a new clearance is possible.
      if (!s.grounded && !sit.approach && !sit.approachZone && !sit.lowPassZone) {
        if (
          this.clearedLand ||
          this.clearedLowPass ||
          this.phase === 'land' ||
          this.phase === 'around' ||
          this.phase === 'cont' ||
          this.phase === 'lowpass' ||
          this.pendingFollowUp?.kind === 'land' ||
          this.pendingFollowUp?.kind === 'lowpass'
        ) {
          this.clearedLand = false
          this.clearedLowPass = false
          this.recent.land = undefined
          this.recent.around = undefined
          if (this.pendingFollowUp?.kind !== 'takeoff') this.pendingFollowUp = undefined
          if (this.pendingTower?.request === 'reqLand' || this.pendingTower?.request === 'reqLowPass') {
            this.pendingTower = undefined
          }
          if (
            this.phase === 'land' ||
            this.phase === 'around' ||
            this.phase === 'cont' ||
            this.phase === 'lowpass'
          ) {
            this.phase = undefined
          }
        }
      }
      // Climbing out strongly during an approach also cancels pending approach follow-ups.
      if (!s.grounded && s.verticalSpeed > 4 && sit.altitude > 120 && this.clearedLand) {
        this.clearedLand = false
        this.recent.land = undefined
      }
      // Track continuous dwell time for delayed automatic clearances.
      const zone: Radio['autoZone'] =
        sit.approach && !this.clearedLand && !this.clearedLowPass && !this.pendingTower && !this.pendingFollowUp
          ? 'approach'
          : sit.grounded &&
              sit.onStrip &&
              !this.clearedTakeoff &&
              !this.postLanding &&
              !this.pendingTower &&
              !this.pendingFollowUp
            ? 'runway'
            : sit.grounded &&
                sit.nearField &&
                !sit.onSurface &&
                !sit.holdShort &&
                !this.clearedTaxi &&
                !this.clearedTakeoff &&
                !this.postLanding &&
                !this.pendingTower
              ? 'apron'
              : undefined
      if (zone !== this.autoZone) {
        this.autoZone = zone
        this.autoSince = time
      }
    }

    if (this.openReadback && time > this.openReadback.until) {
      this.openReadback = undefined
    }

    if (time < this.next) return

    const ready = (kind: Kind, seconds = 25) => time - (this.recent[kind] ?? -Infinity) >= seconds

    if (this.mode === 'formation') {
      if (time < 1) return
      const lead = leaderAt(time),
        goal = station(lead)
      if (time >= 175) {
        if (this.phase !== 'end') {
          this.say(time, 'end')
          return
        }
      } else if (Math.hypot(s.x - lead.x, s.y - lead.y, s.z - lead.z) < 33) {
        if (this.phase !== 'close' && ready('close', 12)) {
          this.say(time, 'close')
          return
        }
      } else if (
        time <= 170 &&
        Math.hypot(s.x - goal.x, s.y - goal.y, s.z - goal.z) < 18 &&
        this.phase !== 'position' &&
        ready('position', 15)
      ) {
        this.say(time, 'position')
        return
      }
    } else if (sit) {
      // 1. Safety warning always has top priority (beats readbacks, requests, and clearances).
      if (sit.unsafe) {
        if (this.phase !== 'around' && ready('around')) {
          this.pendingTower = undefined
          this.pendingFollowUp = undefined
          this.say(time, 'around')
          return
        }
      }

      // 2. Scheduled Tower response to a pilot request (1.0 - 2.0 s after pilot finishes).
      if (this.pendingTower && time + 1e-8 >= this.pendingTower.at) {
        this.answerRequest(time, this.pendingTower, sit)
        return
      }

      // 3. Scheduled automatic follow-up clearance after hold / continue approach (<= 15 s).
      if (this.pendingFollowUp) {
        const earlyApproach =
          (this.pendingFollowUp.kind === 'land' || this.pendingFollowUp.kind === 'lowpass') &&
          sit.before < 1200 &&
          sit.before > -200
        if (time + 1e-8 >= this.pendingFollowUp.at || earlyApproach) {
          const follow = this.pendingFollowUp
          this.pendingFollowUp = undefined
          if (follow.kind === 'takeoff') this.clearedTakeoff = true
          else if (follow.kind === 'land') this.clearedLand = true
          else if (follow.kind === 'lowpass') this.clearedLowPass = true
          this.say(time, follow.kind, follow.runway)
          return
        }
      }

      // 4. Queued pilot transmission (request or readback).
      if (this.queued) {
        const action = this.queued
        this.queued = undefined
        if (action.kind.startsWith('req')) {
          this.transmitRequest(time, action)
        } else {
          this.say(time, action.kind, action.runway)
        }
        return
      }

      // 5. Transitions: departure / friendly notice / landing welcome.
      if (s.grounded && sit.nearField && (this.transition === 'welcome' || this.transition === 'noticeLand')) {
        const tKind = this.transition
        this.transition = undefined
        if (ready(tKind)) {
          this.say(time, tKind)
          return
        }
      } else if (!s.grounded && (this.transition === 'depart' || this.transition === 'noticeTakeoff')) {
        const tKind = this.transition
        this.transition = undefined
        if (sit.near && ready(tKind)) {
          this.say(time, tKind)
          return
        }
      }

      // 6. Delayed automatic clearances when the player chooses not to call.
      if (this.autoZone === 'approach') {
        const dwell = time - this.autoSince
        if (
          dwell >= AUTO_LAND_DELAY &&
          this.phase !== 'land' &&
          this.phase !== 'around' &&
          ready('land')
        ) {
          this.clearedLand = true
          this.say(time, 'land', sit.runway)
          return
        }
      } else if (this.autoZone === 'runway') {
        if (
          time - this.autoSince >= AUTO_TAKEOFF_DELAY &&
          this.phase !== 'welcome' &&
          this.phase !== 'takeoff' &&
          ready('takeoff')
        ) {
          this.clearedTakeoff = true
          this.say(time, 'takeoff', sit.runway)
          return
        }
      } else if (this.autoZone === 'apron') {
        if (time - this.autoSince >= AUTO_TAXI_DELAY && !this.phase) {
          this.clearedTaxi = true
          this.say(time, 'taxi', sit.runway)
          return
        }
      }

      // 7. Ambient air traffic chatter (only when channel and procedures are idle).
      if (
        sit.near &&
        !this.queued &&
        !this.pendingTower &&
        !this.pendingFollowUp &&
        time >= this.traffic &&
        !sit.approach
      ) {
        this.traffic = time + 135
        this.say(time, ready('traffic', 200) ? 'traffic' : 'traffic2')
        return
      }
    }

    // Free flight shares the same targets, but remains active after the last hit.
    if (this.mode === 'range' || events) {
      if (this.mode === 'range' && time < 1) return
      if (empty && this.recent.clear === undefined) {
        this.say(time, 'clear')
        return
      }
      const inRange =
        this.mode === 'range' ||
        (!s.grounded && Math.hypot(s.x - rangeCenter.x, s.z - rangeCenter.z) < 2500)
      if (!empty && inRange && this.recent.range === undefined) {
        this.say(time, 'range')
        return
      }
      while (events && this.cursor < events.length && events[this.cursor].time <= time) {
        const event = events[this.cursor++]
        if (event.type === 'hit') this.hit = event.time
      }
      if (!empty && this.hit > (this.recent.hit ?? -Infinity) && time - this.hit < 4 && ready('hit', 8)) {
        this.say(time, 'hit')
        return
      }
    }

    if (this.queued) {
      const action = this.queued
      this.queued = undefined
      this.say(time, action.kind, action.runway)
    }
  }
}
