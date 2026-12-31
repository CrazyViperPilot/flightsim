import { aerial, type Air } from './aerial'
import { mountains, type Mountain } from './mountainSites'
import { mountainModel } from './mountainModels'
import * as T from 'three'
import type { NightLevel } from './cityLighting'
import { elevation } from './germany'
import { scenery, scenicNames, type Scenic } from './scenicSites'
import { coolingSteam } from './coolingSteam'
import { scenicGeometry } from './scenicModels'

// An additive cone with a bright core and a fading tip. In local space it
// starts at the lantern and points along +X. Rotation follows simulator time.
function beacon(height: number) {
  const geometry = new T.CylinderGeometry(23, 1.7, 580, 20, 10, true)
  const colors = []
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 580 + 0.5
    colors.push(1, 0.87, 0.52, 0.22 * (1 - t) ** 4)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  geometry.translate(0, 290, 0).rotateZ(-Math.PI / 2)
  const beam = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  beam.position.y = height
  return beam
}
export function scenicLayer(
  parent: T.Object3D,
  heights: Uint16Array,
  level: NightLevel,
  terrain?: T.Material,
  air?: Air,
) {
  const time = { value: 0 }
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
    float lamp=step(.98,paint.r)*step(.81,paint.g)*step(paint.b,.39);
    float pane=step(paint.r*7.,paint.b);
    totalEmissiveRadiance+=nightLevel*(paint*.22+vec3(1.,.61,.23)*(.57*pane+2.3*lamp));
   `,
      )
  }
  const meshes = new Map<Scenic, T.Mesh>()
  const beams = new Map<Scenic, ReturnType<typeof beacon>>()
  let local: Scenic[] = []
  const around = (east: number, south: number) =>
    scenicNames.filter((k) => Math.hypot(scenery[k].x - east, scenery[k].z - south) < 14500)
  function model(key: Scenic) {
    const site = scenery[key]
    const mesh =
      key in mountains
        ? mountainModel(key as Mountain, heights, material, time, terrain, air)
        : new T.Mesh(scenicGeometry(key), material)
    if (site.view === 'Leuchtturmblick') {
      const beam = beacon(site.aim * 2 - 4)
      beams.set(key, beam)
      mesh.add(beam)
    }
    if (key === 'Kraftwerk · Niederaußem') mesh.add(coolingSteam(time, level))
    mesh.visible = false
    meshes.set(key, mesh)
    parent.add(mesh)
    return mesh
  }
  // Models the landmarks of a coming tile, hidden and one per frame.
  function* prepare(east: number, south: number) {
    for (const key of around(east, south))
      if (!meshes.has(key)) {
        model(key)
        yield true
      }
  }
  function refresh(east: number, south: number) {
    local = around(east, south)
    for (const [key, mesh] of meshes) mesh.visible = local.includes(key)
    for (const key of local) {
      const site = scenery[key]
      const mesh = meshes.get(key) ?? model(key)
      mesh.visible = true
      mesh.position.set(site.x - east, elevation(heights, site.x, site.z), site.z - south)
      mesh.rotation.y = site.angle
    }
  }
  function update(x: number, z: number, seconds: number, selected?: Scenic) {
    time.value = seconds
    let best = Infinity,
      nearest: Scenic | undefined
    for (const name of local) {
      const site = scenery[name]
      const beam = beams.get(name)
      if (beam) {
        beam.visible = level.value > 0
        beam.rotation.y = seconds * 0.48
        beam.material.opacity = level.value
      }
      const d = Math.hypot(site.x - x, site.z - z)
      // Keep the selected terminal in the binoculars on a city fly-by.
      const score = selected === name && d < 10500 ? 0 : d
      if (score < best && score < 5400) {
        best = score
        nearest = name
      }
    }
    if (nearest) return { ...scenery[nearest], label: nearest }
  }
  function blocked(x: number, z: number) {
    return local.some((k) => {
      const site = scenery[k]
      const dx = x - site.x,
        dz = z - site.z
      const c = Math.cos(site.angle),
        s = Math.sin(site.angle)
      const u = dx * c - dz * s,
        v = dx * s + dz * c
      switch (site.view) {
        case 'Dorfblick':
          return Math.abs(u) < 172 && Math.abs(v) < 126
        case 'Wasserfallblick':
          return Math.abs(u) < site.width * 0.43 && v < site.aim && v > -site.width * 0.67
        case 'Staumauerblick':
          return Math.abs(u) < site.width * 0.36 && v < 220 && v > -136
        case 'Gipfelblick':
          return Math.abs(u) < 132 && Math.abs(v) < 65
        case 'Hafenblick':
          return Math.abs(u) < 273 && v > -217 && v < 90
        case 'Industrieblick':
          return (
            Math.abs(u) < (k === 'Kraftwerk · Niederaußem' ? 347 : 264) &&
            Math.abs(v) < (k === 'Kraftwerk · Niederaußem' ? 235 : 175)
          )
        default:
          return Math.abs(u) < 65 && Math.abs(v) < 37
      }
    })
  }
  function shadows(stamp: (x: number, z: number, r: number) => void) {
    for (const name of local) {
      const s = scenery[name]
      if (name in mountains) continue
      if (s.view === 'Leuchtturmblick') {
        for (let j = 0; j < s.aim * 1.65; j += 3) stamp(s.x + j, s.z + j * 0.8, 7)
      } else {
        const size = s.view === 'Hafenblick' ? 56 : 100
        for (let j = -190; j <= 190; j += 36)
          stamp(s.x + j * Math.cos(s.angle) + 32, s.z - j * Math.sin(s.angle) + 27, size)
      }
    }
  }
  return { prepare, refresh, update, blocked, shadows }
}
