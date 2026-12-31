import * as T from 'three'
import { addAirTraffic, groundTraffic } from './airportTraffic'
import { addApron } from './apron'
import { hash } from './height'
import { airportCodes, airports, axis, apronPlan, type AirportCode, type Strip } from './airports'

// Long axis toward local -Z. Thresholds, centre markings and aiming points
// are schematic. The length and width follow the projected runway endpoints.
function paint({ low, high, width }: Strip, length: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 4096
  const g = canvas.getContext('2d')!
  g.scale(canvas.width / width, canvas.height / length)
  g.fillStyle = '#41454b'
  g.fillRect(0, 0, width, length)
  // Asphalt panels and faint paired tyre marks near both touchdown zones.
  for (let y = 0; y < length; y += 14) {
    for (let x = 0; x < width; x += 8) {
      g.fillStyle = 'rgba(0,0,0,' + 0.11 * hash(x, y) + ')'
      g.fillRect(x, y, 8, 14)
    }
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
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// Pauses between surface, traffic and apron, each worth a frame of its own.
function* buildStrip(code: AirportCode, strip: Strip) {
  const { length, heading, dx, dz } = axis(strip)
  const { width, start } = strip
  const group = new T.Group()
  group.rotation.y = Math.PI / 2 - heading
  const index = airports[code].strips.indexOf(strip)
  const geometry = new T.PlaneGeometry(width, length, 1, Math.ceil(length / 100))
    .rotateX(-Math.PI / 2)
    .rotateY(-Math.PI / 2)
  const surface = new T.Mesh(geometry, new T.MeshLambertMaterial({ map: paint(strip, length) }))
  surface.position.set(length / 2, 0.075 + index * 0.008, 0)
  group.add(surface)
  yield true
  const coords: number[] = [],
    rgb: number[] = []
  function lamp(u: number, y: number, v: number, color: number) {
    coords.push(u, y, v)
    new T.Color(color).toArray(rgb, rgb.length)
  }
  const airTraffic = addAirTraffic(group, code, strip)
  yield true
  let drive: ReturnType<typeof groundTraffic> | undefined
  let apronLights: ReturnType<typeof addApron> | undefined
  if (index === 0) {
    const apron = new T.Group()
    apron.scale.z = apronPlan(code).side
    group.add(apron)
    drive = groundTraffic(apron, code)
    yield true
    apronLights = addApron(apron, code, (u, y, v, c) => lamp(u, y, v * apron.scale.z, c))
    yield true
  }
  const warm = 0xfff3d9
  for (let u = 30; u < length - 15; u += 30) {
    lamp(u, 0.15, 0, 0xc0cce2)
    if (u % 60 === 30) for (const edge of [-1, 1]) lamp(u, 0.42, edge * (width / 2 + 1), warm)
  }
  // Approach lights and a crossbar outside each threshold.
  for (const end of [0, length]) {
    const sign = end === 0 ? -1 : 1
    for (let d = 30; d <= 300; d += 30) {
      const span = d === 150 ? 15 : 3
      for (let v = -span; v <= span; v += 3) lamp(end + sign * d, 0.6, v, warm)
    }
  }
  const threshold = coords.length / 3
  for (const end of [0, length]) for (let v = -5; v <= 5; v++) lamp(end, 0.4, (v * width) / 10, 0xff293a)
  const lamps = new T.BufferGeometry()
  lamps.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  const colors = new T.Float32BufferAttribute(rgb, 3)
  lamps.setAttribute('color', colors)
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
  const lights = new T.Points(
    lamps,
    new T.PointsMaterial({
      vertexColors: true,
      map: new T.CanvasTexture(canvas),
      transparent: true,
      blending: T.AdditiveBlending,
      sizeAttenuation: false,
      size: 5,
      depthWrite: false,
    }),
  )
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
        material.dispose()
      }
    },
  }
}

type StripModel = ReturnType<typeof buildStrip> extends Generator<unknown, infer M> ? M : never

export function runwayLayer(parent: T.Object3D) {
  const active = new Map<Strip, StripModel>()
  let night = false
  const near = ({ start, finish }: Strip, east: number, south: number) =>
    Math.hypot((start[0] + finish[0]) / 2 - east, (start[1] + finish[1]) / 2 - south) <= 22000
  function* build(code: AirportCode, strip: Strip) {
    const entry = yield* buildStrip(code, strip)
    entry.setNight(night)
    entry.group.visible = false
    parent.add(entry.group)
    active.set(strip, entry)
    return entry
  }
  function complete(code: AirportCode, strip: Strip) {
    const steps = build(code, strip)
    for (;;) {
      const step = steps.next()
      if (step.done) return step.value
    }
  }
  return {
    // Builds the runways of a coming tile, hidden and spread over frames.
    *prepare(east: number, south: number) {
      for (const code of airportCodes)
        for (const strip of airports[code].strips)
          if (near(strip, east, south) && !active.has(strip)) {
            yield* build(code, strip)
            yield true
          }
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
      for (const entry of active.values()) entry.update(x, z, seconds)
    },
    refresh(east: number, south: number) {
      for (const code of airportCodes) {
        const field = airports[code]
        for (const strip of field.strips) {
          const { start } = strip
          if (!near(strip, east, south)) {
            active.get(strip)?.dispose()
            active.delete(strip)
            continue
          }
          const entry = active.get(strip) ?? complete(code, strip)
          entry.group.visible = true
          entry.group.position.set(start[0] - east, field.height, start[1] - south)
        }
      }
    },
  }
}
