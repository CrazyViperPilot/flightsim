import * as T from 'three'
import { hash, noise } from './height'
import type { model } from './model'

// Local +Z points out of the cliff. All lengths are fractions of the drop
// in metres. Shared profile keeps the ribbons attached to the ledges.
export function waterfall(
  parts: ReturnType<typeof model>,
  ground: (x: number, z: number) => number,
  h: number,
  time: { value: number },
  fir: (x: number, z: number, h: number, y: number) => void,
) {
  const { part } = parts
  const group = new T.Group()
  const tall = h > 150
  const advance = (t: number) =>
    h *
    (-0.17 +
      t * (tall ? 0.22 : 0.45) +
      (tall
        ? 0.11 * T.MathUtils.smoothstep(t, 0.42, 0.49)
        : 0.21 * T.MathUtils.smoothstep(t, 0.22, 0.39)) +
      0.11 * T.MathUtils.smoothstep(t, 0.75, 0.9))
  const centre = (t: number) =>
    h * (tall ? Math.sin(t * 7) * 0.034 + 0.058 * t : Math.cos(t * 9) * 0.064 - 0.15 * t)
  const poolZ = advance(1)
  const poolY = ground(centre(1), poolZ) + h * 0.033
  const cliff = new T.PlaneGeometry(1, 1, 52, 32)
  const p = cliff.attributes.position
  for (let j = 0; j <= 32; j++)
    for (let i = 0; i <= 52; i++) {
      const k = i + j * 53
      const u = (i - 26) / 26,
        t = (j - 7) / 23
      const x = h * u * (tall ? 1.31 : 1.26)
      const gap = T.MathUtils.smoothstep(Math.abs(x - centre(t)) / h, 0.146, 0.38)
      const rough = noise(i * 0.31 + (tall ? 0 : 17), j * 0.22) - 0.5
      const side = T.MathUtils.smoothstep(Math.abs(u), 0.28, 1)
      let z = advance(Math.max(0, t)) + h * (gap * (0.06 + 0.31 * rough + 0.27 * u * u) - 0.028)
      if (t < 0) z += t * h * 3.35
      const y = h * (1 - t) + t * poolY + h * gap * (0.092 * rough + hash(i, j) * 0.045)
      const edge = Math.max(
        side,
        T.MathUtils.smoothstep(-t, 0.05, 0.3),
        T.MathUtils.smoothstep(t, 0.91, 1.02),
      )
      p.setXYZ(k, x, T.MathUtils.lerp(y, ground(x, z) - h * 0.22, edge), z)
    }
  const flat = cliff.toNonIndexed()
  flat.computeVertexNormals()
  flat.setIndex(Array.from({ length: flat.attributes.position.count }, (_, i) => i))
  part(flat, 0x897e70)
  const rgb = flat.attributes.color
  const point = flat.attributes.position
  for (let i = 0; i < rgb.count; i += 3) {
    const x = point.getX(i) / h,
      y = point.getY(i) / h
    const band = 0.7 + 0.15 * Math.sin(42 * y + 8 * x) + hash(i, 8) * 0.46
    const moss = noise(x * 6, y * 6) > 0.53 && flat.attributes.normal.getY(i) > 0.35
    const shade = new T.Color(moss ? 0x587043 : tall ? 0x89857e : 0x74675b).multiplyScalar(band)
    for (let j = i; j < i + 3; j++) rgb.setXYZ(j, shade.r, shade.g, shade.b)
  }
  // Place firs on the exposed ledges and blend the cliff into the surrounding forest.
  const rock = new T.Mesh(cliff, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
  for (let i = 0; i < (tall ? 480 : 190); i++) {
    const x = (hash(i, 325) - 0.5) * h * 2.35
    const z = (hash(i, 726) - 0.5) * h * 1.65 + poolZ * 0.42
    if (Math.abs(x) < h * (tall ? 0.21 : 0.35)) continue
    ray.ray.origin.set(x, 2 * h, z)
    const hit = ray.intersectObject(rock, false)[0]
    const bed = ground(x, z)
    if (hit && hit.point.y > bed && Math.abs(hit.face!.normal.y) < 0.48) continue
    fir(x, z, 8 + hash(i, 57) * 14, Math.max(bed, hit?.point.y ?? bed))
  }
  rock.material.dispose()
  cliff.dispose()
  // Pool and boulders at its rim.
  part(
    new T.CylinderGeometry(1, 1.2, h * 0.155, 25)
      .scale(0.16 * h, 1, 0.12 * h)
      .translate(centre(1), poolY - h * 0.0775, poolZ),
    0x35828d,
  )
  for (let i = 0; i < 32; i++) {
    const a = i * 2.4,
      r = h * (0.012 + 0.021 * hash(i, 61))
    const x = centre(1) + Math.sin(a) * h * 0.158,
      z = poolZ + Math.cos(a) * h * 0.115
    part(
      new T.SphereGeometry(r, 6, 4).scale(1, 0.82, 1).translate(x, poolY - r * 0.24, z),
      i % 2 ? 0x776b5d : 0x948979,
    )
  }
  const water = new T.MeshLambertMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false })
  water.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = time
    shader.vertexShader =
      'varying vec2 streamUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstreamUV=uv;')
    shader.fragmentShader =
      'varying vec2 streamUV;uniform float seconds;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     float t=1.-streamUV.y;
     float along=sqrt(t+.01)*91.-seconds*16.;
     float line=streamUV.x*24.+sin(along*.33)*.84;
     float froth=.35+.26*sin(along*.6+sin(line))+.16*cos(along*1.72+sin(line*1.3))+.19*sin(line*2.);
     diffuseColor.rgb=mix(vec3(.26,.64,.76),vec3(.98,1.,1.),froth+.25);
     diffuseColor.a=(1.-smoothstep(.23,.5,abs(streamUV.x-.5)))*(.61+froth*.46);
    `,
      )
  }
  for (const side of [-1, 0, 1]) {
    const sheet = new T.PlaneGeometry(1, 1, 8, 90)
    const q = sheet.attributes.position
    for (let i = 0; i < q.count; i++) {
      const t = 0.5 - q.getY(i),
        x = q.getX(i)
      const width = (side === 0 ? 0.077 : 0.042) * h * (0.76 + 0.45 * t + noise(t * 12, side) * 0.46)
      const offset = side * h * (0.041 + 0.042 * Math.sin(t * (tall ? 6 : 11)) ** 2)
      q.setXYZ(
        i,
        centre(t) + x * width + offset,
        h * (1 - t) + t * poolY,
        advance(t) + h * (0.009 + 0.01 * Math.sin(4 * x + t * 30) + 0.012 * side),
      )
    }
    sheet.computeVertexNormals()
    group.add(new T.Mesh(sheet, water))
  }
  return group
}
