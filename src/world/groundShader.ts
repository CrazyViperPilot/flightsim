/**
 * Compile-time terrain shader variant for Germany.
 *
 * - `'full'`: untouched desktop shader (bit-identical GLSL across all profiles).
 * - `'lite'`: WebXR slim variant enabled via `#define GROUND_LITE` at compile time
 *   (no per-pixel branching between variants; desktop-only samplers/loops compiled out).
 */
export type GroundVariant = 'full' | 'lite'

/**
 * Selects the terrain shader variant. Desktop always uses `'full'`.
 * WebXR uses `'lite'` unless `?ground=full` is present in the URL query string.
 */
export function groundVariant(
  xr: boolean,
  search = typeof location !== 'undefined' ? location.search : '',
): GroundVariant {
  if (!xr) return 'full'
  return new URLSearchParams(search).get('ground') === 'full' ? 'full' : 'lite'
}

/** Distinct Three.js program cache key so both variants compile into separate programs. */
export function terrainProgramKey(variant: GroundVariant): string {
  return variant === 'lite' ? 'germany-ground-lite' : 'germany-ground-full'
}

/** Compile-time GLSL prefix prepended to the terrain fragment shader. */
export function groundShaderPrefix(variant: GroundVariant): string {
  return variant === 'lite' ? '#define GROUND_LITE\n' : ''
}

/**
 * Resolves `#ifdef GROUND_LITE` / `#ifndef GROUND_LITE` / `#else` / `#endif`
 * blocks in a GLSL source string while preserving all other preprocessor
 * directives verbatim. Used by unit tests to inspect each compiled variant.
 */
export function preprocessGroundVariant(source: string, variant: GroundVariant): string {
  const isLite = variant === 'lite'
  type Frame = { kind: 'ground' | 'other'; active: boolean; matched: boolean }
  const stack: Frame[] = []
  const out: string[] = []
  const emitting = () => stack.every((f) => f.kind === 'other' || f.active)

  for (const line of source.split('\n')) {
    const trimmed = line.trim()
    if (trimmed === '#ifdef GROUND_LITE' || trimmed === '#ifndef GROUND_LITE') {
      const want = trimmed === '#ifdef GROUND_LITE' ? isLite : !isLite
      const parentActive = emitting()
      stack.push({ kind: 'ground', active: parentActive && want, matched: want })
      continue
    }
    if (/^#if(?:n?def)?\b/.test(trimmed)) {
      stack.push({ kind: 'other', active: true, matched: true })
      if (emitting()) out.push(line)
      continue
    }
    if (trimmed === '#else') {
      const top = stack.at(-1)
      if (!top) throw Error('Unmatched #else in GLSL')
      if (top.kind === 'ground') {
        const parentActive = stack.slice(0, -1).every((f) => f.kind === 'other' || f.active)
        top.active = parentActive && !top.matched
        top.matched = true
        continue
      }
      if (emitting()) out.push(line)
      continue
    }
    if (trimmed === '#endif') {
      const top = stack.pop()
      if (!top) throw Error('Unmatched #endif in GLSL')
      if (top.kind === 'ground') continue
      if (emitting()) out.push(line)
      continue
    }
    if (emitting()) out.push(line)
  }
  if (stack.length !== 0) throw Error('Unclosed preprocessor block in GLSL')
  return out.join('\n')
}
