import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { neutral } from '../src/contracts'
import { createCockpit } from '../src/cockpit'
import { sampleState } from '../src/cockpit/inspection'
import { cockpitFit, fitCockpit, fitDefaults, hintPlace } from '../src/xr/fit'

// Points on the cockpit in metres from the design eye: HUD, MFD softkey,
// side console and seat frame.
const points = [
  [0, 0.03, -0.814],
  [-0.442, -0.513, -0.662],
  [0.47, -0.45, 0.1],
  [0.28, 0.66, 0.72],
].map((p) => new T.Vector3(...p))

function fitted(settings?: Parameters<typeof cockpitFit>[0]) {
  const root = new T.Group(),
    menu = new T.Group()
  fitCockpit({ root, moveSeat() {} }, menu, settings)
  root.updateMatrixWorld()
  return { root, menu }
}

function built(separateAssemblies = false) {
  // The cockpit paints its instruments on canvases. Their content is not used.
  const context = new Proxy({} as Record<string, unknown>, {
    get: (own, key: string) =>
      key in own ? own[key] : () => ({ addColorStop() {}, data: new Uint8ClampedArray(4) }),
  })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  const cockpit = createCockpit(separateAssemblies)
  // Puts the grips onto their pivots.
  cockpit.update(sampleState(), neutral(), true)
  vi.unstubAllGlobals()
  return cockpit
}

it('keeps size and place of the cockpit outside the headset', () => {
  expect(cockpitFit(undefined)).toEqual({ scale: 1, y: 0, z: 0 })
})

it('gives options saved before the setting existed a size of 75 % and a centred seat', () => {
  expect(fitDefaults).toEqual({ cockpitScale: 0.75, seatForward: 0, seatHeight: 0 })
  const old = { quality: 'Ultra', grip: true } as object
  expect(cockpitFit(old)).toEqual({ scale: 0.75, y: 0, z: 0 })
})

it('limits the size to 60 to 100 % and the seat to 15 cm', () => {
  expect(cockpitFit({ cockpitScale: 0.1, seatForward: -1, seatHeight: -1 })).toEqual({
    scale: 0.6,
    y: 0.15,
    z: -0.15,
  })
  expect(cockpitFit({ cockpitScale: 3, seatForward: 1, seatHeight: 1 })).toEqual({
    scale: 1,
    y: -0.15,
    z: 0.15,
  })
  expect(cockpitFit({ cockpitScale: NaN, seatForward: undefined, seatHeight: Infinity })).toEqual({
    scale: 0.75,
    y: 0,
    z: 0,
  })
})

it.each([0.6, 0.75, 1])('shows every point in the same direction from the eye at %f', (scale) => {
  const { root } = fitted({ cockpitScale: scale })
  for (const p of points) {
    const seen = root.localToWorld(p.clone())
    expect(seen.angleTo(p)).toBeLessThan(1e-7)
    expect(seen.length()).toBeCloseTo(p.length() * scale, 7)
  }
})

it('puts the recentred head forward and up against the cockpit by the seat settings', () => {
  const { root } = fitted({ cockpitScale: 0.6, seatForward: 0.1, seatHeight: 0.05 })
  // Recentring moves the head to the origin of the rig, whatever pose it had.
  const head = root.worldToLocal(new T.Vector3()).multiplyScalar(root.scale.x)
  expect(head.x).toBeCloseTo(0, 9)
  expect(head.y).toBeCloseTo(0.05, 9)
  expect(head.z).toBeCloseTo(-0.1, 9)
})

it('brings the pause menu as much closer as the cockpit, without the seat offset', () => {
  const { menu } = fitted({ cockpitScale: 0.6, seatForward: 0.1, seatHeight: 0.05 })
  expect(menu.scale.toArray()).toEqual([0.6, 0.6, 0.6])
  expect(menu.position.toArray()).toEqual([0, 0, 0])
})

it('restores the full size after the session', () => {
  const { root, menu } = fitted({ cockpitScale: 0.6, seatForward: 0.1, seatHeight: 0.05 })
  expect(fitCockpit({ root, moveSeat() {} }, menu, undefined)).toBe('1 0 0')
  expect(root.scale.toArray()).toEqual([1, 1, 1])
  expect(root.position.toArray()).toEqual([0, 0, 0])
  expect(menu.scale.toArray()).toEqual([1, 1, 1])
})

it('shows the whole hint field in front of the cockpit parts', () => {
  const cockpit = built()
  cockpit.root.updateMatrixWorld(true)
  const ray = new T.Raycaster(),
    point = new T.Vector3()
  for (const eye of [new T.Vector3(), new T.Vector3(0.05, 0.03, 0)])
    for (const u of [-0.48, -0.25, 0, 0.25, 0.48])
      for (const v of [-0.45, 0, 0.45]) {
        point.set(...hintPlace).add(new T.Vector3(u * 0.275, v * 0.0316, 0))
        const distance = point.distanceTo(eye)
        ray.set(eye, point.clone().sub(eye).normalize())
        ray.far = distance - 0.0005
        const blocking = ray
          .intersectObject(cockpit.root, true)
          .filter((hit) => ((hit.object as T.Mesh).material as T.Material).visible)
        expect(
          blocking.map((hit) => hit.object.name),
          `${u} ${v}`,
        ).toEqual([])
      }
})

it('keeps the seat under the pilot, so no seat position puts it in the view', () => {
  const cockpit = built(true)
  const seat = cockpit.root.getObjectByName('Seat and pedals')!
  const ray = new T.Raycaster()
  for (const cockpitScale of [0.6, 0.75, 1])
    for (const seatForward of [-0.15, 0, 0.15])
      for (const seatHeight of [-0.15, 0, 0.15]) {
        fitCockpit(cockpit, new T.Group(), { cockpitScale, seatForward, seatHeight })
        cockpit.root.updateMatrixWorld(true)
        let blocked = 0
        // Sight lines from the eye, at the rig origin, to both displays with
        // their softkeys and into the HUD. Between the knees the ejection
        // handle may cover the panel, as it does in the aircraft.
        const targets = [[0, 0, -0.814]]
        for (const x of [-0.44, -0.35, -0.26, 0.26, 0.35, 0.44])
          for (const y of [-0.3, -0.4, -0.5, -0.552]) targets.push([x, y, -0.665])
        for (const [x, y, z] of targets) {
          const point = cockpit.root.localToWorld(new T.Vector3(x, y, z))
          ray.far = point.length()
          ray.set(new T.Vector3(), point.normalize())
          if (ray.intersectObject(seat, true).length) blocked++
        }
        expect(blocked, `${cockpitScale} ${seatForward} ${seatHeight}`).toBe(0)
      }
  // Hundreds of rays against the seat, slow on a loaded CI machine.
}, 30000)

it('moves the seat of the flight cockpit and puts it back exactly', () => {
  const cockpit = built()
  const positions = () => {
    const all: Float32Array[] = []
    cockpit.root.traverse((o) => {
      if (o instanceof T.Mesh) all.push(o.geometry.attributes.position.array.slice() as Float32Array)
    })
    return all
  }
  const moved = (a: Float32Array[], b: Float32Array[]) =>
    a.reduce((n, values, i) => n + values.filter((v, j) => v !== b[i][j]).length, 0)
  const original = positions()
  const settings = { cockpitScale: 0.6, seatForward: -0.15, seatHeight: -0.15 }
  fitCockpit(cockpit, new T.Group(), settings)
  const fittedOnce = positions()
  expect(moved(original, fittedOnce)).toBeGreaterThan(1000)
  // Applying the same fit again, as at every configure(), moves nothing further.
  fitCockpit(cockpit, new T.Group(), settings)
  expect(moved(fittedOnce, positions())).toBe(0)
  fitCockpit(cockpit, new T.Group(), undefined)
  expect(moved(original, positions())).toBe(0)
})

it('hits COM 1 accurately at 60, 75 and 100 % cockpit scale and moved seat', () => {
  const cockpit = built()
  const com1 = cockpit.buttons.find((b) => b.userData.action === 'com1')
  expect(com1).toBeDefined()
  const localCentre = com1!.position.clone()
  const ray = new T.Raycaster()
  for (const cockpitScale of [0.6, 0.75, 1])
    for (const seatForward of [-0.15, 0, 0.15])
      for (const seatHeight of [-0.15, 0, 0.15]) {
        fitCockpit(cockpit, new T.Group(), { cockpitScale, seatForward, seatHeight })
        cockpit.root.updateMatrixWorld(true)
        const worldCentre = cockpit.root.localToWorld(localCentre.clone())
        const origin = worldCentre.clone().add(new T.Vector3(0, 0, 0.15))
        ray.set(origin, new T.Vector3(0, 0, -1))
        const hit = ray.intersectObjects(cockpit.buttons, false)[0]
        expect(hit?.object.userData.action, `${cockpitScale} ${seatForward} ${seatHeight}`).toBe('com1')
      }
})

