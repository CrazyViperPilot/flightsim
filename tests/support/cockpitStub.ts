import { vi } from 'vitest'
import { createCockpit } from '../../src/cockpit'
import { sampleState } from '../../src/cockpit/inspection'
import { neutral } from '../../src/contracts'

/** A flight cockpit without a browser. Its canvases stay empty. */
export function builtCockpit(separateAssemblies = false) {
  const context = new Proxy({} as Record<string, unknown>, {
    get: (own, key: string) =>
      key in own ? own[key] : () => ({ addColorStop() {}, data: new Uint8ClampedArray(4) }),
  })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  const cockpit = createCockpit(separateAssemblies)
  // Puts the grips onto their pivots.
  cockpit.update(sampleState(), neutral(), true)
  vi.unstubAllGlobals()
  return cockpit
}
