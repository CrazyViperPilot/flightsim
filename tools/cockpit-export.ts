import { Mesh, ShaderMaterial } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { createCockpit } from '../src/cockpit'
import { sampleState } from '../src/cockpit/inspection'
import { neutral } from '../src/contracts'

// Static inspection copy. Preserve the pivot groups in metres relative to the pilot eye.
// Exclude the view-dependent HUD shader and non-rendered ray targets.
export async function exportModel() {
  const cockpit = createCockpit(true)
  const s = sampleState()
  cockpit.select('attitude')
  cockpit.update(s, { ...neutral(), gear: s.gear, throttle: s.throttle })
  cockpit.flatten()
  cockpit.root.traverse((n) => {
    if (n instanceof Mesh && (n.material instanceof ShaderMaterial || !n.material.visible))
      n.visible = false
  })
  const bytes = (await new GLTFExporter().parseAsync(cockpit.root, {
    binary: true,
    onlyVisible: true,
  })) as ArrayBuffer
  const reader = new FileReader()
  return new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([bytes]))
  })
}
