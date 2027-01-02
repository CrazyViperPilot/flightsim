import type { FlightState } from '../contracts'

// Up-front controls: what the keys do, the pages of the data display and the
// navigation behind them. Plain logic without rendering. Everything follows from
// the keys pressed and the states of the flight, never from the wall clock, and
// nothing in here reaches the flight model or the scoring.
// Positions are metres in world axes (X east, -Z north), angles radians.

export type Group = 'CITY' | 'AIRPORT' | 'SITE' | 'PLACE' | 'RING' | 'NAV' | 'TARGET' | 'MARK'
export type Place = { name: string; x: number; z: number; y?: number }
export type Steerpoint = Place & { number: number; group: Group }
/** Landing direction of a strip. The position is the threshold, the height that of the field. */
export type Runway = {
  name: string
  x: number
  z: number
  height: number
  heading: number
  length: number
}
/** What a mission offers to steer to. */
export type Plan = {
  /** Station on COM 1. */
  channel: string
  points: readonly Steerpoint[]
  runways: readonly Runway[]
  /** Position in two lines, by default metres from the origin. */
  position?(s: { x: number; z: number }): readonly string[]
}
export type Surroundings = {
  /** Height of the ground below the aircraft. */
  ground?: number
  /** Target of the compass while the pilot has chosen none. */
  auto?: Place
}

/** Every key with the name shown to the pilot. */
export const keys = {
  icpCom2: 'COM 2 · nicht verfügbar',
  icpIff: 'IFF · nicht verfügbar',
  icpList: 'LIST · weitere Seiten',
  icpAA: 'A-A · AIM-9X wählen',
  icpAG: 'A-G · Bordkanone wählen',
  icp1: '1 · T-ILS Landehilfe',
  icp2: '2 · ALOW Mindesthöhe',
  icp3: '3',
  icp4: '4 · STPT Wegpunkt',
  icp5: '5 · CRUS Reiseflug',
  icp6: '6 · TIME Flugzeit und Stoppuhr',
  icp7: '7 · MARK Position speichern',
  icp8: '8 · FIX Position',
  icp9: '9',
  icp0: '0 · M-SEL',
  icpRcl: 'RCL · Eingabe löschen',
  icpEntr: 'ENTR · Eingabe übernehmen',
  dcsUp: 'Vierwegeschalter · Feld hoch',
  dcsDown: 'Vierwegeschalter · Feld runter',
  dcsRtn: 'RTN · zurück zu CNI',
  dcsSeq: 'SEQ · umschalten',
  icpPrev: 'Wippe · zurück',
  icpNext: 'Wippe · vor',
}
export type Key = keyof typeof keys
export type Page =
  'CNI' | 'DATA' | 'LIST' | 'STPT' | 'ALOW' | 'BNGO' | 'CRUS' | 'TIME' | 'MARK' | 'T-ILS' | 'FIX'

const pages: Partial<Record<string, Page>> = {
  1: 'T-ILS',
  2: 'ALOW',
  4: 'STPT',
  5: 'CRUS',
  6: 'TIME',
  7: 'MARK',
  8: 'FIX',
}
const listed: Partial<Record<string, Page>> = { 2: 'BNGO', 3: 'DATA', 5: 'CRUS', 6: 'TIME', 8: 'FIX' }

const width = 24
const mile = 1852,
  feet = 0.3048,
  knot = 0.514444
const highest = 50000
/** Glide path of three degrees to a point 300 m behind the threshold. */
const glide = Math.PI / 60,
  touchdown = 300
/** Reach of the landing aid in metres, and to both sides in radians. */
const reach = 25 * mile,
  beam = (35 * Math.PI) / 180

const digits = (value: number) => String(Math.round(value))
/** Left and right part of a line, filled up to its width. */
const row = (left = '', right = '') =>
  (left.slice(0, width - right.length) + right.padStart(width - left.length)).slice(0, width)
const centred = (words: string) => row(' '.repeat(Math.floor((width - words.length) / 2)) + words)
const course = (radians: number) =>
  String(((Math.round((radians * 180) / Math.PI) % 360) + 360) % 360).padStart(3, '0') + '°'
function clock(seconds?: number) {
  if (seconds === undefined || !(seconds < 360000)) return '--:--:--'
  return [3600, 60, 1]
    .map((unit, i) => String(Math.floor(seconds / unit) % (i ? 60 : 100)).padStart(2, '0'))
    .join(':')
}
const gearWords = (position: number) =>
  position >= 0.95 ? 'GEAR DN' : position > 0.01 ? 'TRANSIT' : 'GEAR UP'

/** `capacity` is the fuel in pounds at a state of 1. */
export function ufc(capacity: number) {
  let plan: Plan = { channel: '', points: [], runways: [] }
  let now: FlightState | undefined
  let around: Surroundings = {}
  let page: Page = 'CNI'
  let version = 0
  let weapons = false

  let entry = '',
    invalid = false,
    /** RCL has just taken back a digit. */
    rubbed = false
  let second = false
  let notice: { text: string; from: number } | undefined
  let wanted: 'aim9x' | 'gun' | undefined

  let steer: Steerpoint | undefined
  let marks: Steerpoint[] = [],
    stored = 0,
    places = 0
  let alow = 0,
    floor = 0,
    bingoAt = 0
  let runway = 0,
    landing = false
  let watchFrom: number | undefined,
    watchHeld = 0
  /** Fuel once a second, for the consumption. */
  let burned: { time: number; fuel: number }[] = []

  const time = () => now?.time ?? 0
  const position = () => ({ x: now?.x ?? 0, z: now?.z ?? 0 })
  const all = () => [...plan.points, ...marks]
  const find = (number: number) => all().find((point) => point.number === number)

  function towards(place: { x: number; z: number }) {
    const { x, z } = position()
    return {
      bearing: Math.atan2(place.x - x, z - place.z),
      miles: Math.hypot(place.x - x, place.z - z) / mile,
    }
  }
  function nearest<T extends { x: number; z: number }>(places: readonly T[]) {
    let best: T | undefined
    for (const place of places) if (!best || towards(place).miles < towards(best).miles) best = place
    return best
  }

  type Field = { digits: number; value(): number; accept(value: number): boolean }
  const limit = (value: () => number, set: (v: number) => void, max: number): Field => ({
    digits: String(max).length,
    value,
    accept(v) {
      if (v < 0 || v > max) return false
      set(v)
      return true
    },
  })
  const fields: Partial<Record<Page, Field[]>> = {
    ALOW: [
      limit(
        () => alow,
        (v) => (alow = v),
        highest,
      ),
      limit(
        () => floor,
        (v) => (floor = v),
        highest,
      ),
    ],
    BNGO: [
      limit(
        () => bingoAt,
        (v) => (bingoAt = v),
        capacity,
      ),
    ],
    STPT: [
      {
        digits: 3,
        value: () => steer?.number ?? 0,
        accept(number) {
          const point = find(number)
          if (!point && number) return false
          steer = point
          return true
        },
      },
    ],
    'T-ILS': [
      {
        digits: 3,
        value: () => runway + 1,
        accept(number) {
          if (!plan.runways[number - 1]) return false
          runway = number - 1
          return (landing = true)
        },
      },
    ],
  }
  const field = () => fields[page]?.[second ? 1 : 0]

  function clear() {
    entry = ''
    invalid = rubbed = false
  }
  function open(next: Page) {
    clear()
    page = next
    second = false
    if (next !== 'T-ILS' || landing) return
    // Offer the closest runway that lies roughly ahead.
    const ahead = plan.runways.filter((r) => Math.cos(r.heading - (now?.heading ?? 0)) > 0)
    runway = Math.max(0, plan.runways.indexOf(nearest(ahead.length ? ahead : plan.runways)!))
  }
  const say = (text: string) => (notice = { text, from: time() })
  const missing = (name: string) => say(name + ' NOT AVAIL')

  function step(by: 1 | -1) {
    clear()
    if (page === 'TIME') {
      if (by < 0) {
        watchHeld = 0
        watchFrom = undefined
      } else startStop()
    } else if (page === 'ALOW' || page === 'BNGO') {
      const active = field()!
      const max = page === 'ALOW' ? highest : capacity
      active.accept(Math.min(max, Math.max(0, active.value() + by * 100)))
    } else if (page === 'T-ILS') {
      const count = plan.runways.length
      if (count) runway = (runway + by + count) % count
    } else {
      const points = all()
      const at = steer ? points.findIndex((p) => p.number === steer!.number) : by > 0 ? -1 : 0
      if (points.length) steer = points[(at + by + points.length) % points.length]
    }
  }
  function startStop() {
    if (watchFrom === undefined) watchFrom = time()
    else {
      watchHeld += time() - watchFrom
      watchFrom = undefined
    }
  }
  function sequence() {
    clear()
    if (page === 'CNI') open('DATA')
    else if (page === 'DATA') open('CNI')
    else if (page === 'T-ILS') landing = !landing && plan.runways.length > 0
    else if (page === 'STPT') {
      const groups = [...new Set(all().map((point) => point.group))]
      const group = groups[(steer ? groups.indexOf(steer.group) + 1 : 0) % groups.length]
      steer = nearest(all().filter((point) => point.group === group)) ?? steer
    } else missing('SEQ')
  }
  function enter() {
    if (page === 'TIME') return startStop()
    if (page === 'MARK') {
      const slot = stored++ % 9
      const { x, z } = position()
      const number = 91 + slot
      marks = marks.filter((mark) => mark.number !== number)
      marks.push({ number, name: 'MARK ' + (slot + 1), group: 'MARK', x, z })
      marks.sort((a, b) => a.number - b.number)
      places++
      return
    }
    const active = field()
    if (!active) return missing('ENTR')
    if (invalid) return
    invalid = !active.accept(entry ? Number(entry) : active.value())
    if (!invalid) clear()
  }
  const lastMark = () => (stored ? find(91 + ((stored - 1) % 9)) : undefined)
  function digit(key: string) {
    const active = field()
    if (active) {
      if (invalid) clear()
      rubbed = false
      if (entry.length < active.digits) entry += key
      return
    }
    if (page === 'MARK' && key === '0') {
      if (!stored) return missing('M-SEL')
      steer = lastMark()
      return
    }
    const next = (page === 'LIST' ? listed : pages)[key]
    if (next) open(next)
    else missing(key === '9' ? 'A-CAL' : key === '0' ? 'M-SEL' : key)
  }
  function recall() {
    if (!entry) return open('CNI')
    if (invalid || rubbed) return clear()
    entry = entry.slice(0, -1)
    rubbed = entry !== ''
  }
  function weapon(name: string, id: 'aim9x' | 'gun', label: string) {
    if (!weapons) return missing(name)
    wanted = id
    say(name + ' ' + label)
  }

  function press(action: string) {
    if (!Object.hasOwn(keys, action)) return false
    const key = action as Key
    version++
    notice = undefined
    switch (key) {
      case 'icpCom2':
        missing('COM 2')
        break
      case 'icpIff':
        missing('IFF')
        break
      case 'icpList':
        open('LIST')
        break
      case 'icpAA':
        weapon('A-A', 'aim9x', 'AIM-9X')
        break
      case 'icpAG':
        weapon('A-G', 'gun', 'GUN')
        break
      case 'icpRcl':
        recall()
        break
      case 'icpEntr':
        enter()
        break
      case 'dcsRtn':
        open('CNI')
        break
      case 'dcsSeq':
        sequence()
        break
      case 'dcsUp':
      case 'dcsDown':
        if (fields[page]?.[1]) {
          clear()
          second = !second
        } else step(key === 'dcsUp' ? 1 : -1)
        break
      case 'icpPrev':
        step(-1)
        break
      case 'icpNext':
        step(1)
        break
      default:
        digit(key.slice(3))
    }
    return true
  }

  /** Pounds per second over the last 20 seconds of flight. */
  function consumption() {
    const first = burned[0],
      last = burned.at(-1)
    if (!first || !last || last.time - first.time < 5) return undefined
    return (Math.max(0, first.fuel - last.fuel) * capacity) / (last.time - first.time)
  }
  function update(s: FlightState, surroundings: Surroundings = {}) {
    now = s
    around = surroundings
    if (notice && (s.time < notice.from || s.time >= notice.from + 2)) notice = undefined
    const last = burned.at(-1)
    if (last && (s.time < last.time || s.time > last.time + 5)) burned = []
    if (!burned.length || s.time >= last!.time + 1) {
      burned.push({ time: s.time, fuel: s.fuel })
      if (burned.length > 21) burned.shift()
    }
  }

  function approach() {
    const strip = landing ? plan.runways[runway] : undefined
    if (!strip) return undefined
    const { name, heading, length, height } = strip
    const x = position().x - strip.x,
      z = position().z - strip.z
    const right = x * Math.cos(heading) + z * Math.sin(heading)
    /** Metres still to fly to the threshold. */
    const out = z * Math.cos(heading) - x * Math.sin(heading)
    const miles = Math.hypot(x, z) / mile
    const offset = Math.atan2(right, out + length)
    const received = out + length > 0 && Math.hypot(x, z) < reach && Math.abs(offset) < beam
    const rest = out + touchdown
    return {
      name,
      heading,
      miles,
      /** Right of the centreline, seen from the far end. Undefined without a signal. */
      across: received ? offset : undefined,
      /** Above the glide path. */
      above: received && rest > 0 ? Math.atan2((now?.y ?? 0) - height, rest) - glide : undefined,
    }
  }
  /** What the other displays show of the entries. */
  function nav() {
    const flying = !!now && !now.grounded
    const altitude = now?.y ?? 0
    return {
      steer: steer && { ...steer, ...towards(steer) },
      ils: approach(),
      /** Limits in feet and pounds, 0 is off. */
      alow,
      floor,
      bingoAt,
      low:
        flying &&
        ((alow > 0 && around.ground !== undefined && altitude - around.ground < alow * feet) ||
          (floor > 0 && altitude < floor * feet)),
      bingo: !!now && bingoAt > 0 && now.fuel * capacity <= bingoAt,
    }
  }

  function screen() {
    const s = now
    const lines = Array<string>(5).fill(row())
    let marked: { line: number; start: number; length: number } | undefined
    const pounds = digits((s?.fuel ?? 0) * capacity) + ' LB'
    const altitude = digits((s?.y ?? 0) / feet) + ' FT'
    /** A line with a number that can be entered, its last digit before `unit`. */
    function input(line: number, title: string, unit: string, index = 0) {
      const { digits, value } = fields[page]![index]
      const active = index === (second ? 1 : 0)
      const hidden = invalid && Math.floor(time() * 3) % 2 === 1
      const shown =
        !active || !entry ? String(value() || (page === 'STPT' ? '' : 0)) : hidden ? '' : entry
      const end = width - unit.length
      lines[line] = row(title, shown.padStart(digits) + unit)
      if (active) marked = { line, start: end - digits, length: digits }
    }
    const target = steer ?? around.auto
    const way = target && towards(target)
    const distance = (gap: string) =>
      way ? course(way.bearing) + (way.miles.toFixed(1) + gap + 'NM').padStart(8 + gap.length) : ''
    const seconds =
      way && s && s.speed > 30 * knot ? Math.round((way.miles * mile) / s.speed) : undefined
    const number = steer ? String(steer.number) : target ? 'AUTO' : 'AUTO --'
    switch (page) {
      case 'CNI':
        lines[0] = row('COM1 ' + plan.channel, 'STPT ' + number.padStart(4))
        lines[1] = row(target?.name.slice(0, 11), distance(''))
        lines[2] = row('TIME ' + clock(time()))
        lines[3] = row(
          'HDG ' + course(s?.heading ?? 0),
          landing ? 'ILS ' + plan.runways[runway].name : '',
        )
        lines[4] = row(
          alow ? 'AL ' + alow : floor ? 'MSL ' + floor : '',
          bingoAt ? 'BNGO ' + bingoAt : '',
        )
        break
      case 'DATA':
        lines[0] = centred('DATA')
        lines[1] = row('SPEED', digits((s?.speed ?? 0) / knot) + ' KT')
        lines[2] = row('ALT', altitude)
        lines[3] = row('FUEL', pounds)
        lines[4] = row(gearWords(s?.gearPosition ?? 0), (s?.g ?? 1).toFixed(1) + ' G')
        break
      case 'LIST':
        lines[0] = centred('LIST')
        lines[1] = row('2 BNGO', '3 DATA     ')
        lines[2] = row('5 CRUS', '6 TIME     ')
        lines[3] = row('8 FIX')
        lines[4] = row('RTN  CNI')
        break
      case 'STPT': {
        const typed = entry ? find(Number(entry)) : undefined
        input(0, 'STPT ' + (entry ? (typed?.group ?? '') : (steer?.group ?? 'AUTO')), '')
        if (entry) lines[1] = row(typed?.name ?? (Number(entry) ? 'UNKNOWN' : 'AUTO'))
        else {
          lines[1] = row(target?.name ?? 'NONE SELECTED')
          lines[2] = row(distance(' '))
          lines[3] = row('ETE ' + clock(seconds))
        }
        lines[4] = row('SEQ  NEXT GROUP')
        break
      }
      case 'ALOW':
        lines[0] = centred('ALOW')
        input(1, 'AGL FLOOR', ' FT', 0)
        input(2, 'MSL FLOOR', ' FT', 1)
        lines[3] = row(
          'NOW',
          around.ground === undefined || !s ? '' : digits((s.y - around.ground) / feet) + ' FT AGL',
        )
        lines[4] = row('', altitude + ' MSL')
        break
      case 'BNGO':
        lines[0] = centred('BINGO')
        input(1, 'SET', ' LB')
        lines[2] = row('TOTAL', pounds)
        lines[4] = row('0 ENTR  OFF')
        break
      case 'CRUS': {
        const flow = consumption()
        const left =
          seconds === undefined || flow === undefined
            ? undefined
            : Math.max(0, (s?.fuel ?? 0) * capacity - flow * seconds)
        lines[0] = row('CRUS', 'STPT ' + number.padStart(4))
        lines[1] = row(target?.name ?? 'NONE SELECTED')
        lines[2] = row('DIST', way ? way.miles.toFixed(1) + ' NM' : '---- NM')
        lines[3] = row('ETE', clock(seconds))
        lines[4] = row('FUEL AT STPT', (left === undefined ? '----' : digits(left)) + ' LB')
        break
      }
      case 'TIME':
        lines[0] = centred('TIME')
        lines[1] = row('FLIGHT', clock(time()))
        lines[2] = row(
          watchFrom === undefined ? 'HACK' : 'HACK  RUN',
          clock(watchHeld + (watchFrom === undefined ? 0 : Math.max(0, time() - watchFrom))),
        )
        lines[4] = row('PREV RESET', 'NEXT START')
        break
      case 'MARK': {
        const last = lastMark()
        const [north, east] = where()
        lines[0] = row('MARK', String(91 + (stored % 9)))
        lines[1] = row(north)
        lines[2] = row(east)
        lines[3] = row(last ? last.number + ' STORED' : 'ENTR  STORE', last ? '0  STEER TO' : '')
        lines[4] = row(
          last ? 'ENTR  NEXT' : '',
          last && steer?.number === last.number ? 'STPT ' + last.number : '',
        )
        break
      }
      case 'T-ILS': {
        const strip = plan.runways[runway]
        input(0, 'T-ILS ' + (landing ? 'ON' : 'OFF'), '')
        const shown = entry ? plan.runways[Number(entry) - 1] : strip
        lines[1] = row(shown?.name ?? 'UNKNOWN', shown && 'CRS ' + course(shown.heading))
        if (shown) lines[2] = row('DIST', towards(shown).miles.toFixed(1) + ' NM')
        const aid = approach()
        if (aid && !entry) lines[3] = row(aid.across === undefined ? 'NO SIGNAL' : 'SIGNAL OK')
        lines[4] = row(landing ? 'SEQ  OFF' : 'ENTR  ON')
        break
      }
      case 'FIX': {
        const [north, east] = where()
        lines[0] = centred('FIX')
        lines[1] = row(north)
        lines[2] = row(east)
        lines[3] = row('ALT', altitude)
        lines[4] = row('HDG', course(s?.heading ?? 0))
        break
      }
    }
    if (notice) lines[4] = centred(notice.text)
    return { lines, field: marked, invalid, notice: !!notice }
  }
  function where() {
    const { x, z } = position()
    return plan.position?.({ x, z }) ?? ['EAST  ' + digits(x) + ' M', 'NORTH ' + digits(0 - z) + ' M']
  }

  /** Back to the start page. Keeps everything that has been entered. */
  function home() {
    version++
    notice = undefined
    open('CNI')
  }
  function reset() {
    places++
    home()
    now = undefined
    around = {}
    wanted = steer = watchFrom = undefined
    marks = []
    burned = []
    stored = alow = floor = bingoAt = runway = watchHeld = 0
    landing = false
  }
  return {
    press,
    update,
    nav,
    screen,
    home,
    reset,
    /** Sets what the mission offers and drops all entries. */
    load(next: Plan) {
      plan = next
      reset()
    },
    /** Chooses a steerpoint by its number, 0 for none. False if there is no such point. */
    steerTo(number: number) {
      const point = find(number)
      if (number && !point) return false
      version++
      steer = point
      return true
    },
    /** Everything that can be steered to, marks of the pilot included. */
    get points() {
      return all()
    },
    /** Changes with the list of points. */
    get places() {
      return places
    },
    get steerpoint() {
      return steer
    },
    /** Whether the landing aid is on. */
    get landing() {
      return landing
    },
    /** The weapon picked with A-A or A-G since the last call. */
    takeWeapon() {
      const id = wanted
      wanted = undefined
      return id
    },
    /** Whether the mission carries weapons. */
    get weapons() {
      return weapons
    },
    set weapons(on: boolean) {
      weapons = on
    },
    get page() {
      return page
    },
    /** Counts the keys, so a display can follow each of them at once. */
    get version() {
      return version
    },
  }
}
export type Ufc = ReturnType<typeof ufc>
export type Navigation = ReturnType<Ufc['nav']>
