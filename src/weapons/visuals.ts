import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface } from '../cockpit/displays'
import { rangeMarkers } from '../missions/range'
import { hash } from '../world/height'
import { GRAVITY, aircraftBasis, mountWorldPosition } from './ballistics'
import { aim9xSpec, gunSpec } from './catalog'
import { sampleMissileTrack } from './index'
import type { FlightSample, GroundQuery, WeaponSnapshot } from './types'

const MAX_VEHICLES = 8
const MAX_CONTAINERS = 16 // 3+ target containers + 8 range perimeter markers
const MAX_DRONES = 6
const MAX_MISSILES = 6 // 2 wingtip rails + up to 4 in flight
const MAX_TRACERS = 200
const MAX_FIRE = 140
const MAX_SMOKE = 320
const MAX_DEBRIS = 96

const WIND_X = 6.4
const WIND_Z = 1.1

function colorize(geo: T.BufferGeometry, hex: number): T.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  const count = g.attributes.position.count
  const c = new T.Color(hex)
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  g.deleteAttribute('uv')
  return g
}

/**
 * Procedural armored vehicle hull + tracks + turret + barrel.
 * Units: metres, origin at ground contact centre (y = 0), forward along -Z.
 */
function vehicleGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const add = (g: T.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    if (rz) g.rotateZ(rz)
    g.translate(x, y, z)
    parts.push(colorize(g, hex))
  }
  // Left & right tracks
  add(new T.BoxGeometry(0.75, 0.9, 6.2), 0x2a2d28, -1.4, 0.45, 0)
  add(new T.BoxGeometry(0.75, 0.9, 6.2), 0x2a2d28, 1.4, 0.45, 0)
  // Main lower + upper armored hull
  add(new T.BoxGeometry(2.6, 0.95, 6.0), 0x566146, 0, 0.85, 0)
  add(new T.BoxGeometry(2.3, 0.45, 1.6), 0x4b553d, 0, 1.15, -2.5, 0.35)
  // Rear engine deck
  add(new T.BoxGeometry(2.2, 0.25, 1.8), 0x3d4633, 0, 1.42, 1.8)
  // Turret + cupola + main gun barrel (-Z)
  add(new T.BoxGeometry(2.1, 0.78, 2.7), 0x5f6b4e, 0, 1.72, -0.2)
  add(new T.CylinderGeometry(0.36, 0.4, 0.24, 8), 0x414a37, 0.4, 2.22, 0.2)
  add(new T.CylinderGeometry(0.09, 0.12, 4.1, 8), 0x3c4333, 0, 1.78, -3.2, Math.PI / 2)
  return mergeGeometries(parts)!
}

/**
 * Procedural shipping container / range barrier block.
 * Units: metres (1x1x1 unit cube with recessed ribs, scaled per instance), origin at bottom centre y = 0.
 */
function containerGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const body = new T.BoxGeometry(1, 1, 1)
  body.translate(0, 0.5, 0)
  parts.push(colorize(body, 0xe8e8e6))
  // End frame accents for visual silhouette depth
  for (const z of [-0.49, 0.49]) {
    const frame = new T.BoxGeometry(1.03, 1.03, 0.04)
    frame.translate(0, 0.5, z)
    parts.push(colorize(frame, 0xb8b8b4))
  }
  return mergeGeometries(parts)!
}

/**
 * Procedural high-visibility jet target drone (length 6.2 m, span 4.6 m).
 * Units: metres, origin at CG, nose along -Z.
 */
function droneGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const add = (g: T.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    if (rz) g.rotateZ(rz)
    g.translate(x, y, z)
    parts.push(colorize(g, hex))
  }
  // Fuselage + nose cone
  add(new T.CylinderGeometry(0.28, 0.26, 4.8, 10), 0xff5a20, 0, 0, 0.2, Math.PI / 2)
  add(new T.ConeGeometry(0.28, 1.4, 10), 0x22262b, 0, 0, -2.9, -Math.PI / 2)
  // High-contrast white band on fuselage
  add(new T.CylinderGeometry(0.29, 0.29, 0.7, 10), 0xf4f5f0, 0, 0, -0.8, Math.PI / 2)
  // Swept wings
  add(new T.BoxGeometry(4.6, 0.1, 1.1), 0xff6228, 0, 0, 0.4)
  add(new T.BoxGeometry(1.1, 0.11, 1.12), 0xf4f5f0, -1.6, 0, 0.4)
  add(new T.BoxGeometry(1.1, 0.11, 1.12), 0xf4f5f0, 1.6, 0, 0.4)
  // V-tail fins
  add(new T.BoxGeometry(1.5, 0.08, 0.75), 0xff5a20, -0.55, 0.42, 2.25, 0, 0, -0.55)
  add(new T.BoxGeometry(1.5, 0.08, 0.75), 0xff5a20, 0.55, 0.42, 2.25, 0, 0, 0.55)
  // Ventral intake
  add(new T.BoxGeometry(0.36, 0.24, 1.1), 0x23282e, 0, -0.28, -0.6)
  return mergeGeometries(parts)!
}

/**
 * Procedural AIM-9X Sidewinder missile (3.02 m length, body radius 0.085 m).
 * Units: metres, origin at centre of missile body, nose pointing along -Z.
 */
function missileGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const add = (g: T.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    if (rz) g.rotateZ(rz)
    g.translate(x, y, z)
    parts.push(colorize(g, hex))
  }
  // White main body
  add(new T.CylinderGeometry(0.085, 0.085, 2.75, 10), 0xedf0f2, 0, 0, 0.08, Math.PI / 2)
  // Dark optical IR seeker dome at nose
  add(new T.ConeGeometry(0.085, 0.34, 10), 0x1a2026, 0, 0, -1.46, -Math.PI / 2)
  // Yellow warhead & brown motor identification bands
  add(new T.CylinderGeometry(0.089, 0.089, 0.14, 10), 0xf0be2e, 0, 0, -0.78, Math.PI / 2)
  add(new T.CylinderGeometry(0.089, 0.089, 0.14, 10), 0x7a4822, 0, 0, 0.2, Math.PI / 2)
  // Forward cruciform fins
  add(new T.BoxGeometry(0.42, 0.02, 0.24), 0x353c42, 0, 0, -0.95)
  add(new T.BoxGeometry(0.02, 0.42, 0.24), 0x353c42, 0, 0, -0.95)
  // Rear cruciform tail fins
  add(new T.BoxGeometry(0.56, 0.022, 0.36), 0x353c42, 0, 0, 1.24)
  add(new T.BoxGeometry(0.022, 0.56, 0.36), 0x353c42, 0, 0, 1.24)
  return mergeGeometries(parts)!
}

function glowTexture(): T.CanvasTexture {
  const { g, tex } = surface(64, 64)
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.22, 'rgba(255,244,210,0.88)')
  grad.addColorStop(0.55, 'rgba(255,150,45,0.34)')
  grad.addColorStop(1, 'rgba(255,80,10,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return tex
}

function puffTexture(): T.CanvasTexture {
  const { g, tex } = surface(64, 64)
  g.clearRect(0, 0, 64, 64)
  const lobes: [number, number, number, number][] = [
    [32, 32, 24, 0.55],
    [24, 29, 17, 0.42],
    [40, 30, 16, 0.42],
    [31, 23, 15, 0.38],
    [34, 40, 16, 0.38],
  ]
  for (const [cx, cy, r, a] of lobes) {
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r)
    grad.addColorStop(0, `rgba(255,255,255,${a})`)
    grad.addColorStop(0.6, `rgba(235,235,235,${a * 0.55})`)
    grad.addColorStop(1, 'rgba(220,220,220,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
  }
  return tex
}

/**
 * Instanced renderer for targets, wingtip & flying AIM-9X missiles, cannon tracers,
 * muzzle flash, rocket exhaust, smoke trails, ground impact dust, fireballs, and debris.
 * Uses at most 8 draw calls in active combat, 0 when weapons are disabled, 0 extra lights,
 * and zero per-frame object allocations.
 */
export function createWeaponVisuals(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Weapons'
  root.visible = false
  scene.add(root)

  const solidMat = new T.MeshLambertMaterial({ vertexColors: true })

  // 1. Armored vehicles
  const vehicles = new T.InstancedMesh(vehicleGeometry(), solidMat, MAX_VEHICLES)
  vehicles.frustumCulled = false
  // 2. Shipping containers & shooting range perimeter markers
  const containers = new T.InstancedMesh(containerGeometry(), solidMat, MAX_CONTAINERS)
  containers.frustumCulled = false
  // 3. Air target drones
  const drones = new T.InstancedMesh(droneGeometry(), solidMat, MAX_DRONES)
  drones.frustumCulled = false
  // 4. AIM-9X missiles (wingtip rails + in-flight)
  const missiles = new T.InstancedMesh(missileGeometry(), solidMat, MAX_MISSILES)
  missiles.frustumCulled = false

  // 5. Cannon tracers & muzzle flash streak
  const tracerGeo = new T.CylinderGeometry(0.09, 0.14, 1, 6)
  tracerGeo.rotateX(Math.PI / 2)
  const tracers = new T.InstancedMesh(
    tracerGeo,
    new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    MAX_TRACERS,
  )
  tracers.frustumCulled = false
  tracers.renderOrder = 3

  // 6. Fire, explosion flash, muzzle glow & rocket motor flame (additive billboards)
  const quad = new T.PlaneGeometry(1, 1)
  const fire = new T.InstancedMesh(
    quad,
    new T.MeshBasicMaterial({
      map: glowTexture(),
      transparent: true,
      opacity: 0.95,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    MAX_FIRE,
  )
  fire.frustumCulled = false
  fire.renderOrder = 4

  // 7. Smoke trails, explosion smoke columns & ground impact dust (alpha billboards)
  const smoke = new T.InstancedMesh(
    quad,
    new T.MeshBasicMaterial({
      map: puffTexture(),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
    MAX_SMOKE,
  )
  smoke.frustumCulled = false
  smoke.renderOrder = 2

  // 8. Tumbling explosion debris shards
  const debrisGeo = new T.IcosahedronGeometry(0.55, 0)
  debrisGeo.scale(1.4, 0.45, 0.9)
  const debris = new T.InstancedMesh(
    debrisGeo,
    new T.MeshLambertMaterial({ color: 0x3b3532 }),
    MAX_DEBRIS,
  )
  debris.frustumCulled = false

  root.add(vehicles, containers, drones, missiles, tracers, fire, smoke, debris)

  // Reusable scratch objects to keep per-frame allocations at zero
  const obj = new T.Object3D()
  const dir = new T.Vector3()
  const zNeg = new T.Vector3(0, 0, -1)
  const quat = new T.Quaternion()
  const jetQuat = new T.Quaternion()
  const jetEuler = new T.Euler(0, 0, 0, 'YXZ')
  const camQuat = new T.Quaternion()
  const color = new T.Color()
  const containerPalette = [0xa64a38, 0xb5863d, 0x4b6a80]

  let enabled = false

  function setEnabled(on: boolean) {
    enabled = on
    root.visible = on
  }

  function reset() {
    // Visuals are fully driven by snapshotAt(time); nothing stateful to clear.
  }

  function update(
    s: FlightSample,
    snapshot: WeaponSnapshot,
    camera: T.Camera,
    groundAt: GroundQuery,
    lightweight: boolean,
    night: boolean,
  ) {
    if (!enabled) {
      root.visible = false
      return
    }
    root.visible = true

    const fireCap = lightweight ? 48 : MAX_FIRE
    const smokeCap = lightweight ? 96 : MAX_SMOKE
    const debrisCap = lightweight ? 32 : MAX_DEBRIS
    const smokeStep = lightweight ? 0.032 : 0.011

    camera.getWorldQuaternion(camQuat)
    jetEuler.set(s.pitch, -s.heading, -s.roll, 'YXZ')
    jetQuat.setFromEuler(jetEuler)
    const basis = aircraftBasis(s)

    // --- 1, 2, 3. Targets (Armored Vehicles, Containers, Range Markers, Drones) ---
    let vCount = 0,
      cCount = 0,
      dCount = 0,
      cIdx = 0

    // Range boundary markers (static visual-only blocks delineating the range)
    for (let i = 0; i < rangeMarkers.length && cCount < MAX_CONTAINERS; i++) {
      const mk = rangeMarkers[i]
      obj.position.set(mk.x - s.x, mk.y - s.y, mk.z - s.z)
      obj.rotation.set(0, -mk.yaw, 0)
      obj.scale.set(6.5, 1.1, 1.2)
      obj.updateMatrix()
      containers.setMatrixAt(cCount, obj.matrix)
      color.setHex(i % 2 === 0 ? 0xe57a2e : 0xe4e0d5)
      containers.setColorAt(cCount, color)
      cCount++
    }

    for (let i = 0; i < snapshot.targets.length; i++) {
      const tgt = snapshot.targets[i]
      if (tgt.kind === 'vehicle' && vCount < MAX_VEHICLES) {
        const gy = groundAt(tgt.x, tgt.z)
        obj.position.set(tgt.x - s.x, gy - (tgt.destroyed ? 0.35 : 0) - s.y, tgt.z - s.z)
        obj.rotation.set(tgt.destroyed ? 0.14 : 0, -tgt.heading, tgt.destroyed ? -0.18 : 0)
        obj.scale.setScalar(1)
        obj.updateMatrix()
        vehicles.setMatrixAt(vCount, obj.matrix)
        color.setHex(tgt.destroyed ? 0x2f2b29 : 0xffffff)
        vehicles.setColorAt(vCount, color)
        vCount++
      } else if (tgt.kind === 'container' && cCount < MAX_CONTAINERS) {
        const gy = groundAt(tgt.x, tgt.z)
        obj.position.set(tgt.x - s.x, gy - (tgt.destroyed ? 0.3 : 0) - s.y, tgt.z - s.z)
        obj.rotation.set(tgt.destroyed ? 0.16 : 0, -tgt.heading, tgt.destroyed ? 0.22 : 0)
        obj.scale.set(6.0, tgt.destroyed ? 1.5 : 2.6, 2.4)
        obj.updateMatrix()
        containers.setMatrixAt(cCount, obj.matrix)
        color.setHex(tgt.destroyed ? 0x2c2826 : containerPalette[cIdx % containerPalette.length])
        containers.setColorAt(cCount, color)
        cCount++
        cIdx++
      } else if (tgt.kind === 'drone' && !tgt.destroyed && dCount < MAX_DRONES) {
        obj.position.set(tgt.x - s.x, tgt.y - s.y, tgt.z - s.z)
        obj.rotation.set(tgt.pitch, -tgt.heading, -tgt.roll, 'YXZ')
        obj.scale.setScalar(1)
        obj.updateMatrix()
        drones.setMatrixAt(dCount, obj.matrix)
        color.setHex(0xffffff)
        drones.setColorAt(dCount, color)
        dCount++
      }
    }

    vehicles.count = vCount
    vehicles.visible = vCount > 0
    if (vCount > 0) {
      vehicles.instanceMatrix.needsUpdate = true
      if (vehicles.instanceColor) vehicles.instanceColor.needsUpdate = true
    }

    containers.count = cCount
    containers.visible = cCount > 0
    if (cCount > 0) {
      containers.instanceMatrix.needsUpdate = true
      if (containers.instanceColor) containers.instanceColor.needsUpdate = true
    }

    drones.count = dCount
    drones.visible = dCount > 0
    if (dCount > 0) {
      drones.instanceMatrix.needsUpdate = true
      if (drones.instanceColor) drones.instanceColor.needsUpdate = true
    }

    // --- 4. AIM-9X Missiles (on wingtip rails + in flight) ---
    let mCount = 0
    for (let rail = 0; rail < 2; rail++) {
      if (!snapshot.rails[rail] || mCount >= MAX_MISSILES) continue
      const wp = mountWorldPosition(s, aim9xSpec.mountOffsets[rail], basis)
      obj.position.set(wp[0] - s.x, wp[1] - s.y, wp[2] - s.z)
      obj.quaternion.copy(jetQuat)
      obj.scale.setScalar(1)
      obj.updateMatrix()
      missiles.setMatrixAt(mCount, obj.matrix)
      mCount++
    }

    for (let i = 0; i < snapshot.missiles.length; i++) {
      const ms = snapshot.missiles[i]
      if (mCount < MAX_MISSILES) {
        obj.position.set(ms.position[0] - s.x, ms.position[1] - s.y, ms.position[2] - s.z)
        dir.set(ms.forward[0], ms.forward[1], ms.forward[2]).normalize()
        quat.setFromUnitVectors(zNeg, dir)
        obj.quaternion.copy(quat)
        obj.scale.setScalar(1.25)
        obj.updateMatrix()
        missiles.setMatrixAt(mCount, obj.matrix)
        mCount++
      }
    }

    missiles.count = mCount
    missiles.visible = mCount > 0
    if (mCount > 0) missiles.instanceMatrix.needsUpdate = true

    // --- 5. Cannon Tracers & Muzzle Flash Streak ---
    let tCount = 0
    let fCount = 0
    let sCount = 0
    let dbCount = 0

    if (snapshot.muzzleFlash > 0 && tCount < MAX_TRACERS) {
      const gp = mountWorldPosition(s, gunSpec.mountOffsets[0], basis)
      const scale = 0.65 + snapshot.muzzleFlash * 0.65
      // Muzzle flame extends forward from the left strake port without entering the cockpit view
      obj.position.set(
        gp[0] + basis.forward[0] * 1.15 - s.x,
        gp[1] + basis.forward[1] * 1.15 - s.y,
        gp[2] + basis.forward[2] * 1.15 - s.z,
      )
      obj.quaternion.copy(jetQuat)
      obj.scale.set(1.15 * scale, 1.15 * scale, 1.9 * scale)
      obj.updateMatrix()
      tracers.setMatrixAt(tCount, obj.matrix)
      color.setRGB(1.0, 0.92, 0.56)
      tracers.setColorAt(tCount, color)
      tCount++

      if (fCount < fireCap) {
        obj.position.set(
          gp[0] + basis.forward[0] * 0.65 - s.x,
          gp[1] + basis.forward[1] * 0.65 - s.y,
          gp[2] + basis.forward[2] * 0.65 - s.z,
        )
        obj.quaternion.copy(camQuat)
        obj.scale.setScalar(0.95 * scale)
        obj.updateMatrix()
        fire.setMatrixAt(fCount, obj.matrix)
        color.setRGB(1.0, 0.78, 0.32)
        fire.setColorAt(fCount, color)
        fCount++
      }
    }

    for (let i = 0; i < snapshot.projectiles.length && tCount < MAX_TRACERS; i++) {
      const p = snapshot.projectiles[i]
      dir.set(p.velocity[0], p.velocity[1], p.velocity[2])
      const spd = dir.length() || 1
      dir.divideScalar(spd)
      const travelled = Math.max(0.4, p.age * spd)
      const streak = Math.min(12, travelled * 0.85, Math.max(1.2, spd * 0.01))
      // Place tracer centre half a streak behind its leading tip so fresh rounds never clip the fuselage
      const half = streak * 0.5
      obj.position.set(
        p.position[0] - dir.x * half - s.x,
        p.position[1] - dir.y * half - s.y,
        p.position[2] - dir.z * half - s.z,
      )
      quat.setFromUnitVectors(zNeg, dir)
      obj.quaternion.copy(quat)
      const width = 0.85 + Math.min(1.5, p.age * 0.75)
      obj.scale.set(width, width, streak)
      obj.updateMatrix()
      tracers.setMatrixAt(tCount, obj.matrix)
      const cool = Math.min(1, p.age * 0.45)
      color.setRGB(1.0, 0.94 - cool * 0.34, 0.62 - cool * 0.48)
      tracers.setColorAt(tCount, color)
      tCount++
    }

    tracers.count = tCount
    tracers.visible = tCount > 0
    if (tCount > 0) {
      tracers.instanceMatrix.needsUpdate = true
      if (tracers.instanceColor) tracers.instanceColor.needsUpdate = true
    }

    // --- 6 & 7a. AIM-9X Rocket Exhaust Flame & Smoke Trails ---
    for (let i = 0; i < snapshot.missiles.length; i++) {
      const ms = snapshot.missiles[i]
      if (ms.burning && fCount < fireCap) {
        // Bright rocket motor plume right behind tail nozzle
        obj.position.set(
          ms.position[0] - ms.forward[0] * 1.9 - s.x,
          ms.position[1] - ms.forward[1] * 1.9 - s.y,
          ms.position[2] - ms.forward[2] * 1.9 - s.z,
        )
        obj.quaternion.copy(camQuat)
        const flicker = 0.85 + 0.3 * hash(ms.id, Math.floor(snapshot.time * 40))
        obj.scale.setScalar(3.4 * flicker)
        obj.updateMatrix()
        fire.setMatrixAt(fCount, obj.matrix)
        color.setRGB(1.0, 0.86, 0.48)
        fire.setColorAt(fCount, color)
        fCount++
      }
    }

    // Smoke trail along every missile track within 3.2 s of current display time
    const trailLife = 3.2
    for (let ti = 0; ti < snapshot.missileTrails.length; ti++) {
      const track = snapshot.missileTrails[ti]
      if (snapshot.time < track.fireTime || snapshot.time > track.endTime + trailLife) continue
      const tStart = Math.max(track.fireTime, snapshot.time - trailLife)
      const tEnd = Math.min(snapshot.time, track.endTime)
      const firstIdx = Math.ceil(tStart / smokeStep)
      const lastIdx = Math.floor(tEnd / smokeStep)
      for (let idx = lastIdx; idx >= firstIdx && sCount < smokeCap; idx--) {
        const emitT = idx * smokeStep
        const age = snapshot.time - emitT
        if (age < 0 || age > trailLife) continue
        const sample = sampleMissileTrack(track.samples, emitT)
        if (!sample.burning && idx % 3 !== 0) continue
        const jitterX = (hash(track.id * 97 + idx, 13) - 0.5) * 1.1 * age
        const jitterY = (hash(track.id * 97 + idx, 29) - 0.5) * 0.9 * age
        const jitterZ = (hash(track.id * 97 + idx, 47) - 0.5) * 1.1 * age
        obj.position.set(
          sample.x - sample.fx * 1.7 + WIND_X * age * 0.35 + jitterX - s.x,
          sample.y - sample.fy * 1.7 + 0.45 * age + jitterY - s.y,
          sample.z - sample.fz * 1.7 + WIND_Z * age * 0.35 + jitterZ - s.z,
        )
        obj.quaternion.copy(camQuat)
        const lifeFrac = age / trailLife
        const size = (sample.burning ? 2.8 : 1.2) + lifeFrac * (sample.burning ? 8.5 : 3.5)
        obj.scale.setScalar(size)
        obj.updateMatrix()
        smoke.setMatrixAt(sCount, obj.matrix)
        const shade = (night ? 0.36 : 0.94) * (1 - lifeFrac * 0.5)
        color.setRGB(shade, shade, shade * 1.02)
        smoke.setColorAt(sCount, color)
        sCount++
      }
    }

    // --- 6b, 7b, 8. Explosions (Flash, Fireball, Debris, Smoke) & Ground Impact Dust ---
    for (let i = 0; i < snapshot.effects.length; i++) {
      const ev = snapshot.effects[i]
      const age = snapshot.time - ev.time
      if (age < 0) continue

      if (ev.type === 'explosion') {
        const isAir = ev.kind === 'drone'
        const scale = isAir ? 1.15 : 1.0

        // Intense flash (0 .. 0.22 s)
        if (age < 0.22 && fCount < fireCap) {
          const f = 1 - age / 0.22
          obj.position.set(ev.position[0] - s.x, ev.position[1] + 2 - s.y, ev.position[2] - s.z)
          obj.quaternion.copy(camQuat)
          obj.scale.setScalar((14 + age * 85) * scale)
          obj.updateMatrix()
          fire.setMatrixAt(fCount, obj.matrix)
          color.setRGB(1.0 * f, 0.95 * f, 0.72 * f)
          fire.setColorAt(fCount, color)
          fCount++
        }

        // Billowing fireball puffs (0 .. 1.7 s)
        if (age < 1.7) {
          const puffs = lightweight ? 4 : 9
          for (let k = 0; k < puffs && fCount < fireCap; k++) {
            const delay = hash(ev.id, k * 3 + 1) * 0.22
            const localAge = age - delay
            if (localAge < 0 || localAge > 1.45) continue
            const frac = localAge / 1.45
            const ang = hash(ev.id, k * 3 + 2) * Math.PI * 2
            const rad = (1.5 + hash(ev.id, k * 3 + 3) * 6.5) * (0.4 + frac * 0.9) * scale
            obj.position.set(
              ev.position[0] + Math.cos(ang) * rad + WIND_X * localAge * 0.3 - s.x,
              ev.position[1] + 1.5 + localAge * (8 + hash(ev.id, k + 31) * 7) * scale - s.y,
              ev.position[2] + Math.sin(ang) * rad + WIND_Z * localAge * 0.3 - s.z,
            )
            obj.quaternion.copy(camQuat)
            obj.scale.setScalar((5.5 + frac * 14) * scale * (1 - frac * 0.35))
            obj.updateMatrix()
            fire.setMatrixAt(fCount, obj.matrix)
            const fade = (1 - frac) * (1 - frac)
            color.setRGB(1.0 * fade, (0.68 - frac * 0.48) * fade, (0.22 - frac * 0.18) * fade)
            fire.setColorAt(fCount, color)
            fCount++
          }
        }

        // Tumbling metal debris (0 .. 3.4 s)
        if (age < 3.4) {
          const chunks = lightweight ? 6 : 16
          for (let k = 0; k < chunks && dbCount < debrisCap; k++) {
            const ang = hash(ev.id * 17, k * 5 + 1) * Math.PI * 2
            const hSpd = (12 + hash(ev.id * 17, k * 5 + 2) * 26) * scale
            const vSpd = (isAir ? -6 : 10) + hash(ev.id * 17, k * 5 + 3) * 28
            const px = ev.position[0] + Math.cos(ang) * hSpd * age
            const pz = ev.position[2] + Math.sin(ang) * hSpd * age
            const gy = groundAt(px, pz)
            const py = Math.max(gy + 0.25, ev.position[1] + vSpd * age - 0.5 * GRAVITY * age * age)
            obj.position.set(px - s.x, py - s.y, pz - s.z)
            const spin = 3 + hash(ev.id * 17, k * 5 + 4) * 7
            obj.rotation.set(age * spin, age * spin * 0.7, age * spin * 1.1)
            const sz = (0.55 + hash(ev.id * 17, k * 5 + 5) * 0.95) * (1 - age / 3.8)
            obj.scale.setScalar(Math.max(0.1, sz))
            obj.updateMatrix()
            debris.setMatrixAt(dbCount, obj.matrix)
            dbCount++
          }
        }

        // Rising drifting dark smoke plume (0.12 .. 12 s)
        if (age > 0.12 && age < 12) {
          const plumes = lightweight ? 5 : 14
          for (let k = 0; k < plumes && sCount < smokeCap; k++) {
            const emit = 0.12 + k * (lightweight ? 0.85 : 0.42)
            const pAge = age - emit
            if (pAge < 0 || pAge > 7.5) continue
            const frac = pAge / 7.5
            const spread = (hash(ev.id * 31, k * 2 + 1) - 0.5) * 7 * (0.4 + frac)
            const spreadZ = (hash(ev.id * 31, k * 2 + 2) - 0.5) * 7 * (0.4 + frac)
            obj.position.set(
              ev.position[0] + WIND_X * pAge * 0.65 + spread - s.x,
              ev.position[1] + 2.5 + pAge * 5.8 * (1 - frac * 0.35) - s.y,
              ev.position[2] + WIND_Z * pAge * 0.65 + spreadZ - s.z,
            )
            obj.quaternion.copy(camQuat)
            obj.scale.setScalar((6 + frac * 18) * scale)
            obj.updateMatrix()
            smoke.setMatrixAt(sCount, obj.matrix)
            const lum = (night ? 0.11 : 0.22) + frac * 0.08
            color.setRGB(lum, lum * 0.98, lum * 0.96)
            smoke.setColorAt(sCount, color)
            sCount++
          }
        }
      } else if (ev.type === 'groundImpact' && age < 1.8) {
        // Dust cloud from 20 mm cannon ground impact
        const dustPuffs = lightweight ? 1 : 3
        for (let k = 0; k < dustPuffs && sCount < smokeCap; k++) {
          const frac = age / 1.8
          const ang = hash(ev.id, k * 2 + 1) * Math.PI * 2
          const rad = (0.6 + hash(ev.id, k * 2 + 2) * 2.4) * frac
          obj.position.set(
            ev.position[0] + Math.cos(ang) * rad + WIND_X * age * 0.25 - s.x,
            ev.position[1] + 0.8 + age * (3.2 + k * 1.4) * (1 - frac * 0.45) - s.y,
            ev.position[2] + Math.sin(ang) * rad + WIND_Z * age * 0.25 - s.z,
          )
          obj.quaternion.copy(camQuat)
          obj.scale.setScalar(2.4 + frac * 6.2)
          obj.updateMatrix()
          smoke.setMatrixAt(sCount, obj.matrix)
          const kShade = (night ? 0.22 : 0.68) * (1 - frac * 0.45)
          color.setRGB(kShade * 1.05, kShade * 0.94, kShade * 0.74)
          smoke.setColorAt(sCount, color)
          sCount++
        }
      } else if (ev.type === 'airBurnout' && age < 0.8 && fCount < fireCap) {
        const fade = 1 - age / 0.8
        obj.position.set(ev.position[0] - s.x, ev.position[1] - s.y, ev.position[2] - s.z)
        obj.quaternion.copy(camQuat)
        obj.scale.setScalar(3 + age * 10)
        obj.updateMatrix()
        fire.setMatrixAt(fCount, obj.matrix)
        color.setRGB(1.0 * fade, 0.72 * fade, 0.35 * fade)
        fire.setColorAt(fCount, color)
        fCount++
      }
    }

    // Persistent smoldering smoke on destroyed ground targets so battle damage reads clearly
    for (let i = 0; i < snapshot.targets.length && sCount < smokeCap; i++) {
      const tgt = snapshot.targets[i]
      if (!tgt.destroyed || tgt.kind === 'drone' || tgt.destroyTime === undefined) continue
      const since = snapshot.time - tgt.destroyTime
      if (since < 1.0) continue
      const count = lightweight ? 2 : 5
      for (let k = 0; k < count && sCount < smokeCap; k++) {
        const phase = (since * 0.45 + k / count) % 1
        const pAge = phase * 5.5
        obj.position.set(
          tgt.x + WIND_X * pAge * 0.55 + Math.sin(since + k * 2.1) * 1.2 - s.x,
          tgt.y + 1.2 + pAge * 4.4 - s.y,
          tgt.z + WIND_Z * pAge * 0.55 + Math.cos(since + k * 1.7) * 1.2 - s.z,
        )
        obj.quaternion.copy(camQuat)
        obj.scale.setScalar(3.5 + phase * 10)
        obj.updateMatrix()
        smoke.setMatrixAt(sCount, obj.matrix)
        const lum = night ? 0.1 : 0.2
        color.setRGB(lum, lum, lum)
        smoke.setColorAt(sCount, color)
        sCount++
      }
    }

    fire.count = fCount
    fire.visible = fCount > 0
    if (fCount > 0) {
      fire.instanceMatrix.needsUpdate = true
      if (fire.instanceColor) fire.instanceColor.needsUpdate = true
    }

    smoke.count = sCount
    smoke.visible = sCount > 0
    if (sCount > 0) {
      smoke.instanceMatrix.needsUpdate = true
      if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true
    }

    debris.count = dbCount
    debris.visible = dbCount > 0
    if (dbCount > 0) debris.instanceMatrix.needsUpdate = true
  }

  return {
    root,
    setEnabled,
    reset,
    update,
  }
}
