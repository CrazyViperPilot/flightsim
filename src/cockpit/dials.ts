import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface } from './displays'
import { hidden } from './gauges'
import type { Reading } from './signals'

/** A painted field of the atlas in pixels, origin at the top left. */
export type Cell = { x: number; y: number; w: number; h: number }
export const ink = '#f1efdf'
type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void
/** How a part of the instruments moves. Distances in pixels of the atlas. */
type Motion = {
  /** Turns clockwise about the local origin by this angle. */
  turn?: Reading
  /** Moves the picture under a fixed window, in pixels per unit to the right and down. */
  slide?: [reading: Reading, x: number, y: number]
  /** A lamp: its cells lie side by side, dark first. Lit ones ignore the dimmers. */
  lamp?: Reading
  /** A round face in the unit circle that catches the shadow of this hand. */
  hand?: Reading
  /** Follows the attitude. The local origin is the centre of the ball. */
  ball?: boolean
  /** Lettering of a panel, on the dimmer of the consoles. Otherwise an instrument. */
  plate?: boolean
}

const width = 2048,
  height = 1536
const gutter = 4

/**
 * All instruments with their hands, tapes, counters and lamps in one draw. The
 * scales are painted once and uploaded once. In flight only uniforms change: the
 * vertex shader turns the hands and slides the picture under each window, so no
 * frame uploads a texture or a vertex buffer.
 */
export function instrumentFaces(order: readonly Reading[]) {
  const { g, tex } = surface(width, height, 'Instruments')
  const index = (reading?: Reading) => (reading ? order.indexOf(reading) : -1)
  const pieces: T.BufferGeometry[] = []
  // Lowest free row of the atlas in every column of four pixels.
  const skyline = new Uint16Array(width / gutter)
  g.fillStyle = '#0b0e10'
  g.fillRect(0, 0, width, height)

  /** Reserves a field of the atlas and paints it, clipped to its edges. */
  function cell(w: number, h: number, paint: Paint): Cell {
    const columns = Math.ceil(w / gutter) + 1
    let left = 0,
      top = height
    for (let i = 0; i + columns <= skyline.length; i++) {
      const row = Math.max(...skyline.subarray(i, i + columns))
      if (row < top) [left, top] = [i, row]
    }
    if (top + h > height) throw Error('The instrument atlas is full')
    skyline.fill(top + h + gutter, left, left + columns)
    const field = { x: left * gutter, y: top, w, h }
    g.save()
    g.beginPath()
    g.rect(field.x, field.y, w, h)
    g.clip()
    g.translate(field.x, field.y)
    paint(g, w, h)
    g.restore()
    return field
  }

  /**
   * Adds a part. Its geometry is given around the local origin and `place` puts
   * it into the cockpit. The unit square of its UVs covers the cell.
   */
  function add(geo: T.BufferGeometry, place: T.Matrix4, { x, y, w, h }: Cell, motion: Motion = {}) {
    const part = geo.index ? geo.toNonIndexed() : geo
    const { position, uv } = part.attributes
    const n = position.count
    const pivot = new T.Vector3().setFromMatrixPosition(place)
    const axis = new T.Vector3(0, 0, 1).transformDirection(place)
    const spin = new Float32Array(n * 4),
      axes = new Float32Array(n * 3),
      slide = new Float32Array(n * 4),
      disc = new Float32Array(n * 4)
    const [moves, dx, dy] = motion.lamp ? [motion.lamp, w, 0] : (motion.slide ?? [undefined, 0, 0])
    for (let i = 0; i < n; i++) {
      disc.set([uv.getX(i) * 2 - 1, uv.getY(i) * 2 - 1, index(motion.hand), motion.plate ? 1 : 0], i * 4)
      uv.setXY(i, (x + uv.getX(i) * w) / width, 1 - (y + (1 - uv.getY(i)) * h) / height)
      spin.set([...pivot.toArray(), motion.ball ? -2 : index(motion.turn)], i * 4)
      axis.toArray(axes, i * 3)
      slide.set([index(moves), dx / width, 0 - dy / height, motion.lamp ? 1 : 0], i * 4)
    }
    part.deleteAttribute('normal')
    part.setAttribute('spin', new T.BufferAttribute(spin, 4))
    part.setAttribute('spinAxis', new T.BufferAttribute(axes, 3))
    part.setAttribute('slide', new T.BufferAttribute(slide, 4))
    part.setAttribute('disc', new T.BufferAttribute(disc, 4))
    pieces.push(part.applyMatrix4(place))
  }

  function build(name: string) {
    const values = new Float32Array(order.length)
    const ball = new T.Matrix3()
    const tint = [new T.Color(), new T.Color()]
    const material = new T.MeshBasicMaterial({ map: tex })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        values: { value: values },
        ball: { value: ball },
        tint: { value: tint },
      })
      shader.vertexShader =
        `#define COUNT ${order.length}
        uniform float values[COUNT];uniform mat3 ball;
        attribute vec4 spin,slide,disc;attribute vec3 spinAxis;
        varying vec4 shade;varying vec3 mood;\n` +
        shader.vertexShader
          .replace(
            '#include <uv_vertex>',
            `#include <uv_vertex>
            float moved=slide.x<0.?0.:values[int(slide.x+.5)];
            vMapUv+=moved*slide.yz;
            // Lit lamps, the dimmer and the light on the ball.
            mood=vec3(slide.w*min(1.,moved),disc.w,1.);
            shade=vec4(disc.xy,0.,0.);
            if(disc.z>=0.){ float a=values[int(disc.z+.5)]; shade.zw=vec2(sin(a),cos(a)); }`,
          )
          .replace(
            '#include <begin_vertex>',
            `vec3 transformed=position;
            if(spin.w>=0.){
              float a=values[int(spin.w+.5)];
              vec3 arm=position-spin.xyz;
              // Clockwise for the pilot, whom the axis points to.
              transformed=a>=${hidden.toFixed(1)}?spin.xyz
                :spin.xyz+arm*cos(a)-cross(spinAxis,arm)*sin(a)+spinAxis*dot(spinAxis,arm)*(1.-cos(a));
            }else if(spin.w<-1.5){
              vec3 arm=ball*(position-spin.xyz);
              transformed=spin.xyz+arm;
              mood.z=smoothstep(-.1,1.15,dot(normalize(arm),normalize(spinAxis+vec3(0.,.55,0.))));
            }`,
          )
      shader.fragmentShader =
        'uniform vec3 tint[2];varying vec4 shade;varying vec3 mood;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // Shadow of the hand on its face, offset away from the light.
          vec2 point=shade.xy+vec2(-.024,.045);
          float along=clamp(dot(shade.zw,point),-.16,.8);
          float dark=dot(shade.zw,shade.zw)*(1.-smoothstep(.012,.097,length(point-shade.zw*along)));
          diffuseColor.rgb*=(1.-.72*dark)*mood.z*mix(mood.y>.5?tint[1]:tint[0],vec3(1.),mood.x);`,
        )
    }
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    mesh.name = name
    /** Puts every part where the shader would, for exports that know no shader. */
    function flatten() {
      const { position, uv, spin, spinAxis, slide } = mesh.geometry.attributes
      const pivot = new T.Vector3(),
        arm = new T.Vector3(),
        axis = new T.Vector3()
      for (let i = 0; i < position.count; i++) {
        const turns = spin.getW(i)
        pivot.fromBufferAttribute(spin as T.BufferAttribute, i)
        arm.fromBufferAttribute(position as T.BufferAttribute, i).sub(pivot)
        axis.fromBufferAttribute(spinAxis as T.BufferAttribute, i)
        if (turns >= 0)
          values[turns] >= hidden ? arm.set(0, 0, 0) : arm.applyAxisAngle(axis, 0 - values[turns])
        else if (turns < -1) arm.applyMatrix3(ball)
        arm.add(pivot)
        position.setXYZ(i, arm.x, arm.y, arm.z)
        const moved = slide.getX(i) < 0 ? 0 : values[slide.getX(i)]
        uv.setXY(i, uv.getX(i) + moved * slide.getY(i), uv.getY(i) + moved * slide.getZ(i))
      }
      for (const key of ['spin', 'spinAxis', 'slide', 'disc']) mesh.geometry.deleteAttribute(key)
      mesh.material = new T.MeshBasicMaterial({ map: tex })
    }
    return { mesh, values, ball, tint, flatten }
  }
  return { cell, add, build }
}

/** Centred lettering in the one style of all plates and faces. */
export function text(
  g: CanvasRenderingContext2D,
  words: string,
  x: number,
  y: number,
  size: number,
  color = ink,
  family = 'sans-serif',
) {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `bold ${size}px ${family}`
  g.fillStyle = color
  g.fillText(words, x, y)
}
/** Black, slightly worn metal with a soft edge, drawn with a fixed seed. */
export function worn(g: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const coat = g.createLinearGradient(0, 0, 0, h)
  coat.addColorStop(0, '#2b3133')
  coat.addColorStop(0.1, '#1c2123')
  coat.addColorStop(1, '#131719')
  g.fillStyle = coat
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < (w * h) / 900; i++) {
    const x = w * random(),
      y = h * random(),
      a = 0.5 * random() - 0.25
    const length = 3 + 22 * random() ** 3
    g.strokeStyle = `rgba(190,200,196,${0.05 + 0.15 * random()})`
    g.lineWidth = 0.6 + 0.7 * random()
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + length * Math.cos(a), y + length * Math.sin(a))
    g.stroke()
  }
  // Paint is missing along the edges first.
  for (let i = 0; i < (w + h) / 9; i++) {
    const along = random(),
      side = random()
    const x = side < 0.5 ? w * along : side < 0.75 ? 1 : w - 2
    const y = side < 0.25 ? 1 : side < 0.5 ? h - 2 : h * along
    g.fillStyle = `rgba(176,184,178,${0.2 + 0.4 * random()})`
    g.fillRect(x, y, 1 + 3 * random(), 1 + 2 * random())
  }
}
