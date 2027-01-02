import { gardenSpan } from './gardens'
import { aerial } from './aerial'
import { reflectionHeights } from './terrainLight'
import { innerRadius, tileGrids } from './tileGrid'
import { sendStrips } from './stripTexture'
import { due, nextTile, outside, tileStep, type Centre } from './tileAhead'
import { countrySurface } from './lowPass'
import { fieldPlots } from './fieldPlots'
import { strata } from './strata'
import { cloudFootprints, shadeFront, shadeGround } from './clouds'
import { frontShader } from './weatherFront'
import { scenicLayer } from './scenicLayer'
import type { Scenic } from './scenicSites'
import * as T from 'three'
import { elevation, spacing, detailSpacing, decodeHeight, sampleCount, trainApproach } from './germany'
import { railway } from './railway'
import { powerLines } from './powerLines'
import { castleLayer } from './castles'
import { castles, castleNames } from './castleSites'
import { sites } from './citySites'
import { shipping } from './shipping'
import { windFarms } from './wind'
import { motorwayTraffic } from './motorways'
import { riverBridges } from './riverBridges'
import { runwayLayer } from './runwayLayer'
import { cityscape } from './cityscape'
import { coverBudget, regionalCover } from './regionalCover'
import { countryside, extent } from './countryside'
import coastShader from './coast.glsl?raw'
import { waterUniforms, waterDeclarations } from './waves'
import { surfaceLayer } from './reflection'
import type { Day } from '../missions'
import { skyColors } from './lighting'
import waterShader from './water.glsl?raw'
import urbanGround from './urbanGround.glsl?raw'
import landscapeShader from './countryside.glsl?raw'
import { hash, noise } from './height'
import { groundShaderPrefix, terrainProgramKey, type GroundVariant } from './groundShader'

// Repeating 4 km microtexture. Red = crop distortion, green = roofs, blue = fine grain, alpha = rock.
function details() {
  const data = new Uint8Array(512 * 512 * 4)
  for (let i = 0; i < 512 * 512; i++) {
    const x = i % 512,
      y = i >> 9
    const field = noise(x / 24, y / 24)
    data.set(
      [
        85 + 90 * field,
        x % 16 < 2 || y % 16 < 2 ? 65 : 70 + 118 * hash(x >> 2, y >> 2),
        255 * hash(x, y),
        125 * noise(x / 32, y / 12) + 82 * noise(x / 8, y / 4) + 48 * hash(x, y),
      ],
      4 * i,
    )
  }
  const tex = new T.DataTexture(data, 512, 512)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export async function germanyTerrain() {
  const base = import.meta.env.BASE_URL + 'germany/'
  const load = async (name: string) => {
    const response = await fetch(base + name)
    if (!response.ok) throw Error('Deutschland · ' + name + ' fehlt')
    return response.arrayBuffer()
  }
  const lines = async (name: string) =>
    JSON.parse(new TextDecoder().decode(await load(name))) as number[][][]
  const loader = new T.TextureLoader()
  const [buffer, cover, map, paths, crops, nature, rivers, grid, parcels] = await Promise.all([
    // Invalidate cached files when the grid layout grows.
    load(`height.bin?samples=${sampleCount}`),
    load('cover.bin'),
    loader.loadAsync(base + 'land.webp'),
    load('paths.bin?v=obersee'),
    loader.loadAsync(base + 'fields.webp?v=straw'),
    loader.loadAsync(base + 'nature.png'),
    lines('waterways.json'),
    lines('grid.json'),
    load('plots.bin'),
  ])
  const heights = decodeHeight(buffer)
  const plots = fieldPlots(new Uint8Array(parcels))
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const land = countryside(paths, new Uint8Array(cover))
  crops.colorSpace = T.SRGBColorSpace
  for (const tile of [crops, nature]) {
    tile.wrapS = tile.wrapT = T.RepeatWrapping
    tile.anisotropy = 4
  }
  const water = { ...waterUniforms(land.map.value), rasterMap: land.map }
  const { flowTime: time, nightLevel: level, wetness, detailedWater } = water
  const air = { originY: { value: 0 }, nightLevel: level, wetness }
  const detail = details(),
    rockMap = strata(),
    cloudShadow = cloudFootprints()
  const flatHeights = reflectionHeights(innerRadius / spacing)
  const hillHeights = reflectionHeights(innerRadius / detailSpacing)
  const reliefMap = { value: flatHeights.map }
  const frontLight = { value: new T.Vector2() }
  function createTerrainMaterial(variant: GroundVariant) {
    const m = new T.MeshLambertMaterial({ map })
    m.customProgramCacheKey = () => terrainProgramKey(variant)
    m.onBeforeCompile = (shader) => {
      aerial(shader, air)
      Object.assign(shader.uniforms, {
        reliefMap,
        ...water,
        ...cities.uniforms,
        skylineStrength: surface.skylineStrength,
        detailMap: { value: detail },
        rockMap: { value: rockMap },
        rockDetail: detailedWater,
        cloudShadow: { value: cloudShadow },
        frontLight,
        natureMap: { value: nature },
        cropMap: { value: crops },
        plotMap: { value: plots.map },
        coastMap: land.coastMap,
        rasterOrigin: { value: land.origin },
        rasterWidth: { value: extent / 1000 },
        shadowTile: { value: vegetation.shadows },
        gardenMap: { value: vegetation.gardens.map },
        gardenActive: vegetation.gardens.active,
        gardenSpan: { value: gardenSpan },
        treeCentre: { value: vegetation.centre },
        urbanAreas: { value: vegetation.urbanAreas },
      })
      const varying = 'varying vec4 terrainProfile; varying vec2 terrainExposure;\n'
      shader.vertexShader =
        'uniform mat4 skylineProjection; varying vec4 skylineUV; attribute vec2 terrainLight;\n' +
        varying +
        shader.vertexShader
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n terrainProfile = vec4(position.y, normal); terrainExposure=terrainLight; skylineUV=skylineProjection*vec4(position.x,0.,position.z,1.);',
          )
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
        // Keeps the coarse ground just behind pavement and roads on long
        // approaches, by 0.3 % of the distance. Leaves early depth tests on.
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z*=.9971;
        #endif`,
          )
      const groundShade =
        variant === 'lite'
          ? `if (nightLevel < .95 && overcast < .99 && altitude < 2650.) {\n${shadeGround}\n}`
          : shadeGround
      shader.fragmentShader =
        groundShaderPrefix(variant) +
        varying +
        waterDeclarations +
        frontShader +
        urbanGround +
        `uniform vec2 frontLight;
       uniform float gardenSpan,gardenActive,rockDetail;
       uniform sampler2D gardenMap, reliefMap, rockMap, cloudShadow, detailMap;
       uniform sampler2D natureMap, cropMap, plotMap, rasterMap, coastMap, shadowTile;
      ` +
        'uniform vec2 rasterOrigin, treeCentre; uniform float rasterWidth;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          landscapeShader +
            coastShader +
            waterShader +
            `
        diffuseColor.rgb *= 1. - canopyShade*(.36+.5*direct)*(1.-.52*shadeSlope);
        vec2 groundXZ=(vMapUv-.5)*vec2(800000.,-1024000.);
        float groundHeight=altitude;
        ${groundShade}
        ${shadeFront}
      `,
        )
    }
    return m
  }
  const materials: Record<GroundVariant, T.MeshLambertMaterial> = {
    full: createTerrainMaterial('full'),
    lite: createTerrainMaterial('lite'),
  }
  let activeGround: GroundVariant = 'full'
  const mat = materials.full
  // Re-centre a small grid in whole km increments. UVs stay fixed to the country.
  const grids = tileGrids(heights)
  const mesh = new T.Mesh(grids.initial, mat)
  // Costly to shade. Whatever stands in front of it goes first.
  mesh.renderOrder = 5
  const bridges = riverBridges(mesh, heights)
  const traffic = motorwayTraffic(mesh, heights, bridges.motorwayDeck, wetness)
  const ships = shipping(mesh, heights, rivers, land.waterAt, bridges.blocked, water)
  const wind = windFarms(mesh, new Uint8Array(cover), heights)
  const forts = castleLayer(mesh, heights, level, air)
  const scenic = scenicLayer(mesh, heights, level, mat, air)
  const trains = railway(mesh, heights, bridges.railwayDeck, land.paved)
  const power = powerLines(
    mesh,
    grid,
    heights,
    (x, z) => land.open(x, z) && !forts.blocked(x, z) && !scenic.blocked(x, z),
  )
  const reserved = (x: number, z: number) =>
    bridges.blocked(x, z) || forts.blocked(x, z) || scenic.blocked(x, z)
  const vegetation = regionalCover(
    mesh,
    new Uint8Array(cover),
    heights,
    (x, z) => {
      const kind = land.sample(x, z)
      return kind && reserved(x, z) ? 0 : kind
    },
    (stamp) => {
      bridges.shadows(stamp)
      wind.shadows(stamp)
      power.shadows(stamp)
      forts.shadows(stamp)
      scenic.shadows(stamp)
    },
    level,
    time,
    (x, z, plant) =>
      plots.hedges(x, z, (px, pz) => {
        if (land.open(px, pz) && !reserved(px, pz)) plant(px, pz)
      }),
    (x, z, plant) =>
      plots.bales(x, z, (px, pz, yaw) => {
        if (reserved(px, pz) || !land.arable(px, pz)) return
        for (const dx of [-8, 8]) for (const dz of [-8, 8]) if (!land.arable(px + dx, pz + dz)) return
        plant(px, pz, yaw)
      }),
    air,
    (x, z) => (land.residential(x, z) && !reserved(x, z) ? 4 : 0),
  )
  const runways = runwayLayer(mesh)
  const surface = {
    group: mesh,
    layer: surfaceLayer,
    waterBounds: wind.waterBounds,
    elevation: 0,
    skylineStrength: { value: 0 },
  }
  const cities = cityscape(mesh, heights, nature, water, surface)
  // Models added in flight get their shaders and small textures while hidden,
  // one part per frame, so their first appearance costs nothing extra.
  const fresh: T.Mesh[] = []
  mesh.addEventListener('childadded', ({ child }) =>
    child.traverse((part) => {
      if ('material' in part) {
        const m = part as T.Mesh
        if (m.material === materials.full || m.material === materials.lite)
          m.material = materials[activeGround]
        fresh.push(m)
      }
    }),
  )
  function setGroundVariant(variant: GroundVariant) {
    if (activeGround === variant) return
    const prev = materials[activeGround]
    const next = materials[variant]
    activeGround = variant
    mesh.material = next
    mesh.traverse((part) => {
      if (part !== mesh && 'material' in part && (part as T.Mesh).material === prev)
        (part as T.Mesh).material = next
    })
  }
  let precompiled = false
  function precompile(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
    if (precompiled) return
    precompiled = true
    for (const variant of ['full', 'lite'] as const) {
      const probe = new T.Mesh(mesh.geometry, materials[variant])
      probe.frustumCulled = false
      renderer.compile(probe, camera, scene)
    }
  }
  function send(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
    sendStrips(renderer)
    const part = fresh.shift()
    if (!part) return
    for (const material of [part.material].flat() as T.MeshLambertMaterial[])
      for (const map of [material.map, material.emissiveMap]) if (map) renderer.initTexture(map)
    renderer.compile(part, camera, scene)
  }
  // Prepares everything expensive for a tile and returns the exchange, which
  // moves the ground and all layers on it to the new centre in one frame.
  function* prepare(east: number, south: number): Generator<boolean | void, () => void> {
    // New landmarks are modelled once per flight, each in its own frame.
    for (const layer of [runways, forts, scenic]) yield* layer.prepare(east, south)
    const showLand = yield* land.prepare(east, south)
    const { geometry, detailed } = yield* grids.build(east, south, mesh.geometry)
    return () => {
      showLand()
      const { spans, rails, roads } = land.routes
      runways.refresh(east, south)
      bridges.refresh(spans, east, south)
      wind.refresh(east, south)
      forts.refresh(east, south)
      scenic.refresh(east, south)
      trains.refresh(rails, east, south)
      power.refresh(east, south)
      ships.refresh(east, south)
      traffic.refresh(roads, east, south, land.paved)
      mesh.geometry = geometry
      const relief = detailed ? hillHeights : flatHeights
      relief.update(geometry)
      reliefMap.value = relief.map
      centre = { x: east, z: south }
    }
  }
  type Job = Centre & { steps: ReturnType<typeof prepare>; show?: () => void }
  let centre: Centre | undefined, job: Job | undefined
  let before: Centre = { x: Infinity, z: Infinity }
  const plan = ({ x, z }: Centre): Job => ({ x, z, steps: prepare(x, z) })
  // Airports take longer than a tile leaves time for. Build them on the side.
  function lookAhead(at: Centre) {
    const end = performance.now() + coverBudget.ms
    const steps = runways.approach(at.x, at.z)
    for (;;) {
      const step = steps.next()
      if (step.done || step.value || performance.now() >= end) return
    }
  }
  function work(task: Job, ms: number) {
    const end = performance.now() + ms
    while (!task.show) {
      const step = task.steps.next()
      if (step.done) task.show = step.value
      // A step that already moved much data asks for the next frame.
      else if (ms !== Infinity && (step.value || performance.now() >= end)) return
    }
  }
  function follow(at: Centre) {
    // Starts, long jumps and a missed tile need the new one before drawing.
    if (!centre || outside(centre, at) || coverBudget.ms === Infinity) {
      const x = Math.round(at.x / tileStep) * tileStep,
        z = Math.round(at.z / tileStep) * tileStep
      if (x !== centre?.x || z !== centre.z) {
        if (job?.x !== x || job.z !== z) job = plan({ x, z })
        work(job, Infinity)
        job.show!()
        job = undefined
      }
    } else {
      const next = nextTile(centre, at, before, job)
      if (next) {
        if (job?.x !== next.x || job.z !== next.z) job = plan(next)
        work(job, coverBudget.ms)
        if (job.show && due(centre, at, next)) {
          job.show()
          job = undefined
        }
      } else job = undefined
      if (!job) lookAhead(at)
    }
    before = at
    return centre!
  }
  function update(
    x: number,
    z: number,
    seconds = 0,
    simple = false,
    followTrain = false,
    selected?: Scenic,
    altitude = 0,
  ) {
    air.originY.value = altitude
    time.value = seconds
    detailedWater.value = Number(!simple)
    const tile = follow({ x, z })
    mesh.position.set(tile.x - x, -altitude, tile.z - z)
    runways.update(x, z, seconds)
    bridges.update(x, z, seconds, true)
    wind.update(seconds, level.value > 0)
    const train = trains.update(x, z, seconds, simple, followTrain)
    ships.update(x, z, seconds, simple)
    surface.waterBounds = ships.waterBounds.isEmpty() ? wind.waterBounds : ships.waterBounds
    surface.elevation = surface.waterBounds.isEmpty() ? 0 : surface.waterBounds.min.y
    traffic.update(x, z, seconds, level.value > 0, simple)
    vegetation.update(x, z, simple, altitude)
    const city = cities.update(x, z, altitude, simple)
    let target:
      { x: number; z: number; aim: number; width: number; label: string; view: string } | undefined =
      city ? { ...sites[city], label: city + ' · ' + sites[city].name, view: 'Stadtblick' } : undefined
    for (const name of castleNames) {
      const site = castles[name],
        distance = Math.hypot(site.x - x, site.z - z)
      if (distance < 12000 && (!target || distance < Math.hypot(target.x - x, target.z - z)))
        target = { ...site, label: name, view: 'Burgblick' }
    }
    const feature = scenic.update(x, z, seconds, selected)
    if (
      feature &&
      (feature.label === selected ||
        !target ||
        Math.hypot(feature.x - x, feature.z - z) < Math.hypot(target.x - x, target.z - z))
    )
      target = feature
    if (train && followTrain)
      target = {
        x: train.x,
        z: train.z,
        aim: train.y - elevation(heights, train.x, train.z) + 2,
        width: 252,
        label: trainApproach,
        view: 'Zugblick',
      }
    return target
  }
  return {
    mesh,
    surfaceAt: countrySurface(land, crops.image as HTMLImageElement),
    update,
    /** Uploads what `update` has prepared. Call once per frame before drawing. */
    send,
    /** Switches between the compile-time full and WebXR lite terrain shaders. */
    setGroundVariant,
    /** Compiles both terrain shader variants before flight so VR entry never hitches. */
    precompile,
    reflect: cities.reflect,
    /** Rain on the ground and the share of direct light lost to a front, 0 to 1. */
    setWeather(mode: Day, rain: number, gloom = 0, front = false) {
      frontLight.value.set(front ? (mode === 'night' ? 0.25 : mode === 'overcast' ? 0 : 0.48) : 0, gloom)
      const sky = skyColors(mode, gloom)
      water.waterHorizon.value.copy(sky.lower)
      water.waterZenith.value.copy(sky.upper)
      water.overcast.value = mode === 'overcast' ? 1 : gloom
      wetness.value = rain
      level.value = mode === 'night' ? 1 : mode === 'sunset' ? 0.48 : 0
      runways.setNight(level.value > 0)
    },
    traffic: runways.traffic,
    heights,
    chart: map.image as HTMLImageElement,
  }
}
