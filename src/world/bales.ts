import * as T from 'three'
import { cityNames, sites as cities } from './citySites'
import { hash } from './height'
import { elevation } from './germany'
import type { BaleSite } from './fieldPlots'

// Rolled straw in metres. Axis along local X, origin at the ground contact.
// Both meshes use the same local tangent plane and distance fade.
const fade = '1.-smoothstep(410.,730.,length((modelMatrix*instanceMatrix[3]).xyz))'
export function strawBales(heights: Uint16Array, projection: T.Vector2) {
  const radius = 0.82
  const geo = new T.CylinderGeometry(radius, radius, 1.52, 12)
    .rotateZ(-Math.PI / 2)
    .translate(0, 0.77, 0)
  const mat = new T.MeshLambertMaterial()
  mat.onBeforeCompile = (shader) => {
    const varying = 'varying vec3 strawLocal;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      strawLocal=position-vec3(0.,.77,0.);
      transformed*=${fade};
    `,
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float rings=length(strawLocal.yz);
      float edge=smoothstep(.71,.79,rings);
      float grain=cos(67.*rings)*(1.-smoothstep(.02,.055,fwidth(rings)));
      float bands=1.-smoothstep(.01,.05,abs(abs(strawLocal.x)-.46));
      diffuseColor.rgb*=mix(.87+.16*grain,1.-.38*bands,edge)*(.8+.24*strawLocal.y);
    `,
      )
  }
  const mesh = new T.InstancedMesh(geo, mat, 1024)
  mesh.name = 'Straw bales'
  // Project a soft footprint along the sun ray. The 2 m village mask is
  // coarser than a single bale, so draw the contact patch with the bales.
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    color: 0x160f08,
    fog: false,
  })
  shade.onBeforeCompile = (shader) => {
    shader.uniforms.baleProjection = { value: projection }
    const varying = 'varying vec2 pointM,reachM;\n'
    shader.vertexShader =
      varying +
      'uniform vec2 baleProjection;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 direction=vec3(baleProjection.x,0.,baleProjection.y);
      reachM=1.48*vec2(dot(direction,normalize(instanceMatrix[0].xyz)),dot(direction,normalize(instanceMatrix[2].xyz)));
      pointM=position.xz*(vec2(2.6)+abs(reachM))+.5*reachM;
      transformed=vec3(pointM.x,.036,pointM.y)*(${fade});
    `,
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float t=clamp(dot(reachM,pointM)/max(.001,dot(reachM,reachM)),0.,1.);
      float dist=length(pointM-t*reachM);
      diffuseColor.a*=.69*(1.-smoothstep(.46,1.08,dist))*(1.-.32*t);
    `,
      )
  }
  const ground = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    shade,
    mesh.instanceMatrix.count,
  )
  ground.instanceMatrix = mesh.instanceMatrix
  ground.frustumCulled = false
  mesh.add(ground)
  const up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3()
  const pose = new T.Object3D(),
    tint = new T.Color()
  function update(
    cx: number,
    cz: number,
    sites: ((x: number, z: number, plant: BaleSite) => void) | undefined,
  ) {
    mesh.count = 0
    const near = cityNames.filter((k) => Math.hypot(cities[k].x - cx, cities[k].z - cz) < 4100)
    sites?.(cx, cz, (x, z, yaw) => {
      if (near.some((k) => Math.hypot(cities[k].x - x, cities[k].z - z) < 2440)) return
      if (mesh.count >= mesh.instanceMatrix.count) return
      const y = elevation(heights, x, z)
      if (y <= 0 || y > 900) return
      const dx = elevation(heights, x + 1, z) - y,
        dz = elevation(heights, x, z + 1) - y
      if (dx * dx + dz * dz > 0.024) return
      pose.position.set(x - cx, y, z - cz)
      pose.quaternion.setFromUnitVectors(up, normal.set(-dx, 1, -dz).normalize())
      pose.rotateY(yaw)
      pose.scale.setScalar(0.85 + hash(x, z) * 0.25)
      pose.updateMatrix()
      mesh.setMatrixAt(mesh.count, pose.matrix)
      mesh.setColorAt(mesh.count++, tint.setHex(0xe4b55c).multiplyScalar(0.78 + 0.27 * hash(z, x)))
    })
    ground.count = mesh.count
    mesh.visible = mesh.count > 0
    if (!mesh.visible) return
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true
    mesh.computeBoundingSphere()
  }
  return { mesh, update }
}
