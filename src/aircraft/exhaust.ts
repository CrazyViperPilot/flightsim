import * as T from 'three'

// Exit plane of the F110 nozzle in model metres, from tools/aircraft.py.
export const nozzleExit = new T.Vector3(0, -0.032, 5.9)
const length = 5.4
const slices = 22

const noise = `
float hash3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float field(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
`

/** 0 in dry thrust, 1 in full burner. Matches the detent in the HUD readout. */
export function burner(throttle: number, rpm: number) {
  return T.MathUtils.smoothstep(throttle, 0.85, 1) * T.MathUtils.smoothstep(rpm, 0.88, 0.96)
}

/** Vapour over the strakes: strong lift in dense, moving air. */
export function condensation(g = 1, speed = 0, altitude = 0) {
  return (
    T.MathUtils.smoothstep(Math.abs(g), 3.6, 7.2) *
    T.MathUtils.smoothstep(speed, 105, 190) *
    (1 - T.MathUtils.smoothstep(altitude, 4500, 9000))
  )
}

// Afterburner plume. A shell reads from the side, cross sections from behind.
// Both fade where they are seen edge-on, so the volume stays closed while the
// camera orbits. Flicker follows the simulation clock and repeats in replays.
export function exhaust() {
  const group = new T.Group()
  group.name = 'Afterburner'
  const uniforms = { clock: { value: 0 }, power: { value: 0 }, dim: { value: 1 } }
  const common = {
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  }
  const shared = `
    uniform float clock,power,dim;
    // Shock cells shorten downstream as the jet mixes with the air.
    float cells(float s){return pow(.5+.5*cos(6.2832*(s*6.6+.9*s*s)),5.)*exp(-1.7*s)*smoothstep(.0,.05,s);}
    vec3 heat(float s,float core){
      vec3 hot=mix(vec3(.62,.66,1.),vec3(1.,.72,.46),smoothstep(.03,.4,s));
      vec3 rim=mix(vec3(.3,.29,.9),vec3(1.,.3,.09),smoothstep(.02,.5,s));
      return mix(rim,hot,core);
    }`
  const profile = Array.from({ length: 25 }, (_, i) => {
    const s = i / 24
    const r = 0.43 + 0.1 * Math.sin(Math.min(1, s * 3.2) * Math.PI) - 0.3 * s * s
    return new T.Vector2(r, s)
  })
  const shell = new T.Mesh(
    new T.LatheGeometry(profile, 32).rotateX(Math.PI / 2),
    new T.ShaderMaterial({
      ...common,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 local; varying float edge;
        void main(){
          local=position;
          vec4 mv=modelViewMatrix*vec4(position,1.);
          vec3 n=normalize(normalMatrix*vec3(position.xy/max(.01,length(position.xy)),0.));
          edge=abs(dot(n,normalize(mv.xyz)));
          gl_Position=projectionMatrix*mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 local; varying float edge; ${shared} ${noise}
        void main(){
          #include <logdepthbuf_fragment>
          float s=local.z;
          float n=field(vec3(local.xy*7.,s*17.-clock*46.));
          float body=pow(edge,1.5);
          float fade=smoothstep(1.,.1,s+.1*(n-.5));
          float glow=body*fade*(.17+.05*n)*(1.-.45*s)+cells(s)*pow(edge,3.)*.95;
          gl_FragColor=vec4(heat(s,pow(edge,3.))*glow*power*dim,1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  shell.position.copy(nozzleExit)
  const disc = new T.InstancedMesh(
    new T.CircleGeometry(1, 28),
    new T.ShaderMaterial({
      ...common,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 local; varying float along,facing;
        void main(){
          local=position.xy;
          along=instanceMatrix[3].z;
          vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
          facing=abs(dot(normalize(normalMatrix*vec3(0.,0.,1.)),normalize(mv.xyz)));
          gl_Position=projectionMatrix*mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec2 local; varying float along,facing; ${shared} ${noise}
        void main(){
          #include <logdepthbuf_fragment>
          float r=length(local);
          float n=field(vec3(local*3.,along*17.-clock*46.));
          float soft=1.-smoothstep(.35,1.,r+.1*(n-.5));
          float core=1.-smoothstep(.0,.55,r);
          float s=max(0.,along);
          float glow=soft*(.012+.02*core+.11*cells(s)*core)*smoothstep(1.,.1,s);
          // The burner itself, inside the nozzle, is by far the brightest part.
          glow+=along<0.?(.2+.26*core)*soft:0.;
          gl_FragColor=vec4(heat(s,core)*glow*facing*facing*power*dim,1.);
          #include <colorspace_fragment>
        }`,
    }),
    slices,
  )
  disc.position.copy(nozzleExit)
  disc.frustumCulled = false
  const pose = new T.Matrix4()
  for (let i = 0; i < slices; i++) {
    const s = i < 3 ? -0.05 - i * 0.035 : ((i - 3) / (slices - 3)) ** 1.35
    const r = i < 3 ? 0.44 : T.MathUtils.lerp(0.46, 0.2, s * s)
    disc.setMatrixAt(i, pose.makeScale(r, r, 1).setPosition(0, 0, s))
  }
  shell.renderOrder = disc.renderOrder = 1
  group.add(shell, disc)
  return {
    group,
    setNight(night: boolean) {
      // Daylight washes out the thin outer flame but never the shock cells.
      uniforms.dim.value = night ? 1 : 0.72
    },
    update(time: number, power: number) {
      group.visible = power > 0.01
      // Keep the argument small for 32-bit precision after a long flight.
      uniforms.clock.value = time % 64
      uniforms.power.value = power * (0.94 + 0.06 * Math.sin(time * 47))
      const reach = length * (0.45 + 0.55 * power) * (1 + 0.025 * Math.sin(time * 61))
      shell.scale.set(1, 1, reach)
      disc.scale.set(1, 1, reach)
    },
  }
}

// Short-lived cloud over the strakes and wing roots, and the cores of the
// wingtip vortices. Model metres, attached to the aircraft.
export function vapour() {
  const group = new T.Group()
  group.name = 'Condensation'
  const uniforms = {
    clock: { value: 0 },
    amount: { value: 0 },
    tint: { value: new T.Color(1, 1, 1) },
  }
  const material = (body: string) =>
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float seed;
        varying vec3 local; varying vec2 vUv; varying float facing,layer;
        void main(){
          local=position; vUv=uv; layer=seed;
          vec4 mv=modelViewMatrix*vec4(position,1.);
          facing=abs(dot(normalize(normalMatrix*normal),normalize(mv.xyz)));
          gl_Position=projectionMatrix*mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float clock,amount; uniform vec3 tint;
        varying vec3 local; varying vec2 vUv; varying float facing,layer; ${noise}
        void main(){
          #include <logdepthbuf_fragment>
          ${body}
          if(alpha<.004) discard;
          gl_FragColor=vec4(tint,alpha);
          #include <colorspace_fragment>
        }`,
    })
  const sheets: number[] = [],
    sheetUv: number[] = [],
    sheetNormal: number[] = [],
    seeds: number[] = []
  // Stacked shells above the upper surface, tapered from strake to flap.
  for (const side of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const y = 0.3 + k * 0.085
      const quad = [
        [0.45, -2.9, 0, 0],
        [1.15 + 0.1 * k, -2.9, 1, 0],
        [0.45, 3.6, 0, 1],
        [3.7 - 0.24 * k, 3.6, 1, 1],
      ]
      for (const i of [0, 2, 1, 1, 2, 3]) {
        const [x, z, u, v] = quad[i]
        sheets.push(side * x, y + 0.12 * v, z)
        sheetUv.push(u, v)
        sheetNormal.push(0, 1, 0)
        seeds.push(k / 6)
      }
    }
  const cloud = new T.BufferGeometry()
  cloud.setAttribute('position', new T.Float32BufferAttribute(sheets, 3))
  cloud.setAttribute('uv', new T.Float32BufferAttribute(sheetUv, 2))
  cloud.setAttribute('normal', new T.Float32BufferAttribute(sheetNormal, 3))
  cloud.setAttribute('seed', new T.Float32BufferAttribute(seeds, 1))
  const puff = new T.Mesh(
    cloud,
    material(`
      float n=field(vec3(local.x*2.1,layer*3.,local.z*1.25-clock*21.));
      n=.62*n+.38*field(vec3(local.x*5.3,layer*7.,local.z*3.4-clock*37.));
      float shape=smoothstep(.0,.2,vUv.x)*smoothstep(1.,.42,vUv.x)*smoothstep(.0,.3,vUv.y)*smoothstep(1.,.5,vUv.y);
      float dome=1.-.75*layer*layer;
      float alpha=amount*.42*dome*shape*smoothstep(.26,.74,n+.34*amount*shape)*smoothstep(.02,.3,facing);`),
  )
  const core = material(`
    float n=field(vec3(0.,layer,local.z*2.-clock*30.));
    float across=1.-abs(vUv.x*2.-1.);
    float along=smoothstep(1.9,3.2,local.z)*smoothstep(16.5,4.,local.z);
    float alpha=amount*.5*pow(across,1.6)*along*(.55+.45*n)*smoothstep(.0,.25,facing);`)
  // Two crossed ribbons per tip, so a core is visible from every direction.
  const ribbon: T.BufferGeometry[] = []
  for (const side of [-1, 1])
    for (const upright of [false, true]) {
      const strip = new T.PlaneGeometry(0.22, 1, 1, 1).rotateX(-Math.PI / 2)
      if (upright) strip.rotateZ(Math.PI / 2)
      strip.scale(1, 1, 15).translate(side * 5.02, 0.03, 9.4)
      ribbon.push(strip)
    }
  const cores = ribbon.map((geometry) => {
    geometry.setAttribute(
      'seed',
      new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count), 1),
    )
    const mesh = new T.Mesh(geometry, core)
    mesh.renderOrder = 1
    return mesh
  })
  puff.renderOrder = 1
  group.add(puff, ...cores)
  return {
    group,
    setTint(color: T.Color) {
      uniforms.tint.value.copy(color)
    },
    update(time: number, amount: number) {
      group.visible = amount > 0.01
      uniforms.clock.value = time % 64
      uniforms.amount.value = amount
    },
  }
}
