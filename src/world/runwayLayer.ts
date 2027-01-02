import * as T from 'three'
import { addAirTraffic, groundTraffic, trafficModels } from './airportTraffic'
import { addApron } from './apron'
import { hash } from './height'
import { flushCanvas, paintCanvas, stripTexture } from './stripTexture'
import { airportCodes, airports, axis, apronPlan, type AirportCode, type Strip } from './airports'

// Long axis toward local -Z. Thresholds, centre markings and aiming points
// are schematic. The length and width follow the projected runway endpoints.
function* paint({ low, high, width }: Strip, length: number) {
  const g = paintCanvas(256, 4096)
  const { canvas } = g
  g.scale(canvas.width / width, canvas.height / length)
  g.fillStyle = '#41454b'
  g.fillRect(0, 0, width, length)
  // Asphalt panels and faint paired tyre marks near both touchdown zones.
  for (let y = 0; y < length; y += 14) {
    for (let x = 0; x < width; x += 8) {
      g.fillStyle = 'rgba(0,0,0,' + 0.11 * hash(x, y) + ')'
      g.fillRect(x, y, 8, 14)
    }
    if (y % 560) continue
    flushCanvas(g)
    yield
  }
  g.fillStyle = '#eeeedd'
  g.fillRect(0.7, 0, 0.7, length)
  g.fillRect(width - 1.4, 0, 0.7, length)
  for (let y = 155; y < length - 190; y += 60) g.fillRect(width / 2 - 0.55, y, 1.1, 30)
  for (const name of [low, high]) {
    for (let i = 0; i < 80; i++) {
      const offset = (hash(i, 1) - 0.5) * 8
      const y = length - 210 - hash(i, 2) * 420
      g.fillStyle = 'rgba(17,17,20,.14)'
      for (const side of [-1, 1])
        g.fillRect(width / 2 + offset + side * 3, y, 0.45, 70 + hash(i, 3) * 230)
    }
    g.fillStyle = '#eeeedd'
    const n = Math.floor(width / 4)
    for (let i = 0; i < n; i++)
      g.fillRect(2 + (i * (width - 3)) / n, length - 50, ((width - 4) / n) * 0.6, 42)
    for (const x of [width * 0.17, width * 0.72]) g.fillRect(x, length - 335, width * 0.11, 45)
    g.save()
    g.translate(width / 2, length - 102)
    g.scale(1, 2.7)
    g.textAlign = 'center'
    g.font = 'bold 15px sans-serif'
    g.fillText(name, 0, 0, width * 0.75)
    g.restore()
    g.translate(width, length)
    g.rotate(Math.PI)
    flushCanvas(g)
    yield
  }
  const texture = stripTexture(canvas.width, canvas.height, {
    anisotropy: 8,
    colorSpace: T.SRGBColorSpace,
  })
  yield* texture.read(g)
  return texture.map
}

// Distance attenuation for German airport lamps: shrinks point size and dims
// additive intensity with range, fading secondary lamps past 1.5-4.2 km so
// distant rows remain distinct beads instead of merging into solid white bars.
export function lampAttenuation(distance: number, secondary = false) {
  const d = Math.max(0, distance)
  const size = 0.36 + 0.64 / (1 + Math.pow(Math.max(0, d - 250) / 1800, 1.1))
  let alpha = 0.28 + 0.72 / (1 + Math.pow(Math.max(0, d - 250) / 2200, 1.25))
  if (secondary) {
    const t = Math.min(1, Math.max(0, (d - 1500) / (4200 - 1500)))
    alpha *= 1 - t * t * (3 - 2 * t)
  }
  return { size, alpha }
}

// Yields between steps, true where the next one belongs in another frame.
function* buildStrip(code: AirportCode, strip: Strip) {
  const { length, heading, dx, dz } = axis(strip)
  const { width, start } = strip
  const group = new T.Group()
  group.rotation.y = Math.PI / 2 - heading
  const index = airports[code].strips.indexOf(strip)
  const geometry = new T.PlaneGeometry(width, length, 1, Math.ceil(length / 100))
    .rotateX(-Math.PI / 2)
    .rotateY(-Math.PI / 2)
  const surface = new T.Mesh(geometry, new T.MeshLambertMaterial({ map: yield* paint(strip, length) }))
  surface.position.set(length / 2, 0.075 + index * 0.008, 0)
  group.add(surface)
  yield* trafficModels()
  const coords: number[] = [],
    rgb: number[] = [],
    tiers: number[] = []
  function lamp(u: number, y: number, v: number, color: number, secondary = false) {
    coords.push(u, y, v)
    new T.Color(color).toArray(rgb, rgb.length)
    tiers.push(secondary ? 1 : 0)
  }
  const airTraffic = addAirTraffic(group, code, strip)
  yield
  let drive: ReturnType<typeof groundTraffic> | undefined
  let apronLights: ((lit: boolean) => void) | undefined
  if (index === 0) {
    const apron = new T.Group()
    apron.scale.z = apronPlan(code).side
    group.add(apron)
    drive = groundTraffic(apron, code)
    yield
    let apronIndex = 0
    apronLights = yield* addApron(apron, code, (u, y, v, c) =>
      lamp(u, y, v * apron.scale.z, c, apronIndex++ % 2 === 1),
    )
    yield
  }
  const warm = 0xfff3d9
  for (let u = 30, edgeIdx = 0; u < length - 15; u += 30) {
    // Keep every second centreline lamp primary; fade intermediates at range.
    lamp(u, 0.15, 0, 0xc0cce2, u % 60 === 0)
    if (u % 60 === 30) {
      const secondaryEdge = edgeIdx++ % 2 === 1
      for (const edge of [-1, 1]) lamp(u, 0.42, edge * (width / 2 + 1), warm, secondaryEdge)
    }
  }
  // Approach lights and a crossbar outside each threshold.
  for (const end of [0, length]) {
    const sign = end === 0 ? -1 : 1
    for (let d = 30; d <= 300; d += 30) {
      const span = d === 150 ? 15 : 3
      for (let v = -span; v <= span; v += 3) {
        const primary =
          (v === 0 && d % 60 === 30) ||
          (d === 150 && (v === 0 || Math.abs(v) === 9 || Math.abs(v) === 15))
        lamp(end + sign * d, 0.6, v, warm, !primary)
      }
    }
  }
  const threshold = coords.length / 3
  for (const end of [0, length])
    for (let v = -5; v <= 5; v++)
      lamp(end, 0.4, (v * width) / 10, 0xff293a, Math.abs(v) !== 5 && Math.abs(v) !== 2 && v !== 0)
  const lamps = new T.BufferGeometry()
  lamps.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  const colors = new T.Float32BufferAttribute(rgb, 3)
  lamps.setAttribute('color', colors)
  lamps.setAttribute('aTier', new T.Float32BufferAttribute(tiers, 1))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const g = canvas.getContext('2d')!
  const glow = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  glow.addColorStop(0, '#fff')
  glow.addColorStop(0.24, '#ffffffcd')
  glow.addColorStop(0.57, '#ffffff32')
  glow.addColorStop(1, '#ffffff00')
  g.fillStyle = glow
  g.fillRect(0, 0, 32, 32)
  const lampMaterial = new T.PointsMaterial({
    vertexColors: true,
    map: new T.CanvasTexture(canvas),
    transparent: true,
    blending: T.AdditiveBlending,
    sizeAttenuation: false,
    size: 5,
    depthWrite: false,
  })
  lampMaterial.customProgramCacheKey = () => 'runway-lamps-attenuated-v1'
  lampMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aTier;
varying float vLampFade;`,
      )
      .replace(
        'gl_PointSize = size;',
        `float lampDist = length( mvPosition.xyz );
float lampRange = max( 0.0, lampDist - 250.0 );
float lampSize = 0.36 + 0.64 / ( 1.0 + pow( lampRange / 1800.0, 1.1 ) );
float lampAlpha = 0.28 + 0.72 / ( 1.0 + pow( lampRange / 2200.0, 1.25 ) );
float lampThin = 1.0 - smoothstep( 1500.0, 4200.0, lampDist );
vLampFade = lampAlpha * mix( 1.0, lampThin, aTier );
gl_PointSize = max( 1.4, size * lampSize ) * step( 0.005, vLampFade );`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vLampFade;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if ( vLampFade < 0.005 ) discard;
diffuseColor.a *= vLampFade;`,
      )
  }
  const lights = new T.Points(lamps, lampMaterial)
  group.add(lights)
  let previous = 0
  return {
    group,
    airTraffic,
    setNight(lit: boolean) {
      lights.visible = lit
      apronLights?.(lit)
    },
    update(x: number, z: number, seconds: number) {
      airTraffic?.update(seconds, lights.visible)
      drive?.(seconds, lights.visible)
      if (!lights.visible) return
      const u = ((x - start[0]) * dx + (z - start[1]) * dz) / length
      const approach = u < 0 ? -1 : u > length ? 1 : 0
      if (approach === previous) return
      previous = approach
      for (let i = threshold; i < colors.count; i++) {
        const near = (i < threshold + 11 ? -1 : 1) === approach
        colors.setXYZ(i, near ? 0.02 : 1, near ? 1 : 0.025, near ? 0.24 : 0.04)
      }
      colors.needsUpdate = true
    },
    dispose() {
      group.removeFromParent()
      const materials = new Set<T.MeshLambertMaterial | T.MeshBasicMaterial | T.PointsMaterial>()
      const geometries = new Set<T.BufferGeometry>()
      group.traverse((object) => {
        if (object instanceof T.InstancedMesh) object.dispose()
        if (object instanceof T.Mesh || object instanceof T.Points) {
          materials.add(object.material)
          geometries.add(object.geometry)
        }
      })
      for (const geo of geometries) geo.dispose()
      for (const material of materials) {
        material.map?.dispose()
        if (material instanceof T.MeshLambertMaterial) material.emissiveMap?.dispose()
        // Keep the material's shaders for the next airport by not disposing it.
      }
    },
  }
}

type StripModel = ReturnType<typeof buildStrip> extends Generator<unknown, infer M> ? M : never

// Distances from the strip's midpoint in metres. An airport is on show for
// tiles centred within `visible`, built once the flight is within `ahead` and
// removed past `gone`. Tile centres lie up to 2.6 km from the aircraft.
const visible = 22000,
  ahead = 27500,
  gone = 30000

export function runwayLayer(parent: T.Object3D) {
  const active = new Map<Strip, StripModel>()
  // Unfinished models survive a change of plan and are continued later.
  const started = new Map<Strip, ReturnType<typeof buildStrip>>()
  let night = false
  const range = ({ start, finish }: Strip, east: number, south: number) =>
    Math.hypot((start[0] + finish[0]) / 2 - east, (start[1] + finish[1]) / 2 - south)
  const strips = airportCodes.flatMap((code) => airports[code].strips.map((strip) => ({ code, strip })))
  function* build(code: AirportCode, strip: Strip): Generator<boolean | void> {
    if (!started.has(strip)) started.set(strip, buildStrip(code, strip))
    const steps = started.get(strip)!
    for (;;) {
      const step = steps.next()
      if (step.done) {
        const entry = step.value
        entry.setNight(night)
        entry.group.visible = false
        parent.add(entry.group)
        active.set(strip, entry)
        started.delete(strip)
        return
      }
      yield step.value
    }
  }
  return {
    // Builds the runways of a coming tile, hidden and spread over frames.
    *prepare(east: number, south: number, reach = visible) {
      for (const { code, strip } of strips)
        if (!active.has(strip) && range(strip, east, south) <= reach) {
          yield* build(code, strip)
          yield true
        }
    },
    // The same for airports the flight may need soon, given its position.
    approach(x: number, z: number) {
      return this.prepare(x, z, ahead)
    },
    traffic(code: AirportCode) {
      for (const strip of airports[code].strips) {
        const traffic = active.get(strip)?.airTraffic
        if (traffic) return traffic
      }
    },
    setNight(lit: boolean) {
      night = lit
      for (const entry of active.values()) entry.setNight(lit)
    },
    update(x: number, z: number, seconds: number) {
      for (const entry of active.values()) if (entry.group.visible) entry.update(x, z, seconds)
    },
    refresh(east: number, south: number) {
      for (const { code, strip } of strips) {
        const distance = range(strip, east, south)
        if (distance > gone) {
          active.get(strip)?.dispose()
          active.delete(strip)
          started.delete(strip)
        }
        if (distance <= visible && !active.has(strip)) for (const _ of build(code, strip));
        const entry = active.get(strip)
        if (!entry) continue
        entry.group.visible = distance <= visible
        const { start } = strip
        entry.group.position.set(start[0] - east, airports[code].height, start[1] - south)
      }
    },
  }
}
