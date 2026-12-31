import { aerial, type Air } from './aerial'
import { scenicFirs, type FirSite } from './foliage'
import * as T from 'three'
import { castles, castleNames, type Castle } from './castleSites'
import type { NightLevel } from './cityLighting'
import { model } from './model'
import { hash } from './height'
import { elevation } from './germany'

// Hand-built silhouettes in metres, origin at the courtyard, +Y up, +Z
// towards the main facade. The tapered rock extends down into the slope.
export function castleGeometry(name: Castle, heights: Uint16Array, firs: FirSite[] = []) {
  const { part, box, finish } = model()
  const chalk = 0xefe9d9,
    sand = 0xc6aa87,
    granite = 0x928572,
    slate = 0x344656,
    tile = 0x98472a,
    wood = 0x57362a,
    glass = 0x233d53,
    trim = 0xddcdb3
  function cylinder(x: number, y: number, z: number, r: number, h: number, c: number, top = r, n = 16) {
    part(new T.CylinderGeometry(top, r, h, n).translate(x, y + h / 2, z), c)
  }
  function platform(w: number, d: number) {
    const site = castles[name],
      c = Math.cos(site.angle),
      s = Math.sin(site.angle)
    const base = elevation(heights, site.x, site.z) + site.base
    const ground = (x: number, z: number) =>
      elevation(heights, site.x + c * x + s * z, site.z + c * z - s * x) - base
    // Shape the bottom of the rock apron to the actual mountain slope.
    // Flat normals and a broken outline break up the bare cliff faces.
    const rock = new T.CylinderGeometry(1, 1.86, 1, 39, 6, true)
    const p = rock.attributes.position
    for (let i = 0; i < p.count; i++) {
      const depth = 0.5 - p.getY(i)
      const h = hash(i % 40 === 39 ? i - 39 : i, 19)
      const facet = 1 + depth * (h - 0.2) * 0.53
      const x = p.getX(i) * w * 0.51 * facet,
        z = p.getZ(i) * d * 0.53 * facet
      const y = T.MathUtils.lerp(-4, Math.min(-8, ground(x, z) - 10), depth)
      p.setXYZ(i, x, y, z)
    }
    const flat = rock.toNonIndexed()
    flat.computeVertexNormals()
    flat.setIndex(Array.from({ length: flat.attributes.position.count }, (_, i) => i))
    part(flat, 0x897f6c)
    // Surround the walls with small groups of conifers at different levels.
    const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0))
    const [a0, b0, c0, hit] = Array.from({ length: 4 }, () => new T.Vector3())
    const triangles = flat.attributes.position
    for (let i = 0; i < 124; i++) {
      const a = i * 2.39996,
        r = 0.59 + 0.49 * hash(i, 29)
      const x = w * r * Math.sin(a),
        z = d * r * Math.cos(a)
      // Anchor every tree to a visible rock triangle, even on a steep face.
      ray.origin.set(x, 5, z)
      let y = -Infinity
      for (let k = 0; k < triangles.count; k += 3) {
        a0.fromBufferAttribute(triangles, k)
        b0.fromBufferAttribute(triangles, k + 1)
        c0.fromBufferAttribute(triangles, k + 2)
        if (ray.intersectTriangle(a0, b0, c0, false, hit)) y = Math.max(y, hit.y)
      }
      if (y < ground(x, z)) continue
      const h = 9 + hash(i, 101) * 18
      firs.push({ x, y, z, h })
    }
    part(
      new T.CylinderGeometry(1, 1.07, 8, 18).scale(w * 0.54, 1, d * 0.56).translate(0, -4, 0),
      granite,
    )
    part(
      new T.CylinderGeometry(1, 1, 0.45, 18).scale(w * 0.53, 1, d * 0.55).translate(0, 0, 0),
      0xb8a789,
    )
  }
  function hall(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    roof: number,
    rows: number,
    timber = false,
  ) {
    box(x, y + h / 2, z, w, h, d, c)
    box(x, y + h - 0.4, z, w + 1, 0.9, d + 1, trim)
    if (roof) {
      const rise = Math.min(13, d * 0.58)
      part(
        new T.CylinderGeometry(1, 1, w + 2, 3)
          .rotateY(-Math.PI / 2)
          .rotateZ(-Math.PI / 2)
          .scale(1, rise / 1.5, (d + 2) / Math.sqrt(3))
          .translate(x, y + h + rise / 3, z),
        roof,
      )
      for (const sign of [-1, 1])
        box(x + sign * w * 0.31, y + h + rise * 0.62, z + 1, 1.5, rise, 1.6, granite)
    }
    for (let r = 0; r < rows; r++) {
      if (!timber && r) box(x, y + (h * r) / rows, z, w + 0.48, 0.35, d + 0.46, trim)
      const centre = y + (h * (r + 0.53)) / rows
      const win = Math.min(3.35, (h / rows) * 0.56)
      if (timber) box(x, centre - (h / rows) * 0.47, z, w + 0.45, 0.52, d + 0.4, wood)
      for (const sign of [-1, 1]) {
        for (let i = -w / 2 + 2.6; i < w / 2 - 1; i += 4.4) {
          const face = z + sign * (d / 2 + 0.1)
          box(x + i, centre, face, 1.42, win, 0.28, glass)
          if (timber) {
            box(x + i - 1.95, centre, face, 0.31, h / rows, 0.32, wood)
            box(x + i - 1.26, centre, face, 0.32, h / rows, 0.34, wood, 0, 0.26)
          }
        }
        for (let j = -d / 2 + 2.4; j < d / 2 - 1; j += 4.2)
          box(x + (sign * w) / 2, centre, z + j, 0.36, win, 1.38, glass)
      }
    }
  }
  function turret(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: number,
    rise: number,
    roof = slate,
  ) {
    cylinder(x, y, z, r, h, c)
    cylinder(x, y + h - 5, z, r * 1.03, 4.8, c, r * 1.14)
    cylinder(x, y + h - 0.55, z, r * 1.23, 0.86, trim)
    for (let j = 8; j < h - 6; j += 9) {
      cylinder(x, y + j, z, r + 0.21, 0.42, trim)
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2
        box(x + Math.sin(a) * r, y + j + 2, z + Math.cos(a) * r, 1, 2.4, 0.45, glass, a)
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      box(
        x + Math.sin(a) * r * 1.095,
        y + h - 2.85,
        z + Math.cos(a) * r * 1.095,
        r * 0.29,
        2.4,
        0.4,
        glass,
        a,
      )
      if (!rise) box(x + Math.sin(a) * r, y + h + 0.9, z + Math.cos(a) * r, r * 0.53, 1.7, 0.86, c, a)
    }
    if (rise) {
      cylinder(x, y + h, z, r * 1.34, rise, roof, 0.08)
      cylinder(x, y + h + rise - 0.4, z, 0.15, 2.2, 0xdfb66c)
    }
  }
  function wall(x: number, z: number, width: number, h: number, c: number) {
    box(x, h / 2, z, width, h, 2.4, c)
    for (let i = 1; i < width; i += 3.4) box(x + i - width / 2, h + 0.85, z, 1.85, 1.9, 2.5, c)
  }
  function banner(x: number, y: number, z: number) {
    cylinder(x, y, z, 0.22, 10, wood)
    for (let i = 0; i < 3; i++) box(x + 3, y + 9 - i, z, 6, 1, 0.22, [0x302d28, 0xca2923, 0xffcb38][i])
  }
  if (name === 'Schloss Neuschwanstein') {
    platform(166, 70)
    // White palas, tall stair tower, upper courtyard and red gatehouse.
    hall(-40, 0, 0, 49, 44, 32, chalk, slate, 6)
    hall(-28, 0, -12, 43, 50, 16, chalk, slate, 6)
    hall(-6, 0, -19, 53, 28, 12, chalk, slate, 4)
    hall(2, 0, 18, 37, 19, 11, chalk, slate, 3)
    turret(-17, 0, 13, 6.6, 61, chalk, 24)
    turret(-62, 0, 12, 6, 44, chalk, 19)
    turret(-64, 0, -13, 4, 50, chalk, 14)
    turret(22, 0, -18, 5, 39, chalk, 18)
    hall(-38, 42, 1, 16, 12, 11, chalk, slate, 2)
    for (let i = 0; i < 7; i++) {
      box(-13 + i * 5, 9, 23.9, 2.5, 4, 0.45, glass)
      part(
        new T.CylinderGeometry(1.25, 1.25, 0.42, 12)
          .rotateX(Math.PI / 2)
          .translate(-13 + i * 5, 11, 23.9),
        glass,
      )
    }
    wall(41, 17, 40, 9, chalk)
    wall(41, -17, 40, 10, chalk)
    hall(61, 0, 0, 15, 20, 30, 0xb65c3c, slate, 3)
    box(68.6, 5, 0, 0.42, 10, 6, wood)
    for (const z of [-14, 14]) turret(60, 0, z, 3.8, 24, chalk, 13)
    for (let i = 0; i < 4; i++) turret(-56 + 10 * i, 38, 15, 2.1, 10, chalk, 7)
    banner(-17, 85, 13)
  } else if (name === 'Burg Hohenzollern') {
    platform(170, 117)
    // Elliptical outer enceinte and bastions around the Gothic palace.
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        b = a + Math.PI / 8
      const x = 77 * Math.cos(a),
        z = 50 * Math.sin(a),
        dx = 77 * Math.cos(b) - x,
        dz = 50 * Math.sin(b) - z
      box(x + dx / 2, 4, z + dz / 2, Math.hypot(dx, dz) + 1, 13, 4, granite, Math.atan2(-dz, dx))
      if (i % 2 === 0) turret(x, 0, z, 6, 13, sand, 0)
    }
    hall(-2, 0, -17, 91, 26, 18, sand, slate, 4)
    hall(-30, 0, 8, 31, 29, 30, sand, slate, 4)
    hall(29, 0, 10, 26, 21, 30, sand, slate, 3)
    hall(0, 0, 27, 64, 16, 14, sand, slate, 2)
    for (const x of [-45, 42]) for (const z of [-22, 22]) turret(x, 0, z, 5.4, 34, sand, 14)
    turret(-15, 0, 24, 5.2, 47, sand, 21)
    turret(14, 0, 22, 3.6, 31, sand, 16)
    banner(-15, 68, 24)
  } else if (name === 'Wartburg') {
    platform(177, 64)
    hall(-42, 0, 1, 51, 21, 25, sand, tile, 3)
    hall(17, 0, -16, 81, 13, 12, chalk, tile, 2, true)
    hall(26, 0, 16, 64, 12, 10, chalk, tile, 2, true)
    hall(61, 0, 0, 18, 17, 24, chalk, tile, 3, true)
    box(-6, 20, 3, 14, 40, 14, granite)
    box(-6, 39, 3, 16, 5, 16, sand)
    part(new T.ConeGeometry(12, 13, 4).rotateY(Math.PI / 4).translate(-6, 48, 3), tile)
    for (let i = -1; i <= 1; i++) box(-6 + i * 4, 39, 11, 2, 3, 0.5, glass)
    box(-6, 57, 3, 0.55, 7, 0.55, 0xd7b36c)
    box(-6, 58, 3, 4, 0.65, 0.65, 0xd7b36c)
    turret(-68, 0, 0, 7, 23, sand, 11, tile)
    for (let i = 0; i < 10; i++) {
      box(-63 + i * 4.65, 7, 13.7, 1.46, 14, 1.5, sand)
      box(-63 + i * 4.65, 14, 13.7, 2.2, 1.15, 1.8, trim)
    }
    banner(62, 24, 0)
  } else {
    platform(88, 69)
    for (const [x, z, w, h, d] of [
      [-21, -9, 24, 34, 19],
      [4, -15, 23, 42, 16],
      [22, 2, 17, 35, 19],
      [-9, 12, 22, 27, 20],
      [12, 17, 15, 31, 13],
    ]) {
      hall(x, 0, z, w, h - 10, d, granite, 0, 3)
      hall(x, h - 10, z, w + 1, 10, d + 1, chalk, slate, 2, true)
      turret(x - w / 2, h - 13, z + d / 2, 2.8, 16, chalk, 10)
    }
    turret(-28, 0, 10, 4, 38, sand, 15)
    hall(-22, 0, 21, 14, 15, 9, chalk, slate, 2, true)
    banner(4, 51, -15)
  }
  return finish()
}
export function castleLayer(parent: T.Object3D, heights: Uint16Array, level: NightLevel, air?: Air) {
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = (shader) => {
    if (air) aerial(shader, air)
    shader.uniforms.nightLevel = level
    shader.fragmentShader =
      'uniform float nightLevel;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 paint=diffuseColor.rgb;
      float windowPane=step(paint.r*4.,paint.b);
      float wash=.16+.18*max(0.,dot(normalize(vNormal),normalize(vec3(.4,.6,1.))));
      totalEmissiveRadiance+=nightLevel*mix(wash*paint*vec3(1.,.79,.58),vec3(.86,.43,.12),windowPane);
    `,
      )
  }
  const meshes = new Map<Castle, T.Mesh>()
  let local: Castle[] = []
  const around = (east: number, south: number) =>
    castleNames.filter((name) => Math.hypot(castles[name].x - east, castles[name].z - south) < 15500)
  function model(name: Castle) {
    const firs: FirSite[] = []
    const mesh = new T.Mesh(castleGeometry(name, heights, firs), material)
    if (firs.length) mesh.add(scenicFirs(firs, air))
    mesh.visible = false
    meshes.set(name, mesh)
    parent.add(mesh)
    return mesh
  }
  // Models the castles of a coming tile, hidden and one per frame.
  function* prepare(east: number, south: number) {
    for (const name of around(east, south))
      if (!meshes.has(name)) {
        model(name)
        yield true
      }
  }
  function refresh(east: number, south: number) {
    local = around(east, south)
    for (const [name, mesh] of meshes) mesh.visible = local.includes(name)
    for (const name of local) {
      const mesh = meshes.get(name) ?? model(name)
      const site = castles[name]
      mesh.visible = true
      mesh.position.set(site.x - east, elevation(heights, site.x, site.z) + site.base, site.z - south)
      mesh.rotation.y = site.angle
    }
  }
  function blocked(x: number, z: number) {
    return local.some(
      (k) => Math.hypot(x - castles[k].x, z - castles[k].z) < (k === 'Burg Eltz' ? 63 : 104),
    )
  }
  function shadows(stamp: (x: number, z: number, r: number) => void) {
    for (const k of local) {
      const { x, z, base, angle } = castles[k]
      const extent = k === 'Burg Eltz' ? 23 : 55
      for (let u = -extent; u <= extent; u += 10)
        stamp(x + u * Math.cos(angle) + base * 0.56, z - u * Math.sin(angle) + base * 0.49, 53)
    }
  }
  return { prepare, refresh, blocked, shadows }
}
