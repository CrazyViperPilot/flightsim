import { beforeEach, describe, expect, it } from 'vitest'
import * as T from 'three'
import { avionics } from '../src/cockpit/avionics'
import { sampleState } from '../src/cockpit/inspection'
import { mounts, places } from '../src/cockpit/layout'
import { neutral } from '../src/contracts'
import { fitCockpit } from '../src/xr/fit'
import { builtCockpit } from './support/cockpitStub'

const cockpit = builtCockpit(true)
const { root, buttons, stick, throttle } = cockpit
/** On the shelves beside the pilot, behind the front and below the displays. */
const pads = buttons.filter((b) => b.position.z > -0.45 && b.position.y < -0.4) as T.Mesh[]
const pad = (action: string) => pads.find((b) => b.userData.action === action)!
const { switches, dials } = avionics()
const toggles = Object.keys(switches).filter((name) => name !== 'fuelTest')
const functions = [
  ...toggles,
  ...Object.keys(dials).flatMap((dial) => [dial + '-', dial + '+']),
  'restore',
]
/** Design eye, and the eye of the desktop view 56 mm above it. */
const eyes = [new T.Vector3(), new T.Vector3(0, 0.056, 0)]
const ray = new T.Raycaster()
const area = (mesh: T.Mesh) => new T.Box3().setFromObject(mesh)
const levers = root.getObjectByName('Switches and selectors') as T.Mesh
const range = Array.from({ length: 11 }, (_, i) => i / 10)

function control(input: Partial<ReturnType<typeof neutral>>) {
  cockpit.update(sampleState(), { ...neutral(), ...input }, true)
  root.updateMatrixWorld(true)
}
/** Bounds of every triangle of these parts, as they stand. */
function triangles(...names: string[]) {
  const all: T.Box3[] = []
  for (const name of names)
    root.getObjectByName(name)!.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const { position } = o.geometry.attributes
      for (let i = 0; i < position.count; i += 3)
        all.push(
          new T.Box3().setFromPoints(
            [0, 1, 2].map((j) =>
              new T.Vector3().fromBufferAttribute(position, i + j).applyMatrix4(o.matrixWorld),
            ),
          ),
        )
    })
  return all
}

beforeEach(() => {
  fitCockpit(cockpit, new T.Group(), undefined)
  cockpit.reset()
  control({})
})

describe('controls on the side consoles', () => {
  it('offer every function exactly once and nothing for the decoration', () => {
    expect(pads.map((b) => b.userData.action).sort()).toEqual([...functions].sort())
    for (const b of pads) expect(b.userData.label, b.userData.action).toMatch(/\p{L}{3}/u)
  })

  it('give a fingertip 4.5 cm each way in the headset at 75 % without overlapping', () => {
    fitCockpit(cockpit, new T.Group(), { cockpitScale: 0.75 })
    root.updateMatrixWorld(true)
    const areas = pads.map(area)
    for (const [i, a] of areas.entries()) {
      const size = a.getSize(new T.Vector3())
      expect(Math.min(size.x, size.z), pads[i].userData.action).toBeGreaterThanOrEqual(0.045)
      for (const [j, b] of areas.entries())
        if (i !== j) expect(a.intersectsBox(b), `${i} ${j}`).toBe(false)
    }
  })

  it('answer to mouse, finger and ray, at every size and seat', () => {
    const point = new T.Vector3()
    for (const cockpitScale of [0.6, 0.75, 1])
      for (const seatForward of [-0.15, -0.05, 0, 0.05, 0.15])
        for (const seatHeight of [-0.15, -0.05, 0, 0.05, 0.15]) {
          fitCockpit(cockpit, new T.Group(), { cockpitScale, seatForward, seatHeight })
          root.updateMatrixWorld(true)
          const near = Math.max(Math.abs(seatForward), Math.abs(seatHeight)) <= 0.05
          for (const b of pads) {
            const { action } = b.userData
            const { x, z } = b.position
            const side = Math.sign(x)
            // The foot of the control, its tip and both ends of its lettering.
            for (const [dx, y, dz] of [
              [0, -0.47, 0.004],
              [0, -0.445, 0],
              [-0.014, -0.47, 0.02],
              [0.014, -0.47, 0.02],
            ]) {
              root.localToWorld(point.set(x + dx, y, z + dz))
              const hands = [
                new T.Vector3(x, -0.39, z),
                new T.Vector3(side * 0.34, -0.2, z + 0.05),
                new T.Vector3(side * 0.3, -0.12, z - 0.06),
              ].map((hand) => root.localToWorld(hand))
              for (const from of near ? [...eyes, ...hands] : hands) {
                ray.set(from, point.clone().sub(from).normalize())
                ray.far = Infinity
                expect(
                  ray.intersectObjects(buttons, false)[0]?.object.userData.action,
                  `${action} ${cockpitScale} ${seatForward} ${seatHeight} ${dx} ${dz} from ${from.toArray()}`,
                ).toBe(action)
              }
            }
          }
        }
  }, 30000)

  it('show the pilot the main controls beside the stick and behind the throttle', () => {
    const solid = [root.getObjectByName('Seat and pedals')!, stick, throttle]
    for (const action of [
      ...['hudLevel-', 'hudLevel+', 'load', 'tapes', 'ladder', 'compass'],
      ...['hud', 'position', 'landing', 'lampTest'],
    ]) {
      const tip = pad(action).position.clone().setY(-0.445)
      for (const t of [0, 0.5, 1]) {
        control({ throttle: t })
        ray.set(eyes[1], tip.clone().sub(eyes[1]).normalize())
        ray.far = tip.distanceTo(eyes[1]) - 0.005
        expect(
          ray.intersectObjects(solid, true).map((hit) => hit.object.name),
          action,
        ).toEqual([])
      }
    }
  })

  it('stay out of the way of a hand on the stick or the throttle', () => {
    // The trigger fires only while the controller points at no control.
    for (const t of range)
      for (const origin of [
        new T.Vector3(0.352, -0.31, -0.16),
        new T.Vector3(0.352, -0.33, -0.19),
        new T.Vector3(-0.329, -0.33, -0.132 - t * 0.241),
      ])
        for (const pitch of [-0.35, -0.2, 0, 0.2])
          for (const yaw of [-0.35, -0.15, 0, 0.15, 0.35]) {
            ray.set(
              origin,
              new T.Vector3(
                Math.sin(yaw) * Math.cos(pitch),
                Math.sin(pitch),
                -Math.cos(yaw) * Math.cos(pitch),
              ),
            )
            ray.far = Infinity
            const hit = ray.intersectObjects(pads, false)[0]
            expect(hit?.object.userData.action, `${origin.toArray()} ${pitch} ${yaw}`).toBeUndefined()
          }
  })

  it('work as before: every control changes its own setting and moves its own lever', () => {
    const state = () => ({ ...cockpit.controls.switches, ...cockpit.controls.dials })
    const { position } = levers.geometry.attributes
    for (const action of functions.filter((name) => name !== 'restore')) {
      cockpit.reset()
      const dial = action.slice(0, -1)
      // Away from the stop first, so the step has room.
      if (action.endsWith('+')) cockpit.select(dial + '-')
      if (action === 'flood-') cockpit.select('flood+')
      const before: Record<string, unknown> = state(),
        built = position.array.slice()
      expect(cockpit.select(action), action).toBe(true)
      const after: Record<string, unknown> = state()
      expect(Object.keys(after).filter((key) => after[key] !== before[key])).toEqual([
        dial in dials ? dial : action,
      ])
      const own = pad(dial in dials ? dial + '-' : action).position
      let moved = 0
      for (let i = 0; i < position.count; i++) {
        if (position.array.slice(i * 3, i * 3 + 3).every((v, j) => v === built[i * 3 + j])) continue
        moved++
        expect(Math.abs(position.getX(i) - own.x), action).toBeLessThan(dial in dials ? 0.065 : 0.031)
        expect(Math.abs(position.getZ(i) - own.z), action).toBeLessThan(0.031)
      }
      if (action !== 'lampTest') expect(moved, action).toBeGreaterThan(20)
      cockpit.select('restore')
      expect(state()).toEqual({ ...switches, ...dials })
    }
  })
})

describe('room to move', () => {
  // The same batch holds the coaming and the wall, above and ahead of the shelves.
  const fixed = triangles('Side consoles', 'Switches and selectors').filter(
    (part) => part.max.z > -0.45 && part.max.y < -0.4,
  )

  it('leaves the throttle and the stick clear of the consoles through their whole travel', () => {
    // One centimetre on all sides for the fingers around the grip.
    const touching = (grip: T.Object3D) => {
      const around = new T.Box3().setFromObject(grip, true).expandByScalar(0.01)
      const close = fixed.filter((part) => part.intersectsBox(around))
      return triangles(grip.name).some((piece) => {
        piece.expandByScalar(0.01)
        return close.some((part) => part.intersectsBox(piece))
      })
    }
    for (const t of range) {
      control({ throttle: t })
      expect(touching(throttle), `throttle ${t}`).toBe(false)
    }
    for (const pitch of [-1, 0, 1])
      for (const roll of [-1, 0, 1]) {
        control({ pitch, roll })
        expect(touching(stick), `stick ${pitch} ${roll}`).toBe(false)
      }
  })

  it('keeps the seat and the legs of the pilot clear of the consoles at every seat setting', () => {
    const inner = Math.min(...fixed.map((part) => Math.min(Math.abs(part.min.x), Math.abs(part.max.x))))
    // The thighs rest between the bolsters, at most 30 cm from the centre.
    expect(inner).toBeGreaterThan(0.33)
    // The seat only moves up, down, ahead and back, so its width decides.
    const seat = triangles('Seat and pedals')
    const width = Math.max(...seat.map((part) => Math.max(-part.min.x, part.max.x)))
    expect(width).toBeLessThan(inner)
  })

  it('makes the consoles as wide as the side walls allow', () => {
    for (const side of [-1, 1]) {
      const edges = pads.map(area).filter((a) => Math.sign(a.min.x) === side)
      const outer = Math.max(...edges.map((a) => Math.max(Math.abs(a.min.x), Math.abs(a.max.x))))
      const inner = Math.min(...edges.map((a) => Math.min(Math.abs(a.min.x), Math.abs(a.max.x))))
      // The side wall begins at 52.5 cm.
      expect(outer).toBeGreaterThan(0.515)
      expect(outer).toBeLessThan(0.5245)
      expect(inner).toBeLessThan(0.345)
    }
  })
})

it('shows the lettering BRAKES in every position of the throttle', () => {
  const [x, y] = places.left.brakes
  for (const t of range) {
    control({ throttle: t })
    for (const eye of eyes)
      for (const dx of [-0.016, 0.002, 0.02]) {
        const point = new T.Vector3(x + dx, y + 0.0215, 0.003).applyMatrix4(mounts.left)
        ray.set(eye, point.clone().sub(eye).normalize())
        ray.far = point.distanceTo(eye) - 0.002
        expect(ray.intersectObject(throttle, true).length, `${t} ${eye.y} ${dx}`).toBe(0)
      }
  }
})

describe('cost', () => {
  const flight = builtCockpit()

  it('stays within 2 more draws and 20 % more triangles than after CP1', () => {
    let draws = 0,
      count = 0
    flight.root.traverse((o) => {
      if (!(o instanceof T.Mesh) || !o.material.visible) return
      const { index, attributes } = o.geometry as T.BufferGeometry
      draws++
      count += (index ?? attributes.position).count / 3
    })
    // After CP1: 41 meshes and 116,718 triangles.
    expect(draws).toBeLessThanOrEqual(43)
    expect(count).toBeLessThanOrEqual(140061)
  })

  it('takes all lettering from the one picture of the instruments and uploads nothing in flight', () => {
    const faces = flight.root.getObjectByName('Flight instruments') as T.Mesh<
      T.BufferGeometry,
      T.MeshBasicMaterial
    >
    // Lettering of both consoles lies on their faces.
    const { position, slide } = faces.geometry.attributes
    const sides = new Set<number>()
    for (let i = 0; i < position.count; i++)
      if (position.getY(i) < -0.46 && position.getZ(i) > -0.42 && Math.abs(position.getX(i)) > 0.33) {
        sides.add(Math.sign(position.getX(i)))
        // No lamp there that could show the state of a system the game does not have.
        expect(slide.getW(i)).toBe(0)
      }
    expect(sides.size).toBe(2)
    const meshes: T.Mesh[] = []
    flight.root.traverse((o) => o instanceof T.Mesh && meshes.push(o))
    const uploads = () => [
      faces.material.map!.version,
      ...meshes.flatMap((m) =>
        Object.values(m.geometry.attributes).map((a) => (a as T.BufferAttribute).version),
      ),
    ]
    const before = uploads()
    for (let i = 0; i < 20; i++)
      flight.update(
        { ...sampleState(), time: 1 + i / 72, roll: i * 0.02 },
        { ...neutral(), throttle: i / 20, pitch: 0.3, roll: -0.2 },
      )
    expect(uploads()).toEqual(before)
  })
})
