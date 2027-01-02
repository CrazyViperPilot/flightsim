import { areas, coreBlock, inApproach } from './urbanPlan'
import { coverBudget } from './regionalCover'
import { paintCanvas, stripTexture, flushCanvas } from './stripTexture'
import { cityTraffic, streetRoutes } from './cityTraffic'
import { cityShadows } from './cityShadows'
import { districtDetails, type ParkingSpace } from './districtDetails'
import { blockGeometry, blockMaterial } from './districtBlocks'
import { foliage } from './foliage'
import { cityReflection, skylineLayer, type ReflectionSurface } from './reflection'
import type { Quality } from '../contracts'
import * as T from 'three'
import { sites, cityNames, type City, nearbyCity } from './citySites'
import { elevation, spacing } from './germany'
import { hash } from './height'
import { waterDeclarations, type WaterUniforms } from './waves'
import waterShader from './water.glsl?raw'
import { illuminateLandmark, streetShader, type NightLevel } from './cityLighting'
import { landmark } from './landmarks'

// Generate the leaf atlas once, outside the streaming path. Districts own
// their clones, so disposing a distant city never invalidates another one.
let template: ReturnType<typeof foliage>
function streetTrees() {
  return { geometry: template.geometry.clone(), material: template.material.clone() }
}
const water = '#28657b',
  park = '#537048'
const extent = 2560
// Local sketches, in metres relative to each landmark. +Z points south.
// The same paint mask keeps procedural buildings clear of ports, parks and plazas.
function districts(g: CanvasRenderingContext2D, city: City) {
  const path = (width: number, points: number[][], color = water) => {
    g.lineWidth = width
    g.strokeStyle = color
    g.lineJoin = 'round'
    g.beginPath()
    for (const [x, z] of points) g.lineTo(x, z)
    g.stroke()
  }
  const area = (x: number, z: number, w: number, d: number, color = park) => {
    g.fillStyle = color
    g.fillRect(x - w / 2, z - d / 2, w, d)
  }
  area(0, 0, 265, 215, '#bdaf99')
  switch (city) {
    case 'Berlin':
      path(100, [
        [-2600, -240],
        [-1850, -110],
        [-1450, -370],
        [-940, -195],
        [-740, 202],
        [-310, 692],
        [90, 880],
        [490, 870],
        [1490, 1770],
        [2650, 2080],
      ])
      path(48, [
        [-1450, -370],
        [-1100, 420],
        [-660, 740],
        [90, 880],
      ])
      area(-180, 130, 300, 350)
      path(
        50,
        [
          [-2550, 440],
          [-800, 330],
          [0, 0],
          [1340, -1550],
        ],
        '#b29e88',
      )
      break
    case 'Hamburg':
      area(0, 1400, 5200, 2190, '#868983')
      path(344, [
        [-2700, 40],
        [-1800, 0],
        [-1000, 235],
        [100, 247],
        [900, 300],
        [1750, 670],
        [2580, 1550],
      ])
      for (let i = 0; i < 5; i++) area(-1800 + 480 * i, 1120, 235, 1390, water)
      area(141, 30, 260, 40, water)
      area(205, -71, 600, 57, water)
      area(-100, 0, 70, 260, water)
      area(730, -1600, 370, 430, water)
      path(448, [
        [815, -1980],
        [1220, -2620],
      ])
      break
    case 'Köln':
      path(334, [
        [1200, -2680],
        [700, -1650],
        [439, -780],
        [387, -60],
        [460, 610],
        [950, 1650],
        [1100, 2600],
      ])
      path(
        34,
        [
          [-60, 602],
          [800, 570],
        ],
        '#c5bcb1',
      )
      area(-95, -220, 590, 160, '#8e8176')
      break
    case 'München':
      path(
        260,
        [
          [1440, -2600],
          [1430, -1100],
          [1050, 0],
          [840, 970],
          [170, 2050],
          [0, 2660],
        ],
        park,
      )
      path(97, [
        [1480, -2600],
        [1470, -1100],
        [1090, 0],
        [880, 970],
        [210, 2050],
        [40, 2660],
      ])
      area(940, -1920, 630, 1660)
      area(120, 113, 272, 155, '#b6a894')
      break
    case 'Frankfurt':
      path(157, [
        [-2640, 990],
        [-1220, 935],
        [-370, 660],
        [0, 532],
        [1360, 259],
        [1980, 330],
        [2630, 640],
      ])
      for (const x of [-1100, -444, 170, 700, 1400])
        path(
          23,
          [
            [x, 65],
            [x + 40, 1120],
          ],
          '#c6bdb0',
        )
      path(
        120,
        [
          [-400, 441],
          [-590, -639],
          [130, -1080],
          [829, -1190],
        ],
        park,
      )
      break
    case 'Stuttgart':
      area(0, 0, 2550, 1800)
      area(0, 0, 130, 120, '#baa994')
      break
    case 'Düsseldorf':
      path(409, [
        [-1530, 2600],
        [-875, 830],
        [-350, 0],
        [-150, -440],
        [460, -1220],
        [350, -1810],
        [-360, -2600],
      ])
      path(
        42,
        [
          [-1320, -410],
          [840, -410],
        ],
        '#bfb5a4',
      )
      area(72, 10, 243, 210, '#ad9884')
      break
    case 'Leipzig':
      area(-50, 300, 1200, 2140)
      area(0, -244, 98, 264, water)
      break
    case 'Dortmund':
      area(0, 0, 550, 600)
      area(0, 0, 247, 255, '#a5a49d')
      break
    case 'Essen':
      area(0, -20, 540, 545, '#917f70')
      break
    case 'Bremen':
      path(147, [
        [-2220, -2600],
        [-1610, -810],
        [-730, 146],
        [-170, 439],
        [840, 820],
        [1600, 1840],
        [2600, 2280],
      ])
      area(-72, -35, 260, 210, '#b89f84')
      break
    case 'Dresden':
      path(
        310,
        [
          [-2600, 56],
          [-1660, -530],
          [-636, -587],
          [30, -355],
          [575, 10],
          [1530, 400],
          [2650, 240],
        ],
        park,
      )
      path(168, [
        [-2600, 56],
        [-1660, -530],
        [-636, -587],
        [30, -355],
        [575, 10],
        [1530, 400],
        [2650, 240],
      ])
      path(
        34,
        [
          [-290, -139],
          [-80, -770],
        ],
        '#b8b2a1',
      )
      area(-390, -100, 213, 224, '#bdaf99')
      break
    case 'Hannover':
      area(37, 130, 770, 311)
      area(55, 151, 257, 105, water)
      area(120, 1600, 490, 2200, water)
      break
    case 'Nürnberg':
      path(45, [
        [-2600, 730],
        [-600, 650],
        [410, 760],
        [2600, 350],
      ])
      break
    case 'Duisburg':
      area(0, 0, 760, 368, '#908675')
      area(-560, 0, 4000, 138, water)
      break
  }
}

// Instanced blocks share one facade material. A separate colour on the roof
// avoids placing the window pattern horizontally. All dimensions in metres.
function* neighbourhood(
  city: City,
  ground: (x: number, z: number) => number,
  clear: T.Box3[],
  level: NightLevel,
  time: { value: number },
) {
  const g = paintCanvas(1024, 1024)
  const area = areas.find((a) => a.name === city)!
  yield
  g.translate(512, 512)
  g.scale(0.2, 0.2)
  g.fillStyle = '#777776'
  g.fillRect(-extent, -extent, 2 * extent, 2 * extent)
  districts(g, city)
  const mask = g.getImageData(0, 0, 1024, 1024).data
  const free = (x: number, z: number) =>
    mask[4 * (Math.floor(z / 5 + 512) * 1024 + Math.floor(x / 5 + 512))] === 119
  // Vary the tarmac and embankments without creating additional meshes.
  const pixels = g.getImageData(0, 0, 1024, 1024)
  for (let i = 0; i < mask.length; i += 4) {
    if (i % 131072 === 0) yield
    const grain = 19 * (hash(i, 337) - 0.5)
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += grain
  }
  g.putImageData(pixels, 0, 0)
  const geo = blockGeometry()
  const mat = blockMaterial(level, time, area.brick)
  const blocks = new T.InstancedMesh(geo, mat, 41 * 41 * 4)
  const pose = new T.Object3D(),
    color = new T.Color()
  const { angle, x: seed } = sites[city],
    cos = Math.cos(angle),
    sin = Math.sin(angle)
  const yards: number[] = []
  const parking: ParkingSpace[] = []
  let count = 0
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) {
      if (j === -20) {
        flushCanvas(g)
        yield
      }
      const x = (i * cos - j * sin) * 115,
        z = (i * sin + j * cos) * 115
      const radius = Math.hypot(x, z)
      if (radius > 2240 || hash(i + seed, j) < Math.max(0, radius - 1550) / 1660) continue
      if (
        !free(x, z) ||
        !free(x - 53, z - 53) ||
        !free(x + 53, z + 53) ||
        !free(x - 53, z + 53) ||
        !free(x + 53, z - 53)
      )
        continue
      if (
        radius < 1100 &&
        clear.some((b) => x > b.min.x - 68 && x < b.max.x + 68 && z > b.min.z - 68 && z < b.max.z + 68)
      )
        continue
      if (inApproach(sites[city].x + x, sites[city].z + z, 70)) continue
      g.save()
      g.translate(x, z)
      g.rotate(angle)
      // Keep some blocks open as pocket parks in the inner city.
      if (radius < 1550 && hash(i + seed, j) < 0.055) {
        g.fillStyle = '#5e7947'
        g.fillRect(-50, -50, 100, 100)
        g.fillStyle = '#ac9e83'
        for (const turn of [-1, 1]) {
          g.rotate((turn * Math.PI) / 4)
          g.fillRect(-66, -2.5, 132, 5)
          g.rotate((-turn * Math.PI) / 4)
        }
        for (const u of [-28, 0, 28])
          for (const v of [-28, 0, 28]) {
            yards.push(x + u * cos - v * sin, z + u * sin + v * cos)
          }
        g.restore()
        continue
      }
      const wings = coreBlock(area, i, j, radius)
      if (!wings.length) {
        g.restore()
        continue
      }
      const rows = wings.length === 2
      const green = rows || (wings.length > 1 && hash(i + seed, j + 200) > 0.39)
      g.fillStyle = green ? '#677945' : '#a69c88'
      g.fillRect(-51, -51, 102, 102)
      if (green) {
        g.fillStyle = '#b4a890'
        g.fillRect(-2, -30, 4, 60)
        g.fillRect(-30, -2, 60, 4)
        yards.push(x, z)
      }
      // Park along the southern kerb, opposite the avenue trees. Leave
      // driveways, crossings and the water mask clear.
      if (radius < 1710 && j % 6 !== 0 && hash(i + seed, j + 4) > 0.32) {
        g.fillStyle = '#575859'
        g.fillRect(-39, 48, 78, 5)
        for (let bay = -5; bay <= 5; bay++) {
          if (!bay || hash(i + seed + bay * 23, j) < 0.46) continue
          const u = bay * 6.4,
            v = 51.6
          const px = x + u * cos - v * sin,
            pz = z + u * sin + v * cos
          if (!free(px, pz)) continue
          parking.push({ x: px, y: ground(px, pz) + 0.35, z: pz, angle })
        }
      }
      for (const { turn, setback, width: w, depth: d, height: h, roof } of wings) {
        const a = angle + turn,
          bx = x + setback * Math.sin(a),
          bz = z - setback * Math.cos(a)
        // The centre and corner probes miss the thin canals. Check the
        // actual wing, including its rotated ends, against the 5 m plan.
        const c = Math.cos(a),
          s = Math.sin(a)
        let fits = true
        for (let u = -w / 2 - 2; fits && u <= w / 2 + 2; u += 3)
          for (let v = -d / 2 - 2; v <= d / 2 + 2; v += 3)
            if (!free(bx + u * c - v * s, bz + u * s + v * c)) {
              fits = false
              break
            }
        if (!fits) continue
        pose.position.set(bx, ground(bx, bz) + h / 2 - 5, bz)
        pose.scale.set(w, h + 10, d)
        pose.rotation.y = -a
        pose.updateMatrix()
        blocks.setMatrixAt(count, pose.matrix)
        blocks.setColorAt(count++, color.setHex(roof))
        g.save()
        g.rotate(turn)
        g.translate(0, -setback)
        // A short, sun-independent contact edge also anchors the buildings
        // in the cheaper profile and at night.
        g.fillStyle = '#171d2755'
        g.fillRect(-w / 2 - 1.6, -d / 2 - 1.6, w + 3.2, d + 3.2)
        g.restore()
      }
      g.restore()
    }
  blocks.count = count
  // The park and street trees share a layered crown.
  yield
  const canopy = streetTrees()
  yield
  const trees = new T.InstancedMesh(canopy.geometry, canopy.material, 4500)
  let planted = 0
  const plant = (x: number, z: number) => {
    if (planted === 4500) return
    const h = 7 + hash(x, z) * 8
    pose.position.set(x, ground(x, z) + h * 0.47, z)
    pose.scale.set(h * 0.47, h, h * 0.47)
    pose.rotation.y = h
    pose.updateMatrix()
    trees.setMatrixAt(planted, pose.matrix)
    trees.setColorAt(planted++, color.setHex(0x356342).lerp(new T.Color(0x919747), hash(z, x)))
    g.fillStyle = '#18261c6b'
    g.beginPath()
    g.ellipse(x + h * 0.55, z + h * 0.46, h * 0.64, h * 0.4, 0.695, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 12000; i++) {
    if (i % 1000 === 0) {
      flushCanvas(g)
      yield
    }
    const x = (hash(i, seed) - 0.5) * 3000,
      z = (hash(i, 11) - 0.5) * 3000
    if (
      mask[4 * (Math.floor(z / 5 + 512) * 1024 + Math.floor(x / 5 + 512))] === 83 &&
      Math.hypot(x, z) > 80
    )
      plant(x, z)
  }
  for (let i = 0; i < yards.length; i += 2) {
    if (i % 500 === 0) {
      flushCanvas(g)
      yield
    }
    const x = yards[i],
      z = yards[i + 1]
    if (x * x + z * z > 1550 ** 2) continue
    for (const dir of [-1, 1]) {
      const u = dir * (7 + hash(x, z) * 3),
        v = (hash(z, x + dir) > 0.5 ? 1 : -1) * 8
      plant(x + u * cos - v * sin, z + u * sin + v * cos)
    }
  }
  for (let i = -12; i <= 12; i++)
    for (let j = -12; j <= 12; j++) {
      if (j === -12) {
        flushCanvas(g)
        yield
      }
      const x = (i * cos - j * sin) * 115,
        z = (i * sin + j * cos) * 115
      if (!free(x, z) || Math.hypot(x, z) < 130) continue
      const verge = j % 6 === 0 ? 48 : 51
      for (let k = -2; k <= 2; k++) {
        const tx = x + cos * k * 20 - sin * verge,
          tz = z + sin * k * 20 + cos * verge
        if (free(tx, tz)) plant(tx, tz)
      }
    }
  trees.count = planted
  // Restore the original water colours under projected shadows so a dark
  // reflection cannot split a harbour into strips of apparent pavement.
  const waterBounds = new T.Box3()
  const point = new T.Vector3()
  const shaded = g.getImageData(0, 0, 1024, 1024)
  for (let i = 0; i < mask.length; i += 4) {
    if (i % 262144 === 0) yield
    if (mask[i + 2] - mask[i + 1] < 18) continue
    const pixel = i / 4
    waterBounds.expandByPoint(
      point.set((pixel % 1024) * 5 - extent, 0, Math.floor(pixel / 1024) * 5 - extent),
    )
    for (let k = 0; k < 3; k++) shaded.data[i + k] = pixels.data[i + k]
  }
  g.putImageData(shaded, 0, 0)
  const edge = g.createRadialGradient(0, 0, 1800, 0, 0, extent)
  edge.addColorStop(0, 'black')
  edge.addColorStop(1, 'transparent')
  g.globalCompositeOperation = 'destination-in'
  g.fillStyle = edge
  g.fillRect(-extent, -extent, 2 * extent, 2 * extent)
  const strips = stripTexture(1024, 1024, { colorSpace: T.SRGBColorSpace, anisotropy: 4 })
  yield* strips.read(g)
  const texture = strips.map
  // The paint mask is no longer needed for texture generation. Reserve
  // landmark footprints in it once, before sampling the street centre lines.
  for (const { min, max } of clear) {
    if (max.y <= 2) continue
    const left = Math.max(0, Math.floor((min.x - 4 + extent) / 5))
    const right = Math.min(1024, Math.ceil((max.x + 4 + extent) / 5))
    const top = Math.max(0, Math.floor((min.z - 4 + extent) / 5))
    const bottom = Math.min(1024, Math.ceil((max.z + 4 + extent) / 5))
    if (right <= left) continue
    for (let j = top; j < bottom; j++) mask.fill(0, 4 * (j * 1024 + left), 4 * (j * 1024 + right))
  }
  const routes = streetRoutes(angle, seed, free)
  return { blocks, texture, trees, waterBounds, parking, routes }
}

function* build(
  city: City,
  heights: Uint16Array,
  nature: T.Texture,
  waves: WaterUniforms,
  reflection: ReturnType<typeof cityReflection>,
  shadows: ReturnType<typeof cityShadows>,
) {
  const { flowTime: time, nightLevel: level } = waves
  const site = sites[city],
    group = new T.Group()
  const ground = (x: number, z: number) => elevation(heights, site.x + x, site.z + z)
  const { mesh: feature, footprints } = landmark(city)
  yield
  illuminateLandmark(feature.material, level, time)
  feature.position.y = ground(0, 0)
  const { blocks, texture, trees, waterBounds, parking, routes } = yield* neighbourhood(
    city,
    ground,
    footprints,
    level,
    time,
  )
  group.add(feature, blocks, trees)
  const skylineStrength = { value: 0 }
  // Same grid origin, diagonal and heights as the main terrain. Offset in
  // depth only, so the transparent city fringe merges with the coarse map.
  const geo = new T.PlaneGeometry(6000, 6000, 6000 / spacing, 6000 / spacing)
  const p = geo.attributes.position,
    uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + Math.round(site.x / spacing) * spacing - site.x
    const z = -p.getY(i) + Math.round(site.z / spacing) * spacing - site.z
    p.setXYZ(i, x, ground(x, z) + 0.35, z)
    uv.setXY(i, 0.5 + x / (2 * extent), 0.5 - z / (2 * extent))
  }
  geo.computeVertexNormals()
  const mat = new T.MeshLambertMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  // The hand-drawn city plans use a distinct blue for harbours and canals.
  // Align their waves with the country shader, including at the faded edges.
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waves, reflection.uniforms, { skylineStrength })
    shader.vertexShader =
      'uniform mat4 skylineProjection; varying vec4 skylineUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      skylineUV=skylineProjection*vec4(position.x,0.,position.z,1.);
    `,
      )
    shader.uniforms.streetAxis = { value: new T.Vector2(Math.cos(site.angle), Math.sin(site.angle)) }
    shader.uniforms.natureMap = { value: nature }
    shader.uniforms.cityOrigin = { value: new T.Vector2(400 + site.x / 1000, 512 - site.z / 1000) }
    shader.fragmentShader =
      waterDeclarations +
      '#define CITY_WATER\nuniform sampler2D natureMap; uniform vec2 streetAxis; uniform vec2 cityOrigin;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        vec2 km=cityOrigin+(vMapUv-.5)*${((2 * extent) / 1000).toFixed(3)};
        float water=smoothstep(.02,.07,diffuseColor.b-diffuseColor.g);
      ` +
          waterShader +
          streetShader,
      )
  }
  const sunlight = { value: 0 }
  shadows.receive(mat, sunlight, true)
  shadows.receive(feature.material, sunlight)
  shadows.receive(blocks.material, sunlight)
  group.add(new T.Mesh(geo, mat))
  return {
    group,
    pavement: mat,
    routes,
    ground,
    sunlight,
    blocks,
    parking,
    waterBounds,
    skylineStrength,
    silhouettes: [feature, blocks],
    elevation: feature.position.y,
  }
}

export function cityscape(
  parent: T.Object3D,
  heights: Uint16Array,
  nature: T.Texture,
  waves: WaterUniforms,
  surface: ReflectionSurface,
) {
  const { flowTime: time, nightLevel: level, wetness } = waves
  type District = ReturnType<typeof build> extends Generator<unknown, infer R> ? R : never
  const active = new Map<City, District>()
  // Begin before the 16 km visibility boundary. Only a start or a jump
  // inside it needs synchronous construction. Keep partially uploaded
  // textures until the generator completes, even after turning away.
  const loading = new Map<City, ReturnType<typeof build>>()
  template ??= foliage(false, 1.1, 0)
  const reflection = cityReflection()
  const shadows = cityShadows()
  let nearest: City | undefined
  function reflect(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    view: T.PerspectiveCamera,
    quality: Quality,
  ) {
    const district = nearest && active.get(nearest)
    const capture = shadows.draw(renderer, scene, quality, district, level.value, wetness.value)
    const mirror = reflection.draw(renderer, scene, view, quality, district ?? surface)
    if (!capture) return mirror
    if (!mirror) return capture
    return { calls: capture.calls + mirror.calls, triangles: capture.triangles + mirror.triangles }
  }
  let traffic: ReturnType<typeof cityTraffic> | undefined
  let details: ReturnType<typeof districtDetails> | undefined
  function update(x: number, z: number, altitude: number, simple: boolean) {
    nearest = nearbyCity(x, z)
    for (const [city, { group }] of active) {
      if (Math.hypot(sites[city].x - x, sites[city].z - z) < 20500) continue
      group.removeFromParent()
      group.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          if (o.material.map !== template.material.map) o.material.map?.dispose()
          o.material.dispose()
          if (o instanceof T.InstancedMesh) o.dispose()
        }
      })
      active.delete(city)
    }
    const deadline = performance.now() + coverBudget.ms
    for (const city of cityNames) {
      const site = sites[city]
      let district = active.get(city)
      if (!district) {
        const range = Math.hypot(site.x - x, site.z - z)
        let steps = loading.get(city)
        if (!steps) {
          if (range > 19500) continue
          steps = build(city, heights, nature, waves, reflection, shadows)
          loading.set(city, steps)
        }
        while (range <= 16000 || performance.now() < deadline) {
          const step = steps.next()
          if (step.done) {
            district = step.value
            loading.delete(city)
            break
          }
          if (step.value && range > 16000) break
        }
        if (!district) continue
        active.set(city, district)
        parent.add(district.group)
      }
      // Merge the silhouette into the ground in the far haze, before
      // switching off the entire district. Keep the local base fixed.
      const distance = Math.hypot(site.x - x, site.z - z)
      const visibility = 1 - T.MathUtils.smoothstep(distance, 12000, 16000)
      district.group.visible = visibility > 0
      district.pavement.opacity = visibility
      district.group.scale.y = Math.max(0.001, visibility)
      for (const mesh of district.silhouettes) {
        if (city === nearest) mesh.layers.enable(skylineLayer)
        else mesh.layers.disable(skylineLayer)
      }
      district.group.position.set(
        site.x - x - parent.position.x,
        (1 - visibility) * district.elevation,
        site.z - z - parent.position.z,
      )
    }
    if (traffic) traffic.group.visible = false
    if (details) details.mesh.visible = false
    const district = nearest && active.get(nearest)
    if (!simple && nearest && district && altitude < district.elevation + 950) {
      const dx = x - sites[nearest].x,
        dz = z - sites[nearest].z
      if (dx * dx + dz * dz < 3100 ** 2) {
        details ??= districtDetails()
        if (!details.mesh.parent) {
          shadows.receive(details.mesh.material)
          parent.add(details.mesh)
        }
        details.mesh.position.copy(district.group.position)
        details.update(district.blocks, dx, altitude, dz, district.parking)
        details.mesh.visible = details.mesh.count > 0
        if (dx * dx + dz * dz < 2600 ** 2) {
          if (!traffic) {
            traffic = cityTraffic(level, wetness)
            shadows.receive(traffic.cars.material)
            parent.add(traffic.group)
          }
          traffic.group.position.copy(district.group.position)
          traffic.update(district.routes, district.ground, dx, altitude, dz, time.value)
        }
      }
    }
    return nearest
  }
  return { update, reflect, uniforms: reflection.uniforms }
}
