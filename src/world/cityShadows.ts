import * as T from 'three'
import type { Quality } from '../contracts'
import { lightDirection } from './lighting'
import { skylineLayer } from './reflection'
import { isReversed, plainProjection } from '../render/depth'

type Receiver = { value: number }
type District = { group: T.Group; elevation: number; sunlight: Receiver }

// Share one directional depth map between the visible buildings, road and
// traffic. Capture only static geometry. The local light projection survives
// both aircraft motion and the 4 km terrain grid shifts.
export function cityShadows() {
  const camera = new T.OrthographicCamera(-2550, 2550, 2000, -2000, 1, 8400)
  camera.layers.set(skylineLayer)
  const target = new T.WebGLRenderTarget(1, 1, {
    format: T.RedFormat,
    depthTexture: new T.DepthTexture(1, 1),
  })
  const depth = target.depthTexture!
  depth.magFilter = depth.minFilter = T.LinearFilter
  const caster = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  caster.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      #ifdef USE_INSTANCING_COLOR
        if(instanceColor.b>instanceColor.r*.95) transformed.y=min(transformed.y,.5);
      #endif
    `,
    )
  }
  const projection = new T.Matrix4(),
    centre = new T.Vector3()
  const uniforms = {
    cityDepth: { value: null as T.DepthTexture | null },
    cityLightMatrix: { value: new T.Matrix4() },
    cityBias: { value: 0 },
  }
  const active = { value: 0 }
  let previous: Receiver | undefined,
    cachedId = -1,
    cachedDusk = false
  function draw(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    quality: Quality,
    district: District | undefined,
    night: number,
    wet: number,
  ) {
    if (previous) previous.value = 0
    active.value = 0
    previous = district?.sunlight
    if (!district || night >= 1 || quality === 'Performance' || renderer.xr.isPresenting) return
    const { group, elevation, sunlight } = district
    group.getWorldPosition(centre)
    centre.y += elevation
    const distance = centre.length()
    if (distance >= 6900) return
    const dusk = night > 0
    const size = quality === 'Ultra' ? 3072 : 2048
    let stats
    if (group.id !== cachedId || cachedDusk !== dusk || target.width !== size) {
      const sun = lightDirection(dusk ? 'sunset' : 'day')
      // Reduce empty space in the vertical direction at grazing angles.
      camera.top = 2550 * sun.y + 490
      camera.bottom = -camera.top
      camera.updateProjectionMatrix()
      camera.position.copy(sun).multiplyScalar(4200)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      plainProjection(camera, projection).multiply(camera.matrixWorldInverse)
      depth.compareFunction = isReversed(renderer) ? T.GreaterEqualCompare : T.LessEqualCompare
      camera.position.add(centre)
      camera.updateMatrixWorld()
      target.setSize(size, Math.ceil((size * camera.top) / 2550))
      const oldTarget = renderer.getRenderTarget(),
        background = scene.background,
        override = scene.overrideMaterial
      cachedId = -1
      try {
        scene.background = null
        scene.overrideMaterial = caster
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
        cachedId = group.id
        cachedDusk = dusk
        uniforms.cityDepth.value = depth
        uniforms.cityBias.value = 5100 / size
      } finally {
        renderer.setRenderTarget(oldTarget)
        scene.overrideMaterial = override
        scene.background = background
      }
    }
    uniforms.cityLightMatrix.value
      .makeTranslation(-centre.x, -centre.y, -centre.z)
      .premultiply(projection)
    sunlight.value = active.value = (1 - T.MathUtils.smoothstep(distance, 4800, 6900)) * (1 - 0.79 * wet)
    return stats
  }

  function receive(mat: T.MeshLambertMaterial, strength = active, ground = false) {
    const compile = mat.onBeforeCompile
    const key = mat.customProgramCacheKey() + '-city-shadow-' + ground
    mat.customProgramCacheKey = () => key
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer)
      Object.assign(shader.uniforms, uniforms, { citySun: strength })
      shader.vertexShader =
        'uniform mat4 cityLightMatrix; uniform float cityBias; varying vec3 shadowCoordCity;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
          #include <project_vertex>
          vec3 posCity=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
          vec3 biasCity=normalize(transformedNormal)*mat3(viewMatrix)*cityBias*.84;
          shadowCoordCity=(cityLightMatrix*vec4(posCity+biasCity,1.)).xyz*.5+.5;
        `,
        )
      shader.fragmentShader =
        'uniform highp sampler2DShadow cityDepth; uniform float citySun; varying vec3 shadowCoordCity;\n' +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `
          #include <lights_fragment_end>
          if(citySun>0.){
            vec3 uvCity=shadowCoordCity;
            uvCity.z-=.00016;
            #ifdef USE_REVERSED_DEPTH_BUFFER
              uvCity.z=1.-uvCity.z;
            #endif
            float shadeCity=citySun*(1.-texture(cityDepth,uvCity))${ground ? '*(1.-water)' : ''};
            reflectedLight.directDiffuse*=1.-shadeCity;
            reflectedLight.indirectDiffuse*=1.-shadeCity*vec3(.29,.215,.125);
          }
        `,
        )
    }
  }
  return { draw, receive }
}
