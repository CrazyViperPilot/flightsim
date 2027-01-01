import * as T from 'three'
import type { FlightState } from '../contracts'
import { halfDepth, halfWidth } from './germany'
import { hash, terrainHeight } from './height'

type Sample = Pick<FlightState, 'time' | 'x' | 'y' | 'z' | 'speed' | 'throttle' | 'grounded' | 'crashed'>
export type Surface = { kind: 'water' } | { kind: 'field'; color: number } | undefined
type At<T> = (x: number, z: number) => T
const water = { kind: 'water' } as const
const { smoothstep, lerp } = T.MathUtils

// Keep a small CPU copy of the existing paint. No GPU readback or additional texture.
export function paintSampler(image: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  g.drawImage(image, 0, 0, width, height)
  const pixels = g.getImageData(0, 0, width, height).data
  return (u: number, v: number) => {
    const i = 4 * (Math.floor(u * width) + width * Math.floor(v * height))
    return pixels.subarray(i, i + 4)
  }
}

function field([r, g, b]: Iterable<number>): Surface {
  return { kind: 'field', color: (r << 16) | (g << 8) | b }
}

export function countrySurface(
  land: { waterAt: At<boolean | undefined>; arable: At<boolean> },
  crops: CanvasImageSource,
): At<Surface> {
  const sample = paintSampler(crops, 512, 512)
  return (x, z) => {
    if (land.waterAt(x, z)) return water
    if (!land.arable(x, z)) return
    // Same parcel orientation, two bends and 5120 m repeat as countryside.glsl.
    const east = x + halfWidth + 28 * Math.sin((halfDepth - z) * 0.0021)
    const north = halfDepth - z + 22 * Math.sin(east * 0.0027)
    const u = (0.96 * east + 0.28 * north) / 5120
    const v = (-0.28 * east + 0.96 * north) / 5120
    return field(sample(u - Math.floor(u), Math.ceil(v) - v))
  }
}

export function trainingSurface(sample: At<Iterable<number>>): At<Surface> {
  return (x, z) => {
    if (terrainHeight(x, z) < 0) return water
    // Valley decal in landscape.ts. Exclude the airport, village and bridge deck.
    if (
      Math.abs(x) >= 1024 ||
      z <= -13824 ||
      z >= 7680 ||
      (z >= -1600 && z <= 1500 && x >= -610 && x <= 385)
    )
      return
    const pixel = sample((x + 1024) / 2048, (7680 - z) / 21504)
    const [r, g, b, a] = pixel
    if (b > r * 1.65 && g > r * 1.55 && a > 217) return Math.abs(z + 5500) > 7 ? water : undefined
    if (a > 110 && b < 0.84 * g && b < 0.86 * r && a < 245) return field(pixel)
  }
}

export function strength(s: Pick<Sample, 'speed' | 'throttle' | 'grounded' | 'crashed'>, agl: number) {
  if (s.grounded || s.crashed || agl < 0) return 0
  return (1 - smoothstep(agl, 0, 40)) * smoothstep(s.speed, 20, 225) * (0.45 + 0.55 * s.throttle)
}

const frequency = 40,
  lifetime = 3,
  perTick = 8
const capacity = frequency * lifetime * perTick

// One lit billboard batch. Keep the standard fog, logarithmic and reversed depth chunks.
function particles() {
  const geometry = new T.PlaneGeometry()
  const plume = new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4)
  geometry.setAttribute('plume', plume.setUsage(T.DynamicDrawUsage))
  const material = new T.MeshLambertMaterial({ transparent: true, depthWrite: false })
  material.onBeforeCompile = (shader) => {
    const varying = 'varying vec2 disc; varying vec4 mist;\n'
    shader.vertexShader =
      varying +
      'attribute vec4 plume;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec4 mvPosition=modelViewMatrix*instanceMatrix[3];
        vec2 offset=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        mvPosition.xy+=offset;
        gl_Position=projectionMatrix*mvPosition;
        disc=position.xy*2.;
        mist=plume;
        mist.y+=dot(offset,viewMatrix[1].xy);
      `,
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec2 p=disc;
        float swirl=sin(p.x*7.+mist.z+sin(5.*p.y))*sin(p.y*8.-mist.z+p.x);
        float fine=sin(21.*p.x+mist.z)*sin(16.*p.y+swirl*4.);
        float r=dot(p,p)+.11*swirl+.04*fine;
        float edge=1.-smoothstep(.0,1.,r);
        diffuseColor.a*=mist.x*edge*smoothstep(.0,.68,mist.y)*(.82+.18*swirl+mist.w*fine);
        diffuseColor.rgb*=1.+.23*p.y+.1*swirl;
      `,
      )
  }
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.name = 'Low pass'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return { mesh, plume }
}

export function lowPass(scene: T.Scene, groundAt: At<number>) {
  const { mesh, plume } = particles()
  const matrix = new T.Matrix4(),
    tint = new T.Color(),
    soil = new T.Color(0xe4c693)
  scene.add(mesh)
  return (s: Sample, path: readonly Sample[], surfaceAt: At<Surface>, rain: number, simple: boolean) => {
    mesh.count = 0
    mesh.visible = false
    // Sample the recorder on a fixed clock, independent of render rate and seek order.
    // Wait for the jet to clear the source and for both recorded endpoints to exist.
    let lo = 0,
      hi = path.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (path[mid].time < s.time - lifetime) lo = mid + 1
      else hi = mid
    }
    let i = Math.max(1, lo)
    for (
      let tick = Math.ceil((s.time - lifetime) * frequency);
      tick <= (s.time - 0.075) * frequency;
      tick++
    ) {
      const t = tick / frequency
      while (i < path.length && path[i].time < t) i++
      if (i >= path.length) break
      const a = path[i - 1],
        b = path[i]
      if (t < a.time || b.time <= a.time || b.time - a.time > 0.25 || a.grounded || a.crashed) continue
      const f = (t - a.time) / (b.time - a.time)
      const x = lerp(a.x, b.x, f),
        z = lerp(a.z, b.z, f)
      if (b.grounded || b.crashed || b.speed <= 20) continue
      const ground = groundAt(x, z)
      const power = strength(b, lerp(a.y, b.y, f) - ground)
      if (!power) continue
      const source = surfaceAt(x, z)
      if (!source || (source.kind === 'field' && rain > 0)) continue
      const spray = source.kind === 'water'
      const age = s.time - t
      if (spray && age >= 1.55) continue
      if (spray) tint.setHex(0xe2f7ff).multiplyScalar(1.45)
      else tint.setHex(source.color).lerp(soil, 0.55)
      const dx = b.x - a.x,
        dz = b.z - a.z
      const distance = Math.hypot(dx, dz)
      if (distance < 0.01) continue
      // Twin fans perpendicular to the recorded track. Only dust follows the cloud wind.
      for (let j = 0; j < (simple ? 2 : perTick); j++) {
        const seed = tick * perTick + j
        const u = hash(seed, 71),
          v = hash(seed, 35),
          w = hash(seed, 19)
        const life = spray ? 0.72 + 0.83 * v : 2 + v
        const phase = age / life
        if (phase >= 1) continue
        const spread =
          (j % 2 ? 1 : -1) * (1 + u * 3 + age * (spray ? 14 : 6) * (0.25 + 0.75 * u) * power)
        const along = (w - 0.5) * 8
        const px = x - s.x + (along * dx - spread * dz) / distance + (spray ? 0 : age * 6.4)
        const pz = z - s.z + (along * dz + spread * dx) / distance + (spray ? 0 : age * 1.1)
        const lift = spray
          ? 4 * phase * (1 - phase) * (1.2 + 5 * v) * power
          : age * (1.2 + 3 * w) * power
        const size = (simple ? 1.32 : 1) * (0.65 + 0.6 * w) * (spray ? 5 + age * 7 : 5 + age * 6)
        const fade =
          smoothstep(Math.hypot(px, pz), 12, 19) *
          smoothstep(age, 0.075, 0.16) *
          (1 - smoothstep(phase, 0.42, 1))
        if (!fade) continue
        const n = mesh.count++
        matrix.makeScale(size, size * (spray ? 1.25 : 0.85), 1).setPosition(px, ground - s.y + lift, pz)
        mesh.setMatrixAt(n, matrix)
        mesh.setColorAt(n, tint)
        plume.setXYZW(
          n,
          fade * power * (simple ? 0.84 : 0.46),
          lift,
          6.28 * u + age,
          spray ? 0.34 : 0.09,
        )
      }
    }
    if (!mesh.count) return
    mesh.visible = true
    for (const buffer of [mesh.instanceMatrix, mesh.instanceColor!, plume]) {
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, mesh.count * buffer.itemSize)
      buffer.needsUpdate = true
    }
  }
}
