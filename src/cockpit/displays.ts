import { mfdBrightness } from './lighting'
import { steps, type Display, type Scene } from './refresh'
import type { Point } from '../missions/valley'
import { paintKeypad, plate as keypadPlate } from './keypad'
import type { Navigation } from './ufc'
import { terrainHeight } from '../world/height'
import { type Avionics, avionics, gearLabel } from './avionics'
import type { Side } from './pages'
import { green, heading, line, oval, paintLabel, screenPages, text, wayTo } from './screens'
import * as T from 'three'
import type { FlightState } from '../contracts'
import type { WeaponHudState } from '../weapons/types'
export function surface(w: number, h: number, name = '') {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  tex.name = name
  return { g, tex }
}
type Context = CanvasRenderingContext2D
type HudScene = { s: FlightState; gate?: Point; weaponHud?: WeaponHudState; nav?: Navigation }
/** Warnings flash in flight time. */
const flash = (s: FlightState) => Math.floor(s.time * 4) % 2 === 0
export function hud(controls: Avionics) {
  const { g, tex } = surface(1024, 768, 'HUD')
  const plane = new T.Mesh(
    new T.PlaneGeometry(0.46, 0.406).translate(0, 0.0305, 0),
    new T.ShaderMaterial({
      uniforms: { intensity: { value: 1 }, displayMap: { value: tex } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `varying vec2 coords;
   #include <common>
   #include <logdepthbuf_pars_vertex>
   void main(){
    vec3 eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
    vec3 ray=position-eye;
    coords=vec2(.5)+ray.xy/(-ray.z)*.81/vec2(.46,.345);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
   }`,
      fragmentShader: `uniform float intensity; uniform sampler2D displayMap;
   varying vec2 coords;
   #include <logdepthbuf_pars_fragment>
   void main(){
    #include <logdepthbuf_fragment>
    if(any(lessThan(coords,vec2(0.)))||any(greaterThan(coords,vec2(1.)))) discard;
    gl_FragColor=texture2D(displayMap,coords);
    // A soft phosphor halo follows the actual strokes and the brightness dial.
    vec2 stepUV=vec2(3./1024.,3./768.);
    float halo=.25*(texture2D(displayMap,coords+stepUV).a+texture2D(displayMap,coords-stepUV).a+
               texture2D(displayMap,coords+vec2(stepUV.x,-stepUV.y)).a+texture2D(displayMap,coords+vec2(-stepUV.x,stepUV.y)).a);
    gl_FragColor.rgb=gl_FragColor.rgb*intensity+vec3(.035,.22,.076)*halo*intensity;
    gl_FragColor.a=max(gl_FragColor.a,halo*.23*intensity);
    #include <colorspace_fragment>
   }`,
    }),
  )
  plane.position.set(0, 0, -0.81)
  plane.renderOrder = 5
  const bearing = new T.Vector3(),
    orientation = new T.Quaternion(),
    angles = new T.Euler()
  function draw({ s, gate, weaponHud, nav }: HudScene) {
    const sw = controls.switches
    if (!sw.hud) return
    g.clearRect(0, 0, 1024, 768)
    g.save()
    const ink = '#8affaa'
    g.lineWidth = 5
    g.strokeStyle = ink
    g.shadowColor = '#061a12'
    g.shadowBlur = 6
    g.shadowOffsetY = 2
    const words = (str: string, x: number, y: number, sz = 37) => text(g, str, x, y, sz, ink)
    const speed = Math.round(s.speed * 1.94384),
      alt = Math.round(s.y * 3.28084)
    for (const [x, str] of [
      [115, String(speed)],
      [909, String(alt)],
    ] as const) {
      g.strokeRect(x - 91, 330, 182, 62)
      words(str, x, 363, 43)
      if (sw.tapes)
        for (let i = -4; i <= 4; i++)
          if (i !== 0) line(g, x - 20, 361 + i * 54, x + (i % 2 ? 7 : 22), 361 + i * 54)
    }
    words('KTS', 115, 85, 30)
    words('ALT FT', 909, 85, 30)
    g.save()
    g.beginPath()
    g.rect(218, 80, 588, 536)
    g.clip()
    g.translate(512, 384)
    g.rotate(-s.roll)
    if (sw.ladder)
      for (let i = -90; i <= 90; i += 5) {
        const y = Math.tan(s.pitch - (i * Math.PI) / 180) * 1803
        if (Math.abs(y) > 322 || Math.abs(s.pitch - (i * Math.PI) / 180) > 1) continue
        g.setLineDash(i < 0 ? [20, 11] : [])
        for (const sign of [-1, 1]) {
          const end = i === 0 ? 257 : 163
          line(g, 60 * sign, y, end * sign, y)
          if (i !== 0) {
            line(g, end * sign, y, end * sign, y + Math.sign(i) * 12)
            words(String(Math.abs(i)), sign * 202, y, 28)
          }
        }
      }
    g.restore()
    const fpy = 384 + Math.tan(s.aoa) * 1803
    oval(g, 512, fpy, 22)
    line(g, 462, fpy, 490, fpy)
    line(g, 534, fpy, 562, fpy)
    line(g, 512, fpy - 22, 512, fpy - 44)
    line(g, 487, 380, 500, 380)
    line(g, 500, 380, 512, 395)
    line(g, 512, 395, 524, 380)
    line(g, 524, 380, 537, 380)
    if (sw.load) words(s.g.toFixed(1) + ' G', 126, 646, 32)
    words(s.gear ? 'GEAR' : s.gearPosition > 0.01 ? 'TRANS' : 'NAV', 910, 646, 32)
    if (sw.compass) {
      for (let i = -5; i <= 5; i++) line(g, 512 + i * 50, 665, 512 + i * 50, 665 + (i % 2 ? 13 : 24))
      words(heading(s) + '°', 512, 730, 40)
    }
    const project = (wx: number, wy: number, wz: number) => {
      orientation.setFromEuler(angles.set(s.pitch, -s.heading, -s.roll, 'YXZ')).invert()
      bearing.set(wx - s.x, wy - s.y, wz - s.z).applyQuaternion(orientation)
      if (bearing.z >= -5) return undefined
      return {
        dx: (bearing.x * 1803) / -bearing.z,
        dy: (-bearing.y * 1803) / -bearing.z,
      }
    }
    if (gate) {
      // Project from world space into the same angular coordinates as the HUD ladder.
      const proj = project(gate[0], gate[1], gate[2])
      if (proj && bearing.z < -15) {
        const scale = Math.max(1, Math.abs(proj.dx) / 258, Math.abs(proj.dy) / 172)
        const x = 512 + proj.dx / scale,
          y = 384 + proj.dy / scale
        g.save()
        g.translate(x, y)
        g.rotate(Math.PI / 4)
        g.strokeStyle = '#7efaff'
        g.strokeRect(-15, -15, 30, 30)
        g.restore()
      }
      const height = Math.round(s.y - terrainHeight(s.x, s.z))
      text(g, 'AGL ' + height + ' M', 512, 603, 34, height > 455 || height < 65 ? '#ffb34e' : ink)
    }
    if (nav?.steer) {
      const { steer } = nav
      words(steer.name.slice(0, 11), 335, 733, 32)
      words(wayTo(steer), 695, 733, 32)
      // Cue on the compass towards the steerpoint, at its end for a wide turn.
      const turn = Math.atan2(Math.sin(steer.bearing - s.heading), Math.cos(steer.bearing - s.heading))
      const cue = 512 + Math.max(-250, Math.min(250, turn * 1803))
      line(g, cue, 660, cue - 10, 642)
      line(g, cue, 660, cue + 10, 642)
      const p = project(steer.x, steer.y ?? 0, steer.z)
      if (p) {
        const scale = Math.max(1, Math.abs(p.dx) / 258, Math.abs(p.dy) / 185)
        const x = 512 + p.dx / scale,
          y = 384 + p.dy / scale
        for (const [a, b] of [
          [-1, 1],
          [1, 1],
        ]) {
          line(g, x + 14 * a, y, x, y - 14 * b)
          line(g, x + 14 * a, y, x, y + 14 * b)
        }
        // Crossed out while it lies outside the glass.
        if (scale > 1) {
          line(g, x - 14, y - 14, x + 14, y + 14)
          line(g, x - 14, y + 14, x + 14, y - 14)
        } else oval(g, x, y, 3, ink)
      }
    }
    if (nav?.ils) {
      const { across, above, name } = nav.ils
      words('ILS ' + name, 335, 646, 26)
      // Fly towards the bars. Full scale is 3° to the side and 1° in height.
      const bar = (angle: number, full: number) => {
        const share = (angle * 180) / Math.PI / full
        g.setLineDash(Math.abs(share) > 1 ? [14, 11] : [])
        return Math.max(-1, Math.min(1, share)) * 105
      }
      if (across !== undefined) {
        const x = 512 - bar(across, 3)
        line(g, x, fpy - 105, x, fpy + 105)
      }
      if (above !== undefined) {
        const y = fpy + bar(above, 1)
        line(g, 407, y, 617, y)
      }
      g.setLineDash([])
    }
    if (nav?.alow || nav?.floor) words(nav.alow ? 'AL ' + nav.alow : 'MSL ' + nav.floor, 905, 608, 26)
    if (nav && (nav.low || nav.bingo) && flash(s)) {
      if (nav.low) text(g, 'ALOW', 512, 248, 46, '#ffb34e')
      if (nav.bingo) text(g, 'BINGO', 512, 300, 46, '#ffb34e')
    }
    if (weaponHud) {
      const amber = '#ffb84d'
      const ammoInk = weaponHud.ammo > 0 ? ink : amber
      text(g, weaponHud.label + ' ' + weaponHud.ammo, 134, 710, 30, ammoInk)
      if (weaponHud.targetsTotal > 0) {
        text(
          g,
          'TGT ' + weaponHud.targetsAlive + '/' + weaponHud.targetsTotal,
          894,
          710,
          28,
          weaponHud.targetsAlive > 0 ? ink : '#7efaff',
        )
      }
      // Subtle target markers in the forward HUD glass
      for (const mk of weaponHud.markers) {
        const p = project(mk.x, mk.y, mk.z)
        if (!p || Math.abs(p.dx) > 275 || Math.abs(p.dy) > 220) continue
        const mx = 512 + p.dx,
          my = 384 + p.dy
        g.save()
        g.strokeStyle = mk.kind === 'drone' ? '#7efaff' : ink
        g.lineWidth = 3
        g.strokeRect(mx - 11, my - 11, 22, 22)
        g.restore()
      }
      if (weaponHud.selected === 'gun') {
        // Gun boresight cross at center
        g.save()
        g.lineWidth = 4
        line(g, 498, 384, 506, 384)
        line(g, 518, 384, 526, 384)
        line(g, 512, 370, 512, 378)
        line(g, 512, 390, 512, 398)
        if (weaponHud.pipper) {
          const p = project(weaponHud.pipper[0], weaponHud.pipper[1], weaponHud.pipper[2])
          if (p) {
            const scale = Math.max(1, Math.abs(p.dx) / 258, Math.abs(p.dy) / 185)
            const px = 512 + p.dx / scale,
              py = 384 + p.dy / scale
            g.strokeStyle = weaponHud.ammo > 0 ? ink : amber
            oval(g, px, py, 28)
            oval(g, px, py, 3, weaponHud.ammo > 0 ? ink : amber)
            line(g, px - 38, py, px - 28, py)
            line(g, px + 28, py, px + 38, py)
            line(g, px, py - 38, px, py - 28)
            line(g, px, py + 28, px, py + 38)
            if (weaponHud.pipperRange !== undefined) {
              const rTxt =
                weaponHud.pipperRange >= 1000
                  ? (weaponHud.pipperRange / 1000).toFixed(1) + 'K'
                  : Math.round(weaponHud.pipperRange) + 'M'
              text(g, rTxt, px, py + 52, 24, ink)
            }
          }
        }
        g.restore()
      } else if (weaponHud.selected === 'aim9x') {
        g.save()
        // AIM-9X seeker FOV circle
        g.setLineDash([14, 12])
        g.lineWidth = 3
        g.strokeStyle = weaponHud.ammo > 0 ? ink : amber
        oval(g, 512, 384, 150)
        g.setLineDash([])
        if (weaponHud.ammo <= 0) {
          text(g, 'NO MSL', 512, 210, 34, amber)
        } else if (weaponHud.lockPosition) {
          const p = project(
            weaponHud.lockPosition[0],
            weaponHud.lockPosition[1],
            weaponHud.lockPosition[2],
          )
          if (p) {
            const scale = Math.max(1, Math.abs(p.dx) / 258, Math.abs(p.dy) / 185)
            const lx = 512 + p.dx / scale,
              ly = 384 + p.dy / scale
            g.save()
            g.translate(lx, ly)
            g.rotate(Math.PI / 4)
            g.lineWidth = 4
            g.strokeStyle = weaponHud.shoot ? '#ffdf6b' : weaponHud.locked ? ink : amber
            if (!weaponHud.locked) g.setLineDash([8, 6])
            g.strokeRect(-18, -18, 36, 36)
            if (weaponHud.locked) g.strokeRect(-26, -26, 52, 52)
            g.restore()
            if (weaponHud.lockRange !== undefined) {
              const distText =
                weaponHud.lockRange >= 1000
                  ? (weaponHud.lockRange / 1000).toFixed(1) + ' KM'
                  : Math.round(weaponHud.lockRange) + ' M'
              text(g, distText, lx, ly + 48, 26, weaponHud.shoot ? '#ffdf6b' : ink)
            }
          }
          if (weaponHud.shoot) text(g, 'SHOOT', 512, 198, 38, '#ffdf6b')
          else if (weaponHud.locked) text(g, 'LOCK', 512, 198, 32, ink)
          else text(g, 'ACQ', 512, 198, 30, amber)
        }
        g.restore()
      }
    }
    if (s.airbrake) words('SPD BRK', 510, 94)
    if (s.aoa > 0.35 && !s.grounded) words('AOA', 510, 145)
    g.restore()
    tex.needsUpdate = true
  }
  // Angles to a quarter of a pixel at 1,803 px per radian, text as written.
  const angle = (radians: number) => steps(radians, 1 / 7200)
  const display: Display<HudScene> = {
    interval: 0.033,
    settings() {
      const { hud, ladder, tapes, compass, load } = controls.switches
      return hud ? [ladder, tapes, compass, load].join() : ''
    },
    content({ s, gate, weaponHud, nav }) {
      if (!controls.switches.hud) return ''
      const view = [s.speed * 1.94384, s.y * 3.28084].map(Math.round)
      view.push(angle(s.pitch), angle(s.roll), angle(s.aoa), angle(s.heading))
      const flags = [s.g.toFixed(1), s.gear, s.gearPosition > 0.01, s.airbrake, s.grounded]
      // Markers on the ground shift with every metre flown past them.
      const marks = gate || weaponHud ? JSON.stringify([s.x, s.y, s.z, gate, weaponHud]) : ''
      const entries =
        nav && (nav.steer || nav.ils || nav.alow || nav.floor || nav.bingoAt)
          ? JSON.stringify([nav, (nav.low || nav.bingo) && flash(s)])
          : ''
      return view.join() + flags.join() + marks + entries
    },
    paint: draw,
  }
  /** Power and brightness follow the switches without a new picture. */
  function refresh() {
    plane.visible = controls.switches.hud
    plane.material.uniforms.intensity.value = [0.08, 0.22, 0.44, 0.69, 1][controls.dials.hudLevel]
  }
  return { plane, display, refresh }
}

// The panel atlas is 2048 × 768 px for 1.07 × 0.401 m. It holds what stays the
// same in flight. Each live display has a canvas of its own in the same scale,
// given here as left, top, width and height in atlas pixels. A margin of the
// surrounding bezel belongs to each canvas and every corner lies on a multiple
// of 32, so the first five mipmaps are those of one large atlas.
export const atlas = [2048, 768] as const
export const screens = {
  leftScreen: [96, 96, 512, 512],
  rightScreen: [1440, 96, 512, 512],
} as const
export type Screens = Record<keyof typeof screens, T.Texture>

const vec = (values: readonly number[]) => `vec${values.length}(${values.map((v) => v + '.').join()})`
/**
 * GLSL for everything that shows the panel. `pick` is run with the sampler, the
 * coordinates and the rectangle of the live display at `p`, in atlas pixels.
 */
export const screenShader = `
uniform sampler2D ${Object.keys(screens).join()};
const vec2 atlasSize=${vec(atlas)};
vec2 atlasPoint(vec2 uv){ return vec2(uv.x,1.-uv.y)*atlasSize; }
bool within(vec2 p,vec4 r){
  return all(lessThan(abs(p-r.xy-.5*r.zw),.5*r.zw-vec2(12.,8.)));
}
vec2 screenPoint(vec2 p,vec4 r){
  vec2 q=(p-r.xy)/r.zw;
  return vec2(q.x,1.-q.y);
}
`
export const screenRect = (name: keyof Screens) => vec(screens[name])
export const pickScreen = (pick: (sampler: string, rect: string) => string) =>
  Object.entries(screens)
    .map(([name, rect]) => `if(within(p,${vec(rect)})){ ${pick(name, vec(rect))} }`)
    .join('\n      else ')

/** Middle and rim of the glowing glass by contrast. */
const backlight = [
  ['#2c5147', '#1a302b'],
  ['#1d3e35', '#0d1f1b'],
  ['#102c26', '#03100e'],
  ['#081a16', '#010706'],
  ['#020907', '#000202'],
] as const

export function cluster() {
  const panel = surface(...atlas, 'Panel')
  const base = surface(...atlas).g
  const live = {
    leftScreen: surface(512, 512, 'Left MFD'),
    rightScreen: surface(512, 512, 'Right MFD'),
  }
  const { g } = panel
  const rect = (
    c: Context,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string | CanvasGradient,
    r = 5,
  ) => {
    c.fillStyle = fill
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  rect(base, 0, 0, 2048, 768, '#8b938e')
  for (const cx of [353, 1695]) {
    rect(base, cx - 339, 4, 678, 695, '#090d0d', 25)
    rect(base, cx - 247, 97, 494, 505, '#080c0f')
  }
  paintKeypad(base)
  const controls = avionics()
  const pages = screenPages(controls)
  function paintPanel() {
    const sw = controls.switches
    g.drawImage(base.canvas, 0, 0)
    if (controls.night) {
      g.fillStyle = 'rgba(0,7,13,0.73)'
      g.fillRect(0, 0, 2048, 768)
      if (sw.keys) {
        g.save()
        g.drawImage(base.canvas, ...keypadPlate, ...keypadPlate)
        g.globalCompositeOperation = 'multiply'
        g.fillStyle = sw.panel ? '#91ebbc' : '#425951'
        g.fillRect(...keypadPlate)
        g.restore()
      }
    }
    if (!sw.keys) {
      g.fillStyle = 'rgba(3,8,12,.82)'
      g.fillRect(...keypadPlate)
    }
    panel.tex.needsUpdate = true
  }
  const glass = [-237, -242, 474, 484] as const
  /** Every page draws from the middle of the glass, here in atlas pixels. */
  const middle = { left: [353, 349], right: [1695, 349] } as const
  function screen(side: Side): Display<Scene> {
    const { mfd, switches } = controls
    const name = side === 'left' ? 'leftScreen' : 'rightScreen'
    const [x, y, w, h] = screens[name]
    const [cx, cy] = middle[side]
    const { g, tex } = live[name]
    const back = surface(512, 512).g
    for (const c of [g, back]) c.translate(cx - x, cy - y)
    const page = () => pages[mfd.menu(side) ? 'menu' : mfd.page(side)]
    const powered = () => (side === 'left' ? switches.leftMfd : switches.rightMfd)
    const state = () => [controls.night, switches.filter, mfd.signature(side)].join()
    /** Content stays inside the phosphor. Long labels must never reach the bezel. */
    const clip = (c: Context) => {
      c.save()
      c.beginPath()
      c.rect(...glass)
      c.clip()
      c.lineWidth = 3
    }
    // Bezel, phosphor, softkeys and the fixed part of the page, repainted with
    // their settings only.
    function plate(scene: Scene) {
      back.drawImage(panel.g.canvas, x, y, w, h, x - cx, y - cy, w, h)
      if (!powered()) {
        back.fillStyle = '#020708'
        back.fillRect(...glass)
        return
      }
      clip(back)
      const field = back.createRadialGradient(0, -4, 20, 0, -4, 345)
      const [inner, rim] = backlight[mfd.contrast(side)]
      field.addColorStop(0, inner)
      field.addColorStop(1, rim)
      back.fillStyle = field
      back.fillRect(...glass)
      page().frame?.(back, scene, side)
      for (const key of mfd.keys(side)) paintLabel(back, key)
      back.restore()
    }
    let painted = ''
    return {
      interval: 0.095,
      settings: state,
      content: (scene) => (powered() ? page().content(scene, side) : ''),
      paint(scene) {
        const wanted = state()
        if (painted !== wanted) {
          painted = wanted
          plate(scene)
        }
        g.drawImage(back.canvas, x - cx, y - cy)
        tex.needsUpdate = true
        if (!powered()) return
        clip(g)
        page().paint(g, scene, side)
        if (switches.filter) {
          g.globalCompositeOperation = 'multiply'
          g.fillStyle = '#61ff91'
          g.fillRect(...glass)
          g.globalCompositeOperation = 'source-over'
        }
        g.globalAlpha = 1 - mfdBrightness[mfd.brightness(side)]
        g.fillStyle = '#020708'
        g.fillRect(...glass)
        g.restore()
      },
    }
  }
  /** In the order of painting: the live displays copy the bezel from the panel. */
  const displays: Display<Scene>[] = [
    {
      interval: Infinity,
      settings() {
        const { keys, panel } = controls.switches
        return [keys, controls.night, controls.night && keys && panel].join()
      },
      content: () => '',
      paint: paintPanel,
    },
    screen('left'),
    screen('right'),
  ]
  const textures: Screens = {
    leftScreen: live.leftScreen.tex,
    rightScreen: live.rightScreen.tex,
  }
  /** Copies the live displays onto the panel for exports, which know one texture. */
  function flatten() {
    for (const key of ['leftScreen', 'rightScreen'] as const)
      panel.g.drawImage(live[key].g.canvas, screens[key][0], screens[key][1])
    panel.tex.needsUpdate = true
  }
  return { tex: panel.tex, screens: textures, displays, controls, flatten }
}
