import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cluster } from '../src/cockpit/displays'
import { sampleState } from '../src/cockpit/inspection'
import type { Page } from '../src/cockpit/pages'
import type { Scene } from '../src/cockpit/refresh'
import { flightPlan } from '../src/cockpit/waypoints'
import { neutral } from '../src/contracts'
import type { WeaponHudState } from '../src/weapons/types'

vi.mock('../src/world/height', async (original) => ({
  ...(await original<object>()),
  terrainHeight: () => 0,
}))

// What the screens write, with the size of the letters, and the images they copy.
let words: { text: string; size: number }[] = []
let copies = 0,
  canvases = 0
beforeEach(() => {
  words = []
  copies = canvases = 0
  vi.stubGlobal('document', {
    createElement() {
      canvases++
      const canvas = { width: 0, height: 0 }
      const own: Record<string, unknown> = {}
      const ctx = new Proxy(own, {
        get(_, key: string) {
          if (key in own) return own[key]
          if (key === 'canvas') return canvas
          if (key === 'drawImage') return () => copies++
          if (key === 'fillText')
            return (text: string) => words.push({ text, size: parseInt(String(own.font).slice(5)) })
          if (key === 'createImageData')
            return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          return () => ({ addColorStop() {} })
        },
      })
      return Object.assign(canvas, { getContext: () => ctx })
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

const keyOf: Record<Page, number> = { FCR: 19, ENG: 18, ADI: 17, CHKL: 3, SMS: 7, HSD: 8, SYS: 9 }
const hud = (selected: 'gun' | 'aim9x', missileAmmo: number) =>
  ({
    selected,
    gunAmmo: 321,
    missileAmmo,
    ammo: selected === 'gun' ? 321 : missileAmmo,
  }) as WeaponHudState
function screens(more: Partial<Scene> = {}) {
  const panel = cluster()
  const { controls } = panel
  controls.ufc.load(flightPlan(0))
  const scene: Scene = {
    s: { ...sampleState(), x: 0, z: 9000, heading: 0 },
    c: neutral(),
    ground: () => 0,
    ...more,
  }
  const [, left] = panel.displays
  const refresh = () => {
    controls.ufc.update(scene.s)
    scene.nav = controls.ufc.nav()
    controls.mfd.update(scene)
  }
  refresh()
  return {
    panel,
    controls,
    scene,
    left,
    refresh,
    show(page: Page) {
      while (!controls.mfd.menu('left')) controls.select('mfdL14')
      controls.select('mfdL' + keyOf[page])
      refresh()
      words = []
      left.paint(scene)
      return words.map((w) => w.text)
    },
  }
}

it('every page names itself and writes in letters that stay legible', () => {
  const drone = { id: 'd', name: 'DRONE 1', x: 0, y: 1500, z: 6000, speed: 100 }
  const { show, controls, scene, refresh, left } = screens({
    weaponHud: hud('gun', 2),
    traffic: () => [drone],
  })
  controls.ufc.weapons = true
  for (const page of ['HSD', 'SMS', 'FCR', 'ENG', 'ADI', 'SYS', 'CHKL'] as const) {
    const text = show(page)
    expect(text).toEqual(expect.arrayContaining(['SWAP', page]))
    for (const { text, size } of words) expect(size, page + text).toBeGreaterThanOrEqual(20)
    for (const { text: label } of controls.mfd.keys('left')) expect(text).toContain(label)
  }
  controls.select('mfdL14')
  refresh()
  words = []
  left.paint(scene)
  expect(words.map((w) => w.text)).toEqual(expect.arrayContaining(['MENU', 'HSD', 'CHKL']))
})
it('shows the loaded missiles, the ammunition and the active weapon', () => {
  const a = screens({ weaponHud: hud('gun', 2) })
  a.controls.ufc.weapons = true
  const gun = a.show('SMS')
  expect(gun).toContain('321')
  expect(gun.filter((t) => t === 'AIM-9X')).toHaveLength(2)
  a.scene.weaponHud = hud('aim9x', 1)
  const one = a.show('SMS')
  expect(one.filter((t) => t === 'AIM-9X')).toHaveLength(1)
  expect(one.some((t) => /AIM-9X +1 LEFT/.test(t))).toBe(true)
})
it('says so when the mission has no weapons', () => {
  const text = screens().show('SMS')
  expect(text).toContain('NO WEAPONS')
  expect(text.some((t) => /AIM|321|510/.test(t))).toBe(false)
})
it('gives distance, height and speed of the selected contact', () => {
  const a = screens({
    traffic: () => [{ id: 'd', name: 'DRONE 1', x: 0, y: 1500, z: 9000 - 1852 * 2, speed: 100 }],
  })
  expect(a.show('FCR')).toContain('1 CONTACT')
  a.controls.select('mfdL7')
  const text = a.show('FCR').join(' ')
  expect(text).toMatch(/DRONE 1/)
  expect(text).toMatch(/2\.0 NM/)
  expect(text).toMatch(/4921 FT/)
  expect(text).toMatch(/194 KT/)
})
it('draws the map anew only after a longer way or a change', () => {
  const { left, scene, controls, refresh, show } = screens()
  show('HSD')
  const fly = (metres: number) => {
    scene.s = { ...scene.s, z: scene.s.z - metres }
    refresh()
    copies = 0
    left.paint(scene)
    return copies
  }
  const usual = fly(50)
  expect(fly(50)).toBe(usual)
  expect(fly(200)).toBe(usual)
  // The chart itself is copied once more.
  expect(fly(20000)).toBe(usual + 1)
  expect(fly(50)).toBe(usual)
  controls.select('mfdL19')
  expect(fly(0)).toBe(usual + 2)
})
it('creates all canvases in advance', () => {
  const a = screens()
  const before = canvases
  for (const page of ['HSD', 'SMS', 'FCR', 'ADI', 'CHKL'] as const) a.show(page)
  expect(canvases).toBe(before)
})
it('changes its content with the picture only', () => {
  const a = screens({ weaponHud: hud('gun', 2), traffic: () => [] })
  a.controls.ufc.weapons = true
  for (const page of ['SMS', 'FCR', 'CHKL', 'SYS'] as const) {
    a.show(page)
    const before = a.left.content(a.scene)
    a.scene.s = { ...a.scene.s, x: a.scene.s.x + 40, heading: a.scene.s.heading + 0.1 }
    a.refresh()
    expect(a.left.content(a.scene), page).toBe(before)
  }
  a.show('SMS')
  const before = a.left.content(a.scene)
  a.scene.weaponHud = hud('gun', 1)
  expect(a.left.content(a.scene)).not.toBe(before)
})
