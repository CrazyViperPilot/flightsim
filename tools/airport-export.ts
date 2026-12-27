import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { airportBuildings } from '../src/world/buildings'
import { pavement } from '../src/world/pavement'

// Separate the runtime batches at the gaps between hangars. Give each building
// a local pivot in metres at ground level, retaining the simulator's world axes.
function separate(mesh: T.Mesh, groups: T.Group[]) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
  const p = geo.attributes.position
  const buckets = groups.map(() => [] as number[])
  for (let i = 0; i < p.count; i += 3) {
    const group = (j: number) => (p.getX(j) < 0 ? 0 : 1 + Math.round((p.getZ(j) - 420) / 115))
    const k = group(i)
    if (!buckets[k] || k !== group(i + 1) || k !== group(i + 2))
      throw Error('Triangle across airport assemblies')
    buckets[k].push(i, i + 1, i + 2)
  }
  for (const [k, ids] of buckets.entries()) {
    if (!ids.length) continue
    const part = new T.BufferGeometry()
    for (const [key, attr] of Object.entries(geo.attributes)) {
      const a = new Float32Array(ids.length * attr.itemSize)
      for (const [i, index] of ids.entries())
        for (let j = 0; j < attr.itemSize; j++) a[i * attr.itemSize + j] = attr.getComponent(index, j)
      part.setAttribute(key, new T.BufferAttribute(a, attr.itemSize))
    }
    const { x, y, z } = groups[k].position
    part.translate(-x, -y, -z)
    const item = new T.Mesh(part, mesh.material)
    item.name = (k ? 'Bay ' + k : 'Tower') + (part.attributes.color ? ' structure' : ' markings')
    groups[k].add(item)
  }
}

export async function exportModel() {
  const root = new T.Group()
  root.name = 'Viper Airport'
  const ground = new T.Group()
  ground.name = 'Airside'
  pavement(ground)
  const names = ['Runway 18-36', 'Taxiway', 'Exit A', 'Exit B', 'Exit C', 'Apron', 'Taxi markings']
  if (ground.children.length !== names.length) throw Error('Airport layout changed')
  ground.children.forEach((m, i) => (m.name = names[i]))
  root.add(ground)
  const groups = Array.from({ length: 9 }, (_, i) => {
    const g = new T.Group()
    g.name = i ? 'Hangar 0' + i : 'Control tower'
    if (i) g.position.set(254, 20, 420 + (i - 1) * 115)
    else g.position.set(-114, 20, 690)
    return g
  })
  root.add(...groups)
  const buildings = new T.Group()
  airportBuildings(buildings)
  for (const node of buildings.children) {
    if (!node.visible || !(node instanceof T.Mesh)) continue
    if (node instanceof T.InstancedMesh) {
      for (let i = 0; i < node.count; i++) {
        const matrix = new T.Matrix4()
        node.getMatrixAt(i, matrix)
        const door = new T.Mesh(node.geometry, node.material)
        door.name = 'Shutter 0' + (i + 1)
        door.applyMatrix4(matrix)
        door.position.sub(groups[i + 1].position)
        groups[i + 1].add(door)
      }
    } else separate(node, groups)
  }
  const bytes = (await new GLTFExporter().parseAsync(root, {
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
