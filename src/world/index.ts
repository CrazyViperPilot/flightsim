import { cloudBanks, cloudBudget } from './clouds'
import { drawnHeight, trainingTerrain } from './trainingTerrain'
import { createForest } from './forest'
import { crossing } from './crossing'
import { pavement } from './pavement'
import { airportBuildings } from './buildings'
import { lightDirection } from './lighting'
import { skyDome } from './sky'
import * as T from 'three'
import { surfaceCanvas, villages } from './landscape'
import { createStars } from './stars'
import { valleyGround } from './valleyGround'
import { lampMaterial } from './valleyLamps'
import { bakeRelief } from './valleyRelief'
import { terrainHeight, noise, hash } from './height'
import { surface } from '../cockpit/displays'
import type { Quality } from '../contracts'
export { terrainHeight }
function texture() {
  const { g, tex } = surface(512, 512)
  const pix = g.createImageData(512, 512)
  for (let i = 0; i < 512 * 512; i++) {
    const x = i % 512,
      y = i >> 9
    const n =
      138 +
      noise(x / 50, y / 50) * 46 +
      noise(x / 12, y / 12) * 28 +
      hash(x, y) * 43 +
      noise((x + y * 0.6) / 5, y / 15) * 21
    pix.data.set([n, n, n, 255], i * 4)
  }
  g.putImageData(pix, 0, 0)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
function airport(root: T.Group) {
  const runway = pavement(root)
  const buildings = airportBuildings(root)
  // Runway and taxiway lamps share small instanced meshes so approaches stay
  // readable at night without adding hundreds of individual draw calls.
  const addLamps = (points: Array<[number, number, number]>, color: number, radius = 0.48) => {
    const mesh = new T.InstancedMesh(
      new T.SphereGeometry(radius, 5, 4),
      new T.MeshBasicMaterial({ color }),
      points.length,
    )
    for (let i = 0; i < points.length; i++)
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(...points[i]))
    mesh.instanceMatrix.needsUpdate = true
    root.add(mesh)
    return mesh
  }
  const edge: Array<[number, number, number]> = [],
    center: Array<[number, number, number]> = [],
    taxi: Array<[number, number, number]> = [],
    ends: Array<[number, number, number]> = []
  for (let z = -1500; z <= 1500; z += 30) {
    edge.push([-31, 20.8, z], [31, 20.8, z])
    if (z % 60 === 0) center.push([0, 20.11, z])
  }
  // Green marks the approach end, red marks the far end of each runway.
  for (const x of [-27, -18, -9, 0, 9, 18, 27]) {
    ends.push([x, 20.8, -1500])
  }
  addLamps(edge, 0xf4f3e8, 0.42)
  addLamps(center, 0xfff5cf, 0.09)
  const northEnd = addLamps(ends, 0xff3949, 0.48)
  const southEnd = addLamps(
    ends.map(([x, y, z]) => [x, y, -z]),
    0x22db83,
    0.48,
  )
  for (let z = -1370; z <= 1370; z += 36) {
    if (Math.abs(z) > 15 && Math.abs(Math.abs(z) - 1320) > 15) taxi.push([111, 20.25, z])
    if (z < 330) taxi.push([137, 20.25, z])
  }
  // Blue edge lights trace the three runway connectors and the apron boundary.
  for (const z of [-1320, 0, 1320])
    for (let x = 25; x < 111; x += 17) taxi.push([x, 20.25, z - 14], [x, 20.25, z + 14])
  for (let z = 360; z <= 1340; z += 35) taxi.push([284, 20.25, z])
  for (let x = 128; x <= 284; x += 20) taxi.push([x, 20.25, 350], [x, 20.25, 1350])
  addLamps(taxi, 0x4c8cff, 0.18)
  // Soft points retain a minimum apparent size on a distant night approach.
  const lampMap = surface(32, 32)
  const glow = lampMap.g.createRadialGradient(16, 16, 0, 16, 16, 16)
  glow.addColorStop(0, '#ffffffff')
  glow.addColorStop(0.23, '#ffffffad')
  glow.addColorStop(0.58, '#ffffff26')
  glow.addColorStop(1, '#ffffff00')
  lampMap.g.fillStyle = glow
  lampMap.g.fillRect(0, 0, 32, 32)
  const points = [...edge, ...center, ...taxi, ...ends, ...ends.map(([x, y, z]) => [x, y, -z])]
  const lamps = new T.BufferGeometry()
  lamps.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
  const colors = new T.Float32BufferAttribute(new Float32Array(points.length * 3), 3)
  lamps.setAttribute('color', colors)
  const white = new T.Color(0xfff7dc),
    blue = new T.Color(0x5287ff),
    green = new T.Color(0x22ff94),
    red = new T.Color(0xff3949)
  const threshold = points.length - 2 * ends.length
  for (let i = 0; i < threshold; i++) {
    const c = i < edge.length + center.length ? white : blue
    colors.setXYZ(i, c.r, c.g, c.b)
  }
  // Every second lamp of a row fades out on a long approach. Edge lamps come in
  // pairs, and the two thresholds always stay.
  lamps.setAttribute(
    'second',
    new T.Float32BufferAttribute(
      points.map((_, i) =>
        i >= threshold ? 0 : i < edge.length ? Math.floor(i / 2) % 2 : (i - edge.length) % 2,
      ),
      1,
    ),
  )
  const halos = new T.Points(lamps, lampMaterial(lampMap.tex))
  root.add(halos)
  let northGreen: boolean | undefined
  return {
    setNight(night: boolean) {
      buildings.setNight(night)
      runway.color.setHex(night ? 0x546582 : 0xffffff)
      halos.visible = night
    },
    update(z: number) {
      // An approaching pilot sees green at the near threshold, red at the far end.
      const approachingNorthEnd = z < -1500
      const approachingSouthEnd = z > 1500
      const state = approachingNorthEnd ? true : approachingSouthEnd ? false : undefined
      if (northGreen === state && colors.version !== 0) return
      northGreen = state
      northEnd.material.color.copy(approachingNorthEnd ? green : red)
      southEnd.material.color.copy(approachingSouthEnd ? green : red)
      for (let i = threshold; i < points.length; i++) {
        const c = i < threshold + ends.length ? northEnd.material.color : southEnd.material.color
        colors.setXYZ(i, c.r, c.g, c.b)
      }
      colors.needsUpdate = true
    },
  }
}
export function createWorld(scene: T.Scene, invalidate?: () => void) {
  const root = new T.Group()
  scene.add(root)
  const relief = bakeRelief()
  const { material: terrainMaterial, flow, rich } = valleyGround(relief)
  let tiles: T.LOD[] = []
  const valleyPaint = surfaceCanvas()
  const airfield = airport(root)
  const seaMat = new T.MeshPhongMaterial({
    color: 0x146785,
    specular: 0x9accd3,
    shininess: 27,
    bumpMap: texture(),
    bumpScale: 1.8,
  })
  seaMat.bumpMap!.repeat.set(240, 240)
  const sea = new T.Mesh(new T.PlaneGeometry(125000, 125000), seaMat)
  sea.rotateX(-Math.PI / 2)
  root.add(sea)
  const span = crossing(root)
  const trees = createForest(relief)
  root.add(trees.root)
  const cloudRoot = new T.Group()
  scene.add(cloudRoot)
  // Set by lightning.ts, read by the shaders of clouds and sky.
  const flash = new T.Vector4(0, 0, 0, 0)
  const clouds = cloudBanks(cloudRoot, invalidate, flash)
  const village = villages(root)
  const sky = skyDome(invalidate, flash)
  scene.add(sky.mesh)
  // Camera and terrain share a shifted origin. Keeping stars and the moon at
  // fixed local directions makes them appear infinitely distant and stationary.
  const { points: stars, cover } = createStars()
  scene.add(stars)
  const moonDirection = new T.Vector3(-0.6, 0.55, -0.5).normalize()
  const moon = new T.Mesh(
    new T.SphereGeometry(650, 20, 14),
    new T.MeshBasicMaterial({ color: 0xe0e7ff, fog: false, depthWrite: false }),
  )
  moon.position.copy(moonDirection).multiplyScalar(42600)
  moon.renderOrder = 12
  moon.visible = false
  scene.add(moon)
  const sunDisc = new T.Mesh(
    new T.SphereGeometry(336, 18, 12),
    new T.MeshBasicMaterial({ fog: false, depthWrite: false, color: 0xffffff }),
  )
  sunDisc.renderOrder = 12
  // Blend into the sky when a front draws near, but stay in the opaque pass
  // after the sky dome. Transparent objects would cover the clouds.
  for (const { material } of [sunDisc, moon, stars]) {
    material.blending = T.CustomBlending
    material.blendSrcAlpha = T.OneFactor
  }
  scene.add(sunDisc)
  scene.fog = new T.FogExp2(0xc3d7df, 0.000083)
  let previous = '',
    profile: Quality = 'Balanced'
  const haze = new T.Color(),
    flashTint = new T.Color(0.6, 0.71, 1)
  return {
    /** Adds the light of a flash to the haze around the viewer, linear and 0 without one. */
    flashHaze(amount: number) {
      const { color } = scene.fog!
      color.copy(flashTint).multiplyScalar(amount).add(haze)
      sky.setHaze(color)
      clouds.setHaze(color)
    },
    /** Current strike relative to the aircraft in metres, and its brightness. */
    flash,
    /** Passing rain fronts, see weatherFront.ts. Germany only. */
    setFront(enabled: boolean) {
      clouds.setFront(enabled)
      sky.setFront(enabled)
    },
    valleyPaint,
    showValley(visible: boolean) {
      root.visible = visible
    },
    update(x: number, y: number, z: number, time: number, camera?: T.Vector3, xr = false) {
      sky.update(x, y, z, time, camera)
      cloudRoot.position.set(-x, -y, -z)
      clouds.update(x, y, z, time, camera, xr)
      if (stars.visible) {
        const volumes = !xr && profile !== 'Performance'
        cover.update(
          x + (camera?.x ?? 0),
          y + (camera?.y ?? 0),
          z + (camera?.z ?? 0),
          time,
          cloudBudget[profile],
          volumes,
        )
      }
      if (!root.visible) return
      const simple = xr || profile === 'Performance'
      rich.value = Number(!simple)
      // Half a millisecond a frame grows the next trees long before they show.
      trees.update(x + (camera?.x ?? 0), z + (camera?.z ?? 0), simple, 0.5)
      const viewerZ = z + (camera?.z ?? 0)
      airfield.update(viewerZ)
      span.update(time, viewerZ)
      flow.value = time
      root.position.set(-x, -y, -z)
      sea.position.set(x, 0, z)
      seaMat.bumpMap!.offset.y = time * 0.012
    },
    thin() {
      trees.thin()
      clouds.quality('Performance')
    },
    quality(q: Quality) {
      for (const tile of tiles) {
        root.remove(tile)
        tile.levels.forEach((l) => (l.object as T.Mesh).geometry.dispose())
      }
      tiles = trainingTerrain(q, terrainMaterial)
      root.add(...tiles)
      trees.setGround(drawnHeight(q))
      profile = q
      clouds.quality(q)
    },
    /** `gloom` is the share of the direct light lost to a passing front. */
    setDay(mode: 'sunset' | 'overcast' | 'day' | 'night', wet = false, gloom = 0) {
      const dusk = mode === 'sunset',
        grey = mode === 'overcast',
        night = mode === 'night'
      const light = lightDirection(mode)
      haze.copy(sky.setDay(mode, wet, gloom))
      scene.fog!.color.copy(haze)
      ;(scene.fog as T.FogExp2).density = T.MathUtils.lerp(
        night ? 0.00012 : grey ? 0.00015 : 0.000094,
        0.00015,
        gloom,
      )
      clouds.setDay(mode, wet, gloom)
      for (const { material } of [sunDisc, moon, stars]) material.opacity = 1 - gloom
      sunDisc.visible = !night && !grey && !wet && gloom < 1
      sunDisc.position.copy(light).multiplyScalar(42400)
      moon.visible = night && !wet && gloom < 1
      stars.visible = night && !wet && gloom < 1
      if (previous === mode) return
      previous = mode
      village.setDay(mode)
      airfield.setNight(night)
      span.setDay(mode)
    },
  }
}
