import * as T from 'three'
import { hash } from './height'
import { airportCodes, airports, axis, type Strip } from './airports'

// Long axis toward local -Z. Thresholds, centre markings and aiming points
// are schematic. The length and width follow the projected runway endpoints.
function paint({ low, high, width }: Strip, length: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 4096
  const g = canvas.getContext('2d')!
  g.scale(canvas.width / width, canvas.height / length)
  g.fillStyle = '#41454b'
  g.fillRect(0, 0, width, length)
  // Asphalt panels and faint paired tyre marks near both touchdown zones.
  for (let y = 0; y < length; y += 14) {
    for (let x = 0; x < width; x += 8) {
      g.fillStyle = 'rgba(0,0,0,' + 0.11 * hash(x, y) + ')'
      g.fillRect(x, y, 8, 14)
    }
  }
  g.fillStyle = '#eeeedd'
  g.fillRect(0.7, 0, 0.7, length)
  g.fillRect(width - 1.4, 0, 0.7, length)
  for (let y = 155; y < length - 190; y += 60) g.fillRect(width / 2 - 0.55, y, 1.1, 30)
  for (const name of [low, high]) {
    for (let i = 0; i < 80; i++) {
      const offset = (hash(i, 1) - 0.5) * 8
      const y = length - 210 - hash(i, 2) * 420
      g.fillStyle = 'rgba(17,17,20,.14)'
      for (const side of [-1, 1])
        g.fillRect(width / 2 + offset + side * 3, y, 0.45, 70 + hash(i, 3) * 230)
    }
    g.fillStyle = '#eeeedd'
    const n = Math.floor(width / 4)
    for (let i = 0; i < n; i++)
      g.fillRect(2 + (i * (width - 3)) / n, length - 50, ((width - 4) / n) * 0.6, 42)
    for (const x of [width * 0.17, width * 0.72]) g.fillRect(x, length - 335, width * 0.11, 45)
    g.save()
    g.translate(width / 2, length - 102)
    g.scale(1, 2.7)
    g.textAlign = 'center'
    g.font = 'bold 15px sans-serif'
    g.fillText(name, 0, 0, width * 0.75)
    g.restore()
    g.translate(width, length)
    g.rotate(Math.PI)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

export function runwayLayer(parent: T.Object3D) {
  // Only allocate textures near a field, and release them on departure.
  const active = new Map<Strip, T.Mesh<T.PlaneGeometry, T.MeshLambertMaterial>>()
  return (east: number, south: number) => {
    for (const code of airportCodes) {
      const field = airports[code]
      for (const strip of field.strips) {
        const { start, finish, width } = strip
        const x = (start[0] + finish[0]) / 2 - east,
          z = (start[1] + finish[1]) / 2 - south
        let surface = active.get(strip)
        if (x * x + z * z > 22000 ** 2) {
          if (surface) {
            surface.removeFromParent()
            surface.geometry.dispose()
            surface.material.map?.dispose()
            surface.material.dispose()
            active.delete(strip)
          }
          continue
        }
        if (!surface) {
          const { length, heading } = axis(strip)
          const geometry = new T.PlaneGeometry(width, length).rotateX(-Math.PI / 2)
          surface = new T.Mesh(geometry, new T.MeshLambertMaterial({ map: paint(strip, length) }))
          surface.rotation.y = -heading
          parent.add(surface)
          active.set(strip, surface)
        }
        surface.position.set(x, field.height + 0.04 + field.strips.indexOf(strip) * 0.01, z)
      }
    }
  }
}
