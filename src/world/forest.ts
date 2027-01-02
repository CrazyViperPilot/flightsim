import * as T from 'three'
import { foliage } from './foliage'
import { hash, noise, riverAxis, terrainHeight } from './height'
import { bankTrees, openGround, pasture, plotAt, spring } from './valleyPlan'
import type { Relief } from './valleyRelief'

// Trees and hedges of the training valley, X east, Y up, -Z north, in metres.
// Every tree has a fixed place from its cell and seed. Each also has its own
// range: with distance fewer trees remain, and every one shrinks into the
// ground before it leaves the buffers. The crowns painted on the terrain
// (valleyGround.glsl) carry the woods on from there.
// Two batches: close trees with full crowns, the others with three cards.

/** Capacity of both batches. valley tests keep the real numbers below it. */
export const treeBudget = {
  full: { near: 2400, far: 26000 },
  simple: { near: 700, far: 8400 },
} as const
export const treeTriangles = { near: 20, far: 6 } as const

type Ground = (x: number, z: number) => number
type Profile = { near: number; stand: number; dense: number; share: number }
// Ranges in metres, `share` is the part of all trees that grows at all.
const full: Profile = { near: 210, stand: 3900, dense: 940, share: 1 }
const simple: Profile = { near: 130, stand: 2800, dense: 540, share: 0.55 }

// Trees are kept in two kinds of cells. `stand` holds the tall trees, hedges and
// bank trees seen from afar, `dense` fills the gaps between them near the jet.
const standCell = 500,
  denseCell = 250
const stride = 8
/** New selection after this many metres, with a margin for the way until then. */
const pace = 50,
  margin = 64

enum Kind {
  Fir,
  Leaf,
  Ochre,
  Shrub,
}
interface Cell {
  cx: number
  cz: number
  half: number
  steps: Generator<void>
  trees: Float32Array
  done: boolean
}
// Tree as eight floats: place, height, width, turn, range share, kind + tone.
function* grow(cell: Cell, dense: boolean, relief: Relief, ground: Ground): Generator<void> {
  const size = 2 * cell.half,
    west = cell.cx - cell.half,
    north = cell.cz - cell.half
  const list: number[][] = []
  const add = (
    x: number,
    z: number,
    h: number,
    w: number,
    range: number,
    kind: Kind,
    tone: number,
    sink = 0.04,
  ) => {
    const y = ground(x, z)
    if (y < 5) return
    list.push([x, y - sink * h, z, h, w, hash(Math.round(x * 7), Math.round(z * 7)) * 6.283, range, kind + tone * 0.99])
  }
  // Woods. Jitter inside a square, so the canopy closes without rows.
  const n = 22
  const gap = size / n
  const offset = dense ? 7000 : 0
  for (let j = 0; j < n; j++) {
    const row = Math.round(north / gap) + j
    for (let i = 0; i < n; i++) {
      const column = Math.round(west / gap) + i
      const a = hash(column + offset, row),
        b = hash(column, row + offset + 31)
      const x = west + (i + a) * gap,
        z = north + (j + b) * gap
      const wood = relief.wood(x, z)
      if (wood < 0.02) continue
      // Same threshold as the shader, with loose groups along the margin.
      const c = hash(column + offset + 17, row + 5)
      const edge = wood + 0.42 * (noise(x / 41, z / 41) - 0.5) + 0.16 * (c - 0.5)
      if (edge < 0.45 && !(wood > 0.06 && c > 0.965)) continue
      if (openGround(x, z, 8)) continue
      const d = hash(column + 3, row + offset + 77)
      const leafy = noise(x / 260 + 40, z / 260) + 0.28 * (d - 0.5)
      const kind = leafy > 0.58 ? (d > 0.965 ? Kind.Ochre : Kind.Leaf) : Kind.Fir
      const margin_ = T.MathUtils.clamp((edge - 0.45) * 4, 0, 1)
      const grown = (0.56 + 0.44 * margin_) * (dense ? 0.82 : 1)
      const h = grown * (kind === Kind.Fir ? 17 + 13 * d : 12 + 9 * d)
      const w = kind === Kind.Fir ? h * 0.5 : h * (0.86 + 0.2 * a)
      const rank = hash(column + 51, row + offset + 9)
      add(x, z, h, w, dense ? 0.34 + 0.66 * rank : 0.15 + 0.85 * rank ** 2.3, kind, c)
    }
    yield
  }
  if (dense) return finish()
  // Meadows, hedges and river banks on the valley floor.
  const m = 40,
    lot = size / m
  const low = [-0.9, 0, 0.9].some((a) =>
    [-0.9, 0, 0.9].some((b) => terrainHeight(cell.cx + a * cell.half, cell.cz + b * cell.half) < 46),
  )
  for (let j = 0; low && j < m; j++) {
    const row = Math.round(north / lot) + j
    for (let i = 0; i < m; i++) {
      const column = Math.round(west / lot) + i
      const a = hash(column + 1201, row),
        b = hash(column, row + 1303),
        c = hash(column + 1409, row + 11)
      let x = west + (i + a) * lot,
        z = north + (j + b) * lot
      if (openGround(x, z, 10)) continue
      if (c < bankTrees(x, z)) {
        const kind = a > 0.86 ? Kind.Fir : b > 0.9 ? Kind.Ochre : Kind.Leaf
        const h = 8 + 12 * b
        add(x, z, h, h * (kind === Kind.Fir ? 0.5 : 0.84), 0.24 + 0.36 * a, kind, c)
        continue
      }
      if (relief.wood(x, z) > 0.35 || terrainHeight(x, z) > 40) continue
      const plot = plotAt(x, z)
      if (plot && plot.kind === 'hedge' && plot.edge < 7.5) {
        // Move onto the boundary, along the slope of the distance to it.
        const dx = (plotAt(x + 1, z)?.edge ?? plot.edge) - plot.edge
        const dz = (plotAt(x, z + 1)?.edge ?? plot.edge) - plot.edge
        const g = Math.hypot(dx, dz)
        if (g > 0.5 && g < 1.5) {
          x -= (dx / g) * (plot.edge - 0.6)
          z -= (dz / g) * (plot.edge - 0.6)
          if (openGround(x, z, 8) || relief.wood(x, z) > 0.35) continue
          const tall = c > 0.84
          const h = tall ? 9 + 8 * b : 2.6 + 2.6 * b
          add(x, z, h, tall ? h * 0.8 : 7 + 5 * a, tall ? 0.3 + 0.3 * a : 0.2 + 0.22 * a, tall ? Kind.Leaf : Kind.Shrub, b, tall ? 0.04 : 0.2)
        }
        continue
      }
      // Single trees in pasture and between the strips and the slopes.
      const loose = !plot || (pasture(plot.seed) && plot.edge > 9)
      if (loose && c > 0.991 && (z > spring || Math.abs(x - riverAxis(z)) > 190))
        add(x, z, 9 + 9 * b, 9 + 7 * b, 0.3 + 0.3 * a, a > 0.7 ? Kind.Fir : Kind.Leaf, b)
    }
    yield
  }
  // Narrow firs along the back fences of the village, clear of the crossings.
  for (const x of [-587, -517, -447, -377]) {
    if (Math.abs(x - cell.cx) > cell.half || x - cell.cx === cell.half) continue
    for (let i = 0; i < 60; i++) {
      const z = -873 + Math.floor(i / 6) * 222 + (i % 6) * 34
      if (z < north || z >= north + size || hash(x, i) < 0.34 || Math.abs(z - 690) < 20) continue
      const h = 10 + hash(x, i + 100) * 8
      add(x, z, h, h * 0.45, 0.42, hash(i, x) > 0.35 ? Kind.Fir : Kind.Ochre, hash(i, x), 0.08)
    }
  }
  return finish()

  function finish() {
    // Longest range first, so a distant cell ends after its few tall trees.
    list.sort((p, q) => q[6] - p[6] || p[0] - q[0])
    cell.trees = new Float32Array(list.length * stride)
    list.forEach((tree, i) => cell.trees.set(tree, i * stride))
    cell.done = true
  }
}

// Fir and broadleaf crowns side by side. Both come from foliage.ts.
function crowns() {
  const { geometry, material } = foliage(true, 0.5, 0.5)
  const leaves = foliage(false, 0.5, 0.5)
  const a = (material.map as T.DataTexture).image as { data: Uint8Array; width: number; height: number }
  const b = (leaves.material.map as T.DataTexture).image as typeof a
  const { width, height } = a
  const pixels = new Uint8Array(width * 2 * height * 4)
  for (let row = 0; row < height; row++) {
    const from = row * width * 4
    pixels.set(a.data.subarray(from, from + width * 4), 2 * from)
    pixels.set(b.data.subarray(from, from + width * 4), 2 * from + width * 4)
  }
  const map = new T.DataTexture(pixels, width * 2, height)
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  for (const old of [material.map, leaves.material.map]) old!.dispose()
  leaves.geometry.dispose()
  leaves.material.dispose()
  material.map = map
  const base = material.onBeforeCompile
  material.customProgramCacheKey = () => 'valley-trees'
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.vertexShader =
      `attribute vec4 site, look; attribute float closeUp; varying vec3 leafTint;
       vec2 turned(vec2 v){ float c=cos(look.y), s=sin(look.y); return vec2(c*v.x+s*v.y,c*v.y-s*v.x); }\n` +
      shader.vertexShader
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          float kind=floor(look.w), tone=fract(look.w);
          vMapUv.x=(.004+.992*vMapUv.x+step(.5,kind))*.5;`,
        )
        .replace(
          '#include <defaultnormal_vertex>',
          'objectNormal.xz=turned(objectNormal.xz);\n#include <defaultnormal_vertex>',
        )
        .replace(
          '#include <begin_vertex>',
          `float away=length((modelMatrix*vec4(site.xyz,1.)).xyz-cameraPosition);
          // Shrink into the ground before the end of the range, and stand in
          // for the crowns already gone in the distance with a wider one.
          float size=1.-smoothstep(.72,1.,away/look.z);
          float spread=look.x*(1.+.55*smoothstep(500.,2800.,away))*sqrt(size);
          // Both batches hold the trees around the change, one of them draws.
          float mine=closeUp>.5?step(away,nearRange):step(nearRange,away);
          vec3 transformed=vec3(turned(position.xz)*spread,(position.y+(size-1.)*.35)*site.w*size).xzy*mine+site.xyz;
          leafTint=kind<.5?mix(vec3(.026,.083,.042),vec3(.05,.152,.07),tone)
            :kind<1.5?mix(vec3(.052,.128,.034),vec3(.112,.212,.063),tone)
            :kind<2.5?mix(vec3(.15,.145,.038),vec3(.215,.15,.036),tone)
            :mix(vec3(.043,.098,.026),vec3(.088,.15,.038),tone);
          // Meet the colour of the crowns painted on the slopes.
          leafTint=mix(leafTint,dot(leafTint,vec3(.5))*vec3(.62,1.16,.5),smoothstep(700.,2600.,away)*.6);`,
        )
    shader.vertexShader = 'uniform float nearRange;\n' + shader.vertexShader
    shader.uniforms.nearRange = nearRange
    shader.fragmentShader =
      'varying vec3 leafTint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb*=leafTint;',
      )
  }
  const nearRange = { value: full.near }
  // Two upright cards and a level one, on the same picture as the full crown.
  const cards = new T.BufferGeometry()
  const at: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (const k of [0, 1, 2]) {
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      if (k === 2) at.push(u - 0.5, 0.42, 0.5 - v)
      else at.push(k ? 0 : u - 0.5, v, k ? 0.5 - u : 0)
      uv.push(u, (v * 0.994 + 0.003 + (k === 2 ? 1 : 0)) / 2)
    }
    index.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3)
  }
  cards.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  cards.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(at.length).fill(1), 3))
  cards.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  cards.setIndex(index)
  return { full: geometry, cards, material, nearRange }
}

function batch(source: T.BufferGeometry, material: T.Material, capacity: number, closeUp: number) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(source.index)
  for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, source.getAttribute(name))
  const count = source.getAttribute('position').count
  geometry.setAttribute('closeUp', new T.Float32BufferAttribute(new Float32Array(count).fill(closeUp), 1))
  // place and height; width, turn, range in metres, kind + tone
  for (const name of ['site', 'look'])
    geometry.setAttribute(
      name,
      new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage),
    )
  geometry.instanceCount = 0
  const mesh = new T.Mesh(geometry, material)
  // The batch surrounds the viewer.
  mesh.frustumCulled = false
  return mesh as unknown as T.Mesh<T.InstancedBufferGeometry, T.MeshLambertMaterial>
}

export type Forest = ReturnType<typeof createForest>
export function createForest(relief: Relief, ground: Ground = terrainHeight) {
  const parts = crowns()
  const near = batch(parts.full, parts.material, treeBudget.full.near, 1)
  const far = batch(parts.cards, parts.material, treeBudget.full.far, 0)
  near.name = 'Close trees'
  far.name = 'Distant trees'
  const meshes = [near, far]
  const root = new T.Group()
  root.add(...meshes)
  const cells = new Map<string, Cell>()
  let wanted: Cell[] = []
  let profile = full,
    thinned = 1
  let atX = NaN,
    atZ = NaN,
    planX = NaN,
    planZ = NaN
  let complete = false

  // All cells that hold a tree in range anywhere within the next steps.
  function plan(x: number, z: number) {
    planX = x
    planZ = z
    wanted = []
    for (const [half, range, tag] of [
      [standCell / 2, profile.stand * thinned, 's'],
      [denseCell / 2, profile.dense * thinned, 'd'],
    ] as const) {
      const size = 2 * half,
        // Cells start growing one more size ahead of their first use.
        r = range + margin + size
      for (let i = Math.floor((x - r) / size); i <= Math.floor((x + r) / size); i++)
        for (let j = Math.floor((z - r) / size); j <= Math.floor((z + r) / size); j++) {
          const cx = (i + 0.5) * size,
            cz = (j + 0.5) * size
          if (Math.hypot(Math.max(0, Math.abs(cx - x) - half), Math.max(0, Math.abs(cz - z) - half)) > r)
            continue
          const key = tag + i + '/' + j
          let cell = cells.get(key)
          if (!cell) {
            cell = { cx, cz, half, done: false, trees: new Float32Array(0) } as Cell
            cell.steps = grow(cell, tag === 'd', relief, ground)
            cells.set(key, cell)
          }
          wanted.push(cell)
        }
    }
    const distance = (c: Cell) => Math.hypot(c.cx - x, c.cz - z)
    wanted.sort((a, b) => distance(a) - distance(b))
    complete = wanted.every((c) => c.done)
    // Forget what lies far behind.
    if (cells.size > wanted.length * 2)
      for (const [key, c] of cells) if (distance(c) > 2 * full.stand) cells.delete(key)
  }
  /** Calls back for each tree in range of a place. The range is in metres. */
  function visit(x: number, z: number, reach: number, use: (t: Float32Array, n: number, r: number, d2: number) => void) {
    for (const cell of wanted) {
      const range = (cell.half === standCell / 2 ? profile.stand : profile.dense) * thinned
      const gap = Math.hypot(
        Math.max(0, Math.abs(cell.cx - x) - cell.half),
        Math.max(0, Math.abs(cell.cz - z) - cell.half),
      )
      const t = cell.trees
      for (let n = 0; n < t.length; n += stride) {
        const r = t[n + 6] * range
        if (r + reach < gap) break
        if (profile.share < 1 && (t[n + 7] * 61) % 1 > profile.share) continue
        const dx = t[n] - x,
          dz = t[n + 2] - z,
          d2 = dx * dx + dz * dz
        if (d2 < (r + reach) ** 2) use(t, n, r, d2)
      }
    }
  }
  function select(x: number, z: number) {
    atX = x
    atZ = z
    const budget = profile === full ? treeBudget.full : treeBudget.simple
    const arrays = meshes.map(
      (m) => [m.geometry.getAttribute('site').array, m.geometry.getAttribute('look').array] as Float32Array[],
    )
    const counts = [0, 0]
    const inner = (profile.near + margin) ** 2,
      outer = (profile.near - margin) ** 2
    visit(x, z, margin, (t, n, r, d2) => {
      for (const k of [0, 1]) {
        if (k ? d2 < outer : d2 > inner) continue
        if (counts[k] >= (k ? budget.far : budget.near)) continue
        const at = 4 * counts[k]++,
          [site, look] = arrays[k]
        site[at] = t[n]
        site[at + 1] = t[n + 1]
        site[at + 2] = t[n + 2]
        site[at + 3] = t[n + 3]
        look[at] = t[n + 4]
        look[at + 1] = t[n + 5]
        look[at + 2] = r
        look[at + 3] = t[n + 7]
      }
    })
    meshes.forEach((mesh, k) => {
      mesh.geometry.instanceCount = counts[k]
      mesh.visible = counts[k] > 0
      for (const name of ['site', 'look']) {
        const attribute = mesh.geometry.getAttribute(name) as T.InstancedBufferAttribute
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, counts[k] * 4)
        attribute.needsUpdate = true
      }
    })
  }
  return {
    root,
    meshes,
    /** Call each frame with the viewer. True when the trees in the batches changed. */
    update(x: number, z: number, light: boolean, ms: number) {
      const next = light ? simple : full
      const changed = next !== profile
      profile = next
      parts.nearRange.value = profile.near
      // Starts, jumps and new settings need their trees in the same frame.
      const jump = changed || !(Math.hypot(x - atX, z - atZ) < 450)
      if (jump || Math.max(Math.abs(x - planX), Math.abs(z - planZ)) > 60) plan(x, z)
      if (!complete) {
        const end = jump || ms === Infinity ? Infinity : performance.now() + ms
        complete = true
        for (const cell of wanted) {
          while (!cell.done) {
            cell.steps.next()
            if (performance.now() >= end) break
          }
          if (!cell.done) {
            complete = false
            break
          }
        }
      }
      if (!jump && Math.hypot(x - atX, z - atZ) < pace) return false
      select(x, z)
      return true
    },
    /** Trees in range at the last selection: place, height and range in metres. */
    each(use: (x: number, y: number, z: number, h: number, range: number) => void) {
      visit(atX, atZ, margin, (t, n, r) => use(t[n], t[n + 1], t[n + 2], t[n + 3], r))
    },
    /** Follow another terrain mesh. All trees grow again at the next update. */
    setGround(next: Ground) {
      ground = next
      cells.clear()
      atX = planX = NaN
    },
    /** Fewer trees at shorter range for a headset that misses its frame rate. */
    thin() {
      thinned = 0.7
      atX = planX = NaN
    },
  }
}
