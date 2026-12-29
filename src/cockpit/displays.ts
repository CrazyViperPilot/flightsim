import { locationHint } from '../world/germany'
import type { Point } from '../missions/valley'
import { paintChart, terrainChart } from './movingMap'
import { terrainHeight } from '../world/height'
import { type Avionics, avionics, commands, gearLabel, runwaySymbol } from './avionics'
import * as T from 'three'
import type { FlightState, ControlInput } from '../contracts'
export const green = '#85ff9c'
export function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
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
export function hud(controls: Avionics) {
  const { g, tex } = surface(1024, 768)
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
  function draw(s: FlightState, gate?: Point) {
    const sw = controls.switches
    plane.visible = sw.hud
    if (!sw.hud) return
    plane.material.uniforms.intensity.value = [0.08, 0.22, 0.44, 0.69, 1][controls.dials.hudLevel]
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
    if (gate) {
      // Project from world space into the same angular coordinates as the HUD ladder.
      orientation.setFromEuler(angles.set(s.pitch, -s.heading, -s.roll, 'YXZ')).invert()
      bearing.set(gate[0] - s.x, gate[1] - s.y, gate[2] - s.z).applyQuaternion(orientation)
      if (bearing.z < -15) {
        const dx = (bearing.x * 1803) / -bearing.z,
          dy = (-bearing.y * 1803) / -bearing.z
        const scale = Math.max(1, Math.abs(dx) / 258, Math.abs(dy) / 172)
        const x = 512 + dx / scale,
          y = 384 + dy / scale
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
    if (s.airbrake) words('SPD BRK', 510, 94)
    if (s.aoa > 0.35 && !s.grounded) words('AOA', 510, 145)
    g.restore()
    tex.needsUpdate = true
  }
  return { plane, draw }
}
export function cluster() {
  const { g, tex } = surface(2048, 768)
  const base = surface(2048, 768).g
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
  const key = (x: number, y: number, w: number, h: number, label: string) => {
    rect(base, x - 3, y - 3, w + 6, h + 9, '#080e10')
    rect(base, x, y, w, h, '#67757b')
    const cap = base.createLinearGradient(x, y, x, y + h)
    cap.addColorStop(0, '#475354')
    cap.addColorStop(0.24, '#2d3638')
    cap.addColorStop(1, '#192023')
    rect(base, x, y + 4, w, h - 4, cap)
    text(base, label, x + w / 2, y + h / 2 + 3, Math.min(24, w * 0.25))
  }
  rect(base, 0, 0, 2048, 768, '#242f34')
  for (const cx of [353, 1695]) {
    rect(base, cx - 339, 4, 678, 695, '#090d0d', 25)
    rect(base, cx - 329, 13, 658, 675, '#41494b', 20)
    rect(base, cx - 321, 21, 642, 658, '#1c2325', 16)
    rect(base, cx - 247, 97, 494, 505, '#080c0f')
    for (const sx of [-292, 292])
      for (const sy of [55, 639]) {
        oval(base, cx + sx, sy, 21, '#060709')
        oval(base, cx + sx, sy, 16, '#626b6d')
        base.lineWidth = 5
        base.strokeStyle = '#171d1e'
        line(base, cx + sx - 8, sy - 8, cx + sx + 8, sy + 8)
      }
  }
  rect(base, 706, 8, 636, 440, '#10181a', 16)
  for (const [i, t] of ['COM 1', 'COM 2', 'IFF', 'LIST', 'A-A', 'A-G'].entries())
    key(720 + i * 102, 27, 90, 58, t)
  const labels = [
    '1 T-ILS',
    '2 ALOW',
    '3',
    '4 STPT',
    '5 CRUS',
    '6 TIME',
    '7 MARK',
    '8 FIX',
    '9 A-CAL',
    'RCL',
    '0 M-SEL',
    'ENTR',
  ]
  labels.forEach((v, i) => key(832 + (i % 3) * 130, 108 + Math.floor(i / 3) * 78, 119, 63, v))
  for (const x of [772, 1274])
    for (let i = 0; i < 2; i++) {
      const y = 159 + i * 162
      oval(base, x, y, 45, '#050807')
      oval(base, x, y, 37, '#535f60')
      for (let n = -4; n <= 4; n++) rect(base, x - 30, y + n * 6, 60, 3, '#222728')
      text(base, x < 900 ? (i ? 'BRT' : 'SYM') : i ? 'DEPR' : 'CONT', x, y + 65, 22)
    }
  const controls = avionics()
  const map = terrainChart()
  function display(s: FlightState, c: ControlInput, gate?: Point, germany?: HTMLImageElement) {
    const sw = controls.switches
    g.drawImage(base.canvas, 0, 0)
    if (controls.night) {
      g.fillStyle = 'rgba(0,7,13,0.73)'
      g.fillRect(0, 0, 2048, 768)
      if (sw.keys) {
        g.save()
        g.drawImage(base.canvas, 706, 8, 636, 440, 706, 8, 636, 440)
        g.globalCompositeOperation = 'multiply'
        g.fillStyle = controls.switches.panel ? '#91ebbc' : '#425951'
        g.fillRect(706, 8, 636, 440)
        g.restore()
      }
    }
    g.lineWidth = 3
    const t = (str: string, x: number, y: number, sz = 26, ink = green) => text(g, str, x, y, sz, ink)
    const white = '#e5ffec',
      cyan = '#75e6fa',
      amber = '#ffca64'
    const page = controls.page
    for (const cx of [353, 1695]) {
      const field = g.createRadialGradient(cx, 345, 20, cx, 345, 345)
      field.addColorStop(0, '#102c26')
      field.addColorStop(1, '#03100e')
      g.fillStyle = field
      g.fillRect(cx - 237, 107, 474, 484)
      g.strokeStyle = '#22493f'
      const left = cx === 353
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
        const lit = !left && commands[1][i] === page
        rect(g, x - 58, 544, 116, 43, lit ? '#85ff9c' : '#18382d', 4)
        t(v, x, 567, 25, lit ? '#082719' : green)
      })
    }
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
    if (controls.northUp) g.rotate(s.heading)
    g.strokeStyle = white
    g.lineWidth = 5
    line(g, 0, 16, 0, -20)
    line(g, -19, -2, 19, -2)
    line(g, -7, 11, 7, 11)
    g.restore()
    if (germany) t(locationHint(s), 353, 517, 20, amber)
    else if (sw.runway)
      t(
        'RWY 36   ' + runway.distance.toFixed(1) + ' NM' + (runway.offScale ? '  OUT' : ''),
        353,
        517,
        24,
        amber,
      )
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
      const readings = [
        ['GEAR', gearLabel(s.gearPosition).replace('GEAR ', '')],
        ['SPD BRK', Math.round(s.brakePosition * 100) + ' %'],
        ['BRAKES', c.brakes ? 'ON' : 'OFF'],
        ['ASSIST', c.assist ? 'ON' : 'OFF'],
        ['NWS', Math.round((s.noseSteer * 180) / Math.PI) + '°'],
        ['LOAD', s.g.toFixed(2) + ' G'],
      ]
      for (const [i, [name, val]] of readings.entries()) {
        const y = 196 + 58 * i
        t(name, 1569, y, 25, cyan)
        t(val, 1816, y, 26, val === 'TRANSIT' ? amber : green)
      }
    }
    g.lineWidth = 3
    for (const [i, v] of [s.speed * 1.944, s.y * 3.281, s.verticalSpeed * 196.85].entries()) {
      const x = 815 + 210 * i
      oval(g, x, 580, 105, '#0c1012')
      oval(g, x, 580, 92, '#182326')
      g.save()
      g.translate(x, 580)
      g.strokeStyle = '#ddd'
      g.lineWidth = 4
      for (let n = 0; n < 40; n++) {
        line(g, 0, -88, 0, n % 5 ? -80 : -73)
        g.rotate(Math.PI / 20)
      }
      const angle =
        i === 2
          ? clamp(v / 6000, -1, 1) * 2.65 - Math.PI / 2
          : i === 0
            ? clamp(v / 800, 0, 1) * 5.3 - 2.65
            : (v / 1000) * 2 * Math.PI
      g.rotate(angle)
      g.lineWidth = 6
      line(g, 0, 0, 0, -72)
      g.restore()
      oval(g, x, 580, 9, '#b3bcb4')
      rect(g, x - 57, 592, 114, 34, '#070909')
      t(String(Math.round(v)), x, 610, 24, '#fff')
      t(['TAS · KT', 'ALT · FT', 'VSI · FPM'][i], x, 704, 23, '#ddd')
    }
    // Dim only the two phosphor areas, keeping their bezels independent.
    for (const [i, cx] of [353, 1695].entries()) {
      g.save()
      if (sw.filter) {
        g.globalCompositeOperation = 'multiply'
        g.fillStyle = '#61ff91'
        g.fillRect(cx - 237, 107, 474, 484)
        g.globalCompositeOperation = 'source-over'
      }
      const powered = i ? sw.rightMfd : sw.leftMfd
      g.globalAlpha = powered ? [0.76, 0.57, 0.34, 0.17, 0][controls.dials.mfdLevel] : 1
      g.fillStyle = '#020708'
      g.fillRect(cx - 237, 107, 474, 484)
      g.restore()
    }
    if (!sw.keys) {
      g.fillStyle = 'rgba(3,8,12,.82)'
      g.fillRect(706, 8, 636, 440)
    }
    if (controls.night || !sw.gauges) {
      g.save()
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = sw.gauges ? '#ffbf74' : '#494f54'
      g.fillRect(706, 450, 636, 270)
      g.restore()
    }
    tex.needsUpdate = true
  }
  return { tex, display, controls }
}
const clamp = T.MathUtils.clamp
