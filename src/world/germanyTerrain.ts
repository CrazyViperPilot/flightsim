import * as T from 'three'
import { elevation, halfDepth, halfWidth, spacing, decodeHeight } from './germany'
import { runwayLayer } from './runwayLayer'
import { cityscape } from './cityscape'
import { regionalCover } from './regionalCover'
import { hash, noise } from './height'

// Repeating 4 km microtexture. Red = fields, green = roofs, blue = fine grain, alpha = rock.
function details() {
  const data = new Uint8Array(512 * 512 * 4)
  for (let i = 0; i < 512 * 512; i++) {
    const x = i % 512,
      y = i >> 9
    const block = hash(x >> 6, y >> 6)
    const field = block > 0.5 ? hash(x >> 4, y >> 6) : hash(x >> 6, y >> 4)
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
  const [buffer, cover, map] = await Promise.all([
    load('height.bin'),
    load('cover.bin'),
    new T.TextureLoader().loadAsync(base + 'land.webp'),
  ])
  const heights = decodeHeight(buffer)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const detail = details()
  const mat = new T.MeshLambertMaterial({ map })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: detail }
    const varying = 'varying vec2 terrainProfile;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n terrainProfile = vec2(position.y, normal.y);',
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D detailMap;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 km = vMapUv * vec2(800.,1024.);
      vec2 uv = mat2(.8,.6,-.6,.8)*km*.25;
      vec4 grain = texture2D(detailMap,uv) - .5;
      vec3 d = grain.rgb;
      float city = smoothstep(.005,.04,diffuseColor.r-diffuseColor.g) * smoothstep(.12,.19,diffuseColor.b);
      float land = smoothstep(-.03,.04,diffuseColor.g-diffuseColor.b);
      diffuseColor.rgb *= 1. + land * (mix(d.r*1.6,d.g*1.7,city) + d.b*.22)
        + (1.-land)*.09*d.b;
      // Break up the snowline with the same world-fixed noise on every pass.
      float altitude = terrainProfile.x;
      float slope = 1. - terrainProfile.y;
      float alpine = smoothstep(1280., 1750., altitude + slope * 2100.);
      float snow = smoothstep(2050., 2490., altitude - slope*1350. + grain.a*1050.);
      vec3 rock = mix(vec3(.184,.172,.158),vec3(.86,.91,.98),snow);
      diffuseColor.rgb = mix(diffuseColor.rgb, rock * (1. + grain.a * .77 + d.b*.29), alpine);
    `,
      )
  }
  // Re-centre a small grid in whole km increments. UVs stay fixed to the country.
  const segments = 72000 / spacing
  const geo = new T.PlaneGeometry(72000, 72000, segments, segments)
  const mesh = new T.Mesh(geo, mat)
  const updateCover = regionalCover(mesh, new Uint8Array(cover), heights)
  const updateRunways = runwayLayer(mesh)
  const updateCity = cityscape(mesh, heights)
  const p = geo.attributes.position,
    uv = geo.attributes.uv
  let cx = Infinity,
    cz = Infinity
  function update(x: number, z: number) {
    const east = Math.round(x / 4000) * 4000,
      south = Math.round(z / 4000) * 4000
    mesh.position.set(east - x, 0, south - z)
    updateCover(x, z)
    const city = updateCity(x, z)
    if (cx === east && cz === south) return city
    updateRunways(east, south)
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
  return { mesh, update, heights, chart: map.image as HTMLImageElement }
}
