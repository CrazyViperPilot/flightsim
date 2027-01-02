import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  groundShaderPrefix,
  groundVariant,
  preprocessGroundVariant,
  terrainProgramKey,
} from '../src/world/groundShader'

const readShader = (name: string) =>
  readFileSync(resolve(process.cwd(), 'src/world', name), 'utf8')

const countTextureCalls = (glsl: string) =>
  (glsl.match(/\btexture(?:2D|Lod|Grad)\s*\(/g) ?? []).length

/** Extracts the body of an `if (<condition>) { ... }` block (shallowest match). */
function extractIfBlock(glsl: string, headerPattern: RegExp): string {
  const match = headerPattern.exec(glsl)
  if (!match) return ''
  const open = glsl.indexOf('{', match.index + match[0].length - 1)
  if (open < 0) return ''
  let depth = 0
  for (let i = open; i < glsl.length; i++) {
    if (glsl[i] === '{') depth++
    else if (glsl[i] === '}') {
      depth--
      if (depth === 0) return glsl.slice(open + 1, i)
    }
  }
  return ''
}

describe('groundVariant URL and WebXR selection', () => {
  it('always selects full on desktop regardless of query parameters', () => {
    expect(groundVariant(false, '')).toBe('full')
    expect(groundVariant(false, '?ground=full')).toBe('full')
    expect(groundVariant(false, '?ground=lite')).toBe('full')
    expect(groundVariant(false, '?mission=germany&start=berlin')).toBe('full')
  })

  it('selects lite in WebXR by default and allows ?ground=full override', () => {
    expect(groundVariant(true, '')).toBe('lite')
    expect(groundVariant(true, '?mission=germany&start=berlin')).toBe('lite')
    expect(groundVariant(true, '?ground=lite')).toBe('lite')
    expect(groundVariant(true, '?ground=full')).toBe('full')
    expect(groundVariant(true, '?mission=germany&ground=full&start=koenigssee')).toBe('full')
  })

  it('uses distinct compile-time program cache keys and defines', () => {
    expect(terrainProgramKey('full')).not.toBe(terrainProgramKey('lite'))
    expect(groundShaderPrefix('full')).toBe('')
    expect(groundShaderPrefix('lite')).toContain('#define GROUND_LITE')
  })
})

describe('compile-time GROUND_LITE shader variant', () => {
  const countryside = readShader('countryside.glsl')
  const coast = readShader('coast.glsl')
  const water = readShader('water.glsl')

  const fullCountry = preprocessGroundVariant(countryside, 'full')
  const liteCountry = preprocessGroundVariant(countryside, 'lite')
  const fullCoast = preprocessGroundVariant(coast, 'full')
  const liteCoast = preprocessGroundVariant(coast, 'lite')
  const fullWater = preprocessGroundVariant(water, 'full')
  const liteWater = preprocessGroundVariant(water, 'lite')

  it('preserves the desktop full shader features intact', () => {
    expect(fullCountry).toContain('gardenActive')
    expect(fullCountry).toContain('rockDetail')
    expect(fullCountry).toContain('plotMap')
    expect(fullCountry).toContain('gardenMap')
    expect(fullWater).toContain('detailedWater')
    expect(fullWater).toContain('reliefMap')
    expect(fullWater).toContain('skylineMap')
    expect(fullCoast).toContain('textureLod(coastMap,coastUV,2.4)')
  })

  it('compiles out desktop-only branches and samplers in the WebXR lite variant', () => {
    expect(liteCountry).not.toContain('gardenActive')
    expect(liteCountry).not.toContain('gardenMap')
    expect(liteCountry).not.toContain('rockDetail')
    expect(liteCountry).not.toContain('plotMap')
    expect(liteWater).not.toContain('detailedWater')
    expect(liteWater).not.toContain('reliefMap')
    expect(liteWater).not.toContain('skylineMap')
  })

  it('cuts total static and per-surface texture lookups to at most half of the full VR shader', () => {
    // Baseline full VR shader (with simple=true, excluding desktop-only branches):
    // 1 (#include <map_fragment>) + 18 in countryside + 1 (cloudShadow) = 20 unconditional.
    // Plus 3 in water = 23 over inland water, plus 3 in coast = 26 on the coast.
    const liteFadeBlock = extractIfBlock(liteCountry, /if\s*\(\s*fade\s*>\s*\.001\s*\)\s*\{/)
    const liteNearBlock = extractIfBlock(liteCountry, /if\s*\(\s*nearDetail\s*>\s*\.001\s*\)\s*\{/)
    const liteAlpineBlock = extractIfBlock(liteCountry, /if\s*\(\s*alpine\s*>\s*\.001\s*\)\s*\{/)
    const liteShadowBlock = extractIfBlock(liteCountry, /if\s*\(\s*abs\(treeUV\.x-\.5\)\s*<\s*\.498/)
    const liteTownBlock = extractIfBlock(liteCountry, /if\s*\(\s*town\s*>\s*\.06\s*\)\s*\{/)
    const liteNightBlock = extractIfBlock(liteCountry, /if\s*\(\s*nightLevel\s*>\s*\.01/)

    expect(liteFadeBlock.length).toBeGreaterThan(100)
    expect(liteNearBlock.length).toBeGreaterThan(10)
    expect(liteAlpineBlock.length).toBeGreaterThan(100)
    expect(liteShadowBlock.length).toBeGreaterThan(10)
    expect(liteTownBlock.length).toBeGreaterThan(100)
    expect(liteNightBlock.length).toBeGreaterThan(50)

    const totalLiteCountry = countTextureCalls(liteCountry)
    const fadeCalls = countTextureCalls(liteFadeBlock)
    const nearCalls = countTextureCalls(liteNearBlock)
    const alpineCalls = countTextureCalls(liteAlpineBlock)
    const shadowCalls = countTextureCalls(liteShadowBlock)
    const townCalls = countTextureCalls(liteTownBlock)
    const nightCalls = countTextureCalls(liteNightBlock)
    const waterCalls = countTextureCalls(liteWater)
    const coastCalls = countTextureCalls(liteCoast)

    // Base lookups outside fade/alpine: map_fragment (1) + detailMap + cropMap = 3.
    const baseOutsideFade = 1 + (totalLiteCountry - fadeCalls - alpineCalls)
    expect(baseOutsideFade).toBe(3)
    // Town gardens and night lights use procedural hashing with 0 texture fetches.
    expect(townCalls).toBe(0)
    expect(nightCalls).toBe(0)
    // Water adds at most 1 waveMap fetch, coast at most 2 coastMap fetches.
    expect(waterCalls).toBeLessThanOrEqual(1)
    expect(coastCalls).toBeLessThanOrEqual(2)

    // Per-surface daytime totals (+1 for cloudShadow):
    const farDay = baseOutsideFade + 1 // <= 4 vs 20
    const midFieldDay = baseOutsideFade + (fadeCalls - nearCalls - shadowCalls) + 1 // <= 7 vs 20
    const nearFieldDay = baseOutsideFade + fadeCalls + 1 // <= 9 vs 20
    const forestNearDay = baseOutsideFade + (fadeCalls - nearCalls) + 1 // <= 8 vs 20
    const townNearDay = baseOutsideFade + (fadeCalls - nearCalls) + 1 // <= 8 vs 20
    const alpineNearDay = baseOutsideFade + (fadeCalls - nearCalls) + alpineCalls + 1 // <= 9 vs 20
    const waterNearDay = baseOutsideFade + (fadeCalls - nearCalls) + waterCalls + 1 // <= 9 vs 23
    const coastNearDay = baseOutsideFade + (fadeCalls - nearCalls) + waterCalls + coastCalls + 1 // <= 11 vs 26

    expect(farDay).toBeLessThanOrEqual(5)
    expect(midFieldDay).toBeLessThanOrEqual(8)
    expect(nearFieldDay).toBeLessThanOrEqual(10)
    expect(forestNearDay).toBeLessThanOrEqual(10)
    expect(townNearDay).toBeLessThanOrEqual(10)
    expect(alpineNearDay).toBeLessThanOrEqual(10)
    expect(waterNearDay).toBeLessThanOrEqual(11)
    expect(coastNearDay).toBeLessThanOrEqual(13)
  })

  it('keeps fields, roads, rivers, forests, towns, night lights, and road wetness in lite', () => {
    expect(liteCountry).toContain('cropMap')
    expect(liteCountry).toContain('smoothstep(.04,.77,road)')
    expect(liteCountry).toContain('smoothstep(.06,.84,town)')
    expect(liteCountry).toContain('leaves')
    expect(liteCountry).toContain('totalEmissiveRadiance')
    expect(liteCountry).toContain('wetness*road*region')
    expect(liteWater).toContain('waveMap')
    expect(liteWater).toContain('totalEmissiveRadiance')
  })
})
