import * as T from 'three'
import { hash } from './height'
import localHaze from './localHaze.glsl?raw'

// Match the regional tree instance axes. X/Z in crown radii, Y in tree
// heights, root at -.5. Each irregular whorl samples the overhead half
// of the foliage atlas. Negative U identifies the solid wood underneath.
export function branchGeometry(pine: boolean) {
  const pos: number[] = [],
    uv: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  function stem(x: number, z: number, base: number, end: number, r: number) {
    const first = pos.length / 3
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4,
        c = Math.cos(a),
        s = Math.sin(a)
      pos.push(r * c, base, r * s, x + r * c * 0.26, end, z + r * s * 0.26)
      normals.push(c, 0.12, s, c, 0.12, s)
      colors.push(0.55, 0.55, 0.55, 0.91, 0.91, 0.91)
      uv.push(-1, 0, -1, 1)
      const j = first + i * 2,
        k = first + ((i + 1) % 5) * 2
      indices.push(j, j + 1, k, k, j + 1, k + 1)
    }
  }
  stem(0, 0, -0.5, pine ? 0.47 : 0.28, 0.028)
  const count = 9
  for (let i = 0; i < count; i++) {
    const f = i / (count - 1),
      angle = i * 2.39996
    const spread = pine ? 0.045 : i === count - 1 ? 0.085 : 0.53 + 0.11 * hash(i, 118) - 0.12 * f
    const x = Math.cos(angle) * spread,
      z = Math.sin(angle) * spread
    const h = pine ? -0.09 + 0.59 * f : 0.13 + 0.31 * f + 0.07 * hash(i, 23)
    const radius = pine ? 1.16 - 0.99 * f : 0.59 - 0.15 * f + 0.11 * hash(i, 8)
    const fall = pine ? 0.23 - 0.14 * f : 0.18 + 0.037 * hash(i, 4)
    if (!pine && i < 3) stem(x, z, -0.28, h - 0.04, 0.019)
    const first = pos.length / 3
    const light = 0.49 + 0.64 * f
    // A broadleaf lobe has a rounded shoulder around a tilted tip.
    // The finer whorls of a fir taper down to a single leader.
    const tips = pine ? 1 : 3,
      sides = pine ? 10 : 6
    for (let k = 0; k < tips; k++) {
      const a = (k * Math.PI * 2) / tips
      const w = pine ? 0 : 0.42
      const u = w * Math.cos(angle + a),
        v = w * Math.sin(angle + a)
      pos.push(x + radius * u, h - 0.055 * hash(k, i), z + radius * v)
      normals.push(x + u, 0.95, z + v)
      uv.push(0.5 + 0.5 * w * Math.cos(a), 0.75 + 0.25 * w * Math.sin(a))
      colors.push(light, light, light)
    }
    if (!pine) indices.push(first, first + 2, first + 1)
    for (let k = 0; k < sides; k++) {
      const a = (k * Math.PI * 2) / sides
      const u = Math.cos(angle + a),
        v = Math.sin(angle + a)
      const q = hash(k, i + 16)
      const r = radius * (pine ? 0.64 + 0.32 * (k % 2) + 0.32 * q : 0.83 + 0.38 * q)
      pos.push(x + r * u, h - fall * (0.63 + 0.62 * hash(i, k + 123)), z + r * v)
      normals.push(0.5 * x + u, 0.19 + 0.31 * q, 0.5 * z + v)
      uv.push(0.5 + 0.498 * Math.cos(a), 0.75 + 0.248 * Math.sin(a))
      const shade = light * (0.48 + 0.65 * q)
      colors.push(shade, shade, shade)
      const outer = first + tips
      const tip = first + (pine ? 0 : Math.floor(k / 2))
      const next = outer + ((k + 1) % sides)
      indices.push(tip, next, outer + k)
      if (!pine && k % 2) indices.push(tip, first + (((k + 1) / 2) % 3), next)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  return geo
}

// Retain the core of each tree as the outer boughs fade in. Use the same
// distance for all vertices of an instance, independent of headset rotation.
const blend = '1.-smoothstep(145.,285.,length((modelMatrix*instanceMatrix[3]).xyz))'
export function closeBranches(
  pine: boolean,
  trees: T.InstancedMesh<T.BufferGeometry, T.MeshLambertMaterial>[],
  time: { value: number },
) {
  const enabled = { value: 0 }
  const material = trees[0].material.clone()
  material.vertexColors = true
  material.onBeforeCompile = (shader) => {
    shader.uniforms.branchTime = time
    shader.vertexShader =
      'uniform float branchTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float fullness=${blend};
      transformed.xz*=fullness;
      // Instance axes stay fixed across tile changes.
      float phase=instanceMatrix[0].x+instanceMatrix[2].x;
      transformed.y+=.043*sin(phase+position.x*5.+position.z*2.)*length(position.xz);
      float sway=sin(branchTime*1.65+phase);
      transformed.xz+=vec2(.023,.007)*sway*fullness*pow(max(0.,position.y+.5),2.);
    `,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_fragment>', localHaze)
      .replace(
        '#include <map_fragment>',
        `
        vec4 branch=texture2D(map,vMapUv);
        if(vMapUv.x<0.) diffuseColor=vec4(.086,.048,.024,1.);
        else diffuseColor*=vec4(branch.rgb*1.58,branch.a);
      `,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        normal*=faceDirection;
      `,
      )
  }
  const mesh = new T.InstancedMesh(branchGeometry(pine), material, 3000)
  mesh.name = pine ? 'Fir branches' : 'Leaf clusters'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.visible = false
  // Wrap only the base material. Understory delegates to the same hook.
  const source = trees[0].material
  const compile = source.onBeforeCompile
  source.onBeforeCompile = (shader, renderer) => {
    compile.call(source, shader, renderer)
    shader.uniforms.branchDetail = enabled
    shader.vertexShader =
      'uniform float branchDetail;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      transformed.xz*=1.-.49*branchDetail*(${blend});
      #include <project_vertex>
    `,
      )
  }
  const pose = new T.Matrix4(),
    tint = new T.Color()
  let east = Infinity,
    south = Infinity,
    height = Infinity
  function update(x: number, z: number, y: number, simple: boolean, rebuild: boolean) {
    // Repack only on crossing a 100 m cell. Include every tree that can
    // enter the visible sphere from any point inside this cell.
    const u = Math.round(x / 100) * 100,
      v = Math.round(z / 100) * 100,
      h = Math.round(y / 100) * 100
    if (!rebuild && u === east && v === south && h === height) return
    east = u
    south = v
    height = h
    mesh.count = 0
    if (!simple)
      for (const tree of trees) {
        const matrices = tree.instanceMatrix.array
        for (let i = 0; i < tree.count; i++) {
          const j = i * 16
          const dx = Math.max(0, Math.abs(matrices[j + 12] - u) - 50)
          const dz = Math.max(0, Math.abs(matrices[j + 14] - v) - 50)
          const dy = Math.max(0, Math.abs(matrices[j + 13] - h) - 50)
          if (dx * dx + dy * dy + dz * dz > 285 ** 2) continue
          if (mesh.count === mesh.instanceMatrix.count) break
          tree.getMatrixAt(i, pose)
          tree.getColorAt(i, tint)
          mesh.setMatrixAt(mesh.count, pose)
          mesh.setColorAt(mesh.count++, tint)
        }
      }
    mesh.visible = mesh.count > 0
    enabled.value = Number(mesh.visible)
    if (!mesh.visible) return
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, mesh.count * attr.itemSize)
      attr.needsUpdate = true
    }
    mesh.computeBoundingSphere()
  }
  return { mesh, update }
}
