import { glazing } from './glazing'
import { surface } from '../cockpit/displays'
import { aperture } from './nozzle'
import * as T from 'three'
import { burner, condensation, exhaust, vapour } from './exhaust'
import { airframeLayer, sunShadow } from './sunShadow'
import { reflectSky, skyReflection } from './skyReflection'
import type { Day } from '../missions'
import { lightDirection, skyColors } from '../world/lighting'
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
  const { g, tex } = surface(64, 64)
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#ffffffff')
  gradient.addColorStop(0.14, '#ffffffaa')
  gradient.addColorStop(0.4, '#ffffff2c')
  gradient.addColorStop(1, '#ffffff00')
  g.fillStyle = gradient
  g.fillRect(0, 0, 64, 64)

  // Keep the unposed GLB hierarchy as the template. Object3D.clone shares
  // geometry and maps, but creates separate pivots and morph weights.
  const { glass, ...aircraft } = bindAircraft(scene.clone(), tex)
  function companion() {
    const copy = scene.clone()
    // The local shadow projection and beacon intensities belong to one jet.
    const materials = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
    copy.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const source = node.material as T.MeshStandardMaterial
      if (!materials.has(source)) {
        const m = source.clone()
        reflectSky(m)
        materials.set(source, m)
      }
      node.material = materials.get(source)!
    })
    const jet = bindAircraft(copy, tex, glass)
    return {
      model: jet.model,
      lights: jet.lights,
      update: jet.update,
      lighting: jet.lighting,
      setSky(mode: Day, wet: boolean, gloom: number) {
        jet.atmosphere(mode, wet, gloom)
        for (const [source, m] of materials) {
          m.envMap = source.envMap
          m.envMapIntensity = source.envMapIntensity
        }
      },
    }
  }
  return { ...aircraft, companion }
}

function bindAircraft(scene: T.Group, tex: T.Texture, sharedGlass?: ReturnType<typeof glazing>) {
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
  const glass = sharedGlass ?? glazing()
  const beacons: T.MeshStandardMaterial[] = []
  const rudder = scene.getObjectByName('Rudder')!
  scene.traverse((o) => {
    if (/^(Stabilizer|Flaperon)_[LR]$/.test(o.name)) surfaces.push(o)
    if (/^(Speedbrake|LowerBrake)_[LR]$/.test(o.name)) brakes.push(o)
    if (/^(Fuselage|Nozzle$|(?:Outer)?Door_[NLR]$|NoseGear$|(?:Left|Right)MainGear$)/.test(o.name))
      interiorHide.push(o)
    if (!(o instanceof T.Mesh)) return
    const m = o.material as T.MeshStandardMaterial
    if (m.map) m.map.anisotropy = Math.max(4, m.map.anisotropy)
    if (m.name === 'Canopy glass') {
      o.material = glass.material
      o.renderOrder = 1
    }
    if (m.name.endsWith('beacon')) beacons.push(m)
  })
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
  const plume = exhaust(),
    vapor = vapour()
  scene.add(plume.group, vapor.group)
  let exterior = true
  function update(s: Pose & Partial<Pick<FlightState, 'x' | 'y' | 'z' | 'g' | 'speed'>>) {
    // Both jets sample the same cloud field around the camera.
    if (!sharedGlass) glass.origin.set((s.x ?? 0) - s.time * 6.4, s.y ?? 0, (s.z ?? 0) - s.time * 1.1)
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
    plume.update(s.time, exterior ? burner(s.throttle, s.rpm) : 0)
    vapor.update(s.time, exterior ? condensation(s.g, s.speed, s.y) : 0)
  }
  function atmosphere(mode: Day, wet: boolean, gloom: number) {
    glass.setSky(mode, wet, false, gloom)
    plume.setNight(mode === 'night')
    const { upper, lower } = skyColors(mode, gloom)
    vapor.setTint(
      lower
        .clone()
        .lerp(upper, 0.12)
        .multiplyScalar(mode === 'night' ? 0.5 : 1.12),
    )
  }
  // Flight only. The hangar brings its own studio lights and shadow map.
  function outdoors(renderer: T.WebGLRenderer) {
    const shadow = sunShadow({
      layer: airframeLayer,
      centre: new T.Vector3(0, 0.6, -1.1),
      radius: 9.2,
      size: 1536,
    })
    const reflection = skyReflection(renderer)
    const skin = new Set<T.MeshStandardMaterial>()
    scene.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial && !o.material.transparent)
        skin.add(o.material)
    })
    for (const material of skin) {
      shadow.receive(material)
      reflectSky(material)
      if (material.map) material.map.anisotropy = 8
    }
    shadow.cast(scene)
    const sun = new T.Vector3()
    let strength = 0
    return {
      prepare: reflection.prepare,
      setSky(mode: Day, wet: boolean, gloom = 0) {
        atmosphere(mode, wet, gloom)
        sun.copy(lightDirection(mode))
        strength = wet || mode === 'overcast' || mode === 'night' ? 0 : 0.94 * (1 - gloom)
        const environment = reflection.capture(mode, wet, gloom)
        for (const material of skin) {
          material.envMap = environment
          material.envMapIntensity = mode === 'night' ? 0.8 : 0.95
        }
      },
      draw: (target: T.Scene, enabled: boolean) =>
        shadow.draw(renderer, target, scene, sun, enabled && exterior ? strength : 0, true),
    }
  }
  return {
    root,
    model: scene,
    glass,
    lights: [port, starboard],
    update,
    lighting,
    outdoors,
    atmosphere,
    setSky: glass.setSky,
    external: (ext: boolean) => {
      exterior = ext
      for (const n of interiorHide) n.visible = ext
    },
  }
}
