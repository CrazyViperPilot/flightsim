import { glazing } from './glazing'
import { surface } from '../cockpit/displays'
import { aperture } from './nozzle'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { bindGear, type Undercarriage } from './gear'
import type { FlightState } from '../contracts'

/** In aircraft axes, metres relative to the JSBSim datum. */
export const pilotEye = new T.Vector3(0, 0.94, -3.65)

type Pose = Undercarriage &
  Pick<FlightState, 'aileron' | 'elevator' | 'rudder' | 'brakePosition' | 'time' | 'rpm' | 'throttle'>

export async function createAircraft(url = import.meta.env.BASE_URL + 'f16.glb?v=block50-glass') {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
  const root = new T.Group()
  root.add(scene)
  scene.position.copy(pilotEye).negate()
  const gear = bindGear(scene)
  const nozzleTargets: number[][] = []
  scene.getObjectByName('Nozzle')!.traverse((n) => {
    if (n instanceof T.Mesh && n.morphTargetInfluences) nozzleTargets.push(n.morphTargetInfluences)
  })
  const surfaces: T.Object3D[] = [],
    brakes: T.Object3D[] = [],
    interiorHide: T.Object3D[] = []
  const glass = glazing()
  const beacons: T.MeshStandardMaterial[] = []
  const rudder = scene.getObjectByName('Rudder')!
  scene.traverse((o) => {
    if (/^(Stabilizer|Flaperon)_[LR]$/.test(o.name)) surfaces.push(o)
    if (/^(Speedbrake|LowerBrake)_[LR]$/.test(o.name)) brakes.push(o)
    if (/^(Fuselage|Nozzle$|(?:Outer)?Door_[NLR]$|NoseGear$|(?:Left|Right)MainGear$)/.test(o.name))
      interiorHide.push(o)
    if (!(o instanceof T.Mesh)) return
    const m = o.material as T.MeshStandardMaterial
    if (m.map) m.map.anisotropy = 4
    if (m.name === 'Canopy glass') {
      o.material = glass.material
      o.renderOrder = 1
    }
    if (m.name.endsWith('beacon')) beacons.push(m)
  })
  const { g, tex } = surface(64, 64)
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#ffffffff')
  gradient.addColorStop(0.14, '#ffffffaa')
  gradient.addColorStop(0.4, '#ffffff2c')
  gradient.addColorStop(1, '#ffffff00')
  g.fillStyle = gradient
  g.fillRect(0, 0, 64, 64)
  function halo(color: number, x: number, y: number, z: number, size: number) {
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: tex,
        color,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    )
    glow.renderOrder = 1
    glow.scale.setScalar(size)
    glow.position.set(x, y, z)
    scene.add(glow)
    return glow
  }
  const port = halo(0xff3721, -5.015, 0.035, 1.34, 0.66)
  const starboard = halo(0x36ff99, 5.015, 0.035, 1.34, 0.66)
  // The lens pair moves with Door_N. Coordinates are local to its hinge.
  const headlight = halo(0xfff0ce, 0.208, 0.004, -0.559, 0.54)
  scene.getObjectByName('Door_N')!.add(headlight)
  function lighting(night: boolean, position: boolean, landing: boolean) {
    for (const light of beacons) light.emissive.copy(light.color).multiplyScalar(position ? 1.7 : 0)
    port.visible = starboard.visible = position && night
    headlight.visible = landing && exterior
  }
  const flame = new T.Mesh(
    new T.ConeGeometry(0.43, 2.4, 24, 1, true),
    new T.MeshBasicMaterial({
      color: 0xffae5f,
      transparent: true,
      opacity: 0.58,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  flame.renderOrder = 1
  flame.rotation.x = Math.PI / 2
  scene.add(flame)
  let exterior = true
  function update(s: Pose & Partial<Pick<FlightState, 'x' | 'y' | 'z'>>) {
    glass.origin.set((s.x ?? 0) - s.time * 6.4, s.y ?? 0, (s.z ?? 0) - s.time * 1.1)
    if (exterior) {
      gear(s)
      const opening = aperture(s.rpm, s.throttle)
      for (const weights of nozzleTargets) weights[0] = opening
    }
    for (const pivot of surfaces) {
      const roll = (pivot.name.endsWith('L') ? 1 : -1) * s.aileron
      pivot.rotation.x = pivot.name.startsWith('Flaperon')
        ? roll
        : T.MathUtils.clamp(s.elevator + roll, -0.436, 0.436)
    }
    rudder.rotation.y = -s.rudder
    for (const b of brakes) b.rotation.x = (b.name.startsWith('Lower') ? 1 : -1) * s.brakePosition * 1.04
    flame.visible = exterior && s.throttle > 0.85 && s.rpm > 0.9
    flame.scale.y = 0.35 + (s.throttle - 0.85) * 5 + 0.06 * Math.sin(s.time * 47)
    flame.position.set(0, -0.032, 5.84 + flame.scale.y * 1.2)
  }
  return {
    root,
    update,
    lighting,
    setSky: glass.setSky,
    external: (ext: boolean) => {
      exterior = ext
      for (const n of interiorHide) n.visible = ext
    },
  }
}
