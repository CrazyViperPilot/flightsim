import { aperture } from '../src/aircraft/nozzle'
import { Group } from 'three'
import { it, expect } from 'vitest'
import { bindGear, type Undercarriage } from '../src/aircraft/gear'

function setup() {
  const root = new Group()
  const add = (name: string, parent = root) => {
    const node = new Group()
    node.name = name
    parent.add(node)
    return node
  }
  for (const [name, tag, side] of [
    ['NoseGear', 'N', 0],
    ['LeftMainGear', 'L', -1],
    ['RightMainGear', 'R', 1],
  ] as const) {
    const leg = add(name)
    const piston = add('Piston_' + tag, leg)
    piston.position.y = -1
    add('Wheel_' + tag, piston)
    add('Door_' + tag).rotation.z = side ? -side * 1.993 : -1.79
    if (side) add('OuterDoor_' + tag).rotation.z = side * 0.74
  }
  const state: Undercarriage = {
    gearPosition: 1,
    noseCompression: 0.04,
    leftCompression: 0.07,
    rightCompression: 0.1,
    noseSpin: 500,
    leftSpin: 300,
    rightSpin: 305,
    noseSteer: 0.2,
  }
  const move = bindGear(root)
  const pose = (gearPosition: number) => {
    move({ ...state, gearPosition })
    root.updateMatrixWorld()
    return root.getObjectByName('Wheel_L')!.matrixWorld.toArray()
  }
  return { pose, node: (name: string) => root.getObjectByName(name)! }
}

it('opens paired doors before the legs deploy and reproduces an intermediate pose on replay', () => {
  const { pose, node } = setup()
  pose(0)
  expect(node('NoseGear').visible).toBe(false)
  expect(node('Door_R').rotation.z).toBeCloseTo(0)
  const first = pose(0.12)
  expect(node('Door_R').rotation.z).toBeCloseTo(-1.993 / 2)
  expect(node('OuterDoor_L').rotation.z).toBeCloseTo(-0.74 / 2)
  expect(node('LeftMainGear').rotation.x).toBeCloseTo(1.37)
  const halfway = pose(0.55)
  expect(halfway).not.toEqual(first)
  pose(1)
  expect(pose(0.55)).toEqual(halfway)
  expect(pose(0.12)).toEqual(first)
})
it('applies compression, steering and individual wheel travel without accumulating offsets', () => {
  const { pose, node } = setup()
  pose(1)
  pose(1)
  expect(node('Piston_N').position.y).toBeCloseTo(-0.96)
  expect(node('Piston_L').position.y).toBeCloseTo(-0.93)
  expect(node('Piston_R').position.y).toBeCloseTo(-0.9)
  expect(node('Piston_N').rotation.y).toBeCloseTo(-0.2)
  expect(node('Wheel_R').rotation.x).toBe(-305)
  expect(node('Wheel_L').rotation.x).toBe(-300)
  pose(0.12)
  expect(node('Piston_N').rotation.y).toBeCloseTo(0)
  expect(node('Piston_L').position.y).toBeCloseTo(-1)
})

it('opens the nozzle at idle and full power and closes it for dry thrust', () => {
  expect(aperture(0.55, 0)).toBeCloseTo(1)
  expect(aperture(0.95, 0.8)).toBeCloseTo(0)
  expect(aperture(1, 0.92)).toBeCloseTo(0.5)
  expect(aperture(1, 1)).toBeCloseTo(1)
})
