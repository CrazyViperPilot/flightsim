import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as T from 'three'
import { readFileSync } from 'node:fs'
import { lampAttenuation, runwayLayer } from '../src/world/runwayLayer'
import { powerLines, wireFade } from '../src/world/powerLines'
import { airports } from '../src/world/airports'
import { landscapes } from '../src/world/germany'

beforeEach(() => {
  vi.stubGlobal('document', {
    createElement() {
      const canvas = { width: 0, height: 0 }
      const context = new Proxy({} as Record<string, unknown>, {
        get: (own, key: string) => {
          if (key in own) return own[key]
          if (key === 'canvas') return canvas
          if (key === 'getImageData')
            return (_x: number, _y: number, w: number, h: number) => ({
              data: new Uint8ClampedArray(w * h * 4),
            })
          if (key === 'createRadialGradient') return () => ({ addColorStop() {} })
          return () => {}
        },
      })
      return Object.assign(canvas, { getContext: () => context })
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

it('Pistenlampen · werden mit der Entfernung kleiner und schwächer, bleiben im Nachtanflug erkennbar', () => {
  const near = lampAttenuation(200, false)
  expect(near.size).toBeCloseTo(1, 3)
  expect(near.alpha).toBeCloseTo(1, 3)

  const distances = [250, 800, 1500, 3000, 6000, 12000]
  for (let i = 1; i < distances.length; i++) {
    const prev = lampAttenuation(distances[i - 1], false)
    const curr = lampAttenuation(distances[i], false)
    expect(curr.size).toBeLessThan(prev.size)
    expect(curr.alpha).toBeLessThan(prev.alpha)
  }

  // At typical 3–10 km night approach, lamps stay clearly visible without full-size additive blowout.
  const mid = lampAttenuation(3000, false)
  expect(mid.size).toBeLessThan(0.7)
  expect(mid.size).toBeGreaterThan(0.35)
  expect(mid.alpha).toBeLessThan(0.7)
  expect(mid.alpha).toBeGreaterThan(0.35)

  const far = lampAttenuation(12000, false)
  expect(far.size).toBeLessThan(0.5)
  expect(far.size).toBeGreaterThan(0.25)
  expect(far.alpha).toBeLessThan(0.45)
  expect(far.alpha).toBeGreaterThan(0.2)

  // Secondary lamps fade out completely in the distance to avoid solid white bars.
  expect(lampAttenuation(1000, true).alpha).toBeGreaterThan(0.6)
  expect(lampAttenuation(2800, true).alpha).toBeLessThan(lampAttenuation(2800, false).alpha)
  expect(lampAttenuation(4500, true).alpha).toBe(0)
})

it('Pistenlampen · keine zusätzlichen Renderaufrufe und Shader-Entfernungsdämpfung je Strip', () => {
  const parent = new T.Group()
  const layer = runwayLayer(parent)
  const { start, finish } = airports.EDDM.strips[0]
  const x = (start[0] + finish[0]) / 2,
    z = (start[1] + finish[1]) / 2
  layer.refresh(x, z)
  expect(parent.children.length).toBeGreaterThan(0)

  const points = parent.children.flatMap((group) =>
    group.children.filter((obj): obj is T.Points => obj instanceof T.Points),
  )
  // Exactly one runway-lamp Points draw call per runway strip of EDDM (2 strips).
  expect(points).toHaveLength(airports.EDDM.strips.length)

  for (const p of points) {
    const pos = p.geometry.getAttribute('position')
    const tier = p.geometry.getAttribute('aTier')
    expect(tier).toBeDefined()
    expect(tier.count).toBe(pos.count)
    const values = Array.from(tier.array as Float32Array)
    expect(values.some((v) => v === 0)).toBe(true)
    expect(values.some((v) => v === 1)).toBe(true)

    const mat = p.material as T.PointsMaterial
    expect(mat.customProgramCacheKey()).not.toBe('')
    const shader = {
      vertexShader: T.ShaderLib.points.vertexShader,
      fragmentShader: T.ShaderLib.points.fragmentShader,
      uniforms: {},
    }
    mat.onBeforeCompile(shader as unknown as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer)
    expect(shader.vertexShader).toContain('aTier')
    expect(shader.vertexShader).toContain('vLampFade')
    expect(shader.fragmentShader).toContain('vLampFade')
  }
})

it('Leitungsseile · blenden zwischen 1,5 und 3 km weich aus, Masten bleiben unverändert', () => {
  expect(wireFade(0)).toBe(1)
  expect(wireFade(1500)).toBe(1)
  expect(wireFade(2000)).toBeGreaterThan(0.5)
  expect(wireFade(2000)).toBeLessThan(1)
  expect(wireFade(2250)).toBeCloseTo(0.5, 5)
  expect(wireFade(2600)).toBeGreaterThan(0)
  expect(wireFade(2600)).toBeLessThan(0.5)
  expect(wireFade(3000)).toBe(0)
  expect(wireFade(5000)).toBe(0)

  const grid = JSON.parse(readFileSync('public/germany/grid.json', 'utf8'))
  const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)
  const [x, z] = landscapes['Freileitung · Börde']
  const parent = new T.Group()
  const lines = powerLines(parent, grid, heights, () => true)
  lines.refresh(x, z)

  // Exactly two draw calls: towers (InstancedMesh) and wires (LineSegments).
  expect(parent.children).toHaveLength(2)
  const towers = parent.children.find((c) => c instanceof T.InstancedMesh) as T.InstancedMesh
  const wires = parent.children.find((c) => c instanceof T.LineSegments) as T.LineSegments
  expect(towers).toBeDefined()
  expect(wires).toBeDefined()
  expect(towers.visible).toBe(true)
  expect(towers.count).toBeGreaterThan(0)
  expect(wires.visible).toBe(true)

  // Towers stay standard MeshLambertMaterial without wire distance fade.
  expect((towers.material as T.Material).customProgramCacheKey()).toBe(
    new T.MeshLambertMaterial().customProgramCacheKey(),
  )

  // Wires inject 1500..3000 m smooth fade without extra draw calls.
  const wireMat = wires.material as T.LineBasicMaterial
  expect(wireMat.customProgramCacheKey()).not.toBe(new T.LineBasicMaterial().customProgramCacheKey())
  const shader = {
    vertexShader: T.ShaderLib.basic.vertexShader,
    fragmentShader: T.ShaderLib.basic.fragmentShader,
    uniforms: {},
  }
  wireMat.onBeforeCompile(
    shader as unknown as T.WebGLProgramParametersWithUniforms,
    {} as T.WebGLRenderer,
  )
  expect(shader.vertexShader).toContain('vWireFade')
  expect(shader.vertexShader).toContain('1500.0')
  expect(shader.vertexShader).toContain('3000.0')
  expect(shader.fragmentShader).toContain('vWireFade')
})
