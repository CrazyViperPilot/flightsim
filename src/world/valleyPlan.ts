import { bridge, roadEnd } from './bridgeLayout'
import { clearOfCorridor, hash, noise, riverAxis } from './height'

// Layout of the training valley as pure functions of the position in metres,
// X east, -Z north. `valleyPlan` at the end is the same layout for the terrain
// shader. Change both together: trees, hedges and dust follow the functions,
// the painted ground follows the shader.

const { abs, floor, hypot, max, min, sin } = Math
const clamp = (v: number) => max(0, min(1, v))
export function smoothstep(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** The river rises here, further south the valley floor is open. */
export const spring = -2100
/** West, east, north and south limits of areas without crops, woods and hedges. */
const airfield = [-640, 410, -2100, 1560] as const
const approach = [-400, 400, 1500, 8400] as const
const range = [-390, -40, -3510, -3130] as const
const inside = (x: number, z: number, [w, e, n, s]: readonly number[], margin = 0) =>
  x > w - margin && x < e + margin && z > n - margin && z < s + margin

/** Distance to the middle of the river, across its course, signed towards the east. */
export function riverOffset(x: number, z: number) {
  const slope = (riverAxis(z + 4) - riverAxis(z - 4)) / 8
  return (x - riverAxis(z)) / hypot(1, slope)
}
export function riverHalfWidth(z: number) {
  // The river wells up in a short funnel instead of a straight cut.
  const rise = smoothstep(spring, spring - 420, z)
  return rise * (29 + 7 * sin(z * 0.005) + 2.5 * sin(z * 0.0131 + 1))
}

/** Nothing but short grass grows here: runway, approach, village, targets, bridge. */
export function openGround(x: number, z: number, margin = 0) {
  return (
    inside(x, z, airfield, margin) ||
    inside(x, z, approach, margin) ||
    inside(x, z, range, margin) ||
    (abs(z - bridge.z) < bridge.halfWidth + 16 + margin && abs(x - bridge.x) < roadEnd + 20 + margin) ||
    (z < spring && !clearOfCorridor(x, z))
  )
}

export type Edge = 'hedge' | 'track' | 'verge'
export interface Plot {
  /** Same value all over the plot, decides about crop and furrows. */
  seed: number
  /** Distance to the closest boundary in metres. */
  edge: number
  kind: Edge
}

const firstColumn = 190
const columnWidth = 165
/** Strips stop here even where the ground stays level. */
const reach = 1480
const columnStart = (i: number, side: number) =>
  i < 0 ? 0 : firstColumn + i * columnWidth + 70 * (hash(i, 31 + side) - 0.5)
const kindOf = (h: number): Edge => (h < 0.42 ? 'hedge' : h < 0.6 ? 'track' : 'verge')

// Strips along the river, each cut into plots of its own length. The cuts are
// tilted and offset, so they meet the next strip anywhere, as grown fields do.
export function plotAt(x: number, z: number): Plot | undefined {
  const u = x - riverAxis(min(z, spring))
  const side = u < 0 ? 1 : 0
  let a = abs(u)
  const wander = 20 * sin(z * 0.0037 + 1.3 + 2 * side) + 8 * sin(z * 0.0113)
  a += wander * clamp((a - 180) / 150)
  if (a > reach || (z < airfield[3] && a < firstColumn) || inside(x, z, airfield) || inside(x, z, range))
    return
  let i = a < firstColumn ? -1 : floor((a - firstColumn) / columnWidth)
  if (a < columnStart(i, side)) i--
  else if (a >= columnStart(i + 1, side)) i++
  const west = columnStart(i, side),
    east = columnStart(i + 1, side)
  const column = 2 * i + side
  const v = z + 0.12 * u + 14 * sin(u * 0.008)
  const length = 135 + 165 * hash(column, 11)
  const cut = (j: number) =>
    (j + 0.5 * (hash(column, j + 400) - 0.5)) * length +
    0.34 * (hash(column, j + 800) - 0.5) * (a - 0.5 * (west + east))
  let j = floor(v / length)
  if (v < cut(j)) j--
  else if (v >= cut(j + 1)) j++
  const strip = floor(v / 520)
  const sides = [a - west, east - a, v - cut(j), cut(j + 1) - v]
  const edge = min(...sides)
  const n = sides.indexOf(edge)
  const key =
    n < 2 ? hash(2 * (i + n) + side, strip + 90000) : hash(column, j + n - 2 + 170000)
  return { seed: hash(column, j + 50000), edge, kind: kindOf(key) }
}
/** Plots with this seed are pasture, without furrows or dust. */
export const pasture = (seed: number) => seed > 0.78

// Share of closed woodland from 0 to 1. `steep` is 1 - normal.y of the slope.
// Whole hillsides with glades above the fields, small groves between them.
export function woodland(x: number, z: number, height: number, steep: number) {
  if (height < 22 && openGround(x, z, 40)) return 0
  if (openGround(x, z, 12)) return 0
  const broad = 0.64 * noise(x / 1150 + 7.3, z / 1150 - 3.1) + 0.36 * noise(x / 370, z / 370 + 11)
  const limit = 1060 + 320 * (noise(x / 610 - 5, z / 610) - 0.5)
  const level = 1 - smoothstep(34, 62, height)
  let density = smoothstep(0.28 + 0.42 * level, 0.4 + 0.4 * level, broad)
  density *= 1 - smoothstep(limit - 190, limit + 60, height)
  density *= 1 - smoothstep(0.36, 0.5, steep)
  density *= smoothstep(8, 18, height)
  // Keep the strip beside the river road open.
  if (z < spring) density *= smoothstep(195, 235, abs(x - riverAxis(z)))
  return density
}

/** Share of trees on the banks, in loose clumps between gravel and meadow. */
export function bankTrees(x: number, z: number) {
  if (z > spring - 60 || z < -13700 || !clearOfCorridor(x, z)) return 0
  const d = abs(x - riverAxis(z))
  return d > 142 ? 0 : 0.42 * smoothstep(0.42, 0.72, noise(x / 74, z / 74))
}

/** Colour-coded picture of crops and water for the low pass effects. */
export function surfacePaint(x: number, z: number, height: number): readonly number[] | undefined {
  if (z < spring && abs(riverOffset(x, z)) < riverHalfWidth(z)) return [27, 78, 97, 255]
  if (height > 36) return
  const plot = plotAt(x, z)
  if (!plot || pasture(plot.seed) || plot.edge < 4) return
  return plot.seed < 0.2
    ? [126, 92, 58, 160]
    : plot.seed < 0.5
      ? [176, 148, 84, 160]
      : [122, 134, 70, 160]
}

/** GLSL: `plan` fills seed, edge, kind (0 hedge, 1 track, 2 verge) and the furrow coordinate. */
export const valleyPlan = /* glsl */ `
  float planHash(int x,int z){
    uint n=(uint(x)*1597334677u)^(uint(z)*3812015801u);
    n=(n^(n>>16))*73244475u;
    return float(n^(n>>16))/4294967296.;
  }
  float riverAt(float z){
    float rise=clamp((-z-2100.)/2200.,0.,1.);
    return -sin(z*.00093)*450.*rise*rise*(3.-2.*rise)+sin(z*.003)*86.;
  }
  float riverHalf(float z){
    return smoothstep(0.,420.,-z-2100.)*(29.+7.*sin(z*.005)+2.5*sin(z*.0131+1.));
  }
  float columnAt(int i,int side){
    return i<0?0.:190.+float(i)*165.+70.*(planHash(i,31+side)-.5);
  }
  float cutAt(int column,int j,float length_,float across){
    return (float(j)+.5*(planHash(column,j+400)-.5))*length_+.34*(planHash(column,j+800)-.5)*across;
  }
  // False outside the strips of fields.
  bool plan(vec2 m,out float seed,out float edge,out float kind,out vec2 furrows){
    float u=m.x-riverAt(min(m.y,-2100.));
    int side=u<0.?1:0;
    float a=abs(u);
    a+=(20.*sin(m.y*.0037+1.3+2.*float(side))+8.*sin(m.y*.0113))*clamp((a-180.)/150.,0.,1.);
    bool field=m.x>-640.&&m.x<410.&&m.y>-2100.&&m.y<1560.;
    bool targets=m.x>-390.&&m.x<-40.&&m.y>-3510.&&m.y<-3130.;
    if(a>1480.||(m.y<1560.&&a<190.)||field||targets) return false;
    int i=a<190.?-1:int(floor((a-190.)/165.));
    if(a<columnAt(i,side)) i--;
    else if(a>=columnAt(i+1,side)) i++;
    float west=columnAt(i,side), east=columnAt(i+1,side);
    int column=2*i+side;
    float v=m.y+.12*u+14.*sin(u*.008);
    float span=135.+165.*planHash(column,11), across=a-.5*(west+east);
    int j=int(floor(v/span));
    if(v<cutAt(column,j,span,across)) j--;
    else if(v>=cutAt(column,j+1,span,across)) j++;
    vec4 d=vec4(a-west,east-a,v-cutAt(column,j,span,across),cutAt(column,j+1,span,across)-v);
    edge=min(min(d.x,d.y),min(d.z,d.w));
    float key;
    if(edge==d.x) key=planHash(column,int(floor(v/520.))+90000);
    else if(edge==d.y) key=planHash(column+2,int(floor(v/520.))+90000);
    else if(edge==d.z) key=planHash(column,j+170000);
    else key=planHash(column,j+170001);
    kind=key<.42?0.:key<.6?1.:2.;
    seed=planHash(column,j+50000);
    furrows=fract(seed*7.)>.4?vec2(a,v):vec2(v,a);
    return true;
  }
`
