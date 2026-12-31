import * as T from 'three'
import { isReversed, plainProjection } from '../render/depth'

// Camera layers reserved for shadow casters. Layers 4 and 5 belong to the
// water reflection and the city shadows in world/reflection.ts.
export const airframeLayer = 6
export const cockpitLayer = 7

type Fit = {
  layer: number
  /** Centre of the enclosed volume in metres, local to the moving frame. */
  centre: T.Vector3
  /** Radius of the enclosed volume in metres. */
  radius: number
  /** Texels along each side of the depth map. */
  size: number
  /** Extra direct light on dark finishes in full sun, 0 for none. */
  gain?: number
}

// One directional depth map for a single moving object. Only materials passed
// to receive() sample it, so the landscape shaders stay free of shadow code.
// The map is stored relative to the frame and survives any change of attitude
// for as long as the sun keeps the same direction in that frame.
export function sunShadow({ layer, centre, radius, size, gain = 0 }: Fit) {
  const camera = new T.OrthographicCamera(-radius, radius, radius, -radius, 0, radius * 4)
  camera.layers.set(layer)
  let target: T.WebGLRenderTarget | undefined
  const caster = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  const uniforms = {
    sunDepth: { value: null as T.DepthTexture | null },
    sunMatrix: { value: new T.Matrix4() },
    sunShade: { value: 0 },
    sunTexel: { value: (2 * radius) / size },
    sunGain: { value: gain },
  }
  const captured = new T.Matrix4(),
    inverse = new T.Matrix4(),
    middle = new T.Vector3(),
    direction = new T.Vector3(),
    previous = new T.Vector3()
  function cast(root: T.Object3D) {
    root.traverse((o) => {
      if (o instanceof T.Mesh && ![o.material].flat().some((m) => m.transparent || !m.visible))
        o.layers.enable(layer)
    })
  }
  function draw(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    frame: T.Object3D,
    sun: T.Vector3,
    strength: number,
    moving: boolean,
  ) {
    uniforms.sunShade.value = strength
    if (strength <= 0) return
    frame.updateWorldMatrix(true, true)
    inverse.copy(frame.matrixWorld).invert()
    direction.copy(sun).transformDirection(inverse)
    let stats: { calls: number; triangles: number } | undefined
    // A quarter of a degree moves an edge less than one texel in the cockpit.
    if (moving || !uniforms.sunDepth.value || direction.dot(previous) < 0.99999) {
      if (!target) {
        const depth = new T.DepthTexture(size, size)
        depth.compareFunction = isReversed(renderer) ? T.GreaterEqualCompare : T.LessEqualCompare
        depth.magFilter = depth.minFilter = T.LinearFilter
        target = new T.WebGLRenderTarget(size, size, { format: T.RedFormat, depthTexture: depth })
      }
      previous.copy(direction)
      middle.copy(centre).applyMatrix4(frame.matrixWorld)
      camera.position
        .copy(sun)
        .normalize()
        .multiplyScalar(radius * 2)
        .add(middle)
      camera.lookAt(middle)
      camera.updateMatrixWorld()
      const output = renderer.getRenderTarget(),
        override = scene.overrideMaterial,
        background = scene.background
      // The receivers must not sample the map while it is being written.
      uniforms.sunDepth.value = null
      try {
        scene.overrideMaterial = caster
        scene.background = null
        renderer.setRenderTarget(target)
        renderer.clear()
        renderer.render(scene, camera)
        stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
      } finally {
        renderer.setRenderTarget(output)
        scene.overrideMaterial = override
        scene.background = background
      }
      uniforms.sunDepth.value = target.depthTexture
      plainProjection(camera, captured).multiply(camera.matrixWorldInverse).multiply(frame.matrixWorld)
    }
    uniforms.sunMatrix.value.multiplyMatrices(captured, inverse)
    return stats
  }
  function receive(material: T.MeshStandardMaterial) {
    const compile = material.onBeforeCompile
    const key = material.customProgramCacheKey() + '-sun-shadow'
    material.customProgramCacheKey = () => key
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader =
        'uniform mat4 sunMatrix; uniform float sunTexel; varying vec3 sunCoord;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vec3 sunPoint=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
          sunPoint+=normalize(transformedNormal)*mat3(viewMatrix)*sunTexel*1.6;
          sunCoord=(sunMatrix*vec4(sunPoint,1.)).xyz*.5+.5;`,
        )
      // Four rotated taps on top of the hardware comparison give a soft edge
      // without noise that would crawl while the aircraft rolls.
      shader.fragmentShader =
        `uniform highp sampler2DShadow sunDepth; uniform float sunShade,sunGain; varying vec3 sunCoord;
        float sunBlocked(){
          if(sunShade<=0.||any(greaterThan(abs(sunCoord-.5),vec3(.499)))) return 0.;
          vec3 p=sunCoord; p.z-=.0009;
          #ifdef USE_REVERSED_DEPTH_BUFFER
            p.z=1.-p.z;
          #endif
          vec2 t=1./vec2(textureSize(sunDepth,0));
          float lit=texture(sunDepth,p+vec3(vec2(.6,1.4)*t,0.))+texture(sunDepth,p+vec3(vec2(-1.4,.6)*t,0.))
            +texture(sunDepth,p+vec3(vec2(-.6,-1.4)*t,0.))+texture(sunDepth,p+vec3(vec2(1.4,-.6)*t,0.));
          return sunShade*(1.-.25*lit);
        }\n` +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          float sunLost=sunBlocked();
          reflectedLight.directDiffuse*=(1.-sunLost)*(1.+sunGain*sunShade);
          reflectedLight.directSpecular*=1.-sunLost;`,
        )
    }
  }
  return { cast, draw, receive, uniforms }
}
