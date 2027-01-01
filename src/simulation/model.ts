import { gust } from './turbulence'
import { elevation, margin, type GermanyFlight } from '../world/germany'
import { demoControls } from './demo'
import { JSBSimSdk, TrimMode } from '@0x62/jsbsim-wasm'
import type { Spawn, FlightState, ControlInput } from '../contracts'
import { flightXML } from './compat.mjs'
import { taxi } from '../missions/taxi'
import { terrainHeight } from '../world/height'

export const stepTime = 1 / 120
const ft = 0.3048
const clip = (v: number, limit = 1) => Math.max(-limit, Math.min(limit, v))
export const files = ['f16.xml', 'F110-GE-129.xml', 'direct.xml']
export const spawns = {
  germany: [1450, 0, 205, 0.42],
  air: [1100, 5400, 160, 0.28],
  valley: [400, 0, 150, 0.28],
  apron: [21.68, taxi.start, 0, 0],
  runway: [21.68, 1350, 0, 0],
  approach: [330, 7000, 85, 0.18],
} as const
export function initialize(
  sdk: JSBSimSdk,
  data: string[],
  where: Spawn,
  demo = false,
  germany?: GermanyFlight,
) {
  sdk.setDebugLevel(0)
  ;['aircraft/f16/f16.xml', 'engine/F110-GE-129.xml', 'engine/direct.xml'].forEach((path, i) =>
    sdk.writeDataFile(path, i ? data[i] : flightXML(data[i])),
  )
  sdk.configurePaths({
    rootDir: '/runtime',
    aircraftPath: 'aircraft',
    enginePath: 'engine',
    systemsPath: 'systems',
  })
  if (!sdk.loadModel('f16')) throw Error('F-16C XML')
  sdk.setDt(stepTime)
  if ((where === 'germany') !== !!germany) throw Error('Ungültige Kartenauswahl')
  const departure = germany?.start.airport !== undefined
  const [altitude, defaultZ, speed, throttle] = spawns[departure ? 'runway' : where]
  const z = germany?.start.z ?? defaultZ
  const startX = germany?.start.x ?? (where === 'apron' ? taxi.stand : 0)
  const groundAt = germany ? (x: number, z: number) => elevation(germany.heights, x, z) : terrainHeight
  const initialGround = groundAt(startX, z)
  const alt = germany
    ? initialGround +
      (departure ? 1.68 : germany.start.city ? 650 : (germany.start.heightAGL ?? altitude))
    : altitude
  const apron = where === 'apron',
    runway = where === 'runway' || apron || departure,
    approach = where === 'approach'
  const gear = runway || approach ? 1 : 0
  const get = (key: string) => sdk.getPropertyValue(key)
  const set = (key: string, v: number) => sdk.setPropertyValue(key, v)
  set('ic/lat-gc-deg', 0)
  set('ic/long-gc-deg', 0)
  set('ic/terrain-elevation-ft', initialGround / ft)
  set('ic/h-sl-ft', alt / ft)
  set('ic/vt-fps', speed / ft)
  set('ic/psi-true-deg', apron ? 270 : (germany?.start.heading ?? 0))
  set('gear/gear-cmd-norm', gear)
  set('gear/gear-pos-norm', gear)
  set('fcs/throttle-cmd-norm', throttle)
  if (!sdk.runIc()) throw Error('Initialisierung fehlgeschlagen')
  if (!runway) sdk.doTrim(TrimMode.tLongitudinal)
  set('propulsion/set-running', -1)
  let time = 0,
    x = startX,
    north = -z,
    crashed = false,
    wasGrounded = runway
  // The XML contact order is nose, left, right. Preserve unwrapped angles
  // so interpolation remains correct even across several wheel revolutions.
  let noseSpin = 0,
    leftSpin = 0,
    rightSpin = 0
  const trim = get('fcs/pitch-trim-cmd-norm')
  const initialFuel = get('propulsion/total-fuel-lbs')
  const read = (): FlightState => ({
    time,
    x,
    y: get('position/h-sl-ft') * ft,
    z: -north,
    heading: get('attitude/psi-rad'),
    pitch: get('attitude/theta-rad'),
    roll: get('attitude/phi-rad'),
    speed: get('velocities/vt-fps') * ft,
    verticalSpeed: -get('velocities/v-down-fps') * ft,
    aoa: get('aero/alpha-rad'),
    g: get('accelerations/Nz'),
    fuel: get('propulsion/total-fuel-lbs') / initialFuel,
    rpm: Math.min(1, get('propulsion/engine/n2') / 100),
    gearPosition: get('gear/gear-pos-norm'),
    noseCompression: get('gear/unit/compression-ft') * ft,
    leftCompression: get('gear/unit[1]/compression-ft') * ft,
    rightCompression: get('gear/unit[2]/compression-ft') * ft,
    noseSteer: (get('fcs/steer-pos-deg') * Math.PI) / 180,
    noseSpin,
    leftSpin,
    rightSpin,
    aileron: get('fcs/left-aileron-pos-rad'),
    elevator: get('fcs/elevator-pos-rad'),
    rudder: get('fcs/rudder-pos-rad'),
    brakePosition: get('fcs/speedbrake-pos-norm'),
    gear: get('gear/gear-pos-norm') > 0.95,
    grounded: wasGrounded,
    crashed,
    throttle: get('fcs/throttle-cmd-norm'),
    airbrake: get('fcs/speedbrake-cmd-norm') > 0,
  })
  const taxiStart = apron || !!germany?.start.apron
  let parked = taxiStart || departure
  let integral = 0
  function step(c: ControlInput) {
    if (crashed) return
    if (demo && where === 'valley') c = demoControls(read())
    const ground = Math.max(0, groundAt(x, -north))
    set('position/terrain-elevation-asl-ft', ground / ft)
    const v = get('velocities/vt-fps') * ft
    const up = -get('velocities/v-down-fps') * ft
    const roll = get('attitude/phi-rad')
    if (c.throttle > 0.01) parked = false
    const brake = c.brakes || parked ? 1 : 0
    set('fcs/left-brake-cmd-norm', brake)
    set('fcs/right-brake-cmd-norm', brake)
    set('gear/gear-cmd-norm', wasGrounded || c.gear ? 1 : 0)
    set('fcs/speedbrake-cmd-norm', Number(c.airbrake))
    set('fcs/throttle-cmd-norm', c.throttle)
    // Full keyboard deflection in the default XML permits 80° at walking speed.
    // Limit apron turns to about 17° for the marked 15 m radius.
    set('fcs/steer-cmd-norm', taxiStart ? c.yaw * 0.25 : c.yaw)
    set('fcs/rudder-cmd-norm', -c.yaw * 0.45)
    // Keep fine inputs gentle. At full stick the pilot owns the entire
    // JSBSim rate command, including across the bank angle wrap at ±pi.
    const stick = clip(c.roll)
    const t = Math.max(0, (Math.abs(stick) - 0.35) / 0.65)
    const manual = t * t * (3 - 2 * t)
    // A firm pull or push also hands over both axes. Bank flips by 180° past the
    // vertical, so levelling would otherwise twist the jet out of a loop.
    // With the gear down the support stays, for a gentle flare.
    const pull = Math.max(0, clip((Math.abs(c.pitch) - 0.15) / 0.45))
    const support = c.gear ? 1 : 1 - pull
    const level = c.assist ? clip(roll * 0.45, 0.45) * (1 - manual) * support : 0
    set('fcs/aileron-cmd-norm', clip(stick * (0.62 + 0.38 * manual) - level))
    const agl = get('position/h-sl-ft') * ft - ground - 1.68
    const wind =
      !wasGrounded && !approach && c.turbulence
        ? gust(x, -north, time, agl + ground + 1.68, ground, germany ? (c.weather ?? 'dry') : 'dry') *
          c.turbulence
        : 0
    set('atmosphere/wind-down-fps', wind / ft)
    const glide = clip(((-north - 1200) * 0.052 - agl) * 0.13, 3) - Math.min(5.3, v * 0.052)
    const target = approach && c.assist && !wasGrounded ? Math.max(glide, -Math.max(1.7, agl * 0.3)) : 0
    const error = (target - up) / Math.max(50, v)
    // Vertical speed feedback changes sign in inverted flight. Retain
    // pitch damping, but don't wind up the altitude assist during a roll.
    const upright = Math.max(0, Math.min(1, Math.cos(roll) * 2))
    if (c.assist && !wasGrounded && upright === 1 && Math.abs(c.pitch) < 0.05)
      integral = clip(integral + error * stepTime * 0.35, 0.27)
    const pitchAssist =
      c.assist && !wasGrounded
        ? support * clip((error * 2.7 + integral) * upright - get('velocities/q-rad_sec') * 1.35, 0.45)
        : 0
    set('fcs/pitch-trim-cmd-norm', trim)
    // Preserve fine control and idle stall behaviour. At high speed reduce
    // available travel and feed back measured load before reaching the limit.
    const load = get('accelerations/Nz')
    const authority = Math.min(
      0.68 + 0.32 * Math.min(1, c.throttle * 4) * Math.max(0, (v - 110) / 80),
      1,
      280 / Math.max(1, v),
    )
    const travel =
      c.pitch > 0
        ? authority - 0.1 * Math.max(0, load - 8)
        : Math.min(0.68, 130 / Math.max(1, v)) - 0.08 * Math.max(0, -load - 2.4)
    const command =
      travel < 0.68
        ? clip(0.68 * c.pitch, Math.max(0, travel))
        : c.pitch * (0.68 + Math.max(0, (Math.abs(c.pitch) - 0.65) / 0.35) * (travel - 0.68))
    set('fcs/elevator-cmd-norm', v < 55 && wasGrounded ? 0 : clip(-command - pitchAssist))
    if (!sdk.run()) throw Error('JSBSim angehalten')
    time += stepTime
    if (get('gear/gear-pos-norm') > 0) {
      noseSpin += (get('gear/unit/wheel-speed-fps') * ft * stepTime) / 0.251
      leftSpin += (get('gear/unit[1]/wheel-speed-fps') * ft * stepTime) / 0.337
      rightSpin += (get('gear/unit[2]/wheel-speed-fps') * ft * stepTime) / 0.337
    }
    x += get('velocities/v-east-fps') * ft * stepTime
    north += get('velocities/v-north-fps') * ft * stepTime
    const height = get('position/h-sl-ft') * ft - ground
    const contact = get('gear/wow') > 0 || height < 1.6
    const tooLow = height < 1.05
    if (!Number.isFinite(height + x + north)) throw Error('Ungültiger Flugzustand')
    if (
      (contact &&
        !wasGrounded &&
        (up < -6 || Math.abs(roll) > 0.27 || get('gear/gear-pos-norm') < 0.95)) ||
      tooLow ||
      (contact && ground === 0) ||
      (germany ? margin({ x, z: -north }) < 0 : Math.abs(x) > 32000 || Math.abs(north) > 32000)
    )
      crashed = true
    wasGrounded = contact || (wasGrounded && height < 1.95)
  }
  return { read, step }
}
