import { lapDuration, airportTour, isTourView, tourPose, tourViews } from './world/tour'
import { inspectCockpit, stations } from './cockpit/inspection'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createAircraft, pilotEye } from './aircraft'

const item = (id: string) => document.getElementById(id)!
const embedded = document.getElementById('glb')?.textContent
if (embedded) item('back').hidden = true
async function hangar() {
  const canvas = document.querySelector('canvas')!
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    logarithmicDepthBuffer: true,
  })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const model = await createAircraft(embedded ? 'data:model/gltf-binary;base64,' + embedded : undefined)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(33, 1, 0.05, 160)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minDistance = 2.3
  orbit.maxDistance = 125
  orbit.maxPolarAngle = Math.PI * 0.94
  const studio = new T.Group()
  studio.add(model.root)
  model.root.position.copy(pilotEye)
  model.external(true)
  scene.add(studio)
  model.root.traverse((n) => {
    if (n instanceof T.Mesh && !n.material.transparent) n.castShadow = n.receiveShadow = true
  })
  const key = new T.DirectionalLight(0xfff3e5, 2.77)
  key.position.set(-5.3, 9, -3.3)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.1, far: 32 })
  key.shadow.normalBias = 0.018
  key.shadow.bias = -0.0002
  key.shadow.radius = 3
  const rim = new T.DirectionalLight(0xd0e7ff, 2.04)
  rim.position.set(6, 4, 4)
  const fill = new T.DirectionalLight(0xd3e6ff, 0.83)
  fill.position.set(-4, 1, 7)
  const ambient = new T.HemisphereLight(0xdbeeff, 0x8292ae, 1.37)
  scene.add(key, rim, fill, ambient)
  const inspection = new T.DirectionalLight(0xfff4e3, 1.95)
  inspection.position.set(-4, -6, -3)
  scene.add(inspection)
  const stage = new T.Group()
  const plane = new T.Mesh(new T.PlaneGeometry(46, 46), new T.ShadowMaterial({ opacity: 0.46 }))
  plane.rotation.x = -Math.PI / 2
  plane.receiveShadow = true
  stage.add(plane)
  const grid = new T.GridHelper(40, 40, 0xb0cad4, 0xb0cad4)
  grid.material.transparent = true
  grid.material.opacity = 0.085
  stage.add(grid)
  for (const radius of [8.6, 8.72]) {
    const ring = new T.Mesh(
      new T.RingGeometry(radius, radius + 0.025, 192),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.2, color: 0xc2d7dc }),
    )
    ring.rotateX(-Math.PI / 2)
    stage.add(ring)
  }
  stage.position.set(0, -1.704, -1.3)
  scene.add(stage)
  let last = 0,
    pending = 0
  let cabin: ReturnType<typeof inspectCockpit> | undefined
  let tour: ReturnType<typeof airportTour> | undefined
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const lap = item('lap') as HTMLInputElement
  lap.max = String(lapDuration)
  let seconds = 0
  let running = false
  function play(start: boolean) {
    running = start
    item('play').textContent = running ? 'Ⅱ  Pause' : '▶  Rundflug'
    item('play').setAttribute('aria-pressed', String(running))
    last = performance.now()
    invalidate()
  }
  item('play').onclick = () => play(!running)
  lap.oninput = () => {
    seconds = lap.valueAsNumber
    play(false)
  }
  let exterior = 'front'
  const view = new URLSearchParams(location.search).get('view') ?? ''
  let active = isTourView(view) || stations.includes(view) ? view : 'front'
  function pose(id: string) {
    if (id !== 'alpine' && running) play(false)
    active = id
    item('flyover').hidden = id !== 'alpine'
    studio.position.set(0, 0, 0)
    item('readout').textContent = ''
    canvas.style.cursor = ''
    const outside = isTourView(id)
    orbit.enablePan = !outside
    document.body.classList.toggle('tour', outside)
    for (const view of [...tourViews, 'front', 'rear', 'side', 'top', 'belly'])
      item(view).setAttribute('aria-pressed', String(view === id))
    const inside = stations.includes(id)
    document.body.classList.toggle('inside', inside)
    item('inside').setAttribute('aria-pressed', String(inside))
    item('inside').textContent = inside
      ? isTourView(exterior)
        ? 'Flugplatz'
        : 'Außenmodell'
      : 'Cockpit'
    // Only the exterior model casts shadows on the studio floor.
    key.castShadow = !inside
    studio.visible = orbit.enabled = !inside
    if (cabin) cabin.root.visible = inside
    if (inside) {
      cabin ??= inspectCockpit(scene, canvas, invalidate)
      for (const station of stations) item(station).setAttribute('aria-pressed', String(station === id))
      cabin.pose(id, camera.aspect)
      return
    }
    exterior = id
    camera.far = outside ? 60000 : 160
    camera.fov = outside ? (id === 'apron' || id === 'alpine' ? 32 : 43) : 33
    camera.updateProjectionMatrix()
    if (outside) {
      tour ??= airportTour(invalidate)
      tour.scene.add(studio)
      studio.rotation.set(0, Math.PI / 2, 0)
      const { eye, target, min, max } = tourPose(id, camera.aspect)
      orbit.minDistance = min
      orbit.maxDistance = max
      orbit.maxPolarAngle = id === 'alpine' ? Math.PI * 0.95 : Math.PI / 2 - 0.045
      orbit.target.copy(target)
      camera.position.copy(eye)
      orbit.update()
      invalidate()
      return
    }
    scene.add(studio)
    studio.rotation.set(0, 0, 0)
    orbit.minDistance = 2.3
    orbit.maxDistance = 125
    orbit.maxPolarAngle = Math.PI * 0.94
    invalidate()
    const vector: Record<string, number[]> = {
      belly: [0.66, -1, -0.46],
      front: [-1, 0.46, -0.85],
      rear: [-0.78, 0.46, 1],
      side: [-1, 0.05, 0],
      top: [0, 1, 0.001],
    }
    const dir = new T.Vector3(...vector[id]).normalize()
    const d =
      id === 'belly'
        ? Math.max(7.85, 9.6 / camera.aspect)
        : id === 'top'
          ? Math.max(34.8, 20.8 / camera.aspect)
          : Math.max(id === 'side' ? 17.8 : 20.9, (id === 'side' ? 34 : 32) / camera.aspect)
    orbit.target.set(0, id === 'top' ? 0 : 0.54, id === 'front' ? -1.31 : id === 'rear' ? -0.36 : -1.52)
    if (id === 'belly') orbit.target.set(0, -0.8, -0.94)
    camera.position.copy(orbit.target).addScaledVector(dir, d)
    orbit.update()
  }
  item('inside').onclick = () => {
    pose(orbit.enabled ? 'pilot' : exterior)
    invalidate()
  }
  item('airfield').onclick = () => pose('apron')
  item('studio').onclick = () => pose('front')
  for (const id of ['front', 'side', 'rear', 'top', 'belly', ...stations, ...tourViews])
    item(id).onclick = () => pose(id)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight, false)
    pose(active)
  }
  window.addEventListener('resize', resize)
  resize()
  const on = (id: string) => item(id).getAttribute('aria-pressed') === 'true'
  let gearTarget = 1
  const travel = item('travel') as HTMLInputElement
  const values = {
    noseCompression: 0,
    leftCompression: 0,
    rightCompression: 0,
    noseSteer: 0,
    noseSpin: 0,
    leftSpin: 0,
    rightSpin: 0,
    gearPosition: 1,
    brakePosition: 0,
    time: 0,
    aileron: 0,
    rudder: 0,
    elevator: 0,
    rpm: 0,
    throttle: 0,
  }

  function invalidate() {
    if (!pending) pending = requestAnimationFrame(draw)
  }
  function draw(ms: number) {
    pending = 0
    const dt = Math.min(0.24, (ms - last) / 1000)
    last = ms
    const field = isTourView(active)
    const gear = gearTarget,
      brakes = Number(on('brakes')),
      test = !field && on('test')
    values.gearPosition += T.MathUtils.clamp(gear - values.gearPosition, -dt * 0.83, dt * 0.83)
    values.brakePosition += T.MathUtils.clamp(brakes - values.brakePosition, -2 * dt, 2 * dt)
    values.time += dt
    const phase = values.time * 2.7
    values.aileron = test ? 0.33 * Math.sin(phase) : 0
    values.elevator = test ? 0.29 * Math.cos(phase) : 0
    values.rudder = test ? 0.45 * Math.sin(phase * 0.75) : 0
    values.rpm = test ? 0.77 + 0.2 * Math.cos(phase * 0.55) : 0
    const deployed = T.MathUtils.smoothstep(values.gearPosition, 0.92, 1)
    const compression = test ? deployed * (0.056 + 0.047 * Math.sin(phase)) : 0
    values.noseCompression = values.leftCompression = values.rightCompression = compression
    model.root.position.y = pilotEye.y - compression
    values.noseSteer = values.rudder * deployed
    if (test) {
      values.noseSpin += (deployed * dt) / 0.251
      values.leftSpin = values.rightSpin += (deployed * dt) / 0.337
    }
    travel.value = String(Math.round(values.gearPosition * 100))
    item('percent').textContent = travel.value + ' %'
    const inside = cabin?.root.visible
    stage.visible = !inside && camera.position.y > -0.6
    inspection.visible = !inside && !stage.visible
    const night = on('night')
    const mode = night ? 'night' : on('dusk') ? 'sunset' : on('grey') ? 'overcast' : 'day'
    model.setSky(mode, false, !field)
    key.intensity = night ? 0.55 : 2.77
    key.color.setHex(night ? 0x8aaeff : 0xfff3e5)
    rim.intensity = night ? 0.59 : 2.04
    fill.intensity = night ? 0.125 : 0.83
    ambient.intensity = night ? 0.25 : 1.37
    inspection.intensity = night ? 0.5 : 1.95
    cabin?.setNight(night)
    if (cabin && inside) {
      cabin.update(values.time, values.gearPosition, values.brakePosition, test, gear >= 0.5, !!brakes)
      renderer.render(scene, cabin.camera)
    } else {
      const lights = cabin?.controls.switches
      if (tour && isTourView(active)) {
        const airborne = active === 'alpine'
        if (airborne) {
          if (running) seconds = (seconds + dt) % lapDuration
          lap.value = String(seconds)
          item('elapsed').textContent =
            Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
        }
        const origin = tour.configure(mode, active, camera.position, airborne ? seconds : values.time)
        model.update({
          ...values,
          x: origin.x,
          y: origin.y,
          z: origin.z,
          time: airborne ? seconds : values.time,
          gearPosition: airborne ? 0 : 1,
          brakePosition: 0,
          rpm: airborne ? 0.84 : 0,
          throttle: airborne ? 0.67 : 0,
        })
        model.lighting(night, lights?.position ?? true, false)
        if ('yaw' in origin) {
          studio.rotation.set(0.045, origin.yaw, origin.bank, 'YXZ')
          studio.position.set(0, 0, 1.35).applyQuaternion(studio.quaternion)
        }
        renderer.render(tour.scene, camera)
      } else {
        model.lighting(
          night,
          lights?.position ?? true,
          (lights?.landing ?? night) && values.gearPosition >= 0.95,
        )
        model.update(values)
        renderer.render(scene, camera)
      }
    }
    if (running || (active === 'bridge' && !night && !reducedMotion.matches)) invalidate()
    if (test || gear !== values.gearPosition || brakes !== values.brakePosition) invalidate()
  }
  const lighting = ['night', 'dusk', 'grey']
  for (const id of ['gear', 'brakes', 'test', ...lighting])
    item(id).onclick = () => {
      last = performance.now()
      item(id).setAttribute('aria-pressed', String(!on(id)))
      if (lighting.includes(id)) {
        if (on(id))
          for (const other of lighting)
            if (other !== id) item(other).setAttribute('aria-pressed', 'false')
        document.body.classList.toggle('night', on('night'))
      }
      if (id === 'gear') gearTarget = Number(on(id))
      invalidate()
    }
  travel.oninput = () => {
    values.gearPosition = gearTarget = travel.valueAsNumber / 100
    item('gear').setAttribute('aria-pressed', String(gearTarget >= 0.5))
    invalidate()
  }
  orbit.addEventListener('change', invalidate)
  window.addEventListener('resize', invalidate)
  item('status').hidden = true
  invalidate()
}
hangar().catch((e) => {
  item('status').textContent = 'Modell konnte nicht geladen werden. WebGL 2 erforderlich.'
  console.error(e)
})
