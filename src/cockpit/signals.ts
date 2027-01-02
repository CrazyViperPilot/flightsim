import { MathUtils } from 'three'
import type { ControlInput, FlightState } from '../contracts'
import { gearLabel, type Avionics } from './avionics'
import type { Scene } from './refresh'
import * as scale from './gauges'

const knot = 0.514444
const feet = 0.3048

/** Warning and indicator lights. Every one stands for a state the simulator knows. */
export function signals(s: FlightState, c: ControlInput, { switches: sw }: Avionics) {
  const gear = gearLabel(s.gearPosition)
  const warnings = {
    engine: s.rpm < 0.5,
    oil: scale.engineGauges(s).oil < 10,
    // Low, slow and sinking without the gear.
    config:
      gear !== 'GEAR DN' &&
      !s.grounded &&
      s.speed < 190 * knot &&
      s.y < 10000 * feet &&
      s.verticalSpeed < (-250 * feet) / 60,
    alpha: s.aoa > 0.35 && !s.grounded,
    overload: s.g >= 9,
    fuel: s.fuel < 0.15,
  }
  const lights = {
    ...warnings,
    fuel: warnings.fuel || sw.fuelTest,
    transit: gear === 'TRANSIT',
    airbrake: s.brakePosition > 0.015,
    brakes: c.brakes,
    hudOff: !sw.hud,
    mfdOff: !sw.leftMfd || !sw.rightMfd,
    lightsOff: !sw.position,
    assistOff: !c.assist,
    gear: gear === 'GEAR DN',
    assist: c.assist,
    landing: sw.landing,
    steering: s.grounded && !s.crashed,
    master: s.crashed || Object.values(warnings).some(Boolean),
  }
  if (sw.lampTest) for (const name of Object.keys(lights)) lights[name as Signal] = true
  return lights
}
export type Signal =
  | 'engine'
  | 'oil'
  | 'config'
  | 'alpha'
  | 'overload'
  | 'fuel'
  | 'transit'
  | 'airbrake'
  | 'brakes'
  | 'hudOff'
  | 'mfdOff'
  | 'lightsOff'
  | 'assistOff'
  | 'gear'
  | 'assist'
  | 'landing'
  | 'steering'
  | 'master'

/** What the fuel gauge shows while its selector stands on TEST, in pounds. */
const fuelTest = 2000
/** Counter wheels by name, the highest digit first. Without a value they show dashes. */
const count = <K extends string>(names: readonly K[], value?: number) => {
  const wheels = value === undefined ? undefined : scale.drums(value, names.length)
  return Object.fromEntries(names.map((name, i) => [name, wheels?.[i] ?? scale.dash])) as Record<
    K,
    number
  >
}

/**
 * Everything that moves or lights on the instruments: angles of hands, places
 * on tapes, counter wheels (1 is the last digit) and lamps (0 is dark).
 */
export function readings({ s, c, gate, germany, nav }: Scene, controls: Avionics) {
  const engine = scale.engineGauges(s)
  const altitude = s.y / feet
  const fuel = controls.switches.fuelTest ? fuelTest : s.fuel * scale.capacity
  // The runway is the destination outside the map of Germany. A steerpoint
  // chosen by the pilot comes first.
  const goal = nav?.steer
    ? nav.steer
    : gate
      ? { x: gate[0], z: gate[2] }
      : germany
        ? undefined
        : { x: 0, z: 0 }
  const way = goal && scale.bearingTo(s, goal)
  const degrees = MathUtils.euclideanModulo(Math.round(MathUtils.radToDeg(s.heading)), 360)
  const [hour, minute, second] = scale.clockAngles(s.time)
  const on = signals(s, c, controls)
  return {
    speed: scale.speedAngle(s.speed / knot),
    ...count(['mach3', 'mach2', 'mach1'], 100 * scale.machNumber(s.speed, s.y)),
    altitude: scale.altitudeAngle(altitude),
    ...count(['altitude5', 'altitude4', 'altitude3'], altitude / 100),
    alpha: scale.alphaTape(s.aoa),
    /** Hand on the bank scale. The ball itself also follows the pitch. */
    roll: 0 - s.roll,
    climb: scale.climbTape(s.verticalSpeed),
    card: 0 - s.heading,
    bearing: way?.angle ?? scale.hidden,
    ...count(['miles3', 'miles2', 'miles1'], way && Math.min(999, way.miles)),
    ...count(['heading3', 'heading2', 'heading1'], degrees),
    oil: scale.oilAngle(engine.oil),
    nozzle: scale.nozzleAngle(engine.nozzle),
    rpm: scale.rpmAngle(s.rpm * 100),
    temperature: scale.temperatureAngle(engine.temperature),
    fuel: scale.fuelAngle(fuel),
    ...count(['fuel5', 'fuel4', 'fuel3'], fuel / 100),
    hour,
    minute,
    second,
    engineLamp: +on.engine,
    oilLamp: +on.oil,
    configLamp: +on.config,
    alphaLamp: +on.alpha,
    overloadLamp: +on.overload,
    fuelLamp: +on.fuel,
    transitLamp: +on.transit,
    airbrakeLamp: +on.airbrake,
    brakesLamp: +on.brakes,
    hudOffLamp: +on.hudOff,
    mfdOffLamp: +on.mfdOff,
    lightsOffLamp: +on.lightsOff,
    assistOffLamp: +on.assistOff,
    // Dark, green and red. All three wheels share one signal.
    gearLamp: on.gear ? 1 : on.transit ? 2 : 0,
    assistLamp: +on.assist,
    landingLamp: +on.landing,
    steeringLamp: +on.steering,
  }
}
export type Reading = keyof ReturnType<typeof readings>
