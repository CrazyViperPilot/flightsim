import { pavement } from './pavement'
import { airportBuildings } from './buildings'
import { lightDirection } from './lighting'
import * as T from 'three'
import { valleyMap, villages } from './landscape'
import { terrainHeight, noise, hash, riverAxis, clearOfCorridor } from './height'
import { surface } from '../cockpit/displays'
import type { Quality } from '../contracts'
export { terrainHeight }
function ground(res: number) {
  // Compress the central mesh interval to give the runway and valley finer detail.
  const geo = new T.PlaneGeometry(1, 1, res, res)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position,
    uv = geo.attributes.uv
  const color = new Float32Array(p.count * 3)
  const stretch = (v: number) => v * 2 * (11200 + 20800 * Math.pow(2 * Math.abs(v), 3))
  for (let i = 0; i < p.count; i++) {
    const x = stretch(p.getX(i)),
      z = stretch(p.getZ(i)),
      h = terrainHeight(x, z)
    p.setXYZ(i, x, h, z)
    uv.setXY(i, x / 860, z / 860)
  }
  geo.computeVertexNormals()
  const c = new T.Color(),
    meadow = new T.Color(0x91a157),
    fir = new T.Color(0x26493b),
    stone = new T.Color(0x827d70),
    snow = new T.Color(0xeeeef1),
    sand = new T.Color(0xb9a67c)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      h = p.getY(i),
      ny = geo.attributes.normal.getY(i)
    const f = noise(x / 420, z / 420),
      blend = T.MathUtils.clamp
    c.copy(fir)
      .lerp(meadow, f * 0.76)
      .lerp(stone, blend((0.86 - ny) * 4 + h / 1600 - 0.27, 0, 1))
    c.lerp(snow, blend((h - 1670 + f * 370) / 310, 0, 1) * blend((ny - 0.28) * 2, 0, 1))
    if (h < 10) c.lerp(sand, blend(1 - h / 10, 0, 1))
    // Multiscale ridges break up broad areas of bare rock without extra meshes.
    const fault = noise((x + z * 0.37) / 153, (z - x * 0.37) / 405)
    c.multiplyScalar(0.77 + 0.21 * fault + 0.15 * hash(i, 7))
    c.toArray(color, i * 3)
  }
  geo.setAttribute('color', new T.BufferAttribute(color, 3))
  return geo
}
function texture() {
  const { g, tex } = surface(512, 512)
  const pix = g.createImageData(512, 512)
  for (let i = 0; i < 512 * 512; i++) {
    const x = i % 512,
      y = i >> 9
    const n =
      138 +
      noise(x / 50, y / 50) * 46 +
      noise(x / 12, y / 12) * 28 +
      hash(x, y) * 43 +
      noise((x + y * 0.6) / 5, y / 15) * 21
    pix.data.set([n, n, n, 255], i * 4)
  }
  g.putImageData(pix, 0, 0)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
// A common boundary at full resolution prevents gaps when a neighbouring patch switches LOD.
function patches(grid: T.PlaneGeometry, material: T.Material) {
  const tiles: T.LOD[] = []
  const size = grid.parameters.widthSegments,
    side = size / 4,
    stride = size + 1
  const p = grid.attributes.position
  for (let r = 0; r < size; r += side)
    for (let c = 0; c < size; c += side) {
      const lod = new T.LOD()
      const origin = new T.Vector3(
        (p.getX(c) + p.getX(c + side)) * 0.5,
        0,
        (p.getZ(r * stride) + p.getZ((r + side) * stride)) * 0.5,
      )
      lod.position.copy(origin)
      for (const step of [1, 2]) {
        const indices: number[] = []
        const geo = new T.BufferGeometry()
        for (const [key, attr] of Object.entries(grid.attributes)) {
          const vals: number[] = []
          for (let j = 0; j <= side; j++)
            for (let i = 0; i <= side; i++) {
              const n = (j + r) * stride + i + c
              vals.push(attr.getX(n) - (key === 'position' ? origin.x : 0), attr.getY(n))
              if (attr.itemSize === 3) vals.push(attr.getZ(n) - (key === 'position' ? origin.z : 0))
            }
          geo.setAttribute(key, new T.Float32BufferAttribute(vals, attr.itemSize))
        }
        const w = side + 1
        for (let j = 0; j < side; j += step)
          for (let i = 0; i < side; i += step) {
            const a = j * w + i,
              b = a + w * step,
              d = a + step,
              e = b + step
            if (step === 1 || (i > 0 && j > 0 && i < side - step && j < side - step))
              indices.push(a, b, d, b, e, d)
            else {
              const center = a + w + 1
              const rim = [
                a,
                ...(i === 0 ? [a + w] : []),
                b,
                ...(j === side - step ? [b + 1] : []),
                e,
                ...(i === side - step ? [d + w] : []),
                d,
                ...(j === 0 ? [a + 1] : []),
              ]
              rim.forEach((v, k) => indices.push(center, v, rim[(k + 1) % rim.length]))
            }
          }
        geo.setIndex(indices)
        geo.computeBoundingSphere()
        lod.addLevel(new T.Mesh(geo, material), step === 1 ? 0 : 18000, 0.1)
      }
      tiles.push(lod)
    }
  grid.dispose()
  return tiles
}
// Paint one narrow decal directly into the terrain shader, so the water,
// shore and road share terrain depth even at low-detail tile boundaries.
function river(root: T.Group, terrain: T.MeshLambertMaterial) {
  const tex = valleyMap()
  villages(root)
  terrain.onBeforeCompile = (shader) => {
    shader.uniforms.valleyMap = { value: tex }
    shader.fragmentShader =
      'uniform sampler2D valleyMap;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 valleyUV = (vMapUv * 860.0 + vec2(1024.0,-7680.0)) / vec2(2048.0,-21504.0);
      vec2 dxValley = dFdx(valleyUV);
      vec2 dyValley = dFdy(valleyUV);
      if (all(lessThan(abs(valleyUV - vec2(0.5)), vec2(0.5)))) {
        vec4 paint = textureGrad(valleyMap, valleyUV, dxValley, dyValley);
        diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb * (.62 + .58*diffuseColor.g), paint.a);
      }`,
      )
  }
}
function airport(root: T.Group) {
  const runway = pavement(root)
  const buildings = airportBuildings(root)
  // Runway and taxiway lamps share small instanced meshes so approaches stay
  // readable at night without adding hundreds of individual draw calls.
  const addLamps = (points: Array<[number, number, number]>, color: number, radius = 0.48) => {
    const mesh = new T.InstancedMesh(
      new T.SphereGeometry(radius, 5, 4),
      new T.MeshBasicMaterial({ color }),
      points.length,
    )
    for (let i = 0; i < points.length; i++)
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(...points[i]))
    mesh.instanceMatrix.needsUpdate = true
    root.add(mesh)
    return mesh
  }
  const edge: Array<[number, number, number]> = [],
    center: Array<[number, number, number]> = [],
    taxi: Array<[number, number, number]> = [],
    ends: Array<[number, number, number]> = []
  for (let z = -1500; z <= 1500; z += 30) {
    edge.push([-31, 20.8, z], [31, 20.8, z])
    if (z % 60 === 0) center.push([0, 20.11, z])
  }
  // Green marks the approach end, red marks the far end of each runway.
  for (const x of [-27, -18, -9, 0, 9, 18, 27]) {
    ends.push([x, 20.8, -1500])
  }
  addLamps(edge, 0xf4f3e8, 0.42)
  addLamps(center, 0xfff5cf, 0.09)
  const northEnd = addLamps(ends, 0xff3949, 0.48)
  const southEnd = addLamps(
    ends.map(([x, y, z]) => [x, y, -z]),
    0x22db83,
    0.48,
  )
  for (let z = -1370; z <= 1370; z += 36) {
    if (Math.abs(z) > 15 && Math.abs(Math.abs(z) - 1320) > 15) taxi.push([111, 20.25, z])
    if (z < 330) taxi.push([137, 20.25, z])
  }
  // Blue edge lights trace the three runway connectors and the apron boundary.
  for (const z of [-1320, 0, 1320])
    for (let x = 25; x < 111; x += 17) taxi.push([x, 20.25, z - 14], [x, 20.25, z + 14])
  for (let z = 360; z <= 1340; z += 35) taxi.push([284, 20.25, z])
  for (let x = 128; x <= 284; x += 20) taxi.push([x, 20.25, 350], [x, 20.25, 1350])
  addLamps(taxi, 0x4c8cff, 0.18)
  // Soft points retain a minimum apparent size on a distant night approach.
  const lampMap = surface(32, 32)
  const glow = lampMap.g.createRadialGradient(16, 16, 0, 16, 16, 16)
  glow.addColorStop(0, '#ffffffff')
  glow.addColorStop(0.23, '#ffffffad')
  glow.addColorStop(0.58, '#ffffff26')
  glow.addColorStop(1, '#ffffff00')
  lampMap.g.fillStyle = glow
  lampMap.g.fillRect(0, 0, 32, 32)
  const points = [...edge, ...center, ...taxi, ...ends, ...ends.map(([x, y, z]) => [x, y, -z])]
  const lamps = new T.BufferGeometry()
  lamps.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
  const colors = new T.Float32BufferAttribute(new Float32Array(points.length * 3), 3)
  lamps.setAttribute('color', colors)
  const white = new T.Color(0xfff7dc),
    blue = new T.Color(0x5287ff),
    green = new T.Color(0x22ff94),
    red = new T.Color(0xff3949)
  const threshold = points.length - 2 * ends.length
  for (let i = 0; i < threshold; i++) {
    const c = i < edge.length + center.length ? white : blue
    colors.setXYZ(i, c.r, c.g, c.b)
  }
  const halos = new T.Points(
    lamps,
    new T.PointsMaterial({
      vertexColors: true,
      map: lampMap.tex,
      transparent: true,
      blending: T.AdditiveBlending,
      sizeAttenuation: false,
      size: 5,
      depthWrite: false,
    }),
  )
  root.add(halos)
  let northGreen: boolean | undefined
  return {
    setNight(night: boolean) {
      buildings.setNight(night)
      runway.color.setHex(night ? 0x546582 : 0xffffff)
      halos.visible = night
    },
    update(z: number) {
      // An approaching pilot sees green at the near threshold, red at the far end.
      const approachingNorthEnd = z < -1500
      const approachingSouthEnd = z > 1500
      const state = approachingNorthEnd ? true : approachingSouthEnd ? false : undefined
      if (northGreen === state && colors.version !== 0) return
      northGreen = state
      northEnd.material.color.copy(approachingNorthEnd ? green : red)
      southEnd.material.color.copy(approachingSouthEnd ? green : red)
      for (let i = threshold; i < points.length; i++) {
        const c = i < threshold + ends.length ? northEnd.material.color : southEnd.material.color
        colors.setXYZ(i, c.r, c.g, c.b)
      }
      colors.needsUpdate = true
    },
  }
}
function makeClouds() {
  const { g, tex } = surface(512, 256)
  // Generate a lit, layered cloud once. The planes are instanced and never
  // ray-marched in stereo. Feather all four sides to hide billboard edges.
  const pixels = g.createImageData(512, 256)
  const saturate = (t: number) => T.MathUtils.clamp(t, 0, 1)
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 512; i++) {
      const u = i / 512,
        v = j / 256
      const billow =
        0.42 * noise(i / 72, j / 60) +
        0.26 * noise(i / 38, j / 39) +
        0.17 * noise(i / 17, j / 17) +
        0.1 * noise(i / 7, j / 7) +
        0.05 * noise(i / 2, j / 2)
      const arch = Math.sin(Math.PI * u)
      const shape =
        arch * 0.44 + 0.19 * noise(u * 8, 12.5) - Math.abs(v - 0.54) * (v > 0.54 ? 2.45 : 1.04)
      const density = saturate((shape + billow - 0.64) * 4.7)
      const a = 255 * density * saturate(9 * Math.min(v, 1 - v, u, 1 - u))
      const sunlit = saturate(1.13 - v * 1.3 + (billow - 0.5) * 1.17)
      const k = (i + j * 512) * 4
      pixels.data[k] = 143 + sunlit * 115
      pixels.data[k + 1] = 160 + sunlit * 97
      pixels.data[k + 2] = 181 + sunlit * 70
      pixels.data[k + 3] = a
    }
  g.putImageData(pixels, 0, 0)
  const clouds = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    60,
  )
  const obj = new T.Object3D()
  for (let i = 0; i < 60; i++) {
    const a = i * 2.399,
      r = 5000 + hash(i, 8) * 14000
    obj.position.set(Math.sin(a) * r, 2110 + hash(i, 1) * 1100, Math.cos(a) * r)
    obj.rotation.y = a + (i % 2) * Math.PI
    const w = 2400 + hash(i, 14) * 4100
    obj.scale.set(w, w * (0.16 + hash(i, 3) * 0.1), 1)
    obj.updateMatrix()
    clouds.setMatrixAt(i, obj.matrix)
  }
  return clouds
}
export function createWorld(scene: T.Scene) {
  const root = new T.Group()
  scene.add(root)
  const terrainMaterial = new T.MeshLambertMaterial({ vertexColors: true, map: texture() })
  let tiles: T.LOD[] = []
  river(root, terrainMaterial)
  const airfield = airport(root)
  const seaMat = new T.MeshPhongMaterial({
    color: 0x146785,
    specular: 0x9accd3,
    shininess: 27,
    bumpMap: texture(),
    bumpScale: 1.8,
  })
  seaMat.bumpMap!.repeat.set(240, 240)
  const sea = new T.Mesh(new T.PlaneGeometry(125000, 125000), seaMat)
  sea.rotateX(-Math.PI / 2)
  root.add(sea)
  const trees = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 5),
    new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
    7600,
  )
  let n = 0
  const pine = new T.Color()
  for (let i = 0; i < 17000 && n < 7600; i++) {
    const riparian = i % 3 === 0
    const bank = -2160 - hash(i, 19) * 11400
    const grove = Math.floor(i / 24),
      x = riparian
        ? riverAxis(bank) + (hash(i, 18) > 0.5 ? 1 : -1) * (70 + hash(i, 17) * 68)
        : (hash(grove, 66) - 0.5) * 7200 + hash(i, 1) * 215,
      z = riparian ? bank : 5800 - hash(grove, 42) * 18700 + hash(i, 3) * 160,
      h = terrainHeight(x, z),
      l = hash(i, 21) * 13 + (riparian ? 10 : 17)
    if (
      h > 1260 ||
      (!riparian && z > -2100 && x > -600 && x < 400) ||
      h < 5 ||
      !clearOfCorridor(x, z) ||
      Math.abs(z + 5500) < 18
    )
      continue
    pine.setHex(riparian ? 0x365735 : 0x26433c).multiplyScalar(0.7 + hash(i, 34) * 0.94)
    trees.setColorAt(n, pine)
    trees.setMatrixAt(
      n++,
      new T.Matrix4()
        .makeScale(l * 0.245, l, l * 0.245)
        .setPosition(x, h + l * (riparian ? 0.42 : 0.25), z),
    )
  }
  trees.count = n
  root.add(trees)
  const clouds = makeClouds()
  root.add(clouds)
  const skyGeo = new T.SphereGeometry(44000, 64, 48)
  const skyMat = new T.MeshBasicMaterial({
    vertexColors: true,
    fog: false,
    side: T.BackSide,
    depthWrite: false,
  })
  const sky = new T.Mesh(skyGeo, skyMat)
  sky.renderOrder = -10
  scene.add(sky)
  // Camera and terrain share a shifted origin. Keeping stars and the moon at
  // fixed local directions makes them appear infinitely distant and stationary.
  const starPositions = new Float32Array(1800 * 3)
  for (let i = 0; i < 1800; i++) {
    const u = hash(i, 307),
      v = hash(i, 811),
      y = 0.035 + u * 0.965,
      a = v * Math.PI * 2,
      r = 43800 * Math.sqrt(1 - y * y)
    starPositions.set([Math.cos(a) * r, y * 43800, Math.sin(a) * r], i * 3)
  }
  const starGeo = new T.BufferGeometry()
  starGeo.setAttribute('position', new T.BufferAttribute(starPositions, 3))
  const stars = new T.Points(
    starGeo,
    new T.PointsMaterial({
      color: 0xb9c9ff,
      size: 1.3,
      sizeAttenuation: false,
      fog: false,
      depthWrite: false,
    }),
  )
  stars.renderOrder = -9
  stars.visible = false
  scene.add(stars)
  const moonDirection = new T.Vector3(-0.6, 0.55, -0.5).normalize()
  const moon = new T.Mesh(
    new T.SphereGeometry(650, 20, 14),
    new T.MeshBasicMaterial({ color: 0xe0e7ff, fog: false, depthWrite: false }),
  )
  moon.position.copy(moonDirection).multiplyScalar(42600)
  moon.renderOrder = -8
  moon.visible = false
  scene.add(moon)
  const sunDisc = new T.Mesh(
    new T.SphereGeometry(336, 18, 12),
    new T.MeshBasicMaterial({ fog: false, depthWrite: false, color: 0xfff7dc }),
  )
  sunDisc.renderOrder = -8
  scene.add(sunDisc)
  scene.fog = new T.FogExp2(0xc3d7df, 0.000083)
  return {
    update(x: number, y: number, z: number, time: number, viewerZ = z) {
      airfield.update(viewerZ)
      root.position.set(-x, -y, -z)
      sea.position.set(x, 0, z)
      clouds.position.x = time * 1.6
      seaMat.bumpMap!.offset.y = time * 0.012
    },
    thin() {
      trees.count = Math.floor(trees.count * 0.45)
      clouds.count = Math.min(24, clouds.count)
    },
    quality(q: Quality) {
      for (const tile of tiles) {
        root.remove(tile)
        tile.levels.forEach((l) => (l.object as T.Mesh).geometry.dispose())
      }
      tiles = patches(ground(q === 'Performance' ? 208 : q === 'Balanced' ? 288 : 416), terrainMaterial)
      root.add(...tiles)
      trees.count = q === 'Performance' ? Math.floor(n / 3) : n
      clouds.count = q === 'Performance' ? 24 : 60
    },
    setDay(mode: 'sunset' | 'overcast' | 'day' | 'night') {
      const dusk = mode === 'sunset',
        grey = mode === 'overcast',
        night = mode === 'night'
      const upper = new T.Color(night ? 0x070b20 : dusk ? 0x393e6d : grey ? 0x748e9e : 0x15589c)
      const lower = new T.Color(night ? 0x26324d : dusk ? 0xffbe83 : grey ? 0xb7c0c5 : 0xc2dfef)
      const p = skyGeo.attributes.position,
        c = new T.Color(),
        v = new T.Vector3(),
        a = new Float32Array(p.count * 3)
      const light = lightDirection(mode)
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize()
        c.copy(lower).lerp(upper, Math.pow(Math.max(0, v.y), 0.56))
        const alignment = Math.max(0, v.dot(light))
        const glow = Math.pow(alignment, night ? 180 : dusk ? 17 : 10)
        if (!grey)
          c.lerp(
            new T.Color(night ? 0xcbd8ff : dusk ? 0xffad5b : 0xffefd9),
            glow * (night ? 0.38 : 0.84),
          )
        if (!night && !grey)
          c.lerp(new T.Color(dusk ? 0xffe6a3 : 0xfffbef), 0.85 * Math.pow(alignment, 145))
        c.toArray(a, i * 3)
      }
      skyGeo.setAttribute('color', new T.BufferAttribute(a, 3))
      scene.fog!.color.copy(lower)
      ;(scene.fog as T.FogExp2).density = night ? 0.00012 : grey ? 0.00015 : 0.00008
      clouds.material.color.setHex(night ? 0x445574 : dusk ? 0xffba93 : grey ? 0x9ba9b2 : 0xffffff)
      airfield.setNight(night)
      sunDisc.visible = !night && !grey
      sunDisc.position.copy(light).multiplyScalar(42400)
      moon.visible = night
      stars.visible = night
    },
  }
}
