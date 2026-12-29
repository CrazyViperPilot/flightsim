import * as T from 'three'
import { surface } from './displays'
import type { CockpitKit } from './kit'

// Sky reflected in the enamel and the bare metal on bevels. Evaluate in
// world space so the highlights travel across the panel during a roll.
export function enamel(color: number, grain: T.Texture, bare: boolean) {
  const mat = new T.MeshStandardMaterial({
    color,
    map: grain,
    roughness: bare ? 0.36 : 0.63,
    metalness: bare ? 0.55 : 0.18,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 enamelPoint,enamelNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      enamelPoint=position;
      enamelNormal=normal;
    `,
      )
    shader.fragmentShader =
      'varying vec3 enamelPoint,enamelNormal;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      float rim=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
      vec3 skylight=vec3(.39,.58,.82)*smoothstep(-.06,.7,reflected.y);
      skylight+=vec3(.76,.88,1.)*exp(-abs(reflected.y-.18)*13.);
      float stipple=texture2D(map,vMapUv*3.1).r;
      // Wear concentrates on rounded corners and around the hand grips.
      vec3 bevel=abs(normalize(enamelNormal));
      float rolled=1.-smoothstep(.78,.996,max(bevel.x,max(bevel.y,bevel.z)));
      vec2 marks=vec2(enamelPoint.x+.34*enamelPoint.z,enamelPoint.y+.74*enamelPoint.z);
      float chips=texture2D(map,marks*vec2(1.6,5.4)).r;
      float abrasion=rolled*smoothstep(.893,.963,chips)*.78+.22*smoothstep(.86,.99,stipple)*rim;
      vec2 offset=vec2(abs(enamelPoint.x)-.35,enamelPoint.y+.28);
      float glow=exp(-19.*length(offset))+.26*exp(-16.*abs(enamelPoint.y+.19));
      outgoingLight+=totalEmissiveRadiance*(2.45*glow-.32);
      outgoingLight+=vec3(.002,.021,.012)*glow;
      float lightLevel=clamp(dot(ambientLightColor,vec3(.33))+.08,0.,1.);
      #if NUM_HEMI_LIGHTS > 0
        lightLevel=clamp(hemisphereLights[0].skyColor.g*.64,0.,1.);
      #endif
      outgoingLight+=lightLevel*(skylight*(.014+.08*metalnessFactor+.085*rim)*stipple
                   +vec3(.16,.18,.2)*abrasion);
      #include <opaque_fragment>`,
      )
  }
  return mat
}

// The atlas remains readable under the smoked cover. The reflection falls
// away below the hood and moves with the viewer in the headset.
export function panelFinish(map: T.Texture, day: { value: number }) {
  const mat = new T.MeshBasicMaterial({ map })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.daylight = day
    shader.vertexShader =
      'varying vec3 panelRay;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      panelRay=position-(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;`,
      )
    shader.fragmentShader =
      'varying vec3 panelRay;uniform float daylight;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec2 local=vec2((abs(vMapUv.x-.5)-.3276)*4.12,(vMapUv.y-.548)*1.53);
      float radius=max(abs(local.x),abs(local.y));
      float glass=1.-smoothstep(.48,.51,radius);
      vec3 ray=normalize(panelRay);
      float shine=smoothstep(.22,.62,-ray.y+.14*ray.x);
      float reflection=.004+.032*shine*shine+.018*pow(abs(ray.x),3.);
      diffuseColor.rgb*=(1.-.6*smoothstep(.78,.97,vMapUv.y))*mix(.71,.95,glass)*(1.-.6*glass*smoothstep(.35,.52,radius));
      diffuseColor.rgb+=glass*vec3(.53,.76,1.)*reflection*daylight;
    `,
      )
  }
  return mat
}

// Laminated combiner with clipped upper corners. Height includes the desktop
// eye offset, while the symbology still projects from each individual eye.
export function hudGlass(day: { value: number }) {
  const pane = new T.Shape()
  pane.moveTo(-0.23, -0.172)
  pane.lineTo(0.23, -0.172)
  pane.lineTo(0.23, 0.193)
  pane.quadraticCurveTo(0.214, 0.231, 0.182, 0.234)
  pane.lineTo(-0.182, 0.234)
  pane.quadraticCurveTo(-0.214, 0.231, -0.23, 0.193)
  pane.closePath()
  const geo = new T.ShapeGeometry(pane)
  const mat = new T.MeshBasicMaterial({
    color: 0x438977,
    opacity: 0.12,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.daylight = day
    shader.vertexShader =
      'varying vec3 glassEye;varying vec2 panePoint;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      panePoint=position.xy;glassEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;`,
      )
    shader.fragmentShader =
      'uniform float daylight; varying vec3 glassEye;varying vec2 panePoint;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 p=panePoint;
      vec2 gap=abs(vec2(p.x,p.y-.031))-vec2(.184,.157);
      float edge=smoothstep(-.006,-.001,length(max(gap,vec2(0.)))-.046);
      float gleam=pow(max(0.,1.-abs(p.y-.20+.26*p.x-.29*glassEye.y)*7.),4.);
      outgoingLight=mix(vec3(.006,.078,.073),vec3(.6,.9,1.),gleam*.84);
      outgoingLight=mix(outgoingLight,vec3(.19,.62,.55),edge);
      diffuseColor.a=(.14+.15*gleam+.49*edge)*(.28+.72*daylight);
      #include <opaque_fragment>`,
      )
  }
  return new T.Mesh(geo, mat)
}

// Static parts in metres relative to the pilot eye, facing +Z.
export function coaming({ box, part, black, metal, charcoal, pale }: CockpitKit) {
  const { g, tex } = surface(1024, 128)
  const label = new T.MeshBasicMaterial({ map: tex })
  g.fillStyle = '#161d22'
  g.fillRect(0, 0, 1024, 128)
  g.fillStyle = '#c2c1aa'
  g.textAlign = 'center'
  g.font = 'bold 43px monospace'
  g.fillText('HEAD UP DISPLAY    •    FWD', 512, 82)
  for (const x of [0, 934]) {
    g.save()
    g.beginPath()
    g.rect(x, 0, 90, 128)
    g.clip()
    g.fillStyle = '#dca646'
    for (let i = -1; i < 5; i++) {
      g.beginPath()
      g.moveTo(x + i * 46, 0)
      g.lineTo(x + i * 46 + 22, 0)
      g.lineTo(x + i * 46 - 31, 128)
      g.lineTo(x + i * 46 - 53, 128)
      g.fill()
    }
    g.restore()
  }
  // Recessed projector lens with concentric retaining rings.
  const lens = new T.MeshStandardMaterial({
    color: 0x0b413b,
    roughness: 0.16,
    metalness: 0.45,
    emissive: 0x06211c,
  })
  for (const [r, w, m] of [
    [0.084, 0.008, black],
    [0.077, 0.002, metal],
    [0.072, 0.004, black],
  ] as const)
    part(new T.TorusGeometry(r, w, 8, 48), 0, -0.157, -0.765, m, Math.PI / 2)
  part(new T.SphereGeometry(0.072, 40, 12).scale(1, 0.105, 1), 0, -0.159, -0.765, lens)
  for (const k of [-1, 1]) {
    for (let i = 0; i < 6; i++)
      box(0.046, 0.006, 0.008, k * 0.142, -0.161, -0.744 + i * 0.012, black, 0.002)
    box(0.009, 0.013, 0.124, k * 0.19, -0.16, -0.757, metal, 0.004)
  }
  // Cushioned lip and recessed service plate below the projector.
  box(0.421, 0.038, 0.045, 0, -0.196, -0.645, black, 0.012)
  box(0.365, 0.022, 0.005, 0, -0.196, -0.621, charcoal, 0.002)
  part(new T.PlaneGeometry(0.325, 0.018), 0, -0.196, -0.618, label)
  for (const k of [-1, 1]) {
    part(new T.CylinderGeometry(0.004, 0.004, 0.003, 12), k * 0.173, -0.196, -0.617, metal, Math.PI / 2)
    // Adjustable HUD mounting arms, locking pivots and a fine indexing line.
    box(0.019, 0.206, 0.038, k * 0.226, 0.093, -0.81, charcoal, 0.006, k * 0.042)
    box(0.004, 0.188, 0.005, k * 0.226, 0.09, -0.789, metal, 0.001, k * 0.042)
    for (const y of [-0.145, -0.101, -0.057]) {
      part(new T.CylinderGeometry(0.011, 0.013, 0.008, 16), k * 0.24, y, -0.718, black, Math.PI / 2)
      part(new T.CylinderGeometry(0.007, 0.007, 0.004, 6), k * 0.24, y, -0.712, metal, Math.PI / 2)
      box(0.009, 0.0016, 0.001, k * 0.24, y, -0.709, black, 0, k * 0.65)
    }
    // Wiring looms follow the side deck into the annunciator housings.
    for (const j of [0, 1]) {
      const lead = new T.CatmullRomCurve3([
        new T.Vector3(k * 0.528, -0.229, -0.606),
        new T.Vector3(k * 0.519, -0.179, -0.728),
        new T.Vector3(k * 0.496, -0.142 - j * 0.012, -0.798),
        new T.Vector3(k * 0.435, -0.143 - j * 0.012, -0.831),
        new T.Vector3(k * 0.371, -0.147 - j * 0.012, -0.781),
      ])
      part(new T.TubeGeometry(lead, 24, 0.0058, 8, false), 0, 0, 0, j ? charcoal : black)
      for (const t of [0.22, 0.72]) {
        const v = lead.getPointAt(t)
        const ring = new T.TorusGeometry(0.006, 0.0016, 5, 12)
        ring.lookAt(lead.getTangentAt(t))
        part(ring, v.x, v.y, v.z, metal)
      }
    }
    // Raised cooling louvers and a ribbed rubber canopy seal.
    for (let i = 0; i < 9; i++) {
      const x = k * (0.395 + 0.012 * i)
      box(0.008, 0.009, 0.088, x, -0.171 - i * 0.0012, -0.783, black, 0.002)
    }
    for (let i = 0; i < 2; i++)
      box(0.013, 0.015, 1.3, k * (0.527 + i * 0.014), -0.197, -0.102, i ? charcoal : black, 0.006)
    for (let i = 0; i < 5; i++) {
      const x = k * (0.254 + i * 0.048)
      box(0.012, 0.002, 0.001, x, -0.227, -0.644, pale)
    }
  }
}

// Pilot-relative inner canopy in metres. Only the upper shell is present.
// Reflect rays from each eye onto the actual panel atlas, so switching off
// a screen also removes its reflection. No extra scene pass in stereo.
export function canopy(panel: T.Texture, grain: T.Texture, day: { value: number }) {
  const sun = { value: new T.Vector3(-0.6, 0.65, -0.5).normalize() }
  const shell = new T.SphereGeometry(1, 64, 26, 0, Math.PI * 2, 0, Math.PI * 0.52)
  shell.scale(0.647, 0.65, 1.66).translate(0, -0.165, -0.08)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
    uniforms: { panel: { value: panel }, grain: { value: grain }, day, sun },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 local,eye,n,axis;
      void main(){
        local=position;
        n=normal;
        eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        axis=mat3(modelMatrix)*(local-eye);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec3 local,eye,n,axis;
      uniform sampler2D panel,grain;
      uniform float day;
      uniform vec3 sun;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 dir=normalize(local-eye);
        vec3 normal=normalize(n);
        vec3 reflected=reflect(dir,normal);
        float rim=pow(1.-clamp(dot(dir,normal),0.,1.),2.);
        float edge=smoothstep(.18,.79,abs(dir.x)+max(0.,dir.y)*.45);
        float t=(-.665-local.z)/(sign(reflected.z)*max(abs(reflected.z),.001)+.0001);
        vec2 uv=vec2(.5)+(local.xy+t*reflected.xy+vec2(0.,.415))/vec2(1.07,.401);
        vec2 fall=smoothstep(vec2(.0),vec2(.065),min(uv,1.-uv));
        vec3 echo=textureLod(panel,clamp(uv,.0,1.),2.6).rgb*fall.x*fall.y*step(.01,t);
        float alignment=max(0.,dot(normalize(axis),sun));
        float glare=pow(alignment,24.);
        float dust=texture2D(grain,local.xy*vec2(4.,2.)+local.z*.53).r;
        float hair=texture2D(grain,vec2(local.x+.19*local.y,local.y+local.x*local.x*.19)*vec2(.35,9.)).r;
        float glimmer=day*glare*(.55+max(0.,dust-.87)*2.1+max(0.,hair-.87)*1.6);
        float shield=smoothstep(.12,.34,abs(dir.x)+.9*abs(dir.y));
        vec3 tint=mix(vec3(.46,.29,.12),vec3(.086,.237,.272),smoothstep(.0,.54,dir.y));
        vec3 color=tint*day*.18+vec3(1.,.79,.51)*glimmer+echo*(1.1-.22*day);
        float strength=(.022+.086*edge+.17*rim)*day+.17*glimmer+.39*length(echo);
        gl_FragColor=vec4(color,clamp(strength*shield,0.,.26));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(shell, material)
  mesh.name = 'Cockpit canopy reflection'
  mesh.renderOrder = 3
  return { mesh, sun }
}
