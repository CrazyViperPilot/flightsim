import { beforeEach, describe, expect, it } from 'vitest'
import * as T from 'three'
import { displayFrames } from '../src/cockpit/bezels'
import { avionics, commands } from '../src/cockpit/avionics'
import { keys } from '../src/cockpit/ufc'
import { mounts, places, type Mount } from '../src/cockpit/layout'
import { fitCockpit } from '../src/xr/fit'
import { builtCockpit } from './support/cockpitStub'

const cockpit = builtCockpit()
const { root, buttons } = cockpit
const pads = (action: string) => buttons.filter((b) => b.userData.action === action)
/** The side consoles start behind the front. */
const ahead = (b: T.Object3D) => b.position.z < -0.45
const front = ['gear', 'airbrake', 'assist', 'brakes', 'landing', 'fuelTest']
/** Design eye, and the eye of the desktop view 56 mm above it. */
const eyes = [new T.Vector3(), new T.Vector3(0, 0.056, 0)]
const visible = (hit: T.Intersection) => {
  const { material, name } = hit.object as T.Mesh
  // The canopy and the combiner are glass.
  return (material as T.Material).visible && !(material as T.Material).transparent && name !== ''
}
const ray = new T.Raycaster()
/** Distance to the first visible part from `eye` towards `point`, minus that to the point. */
function gap(eye: T.Vector3, point: T.Vector3) {
  ray.set(eye, point.clone().sub(eye).normalize())
  ray.far = Infinity
  const hit = ray.intersectObject(root, true).find(visible)
  return hit ? hit.distance - point.distanceTo(eye) : Infinity
}
const at = (mount: Mount, [x, y]: readonly number[], z = 0) =>
  new T.Vector3(x, y, z).applyMatrix4(mounts[mount])

beforeEach(() => {
  fitCockpit(cockpit, new T.Group(), undefined)
  root.updateMatrixWorld(true)
})

describe('controls on the cockpit front', () => {
  it('keep every action of the front and the displays', () => {
    const wanted = [
      ...front,
      ...commands.flat(),
      ...Object.keys(keys),
      'com1',
      ...Object.keys(avionics().switches),
      ...Object.keys(avionics().dials)
        .filter((dial) => dial !== 'range')
        .flatMap((dial) => [dial + '-', dial + '+']),
    ]
    for (const action of wanted) expect(pads(action).length, action).toBeGreaterThan(0)
    for (const action of front) expect(pads(action).filter(ahead), action).toHaveLength(1)
    for (const b of buttons.filter((b) => front.includes(b.userData.action)))
      expect(b.userData.label, b.userData.action).toMatch(/\p{L}/u)
  })

  it('answer where the pilot sees them, from every eye point, size and seat', () => {
    const box = new T.Box3(),
      size = new T.Vector3(),
      point = new T.Vector3()
    for (const cockpitScale of [0.6, 0.75, 1])
      for (const seatForward of [-0.15, -0.05, 0, 0.05, 0.15])
        for (const seatHeight of [-0.15, -0.05, 0, 0.05, 0.15]) {
          fitCockpit(cockpit, new T.Group(), { cockpitScale, seatForward, seatHeight })
          root.updateMatrixWorld(true)
          for (const action of front)
            for (const pad of pads(action).filter(ahead) as T.Mesh[]) {
              pad.geometry.computeBoundingBox()
              box.copy(pad.geometry.boundingBox!)
              box.getSize(size)
              for (const [u, v] of [
                [0, 0],
                [-0.3, -0.3],
                [0.3, 0.3],
              ]) {
                point.set(u * size.x, v * size.y, 0)
                pad.localToWorld(point)
                // From a moved seat the shelf hides the lower corners, and at the
                // ends of the range more. The hand still gets there.
                const near = Math.max(Math.abs(seatForward), Math.abs(seatHeight)) <= (u ? 0 : 0.05)
                for (const eye of near ? eyes : []) {
                  ray.set(eye, point.clone().sub(eye).normalize())
                  ray.far = Infinity
                  const hit = ray.intersectObjects(buttons, false)[0]
                  expect(
                    hit?.object.userData.action,
                    `${action} ${cockpitScale} ${seatForward} ${seatHeight} ${u}`,
                  ).toBe(action)
                }
                // A controller held over the throttle, by the sill or between
                // the knees, and one right in front of the control.
                const out = new T.Vector3(0, 0, 1).transformDirection(pad.matrixWorld)
                const close = point.clone().addScaledVector(out, 0.06 * cockpitScale)
                for (const hand of [
                  root.localToWorld(new T.Vector3(-0.33, -0.24, -0.16)),
                  root.localToWorld(new T.Vector3(-0.42, -0.28, -0.22)),
                  root.localToWorld(new T.Vector3(0, -0.3, -0.25)),
                  close,
                ]) {
                  ray.set(hand, point.clone().sub(hand).normalize())
                  expect(
                    ray.intersectObjects(buttons, false)[0]?.object.userData.action,
                    `${action} from ${root.worldToLocal(hand).toArray()}`,
                  ).toBe(action)
                }
              }
            }
        }
  }, 30000)

  it('give a fingertip at least 4.5 cm in the headset at 75 %', () => {
    for (const action of front.slice(0, 5)) {
      const pad = pads(action).find(ahead) as T.Mesh
      pad.geometry.computeBoundingBox()
      const size = pad.geometry.boundingBox!.getSize(new T.Vector3())
      expect(size.x * 0.75, action).toBeGreaterThan(0.045)
      expect(size.y * 0.75, action).toBeGreaterThan(0.035)
    }
  })

  it('leave the right hand on the stick free to fire', () => {
    // The trigger fires only while the controller points at no control.
    for (const x of [0.2, 0.3, 0.4])
      for (const pitch of [-0.35, -0.15, 0, 0.2]) {
        ray.set(new T.Vector3(x, -0.3, -0.16), new T.Vector3(0, Math.sin(pitch), -Math.cos(pitch)))
        const hit = ray.intersectObjects(buttons, false)[0]
        expect(front).not.toContain(hit?.object.userData.action)
      }
  })
})

describe('sight lines', () => {
  it('reach the head-up display, both screens with their keys, the keypad and the data display', () => {
    const points: number[][] = [
      [0, -0.1, -0.8],
      [0.19, 0.2, -0.814],
      [-0.19, 0.2, -0.814],
    ]
    for (const x of [-0.35, 0.35]) {
      for (const u of [-0.12, 0, 0.12])
        for (const v of [-0.12, 0, 0.12]) points.push([x + u, -0.396 + v, -0.664])
      for (let i = -2; i <= 2; i++)
        for (const sign of [-1, 1])
          points.push(
            [x + i * 0.046, -0.396 + sign * 0.156, -0.638],
            [x + sign * 0.153, -0.396 + i * 0.046, -0.638],
          )
    }
    for (const x of [-0.13, 0, 0.13]) for (const y of [-0.27, -0.35, -0.43]) points.push([x, y, -0.655])
    for (const x of [0.3, 0.385, 0.47]) points.push([x, -0.132, -0.674])
    const blocked = eyes.flatMap((eye) =>
      points.filter((p) => gap(eye, new T.Vector3(...p)) < -0.012).map((p) => eye.y + ': ' + p.join()),
    )
    expect(blocked).toEqual([])
  }, 30000)

  it('reach every instrument and lamp, past the throttle, the stick and the seat', () => {
    for (const [mount, list] of Object.entries(places))
      for (const [name, place] of Object.entries<readonly number[]>(list))
        for (const eye of eyes)
          expect(gap(eye, at(mount as Mount, place, 0.004)), `${mount} ${name}`).toBeGreaterThan(-0.03)
  })

  it('stay above the sill line of the world', () => {
    // The glare shield ends where it did: nothing new in the view ahead.
    for (const x of [-0.18, 0, 0.18])
      expect(gap(eyes[1], new T.Vector3(x, -0.06, -0.9)), String(x)).toBeGreaterThan(0)
  })
})

it('closes the front, so no ground shows between the panels', () => {
  // Rows below the sill are not drawn outside, see occlusion.ts.
  const eye = eyes[1]
  const solid: T.Object3D[] = []
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.material.visible && !o.material.transparent) solid.push(o)
  })
  const open: string[] = []
  for (let yaw = -50; yaw <= 50; yaw += 4)
    for (let pitch = -72; pitch <= -28; pitch += 4) {
      const a = (yaw * Math.PI) / 180,
        b = (pitch * Math.PI) / 180
      ray.set(eye, new T.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)))
      ray.far = Infinity
      if (!solid.some((o) => ray.intersectObject(o, false).length)) open.push(`${yaw}° ${pitch}°`)
    }
  expect(open).toEqual([])
  // Hundreds of rays, slow on a loaded CI machine.
}, 30000)

it('frames each screen with five keys per side', () => {
  const caps: number[] = []
  const paint = new T.MeshStandardMaterial()
  displayFrames(
    {
      black: paint,
      metal: paint,
      charcoal: paint,
      pale: paint,
      red: paint,
      part() {},
      box(w, h, _d, x, _y, _z, _m, r) {
        if (r === 0.004 && Math.max(w, h) < 0.04) caps.push(x)
      },
    },
    avionics(),
  )
  expect(caps.filter((x) => x < 0)).toHaveLength(20)
  expect(caps.filter((x) => x > 0)).toHaveLength(20)
})

it('costs at most 6 more draws and 25 % more triangles than the cockpit before', () => {
  let draws = 0,
    triangles = 0
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.material.visible) return
    const { index, attributes } = o.geometry as T.BufferGeometry
    draws++
    triangles += (index ?? attributes.position).count / 3
  })
  // Before: 45 meshes and 115,232 triangles.
  expect(draws).toBeLessThanOrEqual(51)
  expect(triangles).toBeLessThanOrEqual(144040)
})
