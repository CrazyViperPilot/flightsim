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
export function outdoorLighting(sun: T.DirectionalLight, ambient: T.HemisphereLight, mode: Day) {
  const night = mode === 'night',
    dusk = mode === 'sunset',
    grey = mode === 'overcast'
  sun.layers.enable(skylineLayer)
  ambient.layers.enable(skylineLayer)
  sun.layers.enable(surfaceLayer)
  ambient.layers.enable(surfaceLayer)
  sun.position.copy(lightDirection(mode)).multiplyScalar(15)
  sun.color.setHex(night ? 0x9abaff : dusk ? 0xffab5b : 0xfff0d7)
  sun.intensity = night ? 0.56 : grey ? 0.85 : dusk ? 2.45 : 2.35
  ambient.intensity = night ? 0.42 : dusk ? 1.12 : grey ? 1.87 : 1.55
  ambient.color.setHex(night ? 0x8eacf2 : dusk ? 0xe1e4ff : 0xe4f3ff)
  ambient.groundColor.setHex(night ? 0x575d86 : dusk ? 0xb58a75 : 0xaab3ad)
}

// Linear sky colours shared by the sky dome and exterior aircraft glazing.
export function skyColors(mode: Day) {
  const dusk = mode === 'sunset',
    grey = mode === 'overcast',
    night = mode === 'night'
  const upper = new T.Color(night ? 0x070b20 : dusk ? 0x393e6d : grey ? 0x748e9e : 0x194677)
  const lower = new T.Color(night ? 0x26324d : dusk ? 0xffbe83 : grey ? 0xb7c0c5 : 0xc4d8e6)
  return { upper, lower }
}
