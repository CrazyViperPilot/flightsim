import type { ControlInput, FlightState } from '../contracts'
import type { WeaponHudState } from '../weapons/types'
import { checklist, lists, type List } from './checklists'
import { scan, type Contact, type Craft } from './radar'
import { mapView, nearest } from './scope'
import type { Ufc } from './ufc'

// Pages and keys of the two screens. Plain logic without rendering. Everything
// follows from the keys pressed and the states of the flight. The pages can turn
// displays, the steerpoint and the weapon selection, never the flight or the scoring.
//
// The 20 keys of a bezel count clockwise: 1–5 along the top from the left, 6–10 down
// the right, 11–15 along the bottom from the right and 16–20 up the left.

export const pages = ['HSD', 'SMS', 'FCR', 'ENG', 'ADI', 'SYS', 'CHKL'] as const
export type Page = (typeof pages)[number]
export const sides = ['left', 'right'] as const
export type Side = (typeof sides)[number]
/** Actions start with this, as in mfdL14, mfdRbrt+, mfdLcon- and mfdL:31 for a target. */
export const prefix: Record<Side, string> = { left: 'mfdL', right: 'mfdR' }
export const ranges = [2, 5, 10, 20, 40] as const

const titles: Record<Page, string> = {
  HSD: 'HSD · Karte',
  SMS: 'SMS · Waffen und Außenlasten',
  FCR: 'FCR · Radar',
  ENG: 'ENG · Triebwerk und Kraftstoff',
  ADI: 'ADI · Künstlicher Horizont',
  SYS: 'SYS · Systeme',
  CHKL: 'CHKL · Checklisten',
}
const swapKey = 15
const slotKeys = [14, 13, 12] as const
const menuKeys: Record<Page, number> = { HSD: 19, SMS: 18, FCR: 17, CHKL: 3, ENG: 7, ADI: 8, SYS: 9 }
const searches = [60, 30, 10] as const
const highest = 4

export type Softkey = {
  key: number
  /** On the screen, at most four letters. */
  text: string
  /** For the pilot, in German. */
  name: string
  lit?: boolean
  run(): void
}
export type Glance = {
  s: FlightState
  c: ControlInput
  weaponHud?: WeaponHudState
  /** All other aircraft in the air. Asked for at most twice a second. */
  traffic?: () => readonly Craft[]
  ground?: (x: number, z: number) => number
}
type Panel = {
  switches: Record<
    'leftMfd' | 'rightMfd' | 'orientation' | 'grid' | 'runway' | 'position' | 'landing',
    boolean
  >
  dials: { range: number; mfdLevel: number }
  ufc: Ufc
}
type Target = { id: string; name: string; u: number; v: number }

export function mfd({ switches, dials, ufc }: Panel) {
  const start = () => ({
    left: { slots: ['HSD', 'SMS', 'FCR'] as Page[], active: 0, menu: false },
    right: { slots: ['ENG', 'ADI', 'SYS'] as Page[], active: 0, menu: false },
  })
  let screens = start()
  let trim = { left: 0, right: 0 },
    contrast = { left: 2, right: 2 }
  let depressed = false
  let reach = 1,
    search = 0
  let list: List = 'T/O'
  let now: Glance | undefined
  let contacts: readonly Contact[] = []
  let chosen: string | undefined
  let scanned: number | undefined

  const on = (side: Side) => (side === 'left' ? switches.leftMfd : switches.rightMfd)
  const page = (side: Side) => screens[side].slots[screens[side].active]
  const shows = (side: Side, name: Page) => on(side) && !screens[side].menu && page(side) === name
  const clamp = (value: number, max = highest) => Math.max(0, Math.min(max, value))
  const brightness = (side: Side) => clamp(dials.mfdLevel + trim[side])
  const selected = () => contacts.find((contact) => contact.id === chosen)
  const view = () =>
    mapView(now?.s ?? { x: 0, z: 0, heading: 0 }, ranges[dials.range], switches.orientation, depressed)

  /** Puts a page on the active slot. Another slot that had it takes the old one. */
  function assign(side: Side, next: Page) {
    const old = page(side)
    for (const { slots } of Object.values(screens)) {
      const at = slots.indexOf(next)
      if (at >= 0) slots[at] = old
    }
    screens[side].slots[screens[side].active] = next
    screens[side].menu = false
  }
  function rangeKeys(at: number, what: string, set: (to: number) => void) {
    const keys: Softkey[] = []
    if (at < ranges.length - 1)
      keys.push({ key: 19, text: 'RNG+', name: what + ' größer', run: () => set(at + 1) })
    if (at > 0) keys.push({ key: 18, text: 'RNG−', name: what + ' kleiner', run: () => set(at - 1) })
    return keys
  }
  function rescan(change: () => void) {
    change()
    scanned = undefined
    look()
  }
  function next() {
    const at = contacts.findIndex((contact) => contact.id === chosen)
    chosen = contacts[(at + 1) % contacts.length].id
  }
  /** Keys of each page. A key is only listed while it changes something. */
  const own: Record<Page, () => Softkey[]> = {
    HSD: () => {
      const keys = rangeKeys(dials.range, 'Kartenbereich', (to) => (dials.range = to))
      if (ufc.steerpoint)
        keys.push({ key: 17, text: 'CLR', name: 'Wegpunkt abwählen', run: () => ufc.steerTo(0) })
      keys.push(
        {
          key: 7,
          text: depressed ? 'DEP' : 'CEN',
          name: depressed ? 'Flugzeug in die Mitte' : 'Mehr Sicht nach vorn',
          run: () => (depressed = !depressed),
        },
        {
          key: 8,
          text: switches.orientation ? 'N UP' : 'HDG',
          name: switches.orientation ? 'Flugrichtung nach oben' : 'Norden nach oben',
          run: () => (switches.orientation = !switches.orientation),
        },
        {
          key: 9,
          text: 'MAP',
          name: 'Geländekarte ' + (switches.grid ? 'aus' : 'an'),
          lit: switches.grid,
          run: () => (switches.grid = !switches.grid),
        },
      )
      return keys
    },
    SMS: () => {
      const weapon = ufc.weapons ? now?.weaponHud?.selected : undefined
      if (weapon === 'aim9x')
        return [{ key: 19, text: 'GUN', name: 'Bordkanone wählen', run: () => ufc.press('icpAG') }]
      if (weapon === 'gun')
        return [{ key: 18, text: 'AAM', name: 'AIM-9X wählen', run: () => ufc.press('icpAA') }]
      return []
    },
    FCR: () => {
      const keys = rangeKeys(reach, 'Radarreichweite', (to) => rescan(() => (reach = to)))
      keys.push({
        key: 17,
        text: 'AZ' + searches[search],
        name: 'Suchbereich umschalten',
        run: () => rescan(() => (search = (search + 1) % searches.length)),
      })
      if (contacts.length > (selected() ? 1 : 0))
        keys.push({ key: 7, text: 'NEXT', name: 'Nächsten Kontakt wählen', run: next })
      if (selected())
        keys.push({ key: 8, text: 'DROP', name: 'Kontakt abwählen', run: () => (chosen = undefined) })
      return keys
    },
    ENG: () => [],
    ADI: () => [],
    SYS: () => [],
    CHKL: () =>
      lists.flatMap((name, i) =>
        name === list
          ? []
          : [
              {
                key: 19 - i,
                text: name,
                name: 'Checkliste ' + ['Start', 'Landung', 'Waffeneinsatz'][i],
                run: () => (list = name),
              },
            ],
      ),
  }
  function keys(side: Side): Softkey[] {
    if (!on(side)) return []
    const screen = screens[side]
    const menu = pages.map((name): Softkey => ({
      key: menuKeys[name],
      text: name,
      name: titles[name],
      lit: name === page(side),
      run: () => assign(side, name),
    }))
    return [
      ...(screen.menu ? menu : own[page(side)]()),
      {
        key: swapKey,
        text: 'SWAP',
        name: 'Bildschirme tauschen',
        run: () => (screens = { left: screens.right, right: screens.left }),
      },
      ...screen.slots.map((name, i): Softkey => ({
        key: slotKeys[i],
        text: name,
        name: i !== screen.active ? titles[name] : screen.menu ? 'Menü schließen' : 'Menü aller Seiten',
        lit: i === screen.active,
        run() {
          screen.menu = i === screen.active && !screen.menu
          screen.active = i
        },
      })),
    ]
  }
  /** Whether a rocker can still go one step that way. */
  function adjustable(side: Side, rocker: 'brt' | 'con', by: 1 | -1) {
    const value = rocker === 'brt' ? brightness(side) : contrast[side]
    return on(side) && clamp(value + by) !== value
  }

  function targets(side: Side): Target[] {
    if (shows(side, 'FCR')) return contacts.map(({ id, name, u, v }) => ({ id, name, u, v }))
    if (!shows(side, 'HSD')) return []
    const map = view()
    return ufc.points.flatMap(({ number, name, x, z }) => {
      const [u, v] = map.project(x, z)
      return Math.hypot(u, v) > map.radius ? [] : [{ id: String(number), name, u, v }]
    })
  }

  /** Looks for other aircraft when the page is open or a contact is followed. */
  function look() {
    if (!now) return
    const wanted = chosen !== undefined || sides.some((side) => shows(side, 'FCR'))
    if (!wanted) {
      scanned = undefined
      return
    }
    const { time } = now.s
    if (scanned !== undefined && time >= scanned && time < scanned + 0.5) return
    scanned = time
    const area = { range: ranges[reach], azimuth: (searches[search] * Math.PI) / 180 }
    contacts = scan(now.s, now.traffic?.() ?? [], area, now.ground ?? (() => 0))
    if (!selected()) chosen = undefined
  }

  return {
    page,
    menu: (side: Side) => on(side) && screens[side].menu,
    shows,
    keys,
    adjustable,
    /** Steps from 0, dark, to 4. */
    brightness,
    /** Steps from 0 to 4, usually 2. */
    contrast: (side: Side) => contrast[side],
    get view() {
      return view()
    },
    get contacts() {
      return contacts
    },
    get selected() {
      return selected()
    },
    get radarRange() {
      return ranges[reach]
    },
    get azimuth() {
      return searches[search]
    },
    get list() {
      return list
    },
    checks: ({ s, c, weaponHud }: Glance) =>
      checklist(list, { s, c, switches, weaponHud, ils: ufc.landing, target: !!selected() }),
    /** The target next to a point of the scope, in pixels from its centre. */
    pick: (side: Side, u: number, v: number) => nearest(targets(side), u, v),
    /** Call it on every frame before the keys and the pictures are asked for. */
    update(glance: Glance) {
      now = glance
      look()
    },
    /** Everything on a screen that only a key or a switch changes. */
    signature(side: Side) {
      if (!on(side)) return 'off'
      const parts: unknown[] = [brightness(side), contrast[side], screens[side].menu]
      for (const { key, text, lit } of keys(side)) parts.push(key, text, lit)
      if (shows(side, 'HSD')) parts.push(dials.range, switches.runway)
      if (shows(side, 'FCR')) parts.push(reach, chosen)
      if (shows(side, 'CHKL')) parts.push(list)
      return parts.join()
    },
    /** Answers an action of a screen. False if it has no effect. */
    select(action: string) {
      const [, letter, rocker, step, key, id] =
        /^mfd([LR])(?:(brt|con)([+-])|(\d+)|:(.+))$/.exec(action) ?? []
      if (!letter) return false
      const side = letter === 'L' ? 'left' : 'right'
      if (rocker) {
        const by = step === '+' ? 1 : -1
        if (!adjustable(side, rocker as 'brt' | 'con', by)) return false
        if (rocker === 'con') contrast[side] += by
        else trim[side] = brightness(side) + by - dials.mfdLevel
        return true
      }
      if (key) {
        const softkey = keys(side).find((k) => k.key === Number(key))
        softkey?.run()
        return !!softkey
      }
      if (!targets(side).some((target) => target.id === id)) return false
      if (shows(side, 'HSD')) return ufc.steerTo(Number(id))
      chosen = id
      return true
    },
    reset() {
      screens = start()
      trim = { left: 0, right: 0 }
      contrast = { left: 2, right: 2 }
      depressed = false
      reach = 1
      search = 0
      list = 'T/O'
      contacts = []
      chosen = scanned = undefined
    },
  }
}
export type Mfd = ReturnType<typeof mfd>
