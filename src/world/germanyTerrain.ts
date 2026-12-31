import { gardenSpan } from './gardens'
import { aerial } from './aerial'
import { reflectionHeights, terrainLight } from './terrainLight'
import { fieldPlots } from './fieldPlots'
import { strata } from './strata'
import { cloudFootprints, shadeGround } from './clouds'
import { scenicLayer } from './scenicLayer'
import type { Scenic } from './scenicSites'
import * as T from 'three'
import {
  elevation,
  halfDepth,
  halfWidth,
  spacing,
  detailSpacing,
  nearHighlands,
  decodeHeight,
  sampleCount,
  trainApproach,
} from './germany'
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
import { regionalCover } from './regionalCover'
import { countryside, extent } from './countryside'
import coastShader from './coast.glsl?raw'
import { waterUniforms, waterDeclarations } from './waves'
import { surfaceLayer } from './reflection'
import type { Day } from '../missions'
import { skyColors } from './lighting'
import waterShader from './water.glsl?raw'
import landscapeShader from './countryside.glsl?raw'
import { hash, noise } from './height'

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
  const water = waterUniforms(land.map)
  const { flowTime: time, nightLevel: level, wetness, detailedWater } = water
  const air = { originY: { value: 0 }, nightLevel: level, wetness }
  const detail = details(),
    rockMap = strata(),
    cloudShadow = cloudFootprints()
  const innerRadius = 12000
  const flatHeights = reflectionHeights(innerRadius / spacing)
  const hillHeights = reflectionHeights(innerRadius / detailSpacing)
  const reliefMap = { value: flatHeights.map }
  const mat = new T.MeshLambertMaterial({ map })
  mat.onBeforeCompile = (shader) => {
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
      natureMap: { value: nature },
      cropMap: { value: crops },
      plotMap: { value: plots.map },
      coastMap: { value: land.coastMap },
      rasterOrigin: { value: land.origin },
      rasterWidth: { value: extent / 1000 },
      shadowTile: { value: vegetation.shadows },
      gardenMap: { value: vegetation.gardens.map },
      gardenActive: vegetation.gardens.active,
      gardenSpan: { value: gardenSpan },
      treeCentre: { value: vegetation.centre },
    })
    const varying = 'varying vec4 terrainProfile; varying vec2 terrainExposure;\n'
    shader.vertexShader =
      'uniform mat4 skylineProjection; varying vec4 skylineUV; attribute vec2 terrainLight;\n' +
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n terrainProfile = vec4(position.y, normal); terrainExposure=terrainLight; skylineUV=skylineProjection*vec4(position.x,0.,position.z,1.);',
      )
    shader.fragmentShader =
      varying +
      waterDeclarations +
      `uniform float gardenSpan,gardenActive,rockDetail;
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
        ${shadeGround}
      `,
      )
  }
  // Re-centre a small grid in whole km increments. UVs stay fixed to the country.
  const segments = 72000 / spacing
  const coarse = new T.PlaneGeometry(72000, 72000, segments, segments)
  // Use 125 m spacing within 12 km of the tile centre, then return to
  // 500 m out to the 36 km horizon. One connected grid avoids cracks.
  const inner = innerRadius / detailSpacing
  const refined = 2 * (inner + 24000 / spacing)
  let fine: T.PlaneGeometry | undefined
  const mesh = new T.Mesh(coarse, mat)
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
  let cx = Infinity,
    cz = Infinity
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
    const east = Math.round(x / 4000) * 4000,
      south = Math.round(z / 4000) * 4000
    mesh.position.set(east - x, -altitude, south - z)
    if (cx !== east || cz !== south) {
      runways.refresh(east, south)
      land.update(east, south)
      bridges.refresh(land.spans, east, south)
      wind.refresh(east, south)
      forts.refresh(east, south)
      scenic.refresh(east, south)
      trains.refresh(land.rails, east, south)
      power.refresh(east, south)
      ships.refresh(east, south)
      traffic.refresh(land.roads, east, south, land.paved)
    }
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
    if (cx === east && cz === south) return target
    cx = east
    cz = south
    const detailed = nearHighlands(cx, cz)
    if (detailed) fine ??= new T.PlaneGeometry(72000, 72000, refined, refined)
    const geo = (mesh.geometry = detailed ? fine! : coarse)
    const n = detailed ? refined : segments
    const p = geo.attributes.position,
      uv = geo.attributes.uv
    const axis = (index: number) => {
      const d = index - n / 2
      if (!detailed) return d * spacing
      return Math.abs(d) <= inner
        ? d * detailSpacing
        : Math.sign(d) * (innerRadius + (Math.abs(d) - inner) * spacing)
    }
    for (let i = 0; i < p.count; i++) {
      const dx = axis(i % (n + 1)),
        dz = axis(Math.floor(i / (n + 1)))
      const wx = cx + dx,
        wz = cz + dz
      p.setXYZ(i, dx, elevation(heights, wx, wz), dz)
      uv.setXY(i, 0.5 + wx / (halfWidth * 2), 0.5 - wz / (halfDepth * 2))
    }
    p.needsUpdate = uv.needsUpdate = true
    const relief = detailed ? hillHeights : flatHeights
    relief.update(geo)
    reliefMap.value = relief.map
    terrainLight(geo)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return target
  }
  return {
    mesh,
    update,
    reflect: cities.reflect,
    setWeather(mode: Day, wet: boolean) {
      const sky = skyColors(mode)
      water.waterHorizon.value.copy(sky.lower)
      water.waterZenith.value.copy(sky.upper)
      water.overcast.value = Number(mode === 'overcast')
      wetness.value = Number(wet)
      level.value = mode === 'night' ? 1 : mode === 'sunset' ? 0.48 : 0
      runways.setNight(level.value > 0)
    },
    traffic: runways.traffic,
    heights,
    chart: map.image as HTMLImageElement,
  }
}
