import * as T from 'three'
import type { Day } from '../missions'
import { hash } from './height'
import { frontCore, nearestFront } from './weatherFront'

// Thunderstorms in the core of a rain front. World metres, +X east, +Z south,
// simulation time in seconds. Strikes follow from a fixed seed and the time
// alone, so a replay and a second aircraft meet the same ones.
//
// Flash safety: time is divided into slots with a single moment for all
// strikes of the country. One flash rises and falls once, and two of them
// start at least 1.3 s apart. No second holds more than two changes.

export type Strike = {
  x: number
  z: number
  time: number
  /** 0.55 to 1. */
  strength: number
  /** Shows its channel down to the ground. The others stay inside the clouds. */
  channel: boolean
  /** Shape of the channel, 0 to 1. */
  seed: number
}

const slotLength = 2.4,
  jitter = 1.1
const rise = 0.07,
  decay = 0.55
// The front is divided along its course. Every part has its own strikes.
const partLength = 12000,
  parts = 3,
  chance = 0.36
/** Height of the glowing core and the upper end of a channel, metres. */
const core = 1700
// No light reaches the aircraft from beyond, metres.
const sight = [20000, 32000]
const hearing = 18000
const soundSpeed = 343

/** Moment of the strikes in a slot, seconds. */
export const onset = (slot: number) => slot * slotLength + jitter * hash(slot, 4177)

/** Strikes of a slot in the surroundings of a place, at most one per part of the front. */
export function strikesNear(slot: number, x: number, z: number): Strike[] {
  const time = onset(slot)
  const { band, along } = nearestFront(x, z, time)
  const middle = Math.floor(along / partLength)
  const found: Strike[] = []
  for (let part = middle - parts; part <= middle + parts; part++) {
    const place = band * 4099 + part
    if (hash(slot * 8, place) >= chance) continue
    found.push({
      ...frontCore(
        band,
        (part + hash(slot * 8 + 1, place)) * partLength,
        2 * hash(slot * 8 + 2, place) - 1,
        time,
      ),
      time,
      strength: 0.55 + 0.45 * hash(slot * 8 + 3, place),
      channel: hash(slot * 8 + 4, place) < 0.42,
      seed: hash(slot * 8 + 5, place),
    })
  }
  return found
}

/** Brightness 0 to 1 at an age in seconds. A single rise and a single fall. */
function pulse(age: number) {
  if (age <= 0 || age >= rise + decay) return 0
  if (age < rise) return T.MathUtils.smoothstep(age, 0, rise)
  return (1 - (age - rise) / decay) ** 2
}

/** The strike that lights a place, with its own brightness and the share arriving there. */
export function flashAt(x: number, y: number, z: number, time: number) {
  const slot = Math.floor(time / slotLength)
  const level = pulse(time - onset(slot))
  let strike: Strike | undefined,
    glow = 0
  if (level > 0)
    for (const s of strikesNear(slot, x, z)) {
      const distance = Math.hypot(s.x - x, core - y, s.z - z)
      const arriving =
        ((s.strength * level) / (1 + (distance / 7500) ** 2)) *
        (1 - T.MathUtils.smoothstep(distance, sight[0], sight[1]))
      if (arriving <= glow) continue
      glow = arriving
      strike = s
    }
  return { strike, level: strike ? level * strike.strength : 0, glow }
}

/** Sky light added by a flash, in the units of `outdoorLighting`. */
export function flashLight(mode: Day, glow: number) {
  return glow * (mode === 'night' ? 2.3 : mode === 'sunset' ? 1.5 : 1.1)
}

/** Glow of the haze, added to the linear fog colour. */
export function flashHaze(mode: Day, glow: number) {
  return glow * (mode === 'night' ? 0.1 : 0.08)
}

/**
 * Thunder on its way to the aircraft. Returns the claps that arrive between
 * two calls. After a jump in time it fetches those still under way.
 */
export function thunderclaps() {
  let last = NaN
  let pending: Strike[] = []
  const arrived: (Strike & { distance: number })[] = []
  const gather = (from: number, to: number, x: number, z: number) => {
    for (let slot = Math.floor(from / slotLength); slot * slotLength <= to; slot++) {
      const time = onset(slot)
      if (time > from && time <= to) pending.push(...strikesNear(slot, x, z))
    }
  }
  return ({ x, z, time }: { x: number; z: number; time: number }) => {
    arrived.length = 0
    const jump = !(time >= last && time - last < 1)
    if (jump) {
      pending = []
      gather(time - hearing / soundSpeed, time, x, z)
    } else gather(last, time, x, z)
    last = time
    pending = pending.filter((s) => {
      const distance = Math.hypot(s.x - x, s.z - z),
        travelled = (time - s.time) * soundSpeed
      if (travelled < distance) return travelled < hearing
      if (!jump && distance < hearing) arrived.push({ ...s, distance })
      return false
    })
    return arrived
  }
}

// Half widths of the bright core and of the soft glow around it. Metres close
// by, a share of the distance from afar, so that both keep a few pixels.
const coreSize = { metres: 5, share: 0.0025 },
  glowSize = { metres: 30, share: 0.016 }
/** Half widths of the channel in metres, seen from a distance in metres. */
export function channelWidth(metres: number) {
  return {
    core: Math.max(coreSize.metres, metres * coreSize.share),
    glow: Math.max(glowSize.metres, metres * glowSize.share),
  }
}

const float = (n: number) => (Number.isInteger(n) ? n + '.' : String(n))
const maxSegments = 150
/**
 * Segments of a branched channel in metres around its foot. Eight numbers
 * each: start and width, end and brightness.
 */
export function boltPath(
  seed: number,
  ground: number,
  points: Float32Array = new Float32Array(maxSegments * 8),
) {
  let count = 0,
    draw = 0
  const key = Math.floor(seed * 1e6)
  const random = () => hash(draw++, key)
  const walk = (
    from: number[],
    direction: number[],
    steps: number,
    width: number,
    brightness: number,
    end?: number,
  ) => {
    const joints: number[][] = []
    const step = end === undefined ? 0 : (from[1] - end) / steps
    let at = from
    for (let i = 0; i < steps && count < maxSegments; i++) {
      const drop = end === undefined ? direction[1] * (0.5 + random()) : step
      const next = [
        at[0] + direction[0] + (random() - 0.5) * 1.5 * drop,
        at[1] - drop,
        at[2] + direction[2] + (random() - 0.5) * 1.5 * drop,
      ]
      if (end !== undefined && i === steps - 1) next[1] = end
      if (next[1] < ground) break
      const fade = end === undefined ? 1 - (0.8 * i) / steps : 1
      points.set([...at, width * fade, ...next, brightness * fade], count++ * 8)
      joints.push(next)
      at = next
    }
    return joints
  }
  const trunk = walk([0, Math.max(ground + 900, core + 250), 0], [0, 0, 0], 42, 5.5, 1, ground)
  // Branches leave the middle part below the clouds and lean away from the trunk.
  const branches = 4 + Math.floor(random() * 4)
  for (let i = 0; i < branches; i++) {
    const joint = trunk[11 + Math.floor(random() * 20)]
    const angle = random() * 2 * Math.PI,
      lean = 30 + 45 * random()
    walk(
      joint,
      [Math.cos(angle) * lean, 42, Math.sin(angle) * lean],
      6 + Math.floor(random() * 6),
      3.5,
      0.75,
    )
  }
  return { points, count }
}

/**
 * The glowing channel, one draw call while it is visible. `light` receives the
 * current strike for clouds and sky: position relative to the aircraft in
 * metres and brightness, 0 between two flashes.
 */
export function lightning(scene: T.Scene, light: T.Vector4) {
  const geo = new T.InstancedBufferGeometry()
  // Corners of a ribbon, `x` along the segment and `y` across. It reaches
  // beyond both ends, where the glow of the neighbours takes over.
  geo.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  const data = new T.InstancedInterleavedBuffer(new Float32Array(maxSegments * 8), 8)
  data.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('head', new T.InterleavedBufferAttribute(data, 4, 0))
  geo.setAttribute('tail', new T.InterleavedBufferAttribute(data, 4, 4))
  const glow = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { glow },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 head,tail;
      // Metres along and across the segment, its length, core and glow.
      varying vec2 place;
      flat varying vec3 extent;
      varying float bright;
      void main(){
        vec3 a=(modelMatrix*vec4(head.xyz,1.)).xyz-cameraPosition;
        vec3 b=(modelMatrix*vec4(tail.xyz,1.)).xyz-cameraPosition;
        float metres=length(mix(a,b,.5));
        // Side branches are finer than the trunk.
        float size=.45+.55*tail.w;
        float core=size*max(${float(coreSize.metres)},metres*${float(coreSize.share)});
        float glow=size*max(${float(glowSize.metres)},metres*${float(glowSize.share)});
        float span=max(1.,length(b-a));
        vec3 along=(b-a)/span;
        vec3 normal=cross(along,mix(a,b,.5));
        normal/=max(1.,length(normal));
        place=vec2(mix(-2.*glow,span+2.*glow,position.x),2.*glow*position.y);
        extent=vec3(span,core,glow);
        vec3 at=a+along*place.x+normal*place.y;
        float height=mix(head.y,tail.y,position.x);
        bright=tail.w*exp(-pow(metres*.00007,2.))*(1.-smoothstep(1350.,1900.,height));
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+at,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float glow;
      varying vec2 place;
      flat varying vec3 extent;
      varying float bright;
      // Light of a segment blurred over a width. The shares of consecutive
      // segments add up to an even line without beads at the joints.
      float blurred(float width){
        vec2 p=place/width;
        float ends=.5*(tanh(1.2*p.x)-tanh(1.2*(p.x-extent.x/width)));
        return ends*exp(-p.y*p.y);
      }
      void main(){
        #include <logdepthbuf_fragment>
        float core=min(1.,1.6*blurred(extent.y));
        float halo=blurred(extent.z)*(1.-smoothstep(.7,1.,abs(place.y)/(2.*extent.z)));
        // Display colours, or the faint rim of the glow would swell to a beam.
        gl_FragColor=vec4((vec3(.94,.96,1.)*core+vec3(.2,.25,.38)*halo)*bright*glow,1.);
      }`,
  })
  const bolt = new T.Mesh(geo, material)
  bolt.name = 'Lightning channel'
  bolt.frustumCulled = false
  bolt.visible = false
  // Behind the volumes of the clouds, which cover its upper end.
  bolt.renderOrder = 0.4
  scene.add(bolt)
  let drawn = NaN
  return {
    /** Returns the brightness at the aircraft, 0 to 1. `ground` gives the terrain height. */
    update(
      s: { x: number; y: number; z: number; time: number },
      enabled: boolean,
      ground: (x: number, z: number) => number,
    ) {
      light.w = 0
      bolt.visible = false
      if (!enabled) return 0
      const { strike, level, glow: arriving } = flashAt(s.x, s.y, s.z, s.time)
      if (!strike) return 0
      light.set(strike.x - s.x, core - s.y, strike.z - s.z, level)
      if (!strike.channel) return arriving
      if (drawn !== strike.seed) {
        drawn = strike.seed
        geo.instanceCount = boltPath(drawn, ground(strike.x, strike.z), data.array as Float32Array).count
        data.needsUpdate = true
      }
      // The channel fades a little later than the clouds around it.
      glow.value = Math.sqrt(level)
      bolt.position.set(strike.x - s.x, -s.y, strike.z - s.z)
      bolt.visible = true
      return arriving
    },
  }
}
