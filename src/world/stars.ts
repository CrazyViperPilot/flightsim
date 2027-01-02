import * as T from 'three'
import { cloudLayout } from './clouds'
import { hash } from './height'

// The clouds are translucent at night, stars would shine through them as if
// they stood in front. Each star therefore fades out behind the banks.
// Directions are unit vectors from the viewer, X east, Y up, -Z north.
const limit = 48
/** Half width and half height of the dense part, as a share of the size of a bank. */
const wide = 0.43,
  flat = 0.17

export function starCover() {
  const layout = cloudLayout()
  const centres = Array.from({ length: limit }, () => new T.Vector3())
  /** East and south part of the horizontal axis, angular half width and half height. */
  const spans = Array.from({ length: limit }, () => new T.Vector4())
  const count = { value: 0 }
  return {
    centres,
    spans,
    uniform: count,
    get count() {
      return count.value
    },
    update(x: number, y: number, z: number, time: number, budget: number, volumes: boolean) {
      let n = 0
      // Sorted from far to near. The nearest banks cover most of the sky.
      const banks = layout(x, y, z, time, 'night', budget, volumes)
      for (let i = banks.length - 1; i >= 0 && n < limit; i--) {
        const c = banks[i]
        // Banks at eye level stand in front of the ground, not of the stars.
        if (c.fade < 0.2 || c.distance < 1 || c.dy / c.distance < -0.05) continue
        const level = Math.hypot(c.dx, c.dz) || 1
        centres[n].set(c.dx, c.dy, c.dz).divideScalar(c.distance)
        spans[n].set(
          -c.dz / level,
          c.dx / level,
          (c.width * wide) / c.distance,
          (c.width * (volumes ? flat : c.aspect * 0.42)) / c.distance,
        )
        n++
      }
      count.value = n
    },
    /** Share of a star in this direction that stays visible. Same formula as the shader. */
    at(x: number, y: number, z: number) {
      let shown = 1
      for (let i = 0; i < count.value; i++) {
        const c = centres[i],
          s = spans[i]
        if (x * c.x + y * c.y + z * c.z < 0) continue
        const across = (x - c.x) * s.x + (z - c.z) * s.y
        const along = (x - c.x) * -c.y * s.y + (y - c.y) * Math.hypot(c.x, c.z) + (z - c.z) * c.y * s.x
        const d = Math.hypot(across / s.z, along / s.w)
        shown *= T.MathUtils.smoothstep(d, 0.72, 1.15)
      }
      return shown
    },
  }
}

const radius = 43800
export function createStars() {
  const cover = starCover()
  const positions = new Float32Array(1800 * 3)
  for (let i = 0; i < 1800; i++) {
    const u = hash(i, 307),
      v = hash(i, 811),
      y = 0.035 + u * 0.965,
      a = v * Math.PI * 2,
      r = radius * Math.sqrt(1 - y * y)
    positions.set([Math.cos(a) * r, y * radius, Math.sin(a) * r], i * 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  const material = new T.PointsMaterial({
    color: 0xb9c9ff,
    size: 1.3,
    sizeAttenuation: false,
    fog: false,
    depthWrite: false,
  })
  material.customProgramCacheKey = () => 'stars-behind-clouds'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bankCentre = { value: cover.centres }
    shader.uniforms.bankSpan = { value: cover.spans }
    shader.uniforms.bankCount = cover.uniform
    shader.vertexShader =
      `uniform vec3 bankCentre[${limit}]; uniform vec4 bankSpan[${limit}]; uniform float bankCount;
       varying float shown;\n` +
      shader.vertexShader.replace(
        'gl_PointSize = size;',
        `gl_PointSize = size;
        vec3 star = normalize(position);
        shown = 1.;
        for (int i = 0; i < ${limit}; i++) {
          if (float(i) >= bankCount) break;
          vec3 c = bankCentre[i], d = star - c;
          vec4 s = bankSpan[i];
          if (dot(star, c) < 0.) continue;
          float across = dot(d.xz, s.xy);
          float along = dot(d, vec3(-c.y * s.y, length(c.xz), c.y * s.x));
          shown *= smoothstep(.72, 1.15, length(vec2(across, along) / s.zw));
        }`,
      )
    shader.fragmentShader =
      'varying float shown;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nif (shown < .03) discard;\ndiffuseColor.a *= shown;',
      )
  }
  const points = new T.Points(geometry, material)
  // After the sky, which follows all solid objects.
  points.renderOrder = 11
  points.visible = false
  return { points, cover }
}
