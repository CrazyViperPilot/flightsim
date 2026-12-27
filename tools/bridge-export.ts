import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { createBridge } from '../src/world/bridge'
import { bridge } from '../src/world/bridgeLayout'

// Authoring origin on the valley floor directly below the centre of the deck.
export async function exportModel() {
  const mesh = createBridge()
  mesh.geometry.translate(-bridge.x, -bridge.ground, -bridge.z)
  const data = (await new GLTFExporter().parseAsync(mesh, { binary: true })) as ArrayBuffer
  const bytes = new Uint8Array(data)
  let encoded = ''
  for (let i = 0; i < bytes.length; i += 8192)
    encoded += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(encoded)
}
