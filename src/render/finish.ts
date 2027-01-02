import * as T from 'three'
import type { Quality } from '../contracts'
import type { Day } from '../missions'

// Lens and film stage for the desktop. The scene shaders write display colours
// and blend their haze in that space, so this stage works on the finished,
// antialiased picture instead of replacing the shading of the landscape.
// It copies the canvas, spreads the light of the brightest areas, bends the
// air behind the nozzle and applies one common tone curve.
const vertexShader = `
  varying vec2 at;
  void main(){at=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`

/** Strength of bloom, tone curve and darker corners for a time of day. */
export function lens(mode: Day) {
  const night = mode === 'night',
    dusk = mode === 'sunset'
  return {
    knee: night ? 0.5 : dusk ? 0.82 : 0.88,
    bloom: night ? 0.62 : dusk ? 0.34 : 0.26,
    grade: night ? 0.45 : 1,
    // Share of the light lost in the corners.
    vignette: night ? 0.09 : dusk ? 0.2 : 0.08,
  }
}

export function finishing(renderer: T.WebGLRenderer) {
  const camera = new T.OrthographicCamera()
  const quad = new T.Mesh(
    new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    ),
  )
  quad.frustumCulled = false
  const stage = new T.Scene()
  stage.add(quad)
  const pass = (fragmentShader: string, uniforms: Record<string, T.IUniform>) =>
    new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false })
  let copy: T.FramebufferTexture | undefined
  const picture = { value: null as T.Texture | null }
  const source = { value: null as T.Texture | null }
  const texel = { value: new T.Vector2() }
  const bright = pass(
    `varying vec2 at;uniform sampler2D picture;uniform vec2 texel;uniform float knee;
    vec3 tap(vec2 o){
      vec3 c=texture2D(picture,at+o*texel).rgb;
      float peak=max(c.r,max(c.g,c.b));
      // Weight by brightness, not by colour. Symbols and lamps keep their hue.
      return c*c*smoothstep(knee,1.02,peak);
    }
    void main(){
      gl_FragColor=vec4((tap(vec2(-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.)))*.25,1.);
    }`,
    { picture, texel, knee: { value: 0.86 } },
  )
  const blur = pass(
    `varying vec2 at;uniform sampler2D source;uniform vec2 texel;
    void main(){
      vec3 c=texture2D(source,at).rgb*.227;
      c+=(texture2D(source,at+texel*1.385).rgb+texture2D(source,at-texel*1.385).rgb)*.3162;
      c+=(texture2D(source,at+texel*3.231).rgb+texture2D(source,at-texel*3.231).rgb)*.0703;
      gl_FragColor=vec4(c,1.);
    }`,
    { source, texel },
  )
  const uniforms = {
    picture,
    near: { value: null as T.Texture | null },
    wide: { value: null as T.Texture | null },
    texel: { value: new T.Vector2() },
    aspect: { value: 1 },
    bloom: { value: 0.2 },
    grade: { value: 1 },
    vignette: { value: 0.08 },
    sharpen: { value: 0.12 },
    clock: { value: 0 },
    // Start and end of the hot jet on screen, radii and strength.
    jet: { value: new T.Vector4() },
    heat: { value: new T.Vector3() },
  }
  const compose = pass(
    `varying vec2 at;
    uniform sampler2D picture,near,wide;uniform vec2 texel;uniform vec4 jet;uniform vec3 heat;
    uniform float aspect,bloom,grade,vignette,sharpen,clock;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float field(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
    void main(){
      vec2 uv=at;
      if(heat.z>0.){
        vec2 k=vec2(aspect,1.);
        vec2 a=jet.xy*k,b=jet.zw*k-a,p=at*k-a;
        float t=clamp(dot(p,b)/max(1e-6,dot(b,b)),0.,1.);
        float reach=mix(heat.x,heat.y,t);
        float d=length(p-b*t)/max(1e-4,reach);
        float mask=(1.-smoothstep(.35,1.,d))*(1.-.8*t);
        if(mask>0.){
          vec2 q=p/max(.004,heat.x)*1.6;
          vec2 flow=normalize(b+1e-5)*clock*9.;
          vec2 bend=vec2(field(q-flow),field(q.yx+7.3-flow.yx))-.5;
          bend+=.5*(vec2(field(q*2.3-flow*1.7),field(q.yx*2.3+3.1-flow.yx*1.7))-.5);
          uv+=bend*mask*heat.z*min(reach,.09)/k;
        }
      }
      vec3 c=texture2D(picture,uv).rgb;
      if(sharpen>0.){
        vec3 n=texture2D(picture,uv+vec2(texel.x,0.)).rgb,s=texture2D(picture,uv-vec2(texel.x,0.)).rgb,
          e=texture2D(picture,uv+vec2(0.,texel.y)).rgb,w=texture2D(picture,uv-vec2(0.,texel.y)).rgb;
        vec3 low=min(c,min(min(n,s),min(e,w))),high=max(c,max(max(n,s),max(e,w)));
        // Stay within the neighbourhood. No halos along the horizon or symbols.
        c=clamp(c+(4.*c-n-s-e-w)*sharpen,low,high);
      }
      vec3 light=texture2D(near,at).rgb*.6+texture2D(wide,at).rgb*.4;
      c=1.-(1.-c)*(1.-clamp(light*bloom,0.,1.));
      // Gentle toe and shoulder with a fixed mid grey, richer mid tones and
      // slightly cooler shadows. Black instruments and white cloud survive.
      float y=dot(c,vec3(.2126,.7152,.0722));
      vec3 curve=c*c*(3.-2.*c);
      vec3 film=mix(c,curve,.3);
      film=mix(vec3(dot(film,vec3(.2126,.7152,.0722))),film,1.1);
      film+=vec3(-.006,.0,.010)*(1.-smoothstep(.0,.5,y))*smoothstep(.0,.06,y);
      film*=mix(vec3(1.),vec3(1.012,1.,.982),smoothstep(.45,1.,y));
      c=mix(c,film,grade);
      vec2 r=(at-.5)*vec2(min(aspect,1.6)*.75,1.);
      c*=1.-vignette*smoothstep(.18,.95,dot(r,r)*1.9);
      // Half a display step of noise removes bands from clear evening skies.
      c+=(hash(gl_FragCoord.xy+fract(clock)*61.)-.5)/255.;
      gl_FragColor=vec4(c,1.);
    }`,
    uniforms,
  )
  const small = () => new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  let targets: T.WebGLRenderTarget[] | undefined
  const size = new T.Vector2()
  let width = 0,
    height = 0
  function run(material: T.ShaderMaterial, target: T.WebGLRenderTarget | null) {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(stage, camera)
  }
  const start = new T.Vector3(),
    end = new T.Vector3(),
    axis = new T.Vector3()
  return {
    configure(mode: Day, quality: Quality) {
      const { knee, bloom, grade, vignette } = lens(mode)
      bright.uniforms.knee.value = knee
      uniforms.bloom.value = bloom
      uniforms.grade.value = grade
      uniforms.vignette.value = vignette
      uniforms.sharpen.value = quality === 'Ultra' ? 0.09 : 0.14
    },
    /** Hot jet in world metres. Strength 0 to 1. */
    jet(view: T.PerspectiveCamera, nozzle: T.Object3D | undefined, exit: T.Vector3, strength: number) {
      uniforms.heat.value.z = 0
      if (!nozzle || strength <= 0) return
      start.copy(exit)
      nozzle.localToWorld(start)
      end.copy(exit).z += 11
      nozzle.localToWorld(end)
      view.getWorldPosition(axis)
      const distance = Math.max(1, axis.distanceTo(start)),
        far = Math.max(1, axis.distanceTo(end))
      const scale = 0.5 * view.projectionMatrix.elements[5]
      // Both ends have to be in front of the camera.
      axis.copy(start).applyMatrix4(view.matrixWorldInverse)
      if (axis.z > -view.near) return
      axis.copy(end).applyMatrix4(view.matrixWorldInverse)
      if (axis.z > -view.near) return
      start.project(view)
      end.project(view)
      uniforms.jet.value.set(start.x, start.y, end.x, end.y).multiplyScalar(0.5).addScalar(0.5)
      uniforms.heat.value.set((0.75 * scale) / distance, (1.7 * scale) / far, 0.13 * strength)
    },
    /** Reads the canvas, or the given picture of the same size, and draws to the canvas. */
    draw(time: number, drawn?: T.Texture) {
      renderer.getDrawingBufferSize(size)
      if (!targets || width !== size.x || height !== size.y) {
        width = size.x
        height = size.y
        copy?.dispose()
        copy = undefined
        targets ??= [small(), small(), small(), small()]
        const w = Math.max(1, size.x >> 2),
          h = Math.max(1, size.y >> 2)
        targets[0].setSize(w, h)
        targets[1].setSize(w, h)
        targets[2].setSize(Math.max(1, w >> 2), Math.max(1, h >> 2))
        targets[3].setSize(Math.max(1, w >> 2), Math.max(1, h >> 2))
      }
      if (!drawn) {
        if (!copy) {
          copy = new T.FramebufferTexture(size.x, size.y)
          copy.minFilter = copy.magFilter = T.LinearFilter
        }
        renderer.copyFramebufferToTexture(copy)
      }
      picture.value = drawn ?? copy!
      const [a, b, c, d] = targets!
      const clear = renderer.autoClear
      renderer.autoClear = false
      texel.value.set(1 / size.x, 1 / size.y)
      run(bright, a)
      for (const [input, output, x, y] of [
        [a, b, 1 / a.width, 0],
        [b, a, 0, 1 / a.height],
        [a, d, 1 / d.width, 0],
        [d, c, 0, 1 / d.height],
      ] as const) {
        source.value = input.texture
        texel.value.set(x, y)
        run(blur, output)
      }
      uniforms.near.value = a.texture
      uniforms.wide.value = c.texture
      uniforms.texel.value.set(1 / size.x, 1 / size.y)
      uniforms.aspect.value = size.x / size.y
      uniforms.clock.value = time % 64
      run(compose, null)
      renderer.autoClear = clear
    },
  }
}
