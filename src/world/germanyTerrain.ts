import { gardenSpan } from './gardens'
import aerialShader from './aerial.glsl?raw'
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
    loader.loadAsync(base + 'fields.webp'),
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
  const time = { value: 0 },
    level = { value: 0 },
    wetness = { value: 0 }
  const detail = details(),
    rockMap = strata(),
    cloudShadow = cloudFootprints()
  const innerRadius = 12000
  const flatHeights = reflectionHeights(innerRadius / spacing)
  const hillHeights = reflectionHeights(innerRadius / detailSpacing)
  const reliefMap = { value: flatHeights.map }
  const detailedWater = { value: 1 }
  const mat = new T.MeshLambertMaterial({ map })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      reliefMap,
      detailedWater,
      detailMap: { value: detail },
      rockMap: { value: rockMap },
      cloudShadow: { value: cloudShadow },
      natureMap: { value: nature },
      cropMap: { value: crops },
      plotMap: { value: plots.map },
      coastMap: { value: land.coastMap },
      rasterMap: { value: land.map },
      rasterOrigin: { value: land.origin },
      rasterWidth: { value: extent / 1000 },
      shadowTile: { value: vegetation.shadows },
      gardenMap: { value: vegetation.gardens.map },
      gardenActive: vegetation.gardens.active,
      gardenSpan: { value: gardenSpan },
      treeCentre: { value: vegetation.centre },
      flowTime: time,
      nightLevel: level,
      wetness,
    })
    const varying = 'varying vec2 terrainProfile,terrainExposure;\n'
    shader.vertexShader =
      'attribute vec2 terrainLight;\n' +
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n terrainProfile = vec2(position.y, normal.y); terrainExposure=terrainLight;',
      )
    shader.fragmentShader =
      varying +
      'uniform float detailedWater,gardenSpan,gardenActive;uniform sampler2D gardenMap,reliefMap,rockMap,cloudShadow,detailMap, natureMap, cropMap, plotMap, rasterMap, coastMap, shadowTile;\n' +
      'uniform vec2 rasterOrigin, treeCentre; uniform float rasterWidth, flowTime, nightLevel,wetness;\n' +
      shader.fragmentShader.replace('#include <fog_fragment>', aerialShader).replace(
        '#include <map_fragment>',
        landscapeShader +
          waterShader +
          coastShader +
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
  const ships = shipping(mesh, heights, rivers, land.waterAt, bridges.blocked)
  const wind = windFarms(mesh, new Uint8Array(cover), heights)
  const forts = castleLayer(mesh, heights, level)
  const scenic = scenicLayer(mesh, heights, level, mat)
  const trains = railway(mesh, heights, bridges.railwayDeck, land.paved)
  const power = powerLines(
    mesh,
    grid,
    heights,
    (x, z) => land.open(x, z) && !forts.blocked(x, z) && !scenic.blocked(x, z),
  )
  const vegetation = regionalCover(
    mesh,
    new Uint8Array(cover),
    heights,
    (x, z) => {
      const kind = land.sample(x, z)
      return kind && (bridges.blocked(x, z) || forts.blocked(x, z) || scenic.blocked(x, z)) ? 0 : kind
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
        if (
          !land.open(px, pz) ||
          bridges.blocked(px, pz) ||
          forts.blocked(px, pz) ||
          scenic.blocked(px, pz)
        )
          return
        plant(px, pz)
      }),
  )
  const runways = runwayLayer(mesh)
  const cities = cityscape(mesh, heights, nature, time, level, wetness)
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
    setRain(wet: boolean) {
      wetness.value = Number(wet)
    },
    setNight(lit: boolean, dusk = false) {
      runways.setNight(lit)
      level.value = lit ? (dusk ? 0.48 : 1) : 0
    },
    traffic: runways.traffic,
    heights,
    chart: map.image as HTMLImageElement,
  }
}
