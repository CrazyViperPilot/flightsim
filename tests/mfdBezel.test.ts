import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { bezelSpot, labelSpot } from '../src/cockpit/bezels'
import { closeUp, closeUpPose } from '../src/cockpit/closeUp'
import { sampleState } from '../src/cockpit/inspection'
import { pages, prefix, sides, type Page } from '../src/cockpit/pages'
import { perMetre, rise } from '../src/cockpit/scope'
import { flightPlan } from '../src/cockpit/waypoints'
import { neutral } from '../src/contracts'
import { fitCockpit } from '../src/xr/fit'
import { builtCockpit } from './support/cockpitStub'

const cockpit = builtCockpit()
const { mfd } = cockpit.controls
const eyes = [new T.Vector3(), new T.Vector3(0, 0.056, 0)]
const ray = new T.Raycaster()
const state = { ...sampleState(), x: 0, z: 9000, heading: 0 }
const traffic = () => [{ id: 'a', name: 'A', x: 0, y: state.y, z: 5000, speed: 100 }]
const at = (origin: T.Vector3, target: T.Vector3) => {
  ray.set(origin, target.clone().sub(origin).normalize())
  return cockpit.aim(ray)
}
const live = () => cockpit.buttons.filter((b) => b.userData.screen && b.layers.mask) as T.Mesh[]
const box = (pad: T.Mesh) => {
  pad.geometry.computeBoundingBox()
  return pad.geometry.boundingBox!.clone().translate(pad.position)
}
const keyOf: Record<Page, number> = { FCR: 19, ENG: 18, ADI: 17, CHKL: 3, SMS: 7, HSD: 8, SYS: 9 }
const update = () =>
  cockpit.update(state, neutral(), false, undefined, undefined, undefined, () => 0, traffic)
function open(page: Page) {
  while (!mfd.menu('left')) cockpit.select('mfdL14')
  cockpit.select('mfdL' + keyOf[page])
  update()
}

beforeEach(() => {
  vi.stubGlobal('document', {})
  cockpit.reset(flightPlan(0))
  fitCockpit(cockpit, new T.Group(), undefined)
  cockpit.root.updateMatrixWorld(true)
  update()
})
afterEach(() => vi.unstubAllGlobals())

/** Runs `check` on every page and on the menu, with everything that can be labelled. */
function everyPage(check: (name: string) => void) {
  for (const page of pages)
    for (const menu of [false, true]) {
      cockpit.reset(flightPlan(0))
      cockpit.select('mfdLbrt-')
      open(page)
      cockpit.select('icpNext')
      if (menu) cockpit.select('mfdL14')
      if (page === 'FCR') cockpit.select('mfdL7')
      update()
      check(page + (menu ? ' menu' : ''))
    }
}

describe('touch fields of the screens', () => {
  it('exist for labelled keys and working rockers only, with their names', () => {
    everyPage((name) => {
      for (const side of sides) {
        const wanted = mfd.keys(side).map(({ key, name }) => [prefix[side] + key, name])
        const found = live()
          .filter((p) => p.userData.screen === side && /\d$/.test(p.userData.action))
          .map((p) => [p.userData.action, p.userData.label])
        expect(found.sort(), name).toEqual(wanted.sort())
      }
      const rockers = live().filter((p) => /(brt|con)/.test(p.userData.action))
      // Brightest on the right, one step below on the left.
      expect(rockers.map((p) => p.userData.action).sort(), name).toEqual(
        ['mfdLbrt+', 'mfdLbrt-', 'mfdLcon+', 'mfdLcon-', 'mfdRbrt-', 'mfdRcon+', 'mfdRcon-'].sort(),
      )
    })
  })
  it('measure at least 4.5 cm both ways in the headset at 75 %', () => {
    everyPage((name) => {
      for (const pad of live()) {
        const size = box(pad).getSize(new T.Vector3())
        for (const length of [size.x, size.y])
          expect(length * 0.75, name + pad.userData.action).toBeGreaterThanOrEqual(0.045 - 1e-7)
      }
    })
  })
  it('never overlap each other, nor another control as the pilot sees them', () => {
    everyPage((name) => {
      const check = (from: T.Vector3, to: T.Vector3, pads: T.Object3D[]) => {
        ray.set(from, to.sub(from).normalize())
        const names = [...new Set(ray.intersectObjects(pads, false).map((h) => h.object))]
        const actions = names.map((o) => o.userData.action).join()
        expect(names.length, `${name}: ${actions}`).toBeLessThan(2)
      }
      const own = live()
      for (const side of [-1, 1])
        for (let u = 0; u < 40; u++)
          for (let v = 0; v < 40; v++) {
            const spot = (z: number) =>
              new T.Vector3(side * 0.35 - 0.1745 + u * 0.0089, -0.5705 + v * 0.0099, z)
            check(spot(-0.5), spot(-1), own)
            const others = cockpit.buttons.filter((b) => !own.includes(b as T.Mesh))
            for (const eye of eyes) {
              ray.set(eye, spot(-0.6365).sub(eye).normalize())
              if (ray.intersectObjects(own, false).length)
                expect(ray.intersectObjects(others, false), name).toEqual([])
            }
          }
    })
  }, 60000)
  it('answer where the pilot sees the key and its label', () => {
    everyPage((name) => {
      for (const side of sides)
        for (const { key } of mfd.keys(side))
          for (const eye of eyes)
            for (const spot of [bezelSpot(side, key), labelSpot(side, key)])
              expect(at(eye, spot)?.action, `${name} ${side} ${key}`).toBe(prefix[side] + key)
      for (const eye of eyes)
        for (const action of ['mfdLbrt+', 'mfdLbrt-', 'mfdRcon+', 'mfdRcon-']) {
          const side = action[3] === 'L' ? 'left' : 'right'
          const spot = bezelSpot(side, action.slice(4) as 'brt+')
          expect(at(eye, spot)?.action, action).toBe(action)
        }
    })
  })
  it('answer in every size and from a hand in front of them', () => {
    for (const cockpitScale of [0.6, 0.75, 1]) {
      fitCockpit(cockpit, new T.Group(), { cockpitScale, seatForward: 0.05, seatHeight: -0.05 })
      cockpit.root.updateMatrixWorld(true)
      for (const side of sides)
        for (const { key } of mfd.keys(side)) {
          const spot = cockpit.root.localToWorld(bezelSpot(side, key))
          // An arm reaches out from the body.
          const hand = cockpit.root.localToWorld(
            bezelSpot(side, key).lerp(new T.Vector3(0, -0.1, 0.1), 0.2),
          )
          for (const origin of [...eyes, hand]) expect(at(origin, spot)?.action).toBe(prefix[side] + key)
        }
    }
  })
  it('put the brightness on the left and the contrast on the right', () => {
    for (const side of sides) {
      const { x } = bezelSpot(side, 13)
      expect(bezelSpot(side, 'brt+').x).toBeLessThan(x)
      expect(bezelSpot(side, 'con+').x).toBeGreaterThan(x)
    }
  })
  it('sit on keys that no part of the cockpit hides', () => {
    for (const side of sides)
      for (let key = 1; key <= 20; key++)
        for (const eye of eyes) {
          const spot = bezelSpot(side, key)
          ray.set(eye, spot.clone().sub(eye).normalize())
          const hit = ray.intersectObject(cockpit.root, true).find(({ object }) => {
            const { material } = object as T.Mesh<T.BufferGeometry, T.Material>
            return material.visible && !material.transparent
          })
          expect(hit!.distance - spot.distanceTo(eye), `${side} ${key}`).toBeGreaterThan(-0.012)
        }
  })
  it('go dark with their screen', () => {
    cockpit.select('leftMfd')
    update()
    expect(live().filter((p) => p.userData.screen === 'left')).toEqual([])
    expect(live().length).toBeGreaterThan(0)
  })
})

describe('pointing at the scope', () => {
  const glass = (u: number, v: number) =>
    new T.Vector3(-0.35 + u / perMetre, -0.396 + (rise - v) / perMetre, -0.665)
  it('finds the target below the pointer from every eye', () => {
    const { x, z } = cockpit.controls.ufc.points[0]
    const [u, v] = mfd.view.project(x, z)
    for (const eye of eyes) {
      const aim = at(eye, glass(u, v))
      expect(aim).toMatchObject({ action: 'mfdL:1', label: 'RWY 36' })
      expect(cockpit.select(aim!.action)).toBe(true)
    }
    expect(cockpit.controls.ufc.steerpoint?.number).toBe(1)
  })
  it('leaves the trigger free where there is nothing to choose', () => {
    expect(at(eyes[0], glass(140, 120))).toBeUndefined()
  })
  it('highlights target and key with one draw', () => {
    const drawn = () => {
      let count = 0
      cockpit.root.traverseVisible((o) => {
        if (o instanceof T.Mesh && o.material.visible) count++
      })
      return count
    }
    const idle = drawn()
    const { x, z } = cockpit.controls.ufc.points[0]
    const spot = glass(...mfd.view.project(x, z))
    for (const aim of [at(eyes[0], spot), at(eyes[0], bezelSpot('left', 19))]) {
      cockpit.hover(aim!.object, aim!.spot)
      expect(drawn()).toBe(idle + 1)
      cockpit.hover()
      expect(drawn()).toBe(idle)
    }
  })
})

describe('close-up of a screen', () => {
  it('shows the whole bezel between the buttons and the flight data of the page', () => {
    for (const side of sides)
      for (const [width, height] of [
        [1280, 720],
        [1920, 1080],
        [844, 390],
        [390, 844],
      ]) {
        const pose = closeUpPose(width / height, height, side)
        const camera = new T.PerspectiveCamera(pose.fov, width / height, 0.05, 10)
        camera.position.copy(pose.position)
        camera.quaternion.copy(pose.rotation)
        camera.updateMatrixWorld()
        // In front of the throttle and the stick.
        expect(pose.position.z).toBeLessThan(-0.42)
        for (let key = 1; key <= 20; key++) {
          const { x, y } = bezelSpot(side, key).project(camera)
          expect(Math.abs(x)).toBeLessThan(0.99)
          const row = ((1 - y) / 2) * height
          expect(row).toBeGreaterThan(60)
          expect(row).toBeLessThan(height - 33)
        }
        for (const { key } of mfd.keys(side))
          expect(at(camera.position, bezelSpot(side, key))?.action).toBe(prefix[side] + key)
      }
  })
  it('moves on from one to the next and back to the pilot', () => {
    const camera = new T.PerspectiveCamera(64, 1.6)
    const near = closeUp(camera)
    const frame = () => {
      camera.position.set(0, 0.056, 0)
      camera.rotation.set(-0.16, 0, 0, 'YXZ')
      near.apply(0.1, 800)
      return camera.position.clone()
    }
    const usual = frame()
    near.view = 'left'
    for (let i = 0; i < 4; i++) frame()
    expect(frame().distanceTo(closeUpPose(1.6, 800, 'left').position)).toBeLessThan(1e-9)
    near.view = 'right'
    const between = frame()
    expect(between.x).toBeGreaterThan(-0.34)
    expect(between.x).toBeLessThan(0.34)
    for (let i = 0; i < 4; i++) frame()
    expect(frame().x).toBeCloseTo(0.35)
    near.view = undefined
    for (let i = 0; i < 4; i++) frame()
    expect(frame().distanceTo(usual)).toBeLessThan(1e-9)
    expect(camera.fov).toBe(64)
  })
})
