import { skylineLayer, surfaceLayer } from './reflection'
import * as T from 'three'
import type { Day } from '../missions'

// Both the model viewer and the simulator use this world-space light direction.
export function lightDirection(mode: Day) {
  return new T.Vector3(
    -0.6,
    mode === 'sunset' ? 0.115 : mode === 'night' ? 0.55 : 0.65,
    -0.5,
  ).normalize()
}
// Light below a closed rain front, sun and sky intensity first. By day it is
// darker and cooler than steady rain. Dusk and night keep a trace of their own
// colours.
const sullen = {
  day: [0.4, 0.95, 0x4c6072, 0x8996a2],
  sunset: [0.6, 1.16, 0x4b5265, 0x9a8c92],
  night: [0.2, 0.34, 0x090d18, 0x1b2333],
}
const sullenSun = new T.Color(0xe2d8cf)
// Light of a sky closed by thunderclouds, by day.
const stormLight = new T.Color(0xb0c9ec)

/** `gloom` is the share of the direct light lost to a passing front, 0 to 1. */
export function outdoorLighting(
  sun: T.DirectionalLight,
  ambient: T.HemisphereLight,
  mode: Day,
  gloom = 0,
) {
  const night = mode === 'night',
    dusk = mode === 'sunset',
    grey = mode === 'overcast'
  sun.layers.enable(skylineLayer)
  ambient.layers.enable(skylineLayer)
  sun.layers.enable(surfaceLayer)
  ambient.layers.enable(surfaceLayer)
  sun.position.copy(lightDirection(mode)).multiplyScalar(15)
  sun.color.setHex(night ? 0x9abaff : dusk ? 0xffab5b : 0xfff0d7)
  // A dry day stays brighter than rain even below a cloud, see `shadeGround`.
  sun.intensity = night ? 0.56 : grey ? 0.7 : dusk ? 2.45 : 2.7
  ambient.intensity = night ? 0.42 : dusk ? 1.12 : grey ? 1.5 : 1.72
  ambient.color.setHex(night ? 0x8eacf2 : dusk ? 0xe1e4ff : 0xe4f3ff)
  ambient.groundColor.setHex(night ? 0x575d86 : dusk ? 0xb58a75 : 0xaab3ad)
  if (!gloom || grey) return
  const [direct, diffuse] = sullen[mode]
  sun.intensity = T.MathUtils.lerp(sun.intensity, direct, gloom)
  ambient.intensity = T.MathUtils.lerp(ambient.intensity, diffuse, gloom)
  if (dusk) sun.color.lerp(sullenSun, gloom * 0.7)
  if (mode === 'day') {
    sun.color.lerp(stormLight, gloom)
    ambient.color.lerp(stormLight, gloom)
  }
}

// Linear sky colours shared by the sky dome and exterior aircraft glazing.
export function skyColors(mode: Day, gloom = 0) {
  const dusk = mode === 'sunset',
    grey = mode === 'overcast',
    night = mode === 'night'
  const upper = new T.Color(night ? 0x070b20 : dusk ? 0x393e6d : grey ? 0x748e9e : 0x1b5ba6)
  const lower = new T.Color(night ? 0x26324d : dusk ? 0xffbe83 : grey ? 0xb7c0c5 : 0xb9d6ee)
  if (gloom && !grey) {
    const [, , top, bottom] = sullen[mode]
    upper.lerp(new T.Color(top), gloom)
    lower.lerp(new T.Color(bottom), gloom)
  }
  return { upper, lower }
}
