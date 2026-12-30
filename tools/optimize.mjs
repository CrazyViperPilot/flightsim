import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import { validateBytes } from 'gltf-validator'
import { readFile } from 'node:fs/promises'
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
async function verify(file) {
  const bytes = await readFile(file)
  const report = await validateBytes(new Uint8Array(bytes))
  console.log(
    file,
    bytes.length,
    'bytes,',
    report.issues.numErrors,
    'errors,',
    report.issues.numWarnings,
    'warnings',
  )
  if (report.issues.numErrors || report.issues.numWarnings)
    throw Error(JSON.stringify(report.issues.messages.slice(0, 4)))
  const doc = await io.read(file)
  const nodes = doc
    .getRoot()
    .listNodes()
    .map((node) => node.getName())
  for (const name of [
    'Fuselage',
    'Fuselage MCID inlet',
    'Fuselage Canopy glass',
    'Fuselage Flight suit',
    'Fuselage Visor',
    'Fuselage IFF array',
    'Block 50 tail base',
    'Stabilizer_L',
    'Stabilizer_R',
    'Flaperon_L',
    'Flaperon_R',
    'Rudder',
    'Speedbrake_L',
    'Speedbrake_R',
    'LowerBrake_L',
    'LowerBrake_R',
    'Nozzle',
    'NoseGear',
    'RightMainGear',
    'LeftMainGear',
    'OuterDoor_L',
    'OuterDoor_R',
    ...['L', 'R', 'N'].flatMap((tag) => ['Door_', 'Wheel_', 'Piston_'].map((prefix) => prefix + tag)),
  ]) {
    if (!nodes.includes(name)) throw Error('Missing component ' + name)
  }
  const root = doc.getRoot()
  const { min, max } = getBounds(root.listScenes()[0])
  const size = max.map((n, i) => n - min[i])
  const primitives = root.listMeshes().flatMap((m) => m.listPrimitives())
  const nozzleParts = primitives.filter((p) => p.listTargets().length)
  if (nozzleParts.length !== 4 || nozzleParts.some((p) => !p.listTargets()[0].getAttribute('POSITION')))
    throw Error('Missing nozzle morph targets')
  const triangles = primitives.reduce(
    (t, p) => t + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3,
    0,
  )
  const atlas = primitives
    .find((p) => p.getAttribute('TEXCOORD_0'))
    ?.getMaterial()
    ?.getBaseColorTexture()
  console.log(
    'XYZ (m)',
    size.map((n) => n.toFixed(3)),
    triangles,
    'triangles, atlas',
    atlas?.getSize(),
  )
  if (size.some((n, i) => !Number.isFinite(n) || n < [9.7, 4.45, 14.8][i] || n > [10.3, 5.2, 15.3][i]))
    throw Error('Airframe bounds')
  if (triangles >= 55000 || !triangles) throw Error('Triangle budget')
  if (atlas?.getMimeType() !== 'image/png' || atlas.getSize()?.join('x') !== '2048x2048')
    throw Error('Missing UV atlas')
  const paint = primitives.filter((p) => p.getMaterial()?.getBaseColorTexture() === atlas)
  for (const p of paint) {
    const material = p.getMaterial()
    const normal = material.getNormalTexture()
    const orm = material.getMetallicRoughnessTexture()
    if (
      !p.getAttribute('TANGENT') ||
      normal?.getSize()?.join('x') !== '1024x1024' ||
      orm?.getSize()?.join('x') !== '1024x1024' ||
      orm !== material.getOcclusionTexture()
    )
      throw Error('Airframe material is missing tangents, normal or packed ORM data')
  }
  return doc
}
if (process.argv.includes('--export')) {
  const doc = await verify('.cache/f16-raw.glb')
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write('public/f16.glb', doc)
}
await verify('public/f16.glb')
