import * as T from 'three'
import type { FlightState } from '../contracts'
import type { Day } from '../missions'
import { lightDirection } from '../world/lighting'

// Right half of the planform from tools/aircraft.py, metres in body X/Z about
// the JSBSim datum, nose at -Z.
const outline = [
  [0, -8.6],
  [0.35, -7.3],
  [0.64, -4.65],
  [1, -2.45],
  [1.33, -1.51],
  [4.94, 1.52],
  [5, 2.81],
  [1.26, 3.3],
  [2.91, 4.6],
  [2.78, 6],
  [1.12, 5.45],
  [0.64, 4.92],
  [0.54, 5.84],
  [0, 5.84],
]
// Half the side of the textured square in metres, with room for the blur.
const reach = 14
// Blur of the four channels, standard deviation in metres.
const blurs = [0.12, 0.5, 1.2, 2.2]
// The sun is half a degree wide. Its penumbra grows by this standard
// deviation per metre between the jet and the ground.
const penumbra = 0.0023
// Distances along the light in metres between which the shadow fades away.
const fadeFrom = 380,
  fadeTo = 900
const cells = 8
const lift = 0.11

/** RGBA bytes, one increasingly blurred silhouette per channel, nose in the first row. */
export function shadowMask(size = 256) {
  const scale = size / (2 * reach)
  let sharp = new Float32Array(size * size)
  const lines = 4
  for (let row = 0; row < size * lines; row++) {
    const z = (row + 0.5) / lines / scale - reach
    const edges = [0]
    outline.forEach(([x, from], i) => {
      const [next, to] = outline[(i + 1) % outline.length]
      if (from > z !== to > z && x + next > 0) edges.push(x + ((next - x) * (z - from)) / (to - from))
    })
    if (edges.length < 2) continue
    edges.sort((a, b) => a - b)
    const y = Math.floor(row / lines)
    for (let i = 0; i + 1 < edges.length; i += 2)
      for (let x = 0; x < size / 2; x++) {
        const covered = Math.min(edges[i + 1] * scale, x + 1) - Math.max(edges[i] * scale, x)
        if (covered <= 0) continue
        sharp[y * size + size / 2 + x] += covered / lines
        sharp[y * size + size / 2 - 1 - x] += covered / lines
      }
  }
  const data = new Uint8Array(size * size * 4)
  let done = 0
  blurs.forEach((sigma, level) => {
    // Continue from the previous level, variances of a blur add up.
    sharp = blur(sharp, size, Math.sqrt(sigma ** 2 - done ** 2) * scale)
    done = sigma
    for (let i = 0; i < sharp.length; i++) data[4 * i + level] = Math.round(255 * Math.min(1, sharp[i]))
  })
  return data
}
function blur(source: Float32Array<ArrayBuffer>, size: number, sigma: number) {
  const radius = Math.ceil(sigma * 3)
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) =>
    Math.exp(-((i - radius) ** 2) / (2 * sigma ** 2)),
  )
  const sum = kernel.reduce((a, b) => a + b)
  for (const step of [1, size]) {
    const target = new Float32Array(source.length)
    for (let i = 0; i < source.length; i++) {
      if (!source[i]) continue
      const at = step === 1 ? i % size : Math.floor(i / size)
      const first = Math.max(-radius, -at),
        last = Math.min(radius, size - 1 - at)
      for (let k = first; k <= last; k++) target[i + k * step] += (source[i] * kernel[k + radius]) / sum
    }
    source = target
  }
  return source
}

type Ground = (x: number, z: number) => number
const { lerp, smoothstep } = T.MathUtils

// One small grid, draped over the terrain along the light. A single draw call
// without another scene pass, so it costs the same in both eyes of a headset.
// Positions are metres relative to the jet, which stays at the scene origin.
export function groundShadow(scene: T.Scene) {
  const size = 256
  const map = new T.DataTexture(shadowMask(size), size, size)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  const mat = new T.MeshBasicMaterial({
    map,
    color: 0x09111b,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  mat.forceSinglePass = true
  const softness = { value: 0 },
    pull = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { softness, pull })
    // Moving a vertex towards the eye keeps its place on the screen. It clears
    // the edges between two terrain triangles in both kinds of depth buffer.
    shader.vertexShader =
      'uniform float pull;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        mvPosition.xyz*=1.-pull; gl_Position=projectionMatrix*mvPosition;`,
      )
    shader.fragmentShader =
      'uniform float softness;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `vec4 blurred=texture2D(map,vMapUv);
        diffuseColor.a*=dot(blurred,max(vec4(0.),1.-abs(vec4(0.,1.,2.,3.)-softness)));`,
      )
  }
  const geometry = new T.PlaneGeometry(2 * reach, 2 * reach, cells, cells).rotateX(-Math.PI / 2)
  // Rows of the mask run from the nose to the tail, as Z does.
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  const flat = geometry.getAttribute('position').clone()
  const position = geometry.getAttribute('position') as T.BufferAttribute
  position.setUsage(T.DynamicDrawUsage)
  const mesh = new T.Mesh(geometry, mat)
  // The grid moves every frame and covers a few hundred pixels at most.
  mesh.frustumCulled = false
  scene.add(mesh)
  const sun = new T.Vector3(),
    hit = new T.Vector3(),
    normal = new T.Vector3(),
    vertex = new T.Vector3()
  const attitude = new T.Quaternion(),
    rotation = new T.Euler()
  let opacity = 0,
    diffuse = 0

  /** Metres from the jet along the light to the ground, undefined out of range. */
  function distance(s: FlightState, ground: Ground) {
    const above = (t: number) => s.y - sun.y * t - ground(s.x - sun.x * t, s.z - sun.z * t)
    let near = 0,
      high = above(0)
    if (high <= 0) return
    for (let i = 1; i <= 24; i++) {
      let far = (fadeTo * i) / 24,
        low = above(far)
      if (low > 0) {
        near = far
        high = low
        continue
      }
      // The terrain consists of flat triangles, so a few secants are exact.
      for (let k = 0; k < 6; k++) {
        const t = near + ((far - near) * high) / (high - low),
          rest = above(t)
        if (Math.abs(rest) < 1e-3) return t
        if (rest > 0) {
          near = t
          high = rest
        } else {
          far = t
          low = rest
        }
      }
      return near + ((far - near) * high) / (high - low)
    }
  }
  /** 0 behind a ridge, 1 in full sun. */
  function sunlight(s: FlightState, ground: Ground) {
    let lit = 1
    for (const t of [150, 400, 900, 1800, 3200, 5000, 7500, 11000]) {
      const clear = s.y + sun.y * t - ground(s.x + sun.x * t, s.z + sun.z * t)
      lit = Math.min(lit, smoothstep(clear / t, -0.02, 0.02))
    }
    return lit
  }
  return {
    /** `gloom` is the share of the direct light lost to a passing front. */
    configure(mode: Day, wet = false, gloom = 0) {
      sun.copy(lightDirection(mode))
      diffuse = wet || mode === 'overcast' ? 1 : gloom
      opacity = mode === 'night' ? 0 : lerp(mode === 'sunset' ? 0.36 : 0.52, 0.19, diffuse)
    },
    /**
     * `ground` returns the rendered height at a position in world metres.
     * Slopes above `steepest` (rise over run) receive no shadow.
     */
    update(s: FlightState, ground: Ground, steepest = Infinity) {
      mesh.visible = false
      if (!opacity) return
      // Without direct sun only the contact shadow near the ground remains.
      const h = s.y - ground(s.x, s.z)
      let strength = 1 - diffuse * smoothstep(h, 3, 42)
      if (strength <= 0) return
      const range = distance(s, ground)
      if (range === undefined) return
      strength *= 1 - smoothstep(range, fadeFrom, fadeTo)
      hit.copy(sun).multiplyScalar(-range)
      const x = s.x + hit.x,
        z = s.z + hit.z,
        d = 8
      const east = (ground(x + d, z) - ground(x - d, z)) / (2 * d),
        south = (ground(x, z + d) - ground(x, z - d)) / (2 * d)
      normal.set(-east, 1, -south).normalize()
      // Ground facing away from the sun is dark already.
      const facing = normal.dot(sun)
      strength *= smoothstep(facing, 0.03, 0.1)
      if (steepest < Infinity)
        strength *= 1 - smoothstep(Math.hypot(east, south), steepest / 3, steepest)
      if (strength > 0 && diffuse < 1) strength *= lerp(sunlight(s, ground), 1, diffuse)
      if (strength <= 0.01) return
      mesh.visible = true
      mat.opacity = opacity * strength
      const sigma = Math.max(blurs[0], range * penumbra)
      const level = blurs.findIndex((b) => b >= sigma)
      softness.value =
        level < 0
          ? blurs.length - 1
          : level && level - 1 + (sigma - blurs[level - 1]) / (blurs[level] - blurs[level - 1])
      // Nothing may cover the wheels of a parked jet.
      pull.value = 0.012 * smoothstep(h, 4, 40)
      attitude.setFromEuler(rotation.set(s.pitch, -s.heading, -s.roll, 'YXZ'))
      for (let i = 0; i < position.count; i++) {
        vertex.fromBufferAttribute(flat, i).applyQuaternion(attitude)
        // Along the light onto the plane through the centre, then to the ground.
        const t = vertex.sub(hit).dot(normal) / facing
        vertex.addScaledVector(sun, -t).add(hit)
        position.setXYZ(i, vertex.x, ground(s.x + vertex.x, s.z + vertex.z) - s.y + lift, vertex.z)
      }
      position.needsUpdate = true
    },
  }
}
