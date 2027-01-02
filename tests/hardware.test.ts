import { expect, it } from 'vitest'
import * as T from 'three'
import { hardware } from '../src/cockpit/hardware'
import { displayFrames } from '../src/cockpit/bezels'
import { avionics } from '../src/cockpit/avionics'

it('rotates a bank of cockpit levers from their original positions without moving neighbours', () => {
  const root = new T.Group()
  const { moving, build } = hardware(root)
  let raised = false
  const shaft = () => new T.CylinderGeometry(0.004, 0.006, 0.04, 10).translate(0, 0.02, 0)
  moving(shaft(), 0xfcebd6, () =>
    new T.Matrix4().makeRotationX(raised ? -0.56 : 0.56).setPosition(-0.45, -0.46, 0.06),
  )
  moving(shaft(), 0xfcebd6, () => new T.Matrix4().makeTranslation(0.45, -0.46, 0.06))
  const refresh = build('switches')
  expect(root.children).toHaveLength(1)
  refresh(false)
  const { position, normal } = (root.children[0] as T.Mesh).geometry.attributes
  const start = position.array.slice(),
    originalNormals = normal.array.slice()
  raised = true
  refresh(false)
  const half = start.length / 2
  expect(position.array.slice(0, half)).not.toEqual(start.slice(0, half))
  expect(normal.array.slice(0, half)).not.toEqual(originalNormals.slice(0, half))
  expect(position.array.slice(half)).toEqual(start.slice(half))
  for (let i = 0; i < 50; i++) {
    raised = !raised
    refresh(i % 3 === 0)
  }
  raised = false
  refresh(false)
  expect(position.array).toEqual(start)
  expect(normal.array).toEqual(originalNormals)
})

it('lights the twenty keys of each powered MFD and follows the key backlight at night', () => {
  const controls = avionics()
  const paint = new T.MeshStandardMaterial()
  const bars: T.MeshBasicMaterial[] = []
  const update = displayFrames(
    {
      black: paint,
      metal: paint,
      charcoal: paint,
      pale: paint,
      red: paint,
      box(_w, _h, _d, _x, _y, _z, material) {
        if (material instanceof T.MeshBasicMaterial) bars.push(material)
      },
      part(geo, _x, _y, z) {
        if (z !== 0) return
        geo.computeBoundingBox()
        expect(geo.boundingBox!.min.z).toBeGreaterThan(-0.666)
        expect(geo.boundingBox!.max.z).toBeLessThan(-0.64)
      },
    },
    controls,
  )
  controls.setNight(true)
  update()
  expect(bars).toHaveLength(40)
  const lit = bars[0].color.getHex()
  controls.select('leftMfd')
  update()
  expect(bars.slice(0, 20).every((m) => m.color.getHex() !== lit)).toBe(true)
  expect(bars.slice(20).every((m) => m.color.getHex() === lit)).toBe(true)
  controls.select('keys')
  update()
  expect(bars.every((m) => m.color.getHex() !== lit)).toBe(true)
})
