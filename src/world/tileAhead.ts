// Terrain tiles are 4 km apart. A new centre takes over halfway, 2 km out.
export const tileStep = 4000
const border = tileStep / 2
// Start preparing the neighbour this far (m) from the current centre.
const lead = 1000
// Beyond this offset the visible tile no longer covers the horizon and the
// woods. An unfinished neighbour is then completed at once.
export const reach = 2600
export type Centre = { x: number; z: number }

/** The neighbour a flight from `before` to `at` needs next, if any. */
export function nextTile(
  centre: Centre,
  at: Centre,
  before: Centre,
  planned?: Centre,
): Centre | undefined {
  const dx = at.x - centre.x,
    dz = at.z - centre.z
  const ox = Math.abs(dx),
    oz = Math.abs(dz)
  // Flying back towards the centre needs nothing.
  const east = ox > lead && (at.x - before.x) * dx > 0
  const south = oz > lead && (at.z - before.z) * dz > 0
  if (!east && !south) {
    // Hold the plan while the position stands still, as in a pause.
    return at.x === before.x && at.z === before.z ? planned : undefined
  }
  const x = centre.x + Math.sign(dx) * tileStep,
    z = centre.z + Math.sign(dz) * tileStep
  // Towards a corner one diagonal tile replaces two in short succession.
  // The wider limit for an existing plan prevents switching to and fro.
  const diagonal = planned && planned.x === x && planned.z === z
  if (east && south && Math.abs(ox - oz) < (diagonal ? 600 : 300)) return { x, z }
  return east && (!south || ox >= oz) ? { x, z: centre.z } : { x: centre.x, z }
}

/** True once the prepared tile suits the position better than the old one. */
export function due(centre: Centre, at: Centre, next: Centre) {
  return (
    (next.x !== centre.x && Math.abs(at.x - centre.x) >= border) ||
    (next.z !== centre.z && Math.abs(at.z - centre.z) >= border)
  )
}
export function outside(centre: Centre, at: Centre) {
  return Math.max(Math.abs(at.x - centre.x), Math.abs(at.z - centre.z)) > reach
}
