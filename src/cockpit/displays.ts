import { mfdBrightness } from './lighting'
import { steps, type Display, type Scene } from './refresh'
import { locationHint } from '../world/germany'
import type { Point } from '../missions/valley'
import { offset, paintChart, terrainChart } from './movingMap'
import { paintKeypad, plate as keypadPlate } from './keypad'
import type { Navigation } from './ufc'
import { terrainHeight } from '../world/height'
import { type Avionics, avionics, commands, gearLabel, runwaySymbol } from './avionics'
import * as T from 'three'
import type { FlightState, ControlInput } from '../contracts'
import type { WeaponHudState } from '../weapons/types'
export const green = '#85ff9c'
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
function text(g: Context, s: string, x: number, y: number, size: number, color = '#e1e2d5') {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.font = 'bold ' + size + 'px monospace'
  g.fillText(s, x, y)
}
function line(g: Context, x: number, y: number, x2: number, y2: number) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x2, y2)
  g.stroke()
}
function oval(g: Context, x: number, y: number, r: number, fill?: string) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  } else g.stroke()
}
function heading(s: FlightState) {
  return ((Math.round((s.heading * 180) / Math.PI) + 360) % 360).toString().padStart(3, '0')
}
type HudScene = { s: FlightState; gate?: Point; weaponHud?: WeaponHudState; nav?: Navigation }
/** Warnings flash in flight time. */
const flash = (s: FlightState) => Math.floor(s.time * 4) % 2 === 0
/** Course in degrees and distance of a steerpoint. */
const wayTo = ({ bearing, miles }: { bearing: number; miles: number }) =>
  String((Math.round((bearing * 180) / Math.PI) + 360) % 360).padStart(3, '0') +
  '° ' +
  miles.toFixed(1) +
  'NM'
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

export function cluster() {
  const panel = surface(...atlas, 'Panel')
  const base = surface(...atlas).g
  const live = {
    leftScreen: surface(512, 512, 'Left MFD'),
    rightScreen: surface(512, 512, 'Right MFD'),
  }
  // Every canvas is painted in atlas pixels.
  for (const key of ['leftScreen', 'rightScreen'] as const)
    live[key].g.translate(-screens[key][0], -screens[key][1])
  let g = panel.g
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
  const map = terrainChart()
  const t = (str: string, x: number, y: number, sz = 26, ink = green) => text(g, str, x, y, sz, ink)
  const white = '#e5ffec',
    cyan = '#75e6fa',
    amber = '#ffca64'
  function drawNavigation({ s, gate, germany, nav }: Scene) {
    const sw = controls.switches
    const runway = runwaySymbol(s, controls.range)
    t('HSD', 177, 135, 28, white)
    t(controls.range + ' NM', 510, 135, 26, cyan)
    t(heading(s) + '°', 353, 135, 28)
    g.save()
    g.translate(353, 333)
    if (sw.grid) {
      g.save()
      g.beginPath()
      g.arc(0, 0, 151, 0, Math.PI * 2)
      g.clip()
      g.rotate(controls.northUp ? 0 : -s.heading)
      paintChart(g, map, s, controls.range, gate, germany)
      g.restore()
    }
    g.strokeStyle = '#509a79'
    oval(g, 0, 0, 151)
    g.setLineDash([6, 8])
    oval(g, 0, 0, 75.5)
    g.setLineDash([])
    g.rotate(controls.northUp ? 0 : -s.heading)
    for (let i = 0; i < 36; i++) {
      g.strokeStyle = green
      line(g, 0, -151, 0, i % 3 ? -144 : -137)
      if (i % 3 === 0) t(i % 9 ? String(i) : 'NESW'[i / 9], 0, -121, 21, i % 9 ? green : cyan)
      g.rotate(Math.PI / 18)
    }
    if (sw.runway && !germany) {
      const rx = runway.x * 151,
        ry = runway.y * 151
      g.strokeStyle = amber
      g.setLineDash([6, 6])
      line(g, 0, 0, rx, ry)
      g.setLineDash([])
      if (runway.offScale) oval(g, rx, ry, 9)
      else {
        const half = Math.max(8, (151 * 1500) / (1852 * controls.range))
        rect(g, rx - 5, ry - half, 10, 2 * half, amber, 1)
      }
    }
    if (nav?.steer) {
      // Steerpoint, held on the edge of the scope beyond the selected range.
      const [x, y] = offset(s, nav.steer.x, nav.steer.z, controls.range)
      const scale = Math.max(1, Math.hypot(x, y) / 151)
      const [u, v] = [x / scale, y / scale]
      g.strokeStyle = white
      g.lineWidth = 3
      line(g, 0, 0, u, v)
      oval(g, u, v, 9, '#061d28')
      oval(g, u, v, 9)
      if (scale === 1) oval(g, u, v, 3, white)
    }
    if (controls.northUp) g.rotate(s.heading)
    g.strokeStyle = white
    g.lineWidth = 5
    line(g, 0, 16, 0, -20)
    line(g, -19, -2, 19, -2)
    line(g, -7, 11, 7, 11)
    g.restore()
    if (nav?.steer) t(nav.steer.name.slice(0, 11) + '  ' + wayTo(nav.steer), 353, 517, 21, white)
    else if (germany) t(locationHint(s), 353, 517, 20, amber)
    else if (sw.runway)
      t(
        'RWY 36   ' + runway.distance.toFixed(1) + ' NM' + (runway.offScale ? '  OUT' : ''),
        353,
        517,
        24,
        amber,
      )
  }
  function drawPage(s: FlightState, c: ControlInput) {
    const page = controls.page
    if (page === 'engine') {
      t('ENGINE  /  FUEL', 1695, 136, 26, white)
      for (const [i, [msg, val]] of (
        [
          ['N2', s.rpm],
          ['FUEL', s.fuel],
          ['THR', s.throttle],
        ] as const
      ).entries()) {
        const y = 191 + i * 85
        const ink = i === 1 && val < 0.15 ? amber : green
        t(msg, 1540, y, 26, cyan)
        t(Math.round(val * 100) + ' %', 1844, y, 28, ink)
        for (let j = 0; j < 25; j++)
          rect(g, 1500 + j * 16, y + 22, 12, 19, j < Math.round(val * 25) ? ink : '#274e44', 1)
      }
      t('AOA ' + (s.aoa * 57.296).toFixed(1) + '°    ' + s.g.toFixed(1) + ' G', 1695, 452)
      t(gearLabel(s.gearPosition) + '    ' + (c.assist ? 'ASSIST' : 'MANUAL'), 1695, 505, 25, white)
    } else if (page === 'attitude') {
      t('ATTITUDE   ' + heading(s) + '°', 1695, 136, 26, white)
      g.save()
      g.translate(1695, 328)
      oval(g, 0, 0, 151, '#0e4363')
      g.clip()
      g.rotate(-s.roll)
      g.translate(0, s.pitch * 286.48)
      g.fillStyle = '#704531'
      g.fillRect(-160, 0, 320, 660)
      g.strokeStyle = white
      for (let deg = -90; deg <= 90; deg += 5) {
        const y = -deg * 5
        const width = deg === 0 ? 165 : deg % 10 ? 24 : 60
        line(g, -width, y, width, y)
        if (deg && deg % 10 === 0) t(String(deg), 90, y, 21, white)
      }
      g.restore()
      g.strokeStyle = amber
      g.lineWidth = 7
      for (const sign of [-1, 1]) {
        line(g, 1695 + 25 * sign, 328, 1695 + 85 * sign, 328)
        line(g, 1695 + 25 * sign, 328, 1695 + 25 * sign, 343)
      }
      oval(g, 1695, 328, 5, amber)
      t(
        Math.round(s.speed * 1.94384) + ' KT    ' + Math.round(s.y * 3.28084) + ' FT',
        1695,
        513,
        25,
        white,
      )
    } else {
      t('SYSTEMS', 1695, 136, 26, white)
      for (const [i, [name, val]] of systems(s, c).entries()) {
        const y = 196 + 58 * i
        t(name, 1569, y, 25, cyan)
        t(val, 1816, y, 26, val === 'TRANSIT' ? amber : green)
      }
    }
  }
  const systems = (s: FlightState, c: ControlInput) => [
    ['GEAR', gearLabel(s.gearPosition).replace('GEAR ', '')],
    ['SPD BRK', Math.round(s.brakePosition * 100) + ' %'],
    ['BRAKES', c.brakes ? 'ON' : 'OFF'],
    ['ASSIST', c.assist ? 'ON' : 'OFF'],
    ['NWS', Math.round((s.noseSteer * 180) / Math.PI) + '°'],
    ['LOAD', s.g.toFixed(2) + ' G'],
  ]
  // What a page shows, to a quarter of a pixel or the last digit.
  function navigationContent({ s, gate, germany, nav }: Scene) {
    const { grid, runway } = controls.switches
    const metres = (1852 * controls.range) / 151 / 4
    return [
      heading(s),
      steps(s.heading, 1 / 600),
      !!germany,
      grid && gate?.join(),
      (grid || nav?.steer || (runway && !germany)) && [steps(s.x, metres), steps(s.z, metres)].join(),
      nav?.steer && nav.steer.number + wayTo(nav.steer),
      germany ? locationHint(s) : runway && runwaySymbol(s, controls.range).distance.toFixed(1),
    ].join()
  }
  function pageContent({ s, c }: Scene) {
    const gear = gearLabel(s.gearPosition)
    if (controls.page === 'engine')
      return [
        ...[s.rpm, s.fuel, s.throttle].flatMap((v) => [Math.round(v * 100), Math.round(v * 25)]),
        s.fuel < 0.15,
        (s.aoa * 57.296).toFixed(1),
        s.g.toFixed(1),
        gear,
        c.assist,
      ].join()
    if (controls.page === 'attitude')
      return [
        heading(s),
        steps(s.roll, 1 / 600),
        steps(s.pitch, 1 / 1146),
        Math.round(s.speed * 1.94384),
        Math.round(s.y * 3.28084),
      ].join()
    return systems(s, c).join()
  }
  function paintPanel() {
    const sw = controls.switches
    g = panel.g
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
  // Bezel, phosphor and softkeys of a screen, repainted with its settings only.
  function plate(cx: number) {
    const sw = controls.switches
    const left = cx === 353
    const [x, y, w, h] = left ? screens.leftScreen : screens.rightScreen
    g.drawImage(panel.g.canvas, x, y, w, h, x, y, w, h)
    if (!(left ? sw.leftMfd : sw.rightMfd)) {
      g.fillStyle = '#020708'
      g.fillRect(cx - 237, 107, 474, 484)
      return
    }
    g.save()
    g.beginPath()
    g.rect(cx - 237, 107, 474, 484)
    g.clip()
    const field = g.createRadialGradient(cx, 345, 20, cx, 345, 345)
    field.addColorStop(0, '#102c26')
    field.addColorStop(1, '#03100e')
    g.fillStyle = field
    g.fillRect(cx - 237, 107, 474, 484)
    g.lineWidth = 3
    g.strokeStyle = '#22493f'
    if (!left && sw.grid)
      for (let i = 0; i < 9; i++) {
        line(g, cx - 200 + i * 50, 154, cx - 200 + i * 50, 536)
        line(g, cx - 220, 161 + i * 47, cx + 220, 161 + i * 47)
      }
    const labels = left
      ? ['RNG −', controls.northUp ? 'N UP' : 'HDG UP', 'RNG +']
      : ['ENG', 'ADI', 'SYS']
    labels.forEach((v, i) => {
      const x = cx + (i - 1) * 176
      const lit = !left && commands[1][i] === controls.page
      rect(g, x - 58, 544, 116, 43, lit ? '#85ff9c' : '#18382d', 4)
      t(v, x, 567, 25, lit ? '#082719' : green)
    })
    g.restore()
  }
  function screen(
    key: 'leftScreen' | 'rightScreen',
    settings: () => string,
    content: (scene: Scene) => string,
    draw: (scene: Scene) => void,
  ): Display<Scene> {
    const left = key === 'leftScreen'
    const cx = left ? 353 : 1695
    const [x, y] = screens[key]
    const back = surface(512, 512).g
    back.translate(-x, -y)
    const powered = () => (left ? controls.switches.leftMfd : controls.switches.rightMfd)
    const state = () =>
      [
        controls.night,
        powered() && [controls.switches.filter, controls.dials.mfdLevel, settings()].join(),
      ].join()
    let painted = ''
    return {
      interval: 0.095,
      settings: state,
      content: (scene) => (powered() ? content(scene) : ''),
      paint(scene) {
        if (painted !== state()) {
          painted = state()
          g = back
          plate(cx)
        }
        g = live[key].g
        g.drawImage(back.canvas, x, y)
        live[key].tex.needsUpdate = true
        if (!powered()) return
        // Clip page content to the phosphor. Long labels must never reach the bezel.
        g.save()
        g.beginPath()
        g.rect(cx - 237, 107, 474, 484)
        g.clip()
        g.lineWidth = 3
        draw(scene)
        if (controls.switches.filter) {
          g.globalCompositeOperation = 'multiply'
          g.fillStyle = '#61ff91'
          g.fillRect(cx - 237, 107, 474, 484)
          g.globalCompositeOperation = 'source-over'
        }
        g.globalAlpha = 1 - mfdBrightness[controls.dials.mfdLevel]
        g.fillStyle = '#020708'
        g.fillRect(cx - 237, 107, 474, 484)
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
    screen(
      'leftScreen',
      () => [controls.range, controls.northUp, controls.switches.grid, controls.switches.runway].join(),
      navigationContent,
      drawNavigation,
    ),
    screen(
      'rightScreen',
      () => [controls.page, controls.switches.grid].join(),
      pageContent,
      ({ s, c }) => drawPage(s, c),
    ),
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
