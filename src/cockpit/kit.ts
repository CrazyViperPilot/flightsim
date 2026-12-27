import type * as T from 'three'

/** In metres from pilot eye, local +Y up, -Z forward. Static parts are batched by material. */
export interface CockpitKit {
  part(
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    m: T.Material,
    rx?: number,
    ry?: number,
    rz?: number,
  ): void
  box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    m: T.Material,
    r?: number,
    angle?: number,
  ): void
  black: T.Material
  metal: T.Material
  charcoal: T.Material
  pale: T.Material
  red: T.Material
}
