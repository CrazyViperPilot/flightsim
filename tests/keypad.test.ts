import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { cluster, hud } from '../src/cockpit/displays'
import { avionics } from '../src/cockpit/avionics'
import { instruments } from '../src/cockpit/dataEntry'
import { closeUp, closeUpPose } from '../src/cockpit/closeUp'
import { sampleState } from '../src/cockpit/inspection'
import { readings } from '../src/cockpit/signals'
import { bearingTo, hidden } from '../src/cockpit/gauges'
import { keys } from '../src/cockpit/ufc'
import { flightPlan } from '../src/cockpit/waypoints'
import { neutral, type FlightState } from '../src/contracts'
import { fitCockpit } from '../src/xr/fit'
import { builtCockpit } from './support/cockpitStub'

vi.mock('../src/world/height', async (original) => ({
  ...(await original<object>()),
  terrainHeight: () => 0,
}))

const cockpit = builtCockpit()
const actions = ['com1', ...Object.keys(keys)]
const pads = cockpit.buttons.filter((b) => actions.includes(b.userData.action)) as T.Mesh[]
const eyes = [new T.Vector3(), new T.Vector3(0, 0.056, 0)]
const ray = new T.Raycaster()
const from = (origin: T.Vector3, target: T.Vector3) => {
  ray.set(origin, target.clone().sub(origin).normalize())
  return ray.intersectObjects(cockpit.buttons, false)[0]?.object.userData.action
}
const box = (pad: T.Mesh) => {
  pad.geometry.computeBoundingBox()
  return pad.geometry.boundingBox!.clone().translate(pad.position)
}

beforeEach(() => {
  cockpit.reset(flightPlan(0))
  fitCockpit(cockpit, new T.Group(), undefined)
  cockpit.root.updateMatrixWorld(true)
})

describe('touch fields of the keypad', () => {
  it('exist once for every key and carry a name', () => {
    expect(pads.map((p) => p.userData.action).sort()).toEqual([...actions].sort())
    for (const pad of pads) expect(pad.userData.label).toMatch(/\S/)
  })
  it('measure at least 4.5 cm both ways in the headset at 75 %', () => {
    for (const pad of pads) {
      const size = box(pad).getSize(new T.Vector3())
      expect(size.x * 0.75, pad.userData.action).toBeGreaterThanOrEqual(0.045)
      expect(size.y * 0.75, pad.userData.action).toBeGreaterThanOrEqual(0.045)
    }
  })
  it('never overlap each other or any other control', () => {
    const area = new T.Box3()
    for (const pad of pads) area.union(box(pad))
    const { min, max } = area
    for (let u = 0.5; u < 60; u++)
      for (let v = 0.5; v < 40; v++) {
        // Off the shared edges of the four-way switch.
        const x = min.x + ((max.x - min.x) * (u + 0.13)) / 60.5,
          y = min.y + ((max.y - min.y) * (v + 0.07)) / 40.5
        ray.set(new T.Vector3(x, y, -0.5), new T.Vector3(0, 0, -1))
        ray.far = 0.3
        const hits = ray.intersectObjects(cockpit.buttons, false)
        expect(new Set(hits.map((h) => h.object)).size, `${x} ${y}`).toBe(1)
      }
    ray.far = Infinity
  })
  it('answer from the seat, in every size and from a hand in front of them', () => {
    for (const cockpitScale of [0.6, 0.75, 1])
      for (const [seatForward, seatHeight] of [
        [0, 0],
        [0.1, 0.1],
        [-0.1, -0.1],
        [0.1, -0.1],
      ]) {
        fitCockpit(cockpit, new T.Group(), { cockpitScale, seatForward, seatHeight })
        cockpit.root.updateMatrixWorld(true)
        for (const pad of pads) {
          const centre = pad.getWorldPosition(new T.Vector3())
          const hand = cockpit.root.localToWorld(new T.Vector3(0.1, -0.3, -0.3))
          for (const origin of [...eyes, hand]) expect(from(origin, centre)).toBe(pad.userData.action)
        }
      }
  })
  it('are not hidden from the pilot by any part of the cockpit', () => {
    for (const pad of pads)
      for (const eye of eyes) {
        ray.set(eye, pad.position.clone().sub(eye).normalize())
        const hit = ray.intersectObject(cockpit.root, true).find(({ object }) => {
          const { material } = object as T.Mesh<T.BufferGeometry, T.Material>
          return material.visible && !material.transparent
        })
        expect(hit!.distance - pad.position.distanceTo(eye), pad.userData.action).toBeGreaterThan(-0.012)
      }
  })
})

describe('highlight', () => {
  const drawn = () => {
    const meshes: T.Object3D[] = []
    cockpit.root.traverseVisible((o) => {
      if (o instanceof T.Mesh && o.material.visible) meshes.push(o)
    })
    return meshes
  }
  it('costs one draw while a key is aimed at and none otherwise', () => {
    const idle = drawn().length
    for (const pad of pads) {
      cockpit.hover(pad)
      const extra = drawn().filter((o) => o.name === 'Key highlight') as T.Mesh[]
      expect(extra).toHaveLength(1)
      expect(drawn()).toHaveLength(idle + 1)
      // On the key, and not beyond its own field.
      extra[0].geometry.computeBoundingBox()
      const glow = extra[0].geometry.boundingBox!.clone().translate(extra[0].position)
      glow.min.z = glow.max.z = box(pad).min.z
      expect(box(pad).expandByScalar(1e-6).containsBox(glow), pad.userData.action).toBe(true)
    }
    cockpit.hover(undefined)
    expect(drawn()).toHaveLength(idle)
  })
  it('stays off controls that are not part of the keypad', () => {
    cockpit.hover(pads[0])
    cockpit.hover(cockpit.buttons.find((b) => b.userData.action === 'gear'))
    expect(drawn().some((o) => o.name === 'Key highlight')).toBe(false)
  })
})

it('fits into the close-up between the buttons and the flight data of the page', () => {
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [844, 390],
    [390, 844],
    [800, 540],
  ]) {
    const pose = closeUpPose(width / height, height)
    const camera = new T.PerspectiveCamera(pose.fov, width / height, 0.05, 10)
    camera.position.copy(pose.position)
    camera.quaternion.copy(pose.rotation)
    camera.updateMatrixWorld()
    // Not behind the seat.
    expect(pose.position.z).toBeLessThan(0)
    const corners = pads.flatMap((pad) => {
      const { min, max } = box(pad)
      return [min, max]
    })
    for (const x of [0.28, 0.49])
      for (const y of [-0.168, -0.096]) corners.push(new T.Vector3(x, y, -0.674))
    for (const corner of corners) {
      const { x, y } = corner.clone().project(camera)
      const name = `${width} × ${height}: ${corner.toArray()}`
      expect(Math.abs(x), name).toBeLessThan(0.99)
      const row = ((1 - y) / 2) * height
      expect(row, name).toBeGreaterThan(60)
      expect(row, name).toBeLessThan(height - 33)
    }
    for (const pad of pads) expect(from(camera.position, pad.position)).toBe(pad.userData.action)
  }
})

it('moves the camera closer and gives it back exactly', () => {
  const camera = new T.PerspectiveCamera(64, 390 / 844)
  const near = closeUp(camera)
  const frame = () => {
    camera.position.set(0, 0.056, 0)
    camera.rotation.set(-0.16, 0.3, 0, 'YXZ')
    near.apply(0.1, 844)
    return [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov]
  }
  const usual = frame()
  near.view = 'keypad'
  const first = frame()
  expect(first).not.toEqual(usual)
  for (let i = 0; i < 3; i++) frame()
  const { position, fov } = closeUpPose(390 / 844, 844)
  expect(camera.position.distanceTo(position)).toBeLessThan(1e-9)
  expect(camera.fov).toBeCloseTo(fov, 9)
  near.view = undefined
  for (let i = 0; i < 3; i++) frame()
  expect(frame()).toEqual(usual)
  near.view = 'keypad'
  frame()
  near.reset()
  expect(camera.fov).toBe(64)
  expect(frame()).toEqual(usual)
})

describe('what the displays make of it', () => {
  const words: string[] = []
  beforeEach(() => {
    words.length = 0
    vi.stubGlobal('document', {
      createElement() {
        const own: Record<string, unknown> = {}
        const canvas = {}
        const context = new Proxy(own, {
          get(_, key: string) {
            if (key in own) return own[key]
            if (key === 'canvas') return canvas
            if (key === 'fillText') return (word: string) => words.push(word)
            if (key === 'createImageData')
              return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
            return () => ({ addColorStop() {} })
          },
        })
        return Object.assign(canvas, { getContext: () => context })
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const s: FlightState = { ...sampleState(), x: 0, z: 9000, y: 500, heading: 0, grounded: false }
  const setup = (controls = avionics()) => {
    controls.ufc.load(flightPlan(0))
    controls.ufc.update(s, { ground: 20 })
    return controls
  }
  const press = (controls: ReturnType<typeof avionics>, ...list: string[]) => {
    for (const key of list) expect(controls.select(key)).toBe(true)
  }
  const enter = (controls: ReturnType<typeof avionics>, page: string, digits: string) =>
    press(controls, 'dcsRtn', page, ...[...digits].map((d) => 'icp' + d), 'icpEntr')

  it('HUD adds nothing before the first entry', () => {
    const controls = setup()
    const { display } = hud(controls)
    display.paint({ s })
    const plain = [...words]
    words.length = 0
    display.paint({ s, nav: controls.ufc.nav() })
    expect(words).toEqual(plain)
    expect(display.content({ s, nav: controls.ufc.nav() })).toBe(display.content({ s }))
  })
  it('HUD shows the chosen steerpoint with course and distance', () => {
    const controls = setup()
    enter(controls, 'icp4', '2')
    const { display } = hud(controls)
    display.paint({ s, nav: controls.ufc.nav() })
    expect(words).toContain('BRIDGE')
    expect(words.some((w) => /^\d{3}° +7\.\dNM$/.test(w))).toBe(true)
  })
  it('HUD flashes ALOW and BINGO below the limits', () => {
    const controls = setup()
    enter(controls, 'icp2', '5000')
    press(controls, 'icpList')
    for (const key of ['icp2', 'icp3', 'icp8', 'icp0', 'icp0', 'icpEntr']) press(controls, key)
    const { display } = hud(controls)
    const on = new Set<boolean>(),
      contents = new Set<string>()
    for (let i = 0; i < 10; i++) {
      const at = { ...s, time: i / 10 }
      controls.ufc.update(at, { ground: 20 })
      const scene = { s: at, nav: controls.ufc.nav() }
      words.length = 0
      display.paint(scene)
      contents.add(display.content(scene))
      expect(words.includes('ALOW')).toBe(words.includes('BINGO'))
      expect(words).toContain('AL 5000')
      on.add(words.includes('ALOW'))
    }
    expect([...on].sort()).toEqual([false, true])
    expect(contents.size).toBe(2)
  })
  it('HUD names the landing aid', () => {
    const controls = setup()
    press(controls, 'icp1', 'icpEntr')
    const { display } = hud(controls)
    display.paint({ s, nav: controls.ufc.nav() })
    expect(words).toContain('ILS RWY 36')
  })
  it('HSD and HSI follow the chosen steerpoint, ahead of ring and runway', () => {
    const panel = cluster()
    const controls = setup(panel.controls)
    const gate: [number, number, number] = [0, 350, -1600]
    const scene = () => ({ s, c: neutral(), gate, nav: controls.ufc.nav() })
    const [, left] = panel.displays
    controls.mfd.update(scene())
    expect(readings(scene(), controls).bearing).toBeCloseTo(bearingTo(s, { x: 0, z: -1600 }).angle)
    const before = left.content(scene())
    enter(controls, 'icp4', '25')
    const { x, z } = controls.ufc.nav().steer!
    expect(readings(scene(), controls).bearing).toBeCloseTo(bearingTo(s, { x, z }).angle)
    expect(left.content(scene())).not.toBe(before)
    left.paint(scene())
    expect(words.some((w) => w.startsWith('NAV 5'))).toBe(true)
  })
  it('HSI has no target in Germany until one is chosen', () => {
    const controls = setup()
    controls.ufc.load(flightPlan(7))
    controls.ufc.update(s)
    const scene = () => ({ s, c: neutral(), germany: {} as HTMLImageElement, nav: controls.ufc.nav() })
    expect(readings(scene(), controls).bearing).toBe(hidden)
    press(controls, 'icpNext')
    expect(readings(scene(), controls).bearing).not.toBe(hidden)
  })
  it('DED shows the five lines and redraws for a key, not for an equal picture', () => {
    const controls = setup()
    const kit = { part() {}, box() {} } as unknown as Parameters<typeof instruments>[0]
    const { display, tex } = instruments(kit, controls)
    const { width, height } = tex.image as HTMLCanvasElement
    expect(width * height).toBeLessThanOrEqual(1024 * 320)
    expect(display.interval).toBeGreaterThanOrEqual(0.09)
    const scene = { s, c: neutral() }
    const settings = display.settings(scene)
    expect(display.settings(scene)).toBe(settings)
    press(controls, 'icp5')
    expect(display.settings(scene)).not.toBe(settings)
    display.paint(scene)
    expect(words).toContain('CRUS')
  })
  it('RESET returns to CNI and keeps the entries, a restart clears them', () => {
    const controls = setup()
    enter(controls, 'icp2', '700')
    controls.select('restore')
    expect(controls.ded).toBe('CNI')
    expect(controls.ufc.nav().alow).toBe(700)
    controls.select('icpNext')
    cockpit.select('icpNext')
    expect(cockpit.controls.ufc.nav().steer).toBeDefined()
    cockpit.reset()
    expect(cockpit.controls.ufc.nav().steer).toBeUndefined()
  })
})
