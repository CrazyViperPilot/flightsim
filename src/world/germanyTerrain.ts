import * as T from 'three'
import { elevation, halfDepth, halfWidth, spacing, decodeHeight } from './germany'
import { shipping } from './shipping'
import { windFarms } from './wind'
import { motorwayTraffic } from './motorways'
import { riverBridges } from './riverBridges'
import { runwayLayer } from './runwayLayer'
import { cityscape } from './cityscape'
import { regionalCover } from './regionalCover'
import { countryside, extent } from './countryside'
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
  const loader = new T.TextureLoader()
  const [buffer, cover, map, paths, crops, nature, rivers] = await Promise.all([
    load('height.bin'),
    load('cover.bin'),
    loader.loadAsync(base + 'land.webp'),
    load('paths.bin'),
    loader.loadAsync(base + 'fields.webp'),
    loader.loadAsync(base + 'nature.png'),
    load('waterways.json').then((data) => JSON.parse(new TextDecoder().decode(data)) as number[][][]),
  ])
  const heights = decodeHeight(buffer)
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
  const detail = details()
  const mat = new T.MeshLambertMaterial({ map })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      detailMap: { value: detail },
      natureMap: { value: nature },
      cropMap: { value: crops },
      rasterMap: { value: land.map },
      rasterOrigin: { value: land.origin },
      rasterWidth: { value: extent / 1000 },
      shadowTile: { value: vegetation.shadows },
      treeCentre: { value: vegetation.centre },
      flowTime: time,
      nightLevel: level,
      wetness,
    })
    const varying = 'varying vec2 terrainProfile;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n terrainProfile = vec2(position.y, normal.y);',
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D detailMap, natureMap, cropMap, rasterMap, shadowTile;\n' +
      'uniform vec2 rasterOrigin, treeCentre; uniform float rasterWidth, flowTime, nightLevel,wetness;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        landscapeShader + waterShader + '\ndiffuseColor.rgb *= 1. - canopyShade*.79;\n',
      )
  }
  // Re-centre a small grid in whole km increments. UVs stay fixed to the country.
  const segments = 72000 / spacing
  const geo = new T.PlaneGeometry(72000, 72000, segments, segments)
  const mesh = new T.Mesh(geo, mat)
  const bridges = riverBridges(mesh, heights)
  const traffic = motorwayTraffic(mesh, heights, bridges.motorwayDeck, wetness)
  const ships = shipping(mesh, heights, rivers, land.waterAt, bridges.blocked)
  const wind = windFarms(mesh, new Uint8Array(cover), heights)
  const vegetation = regionalCover(
    mesh,
    new Uint8Array(cover),
    heights,
    (x, z) => {
      const kind = land.sample(x, z)
      return kind && bridges.blocked(x, z) ? 0 : kind
    },
    (stamp) => {
      bridges.shadows(stamp)
      wind.shadows(stamp)
    },
    level,
  )
  const runways = runwayLayer(mesh)
  const updateCity = cityscape(mesh, heights, nature, time, level)
  const p = geo.attributes.position,
    uv = geo.attributes.uv
  let cx = Infinity,
    cz = Infinity
  function update(x: number, z: number, seconds = 0, simple = false) {
    time.value = seconds
    const east = Math.round(x / 4000) * 4000,
      south = Math.round(z / 4000) * 4000
    mesh.position.set(east - x, 0, south - z)
    if (cx !== east || cz !== south) {
      runways.refresh(east, south)
      land.update(east, south)
      bridges.refresh(land.spans, east, south)
      wind.refresh(east, south)
      ships.refresh(east, south)
      traffic.refresh(land.roads, east, south, land.paved)
    }
    runways.update(x, z, seconds)
    bridges.update(x, z, seconds, true)
    wind.update(seconds, level.value > 0)
    ships.update(x, z, seconds, simple)
    traffic.update(x, z, seconds, level.value > 0, simple)
    vegetation.update(x, z, simple)
    const city = updateCity(x, z)
    if (cx === east && cz === south) return city
    cx = east
    cz = south
    for (let i = 0; i < p.count; i++) {
      const dx = ((i % (segments + 1)) - segments / 2) * spacing,
        dz = (Math.floor(i / (segments + 1)) - segments / 2) * spacing
      const wx = cx + dx,
        wz = cz + dz
      p.setXYZ(i, dx, elevation(heights, wx, wz), dz)
      uv.setXY(i, 0.5 + wx / (halfWidth * 2), 0.5 - wz / (halfDepth * 2))
    }
    p.needsUpdate = uv.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return city
  }
  return {
    mesh,
    update,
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
