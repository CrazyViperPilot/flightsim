import { smokeControl } from './render/displaySmoke'
import { Radio } from './radio'
import { radioPanel } from './radio/panel'
import { replayPlayer } from './replayPlayer'
import { gVision, visionAt } from './render/gVision'
import { formationHint, formationThrottle } from './missions/formation'
import { rangeHint, rangeId, rangeTargets } from './missions/range'
import { WeaponSystem } from './weapons'
import { createWeaponVisuals } from './weapons/visuals'
import { createEscort, wingmanAt, type Escort } from './aircraft/wingman'
import { airportHint, fieldHeight } from './world/airports'
import { coverBudget } from './world/regionalCover'
import { rainfall, rainIntensity } from './world/rain'
import { gloomAt, weatherAt } from './world/weatherFront'
import { flashHaze, flashLight, lightning, thunderclaps } from './world/lightning'
import { canvasTarget, depthMode, isReversed, reverseCamera } from './render/depth'
import { germanyTerrain } from './world/germanyTerrain'
import { groundVariant, type GroundVariant } from './world/groundShader'
import {
  approachCity,
  mapPercent,
  coordinates,
  locationHint,
  elevation,
  type Departure,
} from './world/germany'
import { demoControls } from './simulation/demo'
import { outdoorLighting } from './world/lighting'
import * as T from 'three'
import { finishing } from './render/finish'
import { adaptiveResolution } from './render/resolution'
import { displayClock } from './render/motion'
import { coveredRows } from './cockpit/occlusion'
import { burner, nozzleExit } from './aircraft/exhaust'
import { lowPass, paintSampler, trainingSurface } from './world/lowPass'
import { groundShadow } from './aircraft/groundShadow'
import { landingLight } from './aircraft/landingLight'
import { Recorder } from './recording'
import { surface } from './cockpit/displays'
import { createSimulation } from './simulation'
import { spawns } from './simulation/model'
import { neutral, type FlightState, type ControlInput } from './contracts'
import { createWorld, terrainHeight } from './world'
import { createCockpit } from './cockpit'
import { closeUp, closeUps, type CloseUp } from './cockpit/closeUp'
import { airTraffic } from './cockpit/radar'
import { flightPlan } from './cockpit/waypoints'
import { createAircraft, pilotEye } from './aircraft'
import { makeXR } from './xr'
import { fitCockpit, hintPlace } from './xr/fit'
import { valley, valleyHint, valleyIndex, gateRadius } from './missions/valley'
import { taxiHint } from './missions/taxi'
import { taxiRoute } from './world/taxiRoute'
import { detectObstacleCollision } from './world/obstacles'
import { Mission, missions, type Day } from './missions'
import type { Options } from './main'
import type { FlightAudio } from './audio'
import type { Surroundings } from './audio/levels'
export type Game = Awaited<ReturnType<typeof createGame>>
type UI = {
  finish: (title: string, text: string, score: number) => void
  error: (message: string) => void
  menu: () => void
  togglePause: () => void
  endReplay: () => void
}
const el = (s: string) => document.getElementById(s)!
const clamp = T.MathUtils.clamp
// Rise over run up to which the rendered training valley matches terrainHeight.
const valleySlope = 0.15
export function mix(a: FlightState, b: FlightState, f: number) {
  const s = { ...b }
  for (const k of [
    'x',
    'y',
    'z',
    'speed',
    'verticalSpeed',
    'time',
    'pitch',
    'throttle',
    'rpm',
    'gearPosition',
    'noseCompression',
    'leftCompression',
    'rightCompression',
    'noseSteer',
    'noseSpin',
    'leftSpin',
    'rightSpin',
    'aileron',
    'elevator',
    'rudder',
    'brakePosition',
  ] as const)
    s[k] = T.MathUtils.lerp(a[k], b[k], f)
  for (const k of ['heading', 'roll'] as const)
    s[k] = a[k] + Math.atan2(Math.sin(b[k] - a[k]), Math.cos(b[k] - a[k])) * f
  return s
}
export async function createGame(prefs: Options, audio: FlightAudio, ui: UI) {
  const canvas = el('flight') as HTMLCanvasElement
  const depth = await depthMode()
  const renderer = new T.WebGLRenderer({
    canvas,
    // A headset takes its sample count from here, even if the canvas needs none.
    antialias: true,
    reversedDepthBuffer: depth === 'reversed',
    logarithmicDepthBuffer: depth === 'logarithmic',
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    rig = new T.Group(),
    camera = new T.PerspectiveCamera(64, 1, 0.05, 60000)
  const picture = isReversed(renderer) ? canvasTarget(renderer) : undefined
  const sun = new T.DirectionalLight(0xffefd7, 2.4),
    ambient = new T.HemisphereLight(0xe4f3ff, 0xaab3ad, 1.5)
  sun.position.set(-0.6, 0.65, -0.5)
  scene.add(rig, sun, ambient)
  const cockpit = createCockpit(),
    plane = await createAircraft()
  rig.add(cockpit.root, plane.root)
  const vision = gVision()
  cockpit.root.add(vision.mesh)
  let escort: ReturnType<typeof createEscort> | undefined
  let role: Escort = 'off'
  const world = createWorld(scene)
  const rain = rainfall(scene)
  const storm = lightning(scene, world.flash),
    claps = thunderclaps()
  let country: Awaited<ReturnType<typeof germanyTerrain>> | undefined
  let startPoint: Departure = approachCity('Berlin')
  const route = taxiRoute()
  scene.add(route)
  const illuminate = landingLight(scene)
  const outside = plane.outdoors(renderer),
    shadePanels = cockpit.outdoors(renderer)
  const finish = finishing(renderer),
    resolution = adaptiveResolution(),
    motion = displayClock(mix)
  const shadow = groundShadow(scene)
  // Visible surface for the shadow. The sea of the training area is drawn at 0 m.
  const groundAt = (x: number, z: number) =>
    country?.mesh.visible ? elevation(country.heights, x, z) : Math.max(0, terrainHeight(x, z))
  const wake = lowPass(scene, groundAt)
  const smoke = smokeControl(scene, canvas, el('smoke'))
  const weapons = new WeaponSystem(rangeTargets(), groundAt)
  const weaponVisuals = createWeaponVisuals(scene)
  let weaponsActive = false,
    buttonFire = false,
    xrFiring = false,
    fireQueued = false,
    switchQueued = false
  const around: Surroundings = { external: false, look: 0, burner: 0, rain: 0, ground: groundAt }
  const weaponSound: NonNullable<Surroundings['weapons']> = { events: weapons.events, seeker: 'off' }
  const valleySurface = trainingSurface(paintSampler(world.valleyPaint, 512, 2048))
  const input = neutral()
  const xr = makeXR(renderer, rig, cockpit, prefs, act)
  xr.space.add(camera)
  const isXR = () => renderer.xr.isPresenting
  function fit() {
    canvas.dataset.cockpit = fitCockpit(cockpit, xr.menu, isXR() ? prefs : undefined)
  }
  const strip = surface(800, 92)
  const hint = new T.Mesh(
    new T.PlaneGeometry(0.275, 0.0316),
    new T.MeshBasicMaterial({ map: strip.tex }),
  )
  // Sized and placed with the cockpit.
  hint.position.set(...hintPlace)
  cockpit.root.add(hint)
  let radio = new Radio('training')
  function transmitRadio() {
    if (!film && !paused && !demo && !mission.aerobatics && (prefs.radio || prefs.radioCaptions))
      radio.transmit()
  }
  const panel = radioPanel(transmitRadio)
  let caption = '', previousCaption = ''
  let previousHint = ''
  function guidance(text: string) {
    if (previousHint === text && previousCaption === caption) return
    previousCaption = caption
    previousHint = text
    const g = strip.g
    g.fillStyle = '#061413'
    g.fillRect(0, 0, 800, 92)
    g.font = 'bold 46px monospace'
    g.fillStyle = '#99ffb2'
    g.textAlign = 'center'
    if (caption) g.font = 'bold 38px monospace'
    g.fillText(text, 400, caption ? 37 : 62, 754)
    if (caption) {
      g.fillStyle = '#ffffff'
      g.font = 'bold 32px sans-serif'
      g.fillText(caption, 400, 79, 754)
    }
    strip.tex.needsUpdate = true
  }
  const ring = new T.Mesh(
    new T.TorusGeometry(1, 0.033, 6, 64),
    new T.MeshBasicMaterial({ color: 0xff942e, toneMapped: false }),
  )
  const nextRing = new T.Mesh(
    new T.TorusGeometry(1, 0.023, 5, 64),
    new T.MeshBasicMaterial({ color: 0x74e9ee, transparent: true, opacity: 0.66, depthWrite: false }),
  )
  scene.add(ring, nextRing)
  let demo = false,
    mission = new Mission(0),
    ext = false,
    paused = true,
    playing = false,
    latest: FlightState | undefined,
    before: FlightState | undefined,
    status = '',
    ready: (() => void) | undefined
  let recorder = new Recorder(),
    wasXR = false,
    groundMode: GroundVariant | null = null,
    records = recorder.frames,
    film: ReturnType<typeof replayPlayer> | undefined,
    prior: { ext: boolean; tracking: boolean; lookX: number; lookY: number; orbitDistance: number } | undefined
  const power = el('power') as HTMLInputElement
  const pressed = new Set<string>()
  let orbitDistance = 12.8
  let lookX = 0,
    lookY = 0,
    touchX = 0,
    touchY = 0,
    mDown = false,
    stickDown = false,
    buttonBrake = false
  const sim = createSimulation(
    (s) => {
      if (!playing || mission.done) return
      if (ready && s.time !== 0) return
      before = latest
      const hit = country?.mesh.visible ? undefined : before && detectObstacleCollision(before, s)
      if (hit && before) s = { ...mix(before, s, hit.time), crashed: true }
      latest = s
      motion.push(s, performance.now())
      if (ready) {
        ready()
        ready = undefined
      }
      if (paused) return
      recorder.record(s, smoke.emitting(s))
      if (weaponsActive) {
        weapons.step(s, {
          fire: !demo && (pressed.has('Space') || buttonFire || xrFiring || fireQueued),
          switchWeapon: switchQueued,
        })
        fireQueued = false
        switchQueued = false
      }
      const ammo = weaponsActive ? weapons.ammo() : undefined
      const empty = weaponsActive && weapons.aliveCount() === 0
      if (!s.crashed && !mission.aerobatics) radio.step(s, weaponsActive ? weapons.events : undefined, empty)
      const result = mission.step(
        s,
        country?.mesh.visible ? elevation(country.heights, s.x, s.z) : terrainHeight(s.x, s.z),
        hit?.id,
        mission.range && ammo
          ? {
              destroyed: weapons.destroyedCount(),
              total: weapons.totalTargets(),
              gunLeft: ammo.gun,
              missilesLeft: ammo.aim9x,
            }
          : undefined,
      )
      if (result) {
        const finalCall =
          mission.range && empty && !s.crashed && prefs.radioCaptions ? ' · ' + radio.at(s.time)?.text : ''
        saveFlight()
        if (isXR()) {
          pause(true)
          xr.show(result.title + finalCall + ' · ' + result.score + ' / 100', mission.aerobatics?.breakdown)
        } else ui.finish(result.title, result.text + finalCall, result.score)
      }
    },
    (msg) => {
      status = msg
      if (msg.startsWith('Fehler')) {
        ready?.()
        ready = undefined
        ui.error(msg)
      }
    },
  )
  function saveFlight() {
    if (demo) return
    recorder.save(missions[mission.id].name, status, prefs.quality, wasXR, depth, undefined, undefined, groundMode)
  }
  function resize() {
    if (isXR()) return
    renderer.setPixelRatio(
      Math.min(
        window.devicePixelRatio,
        prefs.quality === 'Ultra' ? 2 : prefs.quality === 'Balanced' ? 1.4 : 1,
      ) * resolution.scale,
    )
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  let quality = '',
    light: Day = 'day',
    changeable = false,
    // Sky light without a flash, and the brightness of the current one.
    skylight = ambient.intensity,
    glow = 0
  const local = { cover: 0, rain: 0, gloom: 0 }
  // Steady weather passes no gloom, its look comes with the light mode.
  function setWeather(amount: number, gloom: number) {
    const wet = !changeable && amount > 0
    local.rain = amount
    local.gloom = gloom
    world.setDay(light, wet, gloom)
    cockpit.setRain(amount)
    outside.setSky(light, wet, gloom)
    if (role !== 'off') escort?.configure(light, wet, gloom)
    country?.setWeather(light, amount, gloom, changeable)
    shadow.configure(light, wet, gloom)
    outdoorLighting(sun, ambient, light, gloom)
    skylight = ambient.intensity
    cockpit.sun
      .copy(sun.position)
      .normalize()
      .multiplyScalar(wet || light === 'overcast' ? 0 : 1 - gloom)
    rain.configure(amount)
    canvas.dataset.rain = String(amount > 0)
  }
  /** Weather of the front at the jet. Nothing to do in between two fronts. */
  function passFront(s: Pick<FlightState, 'x' | 'y' | 'z' | 'time'>, force = true) {
    const { rain: amount, gloom } = local
    weatherAt(s.x, s.z, s.time, local)
    const next = gloomAt(local.cover, s.y)
    if (force || local.rain !== amount || next !== gloom) setWeather(local.rain, next)
  }
  /** Flash of the thunderstorm at the jet. Call after `passFront`. */
  function strike(s: Pick<FlightState, 'x' | 'y' | 'z' | 'time'>) {
    const enabled = changeable && (isXR() ? prefs.lightningXR : prefs.lightning)
    if (canvas.dataset.lightning !== String(enabled)) {
      canvas.dataset.lightning = String(enabled)
      delete canvas.dataset.strike
    }
    const next = storm.update(s, enabled, groundAt)
    if (!next && !glow) return
    if (!glow) canvas.dataset.strike = s.time.toFixed(1)
    glow = next
    ambient.intensity = skylight + flashLight(light, glow)
    world.flashHaze(flashHaze(light, glow))
    const { x, y, z } = world.flash
    const metres = Math.hypot(x, y, z) || 1
    cockpit.flash.set(x / metres, y / metres, z / metres, glow)
  }
  /** Thunder follows the strikes even while the flashes are switched off. */
  function rumble(s: FlightState, look: number) {
    for (const { x, z, distance, strength } of (film?.claps ?? claps)(s))
      audio.thunder(distance, strength, Math.sin(Math.atan2(x - s.x, s.z - z) - s.heading + look))
  }
  function configure() {
    if (quality !== prefs.quality) {
      world.quality(prefs.quality)
      quality = prefs.quality
      resolution.reset()
      resize()
    }
    role = mission.formation
      ? 'leader'
      : prefs.wingman && (mission.id === 0 || country?.mesh.visible)
        ? 'wingman'
        : 'off'
    canvas.dataset.escort = role
    weaponsActive = mission.id === rangeId || (mission.id === 0 && prefs.weapons)
    weaponVisuals.setEnabled(weaponsActive)
    canvas.dataset.weapons = String(weaponsActive)
    cockpit.controls.ufc.weapons = weaponsActive
    el('weapon').hidden = el('fire').hidden = !weaponsActive || demo
    if (role !== 'off') escort ??= createEscort(scene, plane)
    const weather = country?.mesh.visible ? prefs.weather : 'dry'
    const wet = weather === 'rain'
    light = mission.id === 5 ? 'sunset' : wet && prefs.day === 'day' ? 'overcast' : prefs.day
    changeable = weather === 'changeable'
    world.setFront(changeable)
    if (changeable) outside.prepare(light)
    finish.configure(light, prefs.quality)
    cockpit.setNight(light === 'night')
    canvas.dataset.light = light
    canvas.dataset.weather = weather
    if (changeable) passFront(latest ?? { ...startPoint, y: 0, time: 0 })
    else setWeather(Number(wet), 0)
    el('stats').hidden = !prefs.stats
    fit()
  }
  // A separate lens follows landmarks or local air traffic without changing
  // the pilot's controls, head pose, or the normal camera's zoom and rotation.
  const sight = new T.PerspectiveCamera(20, 1, 16, 60000)
  if (picture) [camera, sight].forEach(reverseCamera)
  const cityButton = el('cityView')
  let tracking = false,
    viewTitle = 'Stadtblick'
  function cityView(on = !tracking) {
    tracking = on
    if (on) closer()
    cityButton.setAttribute('aria-pressed', String(on))
  }
  // A closer look at the keypad, the left or the right screen. The flight goes on.
  const near = closeUp(camera)
  function closer(target?: CloseUp) {
    if (target && (isXR() || film || demo || !playing)) return
    if (target && ext) view(false)
    if (target) cityView(false)
    near.view = target
    cockpit.hover()
    canvas.dataset.closeUp = target ?? 'false'
    el('icpView').setAttribute('aria-pressed', String(!!target))
  }
  /** One after the other, then back to the pilot. */
  const nextCloseUp = () => closer(closeUps[near.view ? closeUps.indexOf(near.view) + 1 : 0])
  function view(outside: boolean) {
    cityView(false)
    closer()
    near.reset()
    ext = outside && !isXR()
    hint.visible = isXR()
    plane.external(ext)
    cockpit.root.visible = !ext
    canvas.dataset.view = ext ? 'external' : 'cockpit'
    orbitDistance = 12.8
    lookX = ext ? -0.58 : 0
    lookY = ext ? 0.31 : 0
    if (ext && country?.mesh.visible) {
      lookX = -0.17
      lookY = 0.28
      orbitDistance = 19
    }
    if (ext && mission.formation) {
      lookX = -0.085
      lookY = 0.16
      orbitDistance = 18
    }
    if (ext && prefs.wingman && (mission.id === 0 || country?.mesh.visible)) {
      lookX = -1.52
      lookY = 0.12
      orbitDistance = 21
    }
    if (ext && demo) {
      lookX = 0
      lookY = 0.16
      orbitDistance = 17.5
    }
    if (ext && route.visible) {
      lookX = 0
      lookY = 0.54
      orbitDistance = 17
    }
  }
  function pause(value: boolean) {
    if (value) panel()
    paused = value
    recorder.pause(value)
    sim.pause(value)
    motion.hold()
    pressed.clear()
    audio.pause(value)
    touchX = touchY = 0
    buttonBrake = false
    buttonFire = false
    xrFiring = false
    fireQueued = false
    switchQueued = false
    if (!value) {
      last = performance.now()
      xr.hide()
    }
    canvas.dataset.paused = String(value)
  }
  function act(action: string) {
    if (action === 'pause' || action === 'resume') {
      if (mission.done) {
        if (action === 'resume') void start(mission.id).catch((e) => ui.error(String(e)))
        return
      }
      pause(!paused)
      if (paused) xr.show('Pausiert')
    }
    if (action === 'com1') {
      canvas.dataset.control = action
      transmitRadio()
      audio.click()
      return
    }
    if (cockpit.select(action)) {
      canvas.dataset.control = action
      const weapon = cockpit.controls.ufc.takeWeapon()
      if (weapon && !paused && !film) switchQueued = weaponsActive && weapons.selected !== weapon
      audio.click()
      return
    }
    if (action === 'restart') void start(mission.id).catch((e) => ui.error(String(e)))
    if (action === 'exit') ui.menu()
    if (action === 'gear' && !latest?.grounded) input.gear = !input.gear
    if (action === 'airbrake') input.airbrake = !input.airbrake
    if (action === 'brakes') buttonBrake = !buttonBrake
    if (action === 'smoke') {
      if (!paused && !film) smoke.toggle()
      return
    }
    if (action === 'weapon') {
      if (weaponsActive && !paused && !film) switchQueued = true
      return
    }
    if (action === 'assist') prefs.assist = !prefs.assist
    if (action === 'grip') prefs.grip = !prefs.grip
    if (action === 'assist' || action === 'grip') {
      try {
        localStorage.setItem('viper.options', JSON.stringify(prefs))
      } catch {}
    }
    audio.click()
  }
  function stop() {
    if (playing && !demo) saveFlight()
    delete canvas.dataset.radio
    ready?.()
    ready = undefined
    playing = false
    pause(true)
    audio.seek()
    renderer.setAnimationLoop(null)
    film?.close()
    film = undefined
    void renderer.xr
      .getSession()
      ?.end()
      .catch(() => {})
    xr.reset()
  }
  async function start(id: number, session?: XRSession, preview = false, point?: Departure) {
    if (playing && !demo) saveFlight()
    audio.radio?.stop()
    panel()
    if (session) {
      await xr.enter(session)
      session.addEventListener(
        'end',
        () => {
          xr.reset()
          fit()
          resize()
          if (playing) ui.menu()
        },
        { once: true },
      )
      session.addEventListener('visibilitychange', () => {
        if (session.visibilityState !== 'visible' && playing) {
          pause(true)
          xr.show('Pausiert')
        }
      })
    }
    const germany = missions[id].spawn === 'germany'
    if (germany) {
      if (point) startPoint = point
      if (!country) {
        country = await germanyTerrain()
        scene.add(country.mesh)
      }
    }
    if (country) country.mesh.visible = germany
    if (germany && country) {
      groundMode = groundVariant(isXR())
      country.setGroundVariant(groundMode)
      canvas.dataset.ground = groundMode
    } else {
      groundMode = null
      delete canvas.dataset.ground
    }
    world.showValley(!germany)
    cityButton.hidden = true
    el('mapToggle').hidden = !germany
    el('overview').hidden = !germany || innerWidth < 760
    el('mapToggle').setAttribute('aria-pressed', String(!el('overview').hidden))
    demo = preview && !isXR() && id === 3
    canvas.dataset.demo = String(demo)
    el('mobile').hidden = el('icpView').hidden = demo
    mission = new Mission(id)
    smoke.reset(id === 0 || germany || !!mission.aerobatics, !!mission.aerobatics)
    radio = new Radio(
      germany ? 'germany' : mission.formation ? 'formation' : mission.range ? 'range' : 'training',
    )
    weapons.reset()
    weaponVisuals.reset()
    audio.seek()
    cockpit.reset(flightPlan(id))
    paused = true
    playing = true
    route.visible = missions[id].spawn === 'apron'
    view(route.visible || demo || germany)
    xr.hide()
    film?.close()
    film = undefined
    recorder = new Recorder()
    records = recorder.frames
    wasXR = isXR()
    before = latest = undefined
    motion.reset()
    pressed.clear()
    buttonBrake = false
    buttonFire = false
    xrFiring = false
    fireQueued = false
    switchQueued = false
    const { spawn } = missions[id]
    mDown = stickDown = false
    touchX = touchY = 0
    const airport = germany && startPoint.airport
    Object.assign(input, neutral(), {
      gear: !!airport || spawn === 'runway' || spawn === 'approach' || spawn === 'apron',
      throttle: mission.formation ? formationThrottle : spawns[airport ? 'runway' : spawn][3],
    })
    power.value = String(input.throttle)
    configure()
    if (germany && country) country.precompile(renderer, scene, camera)
    resize()
    el('goal').textContent = missions[id].goal
    const initialized = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        ready = undefined
        reject(Error('Zeitüberschreitung beim Laden von JSBSim'))
      }, 20000)
      ready = () => {
        clearTimeout(timer)
        resolve()
      }
    })
    sim.reset(
      spawn,
      demo,
      germany && country ? { start: startPoint, heights: country.heights } : undefined,
    )
    sendInput()
    await initialized
    if (!playing || status.startsWith('Fehler'))
      throw Error(status.startsWith('Fehler') ? status : 'Sitzung beendet')
    last = performance.now()
    frames = lateSeconds = 0
    pause(false)
    renderer.setAnimationLoop(render)
  }
  const key = (name: string) => Number(pressed.has(name))
  window.addEventListener('keydown', (e) => {
    if (!playing || paused || isXR() || e.repeat) return
    if (e.code === 'KeyO') act('smoke')
    if (e.code === 'KeyU') transmitRadio()
    if (e.code === 'Space') {
      e.preventDefault()
      if (weaponsActive && !film) fireQueued = true
    }
    pressed.add(e.code)
    if (e.code === 'KeyG') act('gear')
    if (e.code === 'KeyF') act('airbrake')
    if (e.code === 'KeyX') act('weapon')
    if (e.code === 'KeyL') act('landing')
    if (e.code === 'KeyJ') act('position')
    if (e.code === 'KeyV') act('restore')
  })
  window.addEventListener('keyup', (e) => pressed.delete(e.code))
  window.addEventListener('blur', () => {
    pressed.clear()
    buttonFire = false
  })
  window.addEventListener('resize', resize)
  const pointerRay = new T.Raycaster()
  let pressedControl: ReturnType<typeof cockpit.aim>
  let pressX = 0,
    pressY = 0
  function aim(e: PointerEvent) {
    if (ext || isXR() || !playing || paused) return
    pointerRay.setFromCamera(
      new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
      camera,
    )
    return cockpit.aim(pointerRay)
  }
  canvas.onpointerdown = (e) => {
    if (film && !film.free) return
    canvas.setPointerCapture(e.pointerId)
    pressX = e.clientX
    pressY = e.clientY
    pressedControl = aim(e)
    cockpit.hover(pressedControl?.object, pressedControl?.spot)
    mDown = true
  }
  canvas.onpointermove = (e) => {
    if (!mDown) {
      const target = aim(e)
      canvas.style.cursor = target ? 'pointer' : ''
      canvas.title = target?.label ?? ''
      cockpit.hover(target?.object, target?.spot)
      return
    }
    // A press on a key or a target never turns the view, however far it slides.
    if (near.view || pressedControl?.spot || pressedControl?.object.userData.keypad) return
    if (pressedControl && Math.hypot(e.clientX - pressX, e.clientY - pressY) < 6) return
    pressedControl = undefined
    lookX -= e.movementX * 0.005
    lookY = clamp(lookY + e.movementY * 0.005, -1.35, 1.35)
  }
  canvas.onpointerup = (e) => {
    if (mDown && pressedControl) {
      // The map moves below the pointer. The target under the press counts.
      const { object, action } = pressedControl
      if (aim(e)?.object === object) act(action)
    }
    mDown = false
    pressedControl = undefined
    if (e.pointerType !== 'mouse') cockpit.hover()
  }
  canvas.onpointercancel = () => {
    mDown = false
    pressedControl = undefined
    cockpit.hover()
  }
  canvas.onpointerleave = () => cockpit.hover()
  canvas.onwheel = (event) => {
    if (!ext || !playing || isXR() || (film && !film.free)) return
    event.preventDefault()
    orbitDistance = clamp(orbitDistance * Math.exp(event.deltaY * 0.001), 9.6, 32)
  }
  // Two quick taps on a key are two entries.
  canvas.ondblclick = (e) => {
    if (!near.view && !aim(e as PointerEvent)) view(ext)
  }
  const joy = el('joy')
  joy.onpointerdown = (e) => {
    stickDown = true
    joy.setPointerCapture(e.pointerId)
  }
  joy.onpointermove = (e) => {
    if (!stickDown) return
    const rect = joy.getBoundingClientRect()
    touchX = clamp((e.clientX - rect.x - 60) / 47, -1, 1)
    touchY = clamp((e.clientY - rect.y - 60) / 47, -1, 1)
    joy.firstElementChild!.setAttribute(
      'style',
      'transform:translate(' + touchX * 42 + 'px,' + touchY * 42 + 'px)',
    )
  }
  joy.onpointerup = joy.onpointercancel = () => {
    touchX = touchY = 0
    stickDown = false
    joy.firstElementChild!.removeAttribute('style')
  }
  el('smoke').onclick = () => act('smoke')
  el('weapon').onclick = () => act('weapon')
  el('fire').onpointerdown = () => {
    buttonFire = true
    if (weaponsActive && !paused && !film) fireQueued = true
  }
  el('fire').onpointerup = el('fire').onpointercancel = () => (buttonFire = false)
  el('gear').onclick = () => act('gear')
  el('brake').onpointerdown = () => (buttonBrake = true)
  el('brake').onpointerup = el('brake').onpointercancel = () => (buttonBrake = false)
  power.oninput = () => (input.throttle = power.valueAsNumber)
  function sendInput() {
    input.turbulence = prefs.turbulence ? (isXR() ? 0.4 : 1) : 0
    input.weather = prefs.weather
    input.assist = prefs.assist && !mission.aerobatics
    sim.input(input)
  }
  function controls(dt: number, frame?: XRFrame) {
    if (demo && latest) {
      Object.assign(input, demoControls(latest))
      return
    }
    input.pitch = key('ArrowDown') - key('ArrowUp') + touchY
    input.roll = key('ArrowRight') - key('ArrowLeft') + key('KeyD') - key('KeyA') + touchX
    input.yaw = key('KeyE') - key('KeyQ')
    if (route.visible) {
      input.yaw += input.roll
      input.roll = 0
    }
    input.throttle += dt * (key('KeyW') - key('KeyS')) * 0.55
    input.brakes = pressed.has('KeyB') || buttonBrake
    xrFiring = frame ? xr.update(frame, input, dt) : false
    if (xrFiring && weaponsActive && !paused && !film) fireQueued = true
    canvas.dataset.power = String(Math.round(input.throttle * 100))
    if (paused) return
    input.throttle = clamp(input.throttle, 0, 1)
    for (const k of ['pitch', 'roll', 'yaw'] as const)
      input[k] = clamp(input[k] * prefs.sensitivity, -1, 1)
    power.value = String(input.throttle)
    sendInput()
  }
  function replay() {
    if (isXR() || film || records.length < 2) return false
    prior = { ext, tracking, lookX, lookY, orbitDistance }
    view(true)
    film = replayPlayer(records, groundAt, audio, endReplay, camera, pilotEye)
    el('goal').textContent = 'Wiederholung'
    return true
  }
  function endReplay() {
    if (!film || !prior) return
    panel()
    film.close()
    film = undefined
    view(prior.ext)
    cityView(prior.tracking)
    lookX = prior.lookX
    lookY = prior.lookY
    orbitDistance = prior.orbitDistance
    prior = undefined
    ui.endReplay()
  }
  type Pass = { calls: number; triangles: number } | undefined
  const count = () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  })
  const outsideWorld: T.Object3D[] = []
  // From the seat, draw the world only above the rim of the cockpit and then
  // the cockpit over it. See cockpit/occlusion.ts for the reason.
  function draw(view: T.PerspectiveCamera, passes: Pass[]) {
    let covered = 0
    if (view === camera && !ext && !isXR()) {
      scene.updateMatrixWorld()
      covered = coveredRows(camera, cockpit.root)
    }
    if (covered < 0.02) {
      renderer.render(scene, view)
      passes.push(count())
      return
    }
    renderer.autoClear = false
    renderer.clear()
    if (covered < 1) {
      const rows = Math.floor(covered * innerHeight)
      cockpit.root.visible = false
      renderer.setScissorTest(true)
      renderer.setScissor(0, rows, innerWidth, innerHeight - rows)
      renderer.render(scene, view)
      passes.push(count())
      renderer.setScissorTest(false)
      cockpit.root.visible = true
    }
    // Keep the lights, or the finishes would need a second set of shaders.
    outsideWorld.length = 0
    for (const o of [...scene.children, ...rig.children])
      if (o.visible && o !== rig && o !== cockpit.root && !(o instanceof T.Light)) {
        o.visible = false
        outsideWorld.push(o)
      }
    scene.matrixWorldAutoUpdate = false
    renderer.render(scene, view)
    passes.push(count())
    scene.matrixWorldAutoUpdate = true
    for (const o of outsideWorld) o.visible = true
    renderer.autoClear = true
  }
  let last = 0,
    frames = 0,
    lateSeconds = 0
  function render(time: number, frame?: XRFrame) {
    if (!playing || !latest || (paused && !film && !isXR())) return
    const now = performance.now(),
      interval = (now - last) / 1000,
      dt = clamp(interval, 0, 0.1)
    last = now
    // The frame time follows the display, performance.now() the load before it.
    const at = Math.abs(time - now) < 100 ? time : now
    // Spread the vegetation of the next kilometre over the preceding frames,
    // in proportion to the frame time so slow devices finish in time as well.
    coverBudget.ms = clamp(dt * 120, 1.5, 12)
    if (!film) controls(dt, frame)
    const s = film
      ? film.sample(now, lookX, lookY, orbitDistance)
      : motion.sample(at) ?? latest
    if (route.visible) route.position.set(-s.x, -s.y, -s.z)
    const germany = country?.mesh.visible ? country : undefined
    const site = germany?.update(
      s.x,
      s.z,
      s.time,
      isXR() || prefs.quality === 'Performance',
      startPoint.train,
      startPoint.scenic,
      s.y,
    )
    const parked = s.grounded && s.speed < 0.5 && input.throttle <= 0.01 && !film
    const traffic =
      parked && startPoint.airport && !isXR() && Math.hypot(s.x - startPoint.x, s.z - startPoint.z) < 100
        ? germany?.traffic(startPoint.airport)
        : undefined
    const hideSight = isXR() || (!traffic && (!site || s.grounded))
    if (cityButton.hidden !== hideSight) cityButton.hidden = hideSight
    const title = traffic ? 'Flugverkehr' : (site?.view ?? 'Stadtblick')
    if (viewTitle !== title) {
      viewTitle = title
      cityButton.setAttribute('aria-label', title)
      cityButton.title = title + ' (Z)'
      cityView(false)
    }
    if (tracking && hideSight) cityView(false)
    if (tracking && traffic) traffic.follow(sight, camera.aspect)
    else if (tracking && site && germany) {
      sight.position.set(0, 0, 0)
      const dx = site.x - s.x,
        dz = site.z - s.z
      const dy = elevation(germany.heights, site.x, site.z) + site.aim - s.y
      sight.aspect = camera.aspect
      const distance = Math.max(1, Math.hypot(dx, dy, dz))
      sight.fov = Math.min(
        100,
        T.MathUtils.radToDeg(2 * Math.atan(site.width / (2 * distance * Math.min(1.55, sight.aspect)))),
      )
      sight.updateProjectionMatrix()
      sight.lookAt(dx, dy, dz)
    }
    if (changeable) passFront(s, false)
    strike(s)
    world.update(s.x, s.y, s.z, s.time, undefined, isXR())
    if (film) rig.quaternion.copy(film.attitude)
    else rig.rotation.set(s.pitch, -s.heading, -s.roll, 'YXZ')
    rig.position.copy(pilotEye).applyQuaternion(rig.quaternion)
    if (!isXR() && !film) {
      // Raise the desktop eye within the HUD eye box for better terrain visibility.
      camera.position.set(0, ext ? 0 : 0.056, 0)
      if (ext) {
        camera.rotation.set(-lookY, lookX, 0, 'YXZ')
        camera.translateZ(orbitDistance / Math.min(1, camera.aspect / 1.22))
        camera.position.sub(pilotEye)
        camera.position.z -= 0.87
        camera.position.y += 0.44
      } else {
        camera.rotation.set(-0.16 - lookY, lookX, 0, 'YXZ')
        near.apply(dt, innerHeight)
      }
    }
    const { switches, night } = cockpit.controls
    plane.lighting(night, switches.position, switches.landing && s.gearPosition >= 0.95)
    const lightGround = germany
      ? fieldHeight(s)
      : Math.abs(s.x) < 300 && s.z > -1800 && s.z < 7200
        ? 20
        : undefined
    illuminate(s, switches.landing, night, lightGround)
    // The mesh of the training valley only follows terrainHeight on gentle ground.
    shadow.update(s, groundAt, germany ? undefined : valleySlope)
    plane.update(s)
    escort?.update(role, s, records, groundAt, isXR() || prefs.quality === 'Performance')
    const low = mission.id === 3
    const index = low && film ? valleyIndex(s.z) : mission.index
    const target = low ? valley[index] : mission.target
    const weaponSnap = weaponsActive ? weapons.snapshotAt(s.time) : undefined
    const weaponHud = weaponsActive ? weapons.hudState(s) : undefined
    if (weaponHud) {
      canvas.dataset.weapon = weaponHud.selected
      canvas.dataset.ammo = String(weaponHud.ammo)
      canvas.dataset.targets = weaponHud.targetsAlive + '/' + weaponHud.targetsTotal
      canvas.dataset.lock = weaponHud.shoot ? 'shoot' : weaponHud.locked ? 'lock' : 'none'
    } else {
      delete canvas.dataset.weapon
      delete canvas.dataset.ammo
      delete canvas.dataset.targets
      delete canvas.dataset.lock
    }
    if (!ext) {
      const gate = low ? target : undefined
      const traffic = () =>
        airTraffic(s, {
          targets: weaponSnap?.targets,
          leader: role === 'leader',
          wingman: role === 'wingman' ? wingmanAt(s, records, groundAt) : undefined,
          germany: !!germany,
        })
      const scene = [s, input, false, gate, germany?.chart, weaponHud, groundAt, traffic] as const
      const { steer, low: below } = cockpit.update(...scene)
      const { mfd, ded } = cockpit.controls
      canvas.dataset.mfd = mfd.page('right')
      canvas.dataset.leftMfd = mfd.page('left')
      canvas.dataset.contact = mfd.selected?.name ?? ''
      canvas.dataset.ded = ded
      canvas.dataset.steer = steer?.name ?? ''
      canvas.dataset.alow = String(below)
    }
    const next = low && valley[index + 1]
    nextRing.visible = !!next
    if (next) {
      nextRing.scale.setScalar(gateRadius)
      nextRing.position.set(next[0] - s.x, next[1] - s.y, next[2] - s.z)
    }
    const lastPass = low ? mission.passes.at(-1) : undefined
    const feedback =
      lastPass && s.time >= lastPass.time && s.time - lastPass.time < 1.6
        ? 'Ring ' +
          index +
          ' · ' +
          lastPass.points +
          '/100 · ' +
          Math.round(lastPass.error) +
          ' m Abweichung'
        : ''
    ring.visible = !!target
    if (target) {
      ring.position.set(target[0] - s.x, target[1] - s.y, target[2] - s.z)
      ring.scale.setScalar(low ? gateRadius : 290)
      if (low) ring.quaternion.identity()
      else ring.lookAt(0, 0, 0)
    }
    if (!paused || film?.playing) {
      around.external = ext
      around.look = isXR() ? camera.rotation.y + xr.space.rotation.y : film ? camera.rotation.y : lookX
      around.burner = burner(s.throttle, s.rpm)
      around.rain = local.rain * rainIntensity(s.y)
      around.escort = escort?.root
      if (weaponsActive) {
        weaponSound.seeker = weaponHud?.locked ? 'locked' : weaponHud?.lockTargetId ? 'tracking' : 'off'
        around.weapons = weaponSound
      } else around.weapons = undefined
      audio.update(s, around)
      if (changeable) rumble(s, around.look)
    }
    const call = !paused || film ? radio.at(s.time) : undefined
    const subtitle = prefs.radioCaptions ? call : undefined
    const radioPrompt =
      !film && !paused && !demo && !mission.aerobatics && (prefs.radio || prefs.radioCaptions)
        ? radio.prompt(s.time)
        : undefined
    caption = isXR()
      ? (subtitle?.text ?? (!call && radioPrompt ? 'COM 1 · ' + radioPrompt.label : ''))
      : ''
    if (isXR() && caption) canvas.dataset.radio = caption
    else delete canvas.dataset.radio
    if (!isXR()) panel(subtitle, radioPrompt)
    audio.radio?.play(
      prefs.radio && (!film || (film.playing && film.normalSpeed)) ? call : undefined,
      s.time,
    )
    if (isXR() && mission.aerobatics) guidance(mission.aerobatics.hint(s, prefs.assist, true))
    else if (isXR() && mission.formation) guidance(formationHint(s, true))
    else if (isXR() && weaponHud)
      guidance(
        rangeHint(
          weaponHud,
          weaponHud.targetsAlive,
          weaponHud.targetsTotal,
          s.time,
          true,
          mission.id === 0,
        ),
      )
    else if (isXR() && (frames % 10 === 0 || caption !== previousCaption)) {
      const course =
        (Math.round((Math.atan2(ring.position.x, -ring.position.z) * 180) / Math.PI) + 360) % 360
      guidance(
        germany
          ? locationHint(s)
          : low
            ? feedback || valleyHint(s, index, terrainHeight(s.x, s.z), true)
            : route.visible
              ? taxiHint(s, mission.index === 1, true)
              : target
                ? 'RING ' +
                  (mission.index + 1) +
                  ' · ' +
                  course +
                  '° · ' +
                  (ring.position.length() / 1000).toFixed(1) +
                  ' KM'
                : mission.touchdown !== null
                  ? 'X · BREMSEN'
                  : missions[mission.id].name.toUpperCase() +
                    ' · ' +
                    Math.round(input.throttle * 100) +
                    '%',
      )
    }
    // Keep short turn cues and the moving map responsive at low frame rates.
    if (
      !isXR() && !film &&
      (mission.aerobatics || mission.formation ||
        weaponsActive ||
        low ||
        route.visible ||
        germany ||
        frames % 5 === 0)
    ) {
      const deg = (Math.round((s.heading * 180) / Math.PI) + 360) % 360
      if (germany && !el('overview').hidden) {
        const marker = el('aircraftMark')
        Object.assign(marker.style, mapPercent(s))
        marker.style.transform = 'translate(-50%,-50%) rotate(' + s.heading + 'rad)'
      }
      el('telemetry').textContent = [
        traffic && tracking ? 'Deine F-16C Block 50' : '',
        Math.round(s.speed * 1.94384) + ' kt',
        Math.round(s.y * 3.28084) + ' ft',
        'HDG ' + String(deg).padStart(3, '0') + '°',
        'Schub ' + Math.round(input.throttle * 100) + '%',
        s.gear ? 'Gear ↓' : 'Gear ↑',
        input.airbrake ? 'Luftbremse' : '',
        input.brakes ? 'Bremse' : '',
      ]
        .filter(Boolean)
        .join('   ·   ')
      el('goal').textContent = mission.aerobatics?.hint(s, prefs.assist, false) ?? (traffic
        ? tracking
          ? startPoint.airport + ' · Flugverkehr · Bahn ' + traffic.runway + ' · Z zurück'
          : airportHint(s) + ' · Z Flugverkehr'
        : germany
            ? (airportHint(s) ??
              (site
                ? site.label +
                  ' · ' +
                  (Math.hypot(s.x - site.x, s.z - site.z) / 1000).toFixed(1) +
                  ' km · ' +
                  (tracking ? 'Z zurück' : 'Z ' + site.view)
                : locationHint(s) + ' · ' + coordinates(s)))
            : low
              ? (demo ? 'Demo · ' : '') +
                (feedback || valleyHint(s, index, terrainHeight(s.x, s.z), false))
              : route.visible
                ? taxiHint(s, mission.index === 1, false)
                : target
                  ? 'Ring ' +
                    (mission.index + 1) +
                    ' / ' +
                    mission.points.length +
                    ' · ' +
                    (ring.position.length() / 1000).toFixed(1) +
                    ' km · Kurs ' +
                    ((Math.round((Math.atan2(ring.position.x, -ring.position.z) * 180) / Math.PI) +
                      360) %
                      360) +
                    '°'
                  : mission.touchdown !== null
                    ? 'Bremse mit B bis zum Stillstand'
                    : mission.formation
                      ? formationHint(s, false)
                      : weaponHud
                        ? rangeHint(
                            weaponHud,
                            weaponHud.targetsAlive,
                            weaponHud.targetsTotal,
                            s.time,
                            false,
                            mission.id === 0,
                          )
                        : missions[mission.id].goal)
    }
    rain.update(s, tracking ? sight : camera, isXR() || prefs.quality === 'Performance', night)
    const viewCamera = tracking ? sight : camera
    picture?.begin()
    germany?.send(renderer, scene, viewCamera)
    const reflection = germany?.reflect(renderer, scene, viewCamera, prefs.quality)
    const detailed = !isXR() && prefs.quality !== 'Performance'
    const passes = [reflection, outside.draw(scene, detailed), shadePanels(scene, detailed && !ext)]
    smoke.draw(s, recorder, !detailed, night)
    wake(s, records, germany?.surfaceAt ?? valleySurface, local.rain, !detailed)
    vision.update(prefs.gVision ? visionAt(records, s.time) : 0, isXR())
    if (weaponSnap) {
      rig.updateMatrixWorld()
      weaponVisuals.update(s, weaponSnap, viewCamera, groundAt, !detailed, night)
    }
    draw(viewCamera, passes)
    smoke.endFrame()
    vision.mesh.visible = false
    if (detailed) {
      finish.jet(viewCamera, ext ? plane.model : undefined, nozzleExit, clamp(s.rpm * 1.6 - 0.75, 0, 1))
      finish.draw(s.time, picture?.texture)
    } else picture?.present()
    frames++
    if (!film && !isXR() && resolution.sample(interval)) resize()
    if (paused) return
    const cpuMs = performance.now() - now
    const frameRate = frame?.session.frameRate
    const mark = recorder.sample(
      now,
      interval,
      s.time,
      passes.reduce((n, pass) => n + (pass?.calls ?? 0), 0),
      passes.reduce((n, pass) => n + (pass?.triangles ?? 0), 0),
      cpuMs,
      frameRate,
    )
    if (mark) {
      el('stats').textContent =
        status +
        '\n' +
        mark.fps +
        ' FPS' +
        (frameRate ? ' / ' + Math.round(frameRate) + ' Hz' : '') +
        ' · ' +
        mark.drawCalls +
        ' Draw Calls\n' +
        mark.triangles +
        ' Dreiecke · ' +
        mark.overBudget +
        ' verspätet · Tiefe ' +
        (picture ? 'umgekehrt' : 'logarithmisch') +
        (germany && groundMode ? ' · Boden ' + groundMode : '')
      lateSeconds = mark.fps < 67 ? lateSeconds + 1 : 0
      if (isXR() && lateSeconds === 3) world.thin()
    }
  }
  return {
    start,
    pause,
    stop,
    configure,
    cityView,
    nextCloseUp,
    xr: isXR,
    camera: () => view(!ext),
    replay,
    toggleReplay: () => film?.toggle(),
    endReplay,
  }
}
