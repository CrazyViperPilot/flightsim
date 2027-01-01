import {
  GRAVITY,
  aircraftBasis,
  aircraftVelocity,
  applySpread,
  computeGunPipper,
  mountWorldPosition,
  projectilePositionAt,
  projectileVelocityAt,
  segmentSphereHit,
} from './ballistics'
import { aim9xSpec, gunSpec, nextWeaponId, weaponById } from './catalog'
import type {
  ActiveMissileSnapshot,
  ActiveProjectileSnapshot,
  EffectEventSnapshot,
  FlightSample,
  GroundQuery,
  MissileSample,
  TargetPose,
  TargetSnapshot,
  TargetSpec,
  Vec3,
  WeaponAudioEvent,
  WeaponEvent,
  WeaponHudState,
  WeaponId,
  WeaponInput,
  WeaponSnapshot,
} from './types'

export * from './types'
export * from './catalog'
export * from './ballistics'

/** Fixed simulation frequency (matches JSBSim 120 Hz and divides 30, 60, 120 evenly). */
export const WEAPON_TICK_HZ = 120
export const WEAPON_DT = 1 / WEAPON_TICK_HZ

const lerp = (a: number, b: number, f: number) => a + (b - a) * f
const lerpAngle = (a: number, b: number, f: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f

function interpolateFlight(a: FlightSample, b: FlightSample, f: number): FlightSample {
  return {
    time: lerp(a.time, b.time, f),
    x: lerp(a.x, b.x, f),
    y: lerp(a.y, b.y, f),
    z: lerp(a.z, b.z, f),
    heading: lerpAngle(a.heading, b.heading, f),
    pitch: lerp(a.pitch, b.pitch, f),
    roll: lerpAngle(a.roll, b.roll, f),
    speed: lerp(a.speed, b.speed, f),
    aoa: lerp(a.aoa, b.aoa, f),
    grounded: f < 0.5 ? a.grounded : b.grounded,
    crashed: f < 0.5 ? a.crashed : b.crashed,
  }
}

export function targetPoseAt(spec: TargetSpec, time: number): TargetPose {
  if (spec.orbit) return spec.orbit(time)
  return {
    x: spec.x ?? 0,
    y: spec.y ?? 20,
    z: spec.z ?? 0,
    vx: 0,
    vy: 0,
    vz: 0,
    heading: spec.heading ?? 0,
    pitch: 0,
    roll: 0,
  }
}

interface LiveBullet {
  id: number
  weapon: WeaponId
  fireTime: number
  origin: Vec3
  velocity: Vec3
  drag: number
  damage: number
  maxFlightTime: number
  prevPos: Vec3
}

interface LiveMissile {
  id: number
  weapon: WeaponId
  fireTime: number
  targetId?: string
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  fx: number
  fy: number
  fz: number
  age: number
  lostLock: boolean
  samples: MissileSample[]
  sampleTick: number
}

interface TargetRuntime {
  spec: TargetSpec
  hp: number
  destroyed: boolean
  destroyTime?: number
}

/**
 * Pure, deterministic weapons simulation decoupled from Three.js rendering.
 * Runs at an internal 120 Hz fixed step so 30, 72, and 120 FPS produce the same outcomes.
 * Keeps an immutable event log + missile tracks so displayClock(s.time) and replay
 * reconstruct the exact same combat scene at any timestamp without jitter.
 */
export class WeaponSystem {
  selected: WeaponId = 'gun'
  readonly events: WeaponEvent[] = []
  private readonly audioQueue: WeaponAudioEvent[] = []
  private readonly targetList: TargetRuntime[] = []
  private readonly targetMap = new Map<string, TargetRuntime>()
  private readonly bullets: LiveBullet[] = []
  private readonly missiles: LiveMissile[] = []
  private readonly missileRecords = new Map<
    number,
    { fireTime: number; endTime: number; samples: MissileSample[] }
  >()
  private readonly projectileEndTimes = new Map<number, number>()
  private ammoCounts: Record<WeaponId, number> = {
    gun: gunSpec.capacity,
    aim9x: aim9xSpec.capacity,
  }
  private cooldownTicks = 0
  private nextProjectileId = 1
  private gunRoundIndex = 0
  private wasFiring = false
  private prevState?: FlightSample
  private simTick = 0
  private initialized = false
  private seekerTargetId?: string
  private seekerTimer = 0
  private lastSwitchQueued = false

  constructor(
    private readonly specs: readonly TargetSpec[],
    private readonly groundAt: GroundQuery,
  ) {
    this.reset()
  }

  reset() {
    this.selected = 'gun'
    this.events.length = 0
    this.audioQueue.length = 0
    this.targetList.length = 0
    this.targetMap.clear()
    for (const spec of this.specs) {
      const rt: TargetRuntime = { spec, hp: spec.hp, destroyed: false }
      this.targetList.push(rt)
      this.targetMap.set(spec.id, rt)
    }
    this.bullets.length = 0
    this.missiles.length = 0
    this.missileRecords.clear()
    this.projectileEndTimes.clear()
    this.ammoCounts = { gun: gunSpec.capacity, aim9x: aim9xSpec.capacity }
    this.cooldownTicks = 0
    this.nextProjectileId = 1
    this.gunRoundIndex = 0
    this.wasFiring = false
    this.prevState = undefined
    this.simTick = 0
    this.initialized = false
    this.seekerTargetId = undefined
    this.seekerTimer = 0
    this.lastSwitchQueued = false
  }

  ammo(): Record<WeaponId, number> {
    return { ...this.ammoCounts }
  }

  totalTargets() {
    return this.targetList.length
  }

  destroyedCount() {
    let n = 0
    for (const t of this.targetList) if (t.destroyed) n++
    return n
  }

  aliveCount() {
    return this.targetList.length - this.destroyedCount()
  }

  /** Consumes pending audio events (for Paket N sound hook). */
  drainAudioEvents(): WeaponAudioEvent[] {
    if (!this.audioQueue.length) return []
    return this.audioQueue.splice(0, this.audioQueue.length)
  }

  /** Switches the active weapon immediately (also recorded in the event log). */
  switchWeapon(time?: number) {
    const next = nextWeaponId(this.selected)
    if (next === this.selected) return
    this.selected = next
    this.seekerTargetId = undefined
    this.seekerTimer = 0
    this.cooldownTicks = 0
    this.events.push({ type: 'select', time: time ?? this.simTick * WEAPON_DT, weapon: next })
  }

  /** Advances simulation from previous FlightState to s in fixed 120 Hz ticks. */
  step(s: FlightSample, input: WeaponInput) {
    if (!this.initialized) {
      this.initialized = true
      this.prevState = s
      this.simTick = Math.round(s.time * WEAPON_TICK_HZ)
      if (input.switchWeapon) this.switchWeapon(this.simTick * WEAPON_DT)
      this.updateSeeker(s, 0)
      return
    }
    const prev = this.prevState!
    if (s.time < prev.time - 1e-6) {
      // Ignore backwards jump during live step; replay uses snapshotAt(time).
      return
    }
    if (input.switchWeapon) this.lastSwitchQueued = true

    const span = s.time - prev.time
    let advanced = false
    while ((this.simTick + 1) * WEAPON_DT <= s.time + 1e-9) {
      this.simTick++
      advanced = true
      const t = this.simTick * WEAPON_DT
      const f = span > 1e-9 ? Math.max(0, Math.min(1, (t - prev.time) / span)) : 1
      const sample = interpolateFlight(prev, s, f)
      if (this.lastSwitchQueued) {
        this.lastSwitchQueued = false
        this.switchWeapon(t)
      }
      this.tick(sample, input.fire && !s.grounded && !s.crashed)
    }
    if (!advanced && this.lastSwitchQueued) {
      this.lastSwitchQueued = false
      this.switchWeapon(s.time)
    }
    this.prevState = s
  }

  private tick(s: FlightSample, fireHeld: boolean) {
    const t = s.time
    if (this.cooldownTicks > 0) this.cooldownTicks--
    this.updateSeeker(s, WEAPON_DT)

    const canFire = !s.grounded && !s.crashed
    const spec = weaponById[this.selected]
    const triggerEdge = fireHeld && !this.wasFiring
    const wantsFire = canFire && (spec.burst ? fireHeld : triggerEdge)

    if (wantsFire && this.cooldownTicks === 0 && this.ammoCounts[this.selected] > 0) {
      this.launch(s, spec.id)
      this.cooldownTicks = spec.cooldownTicks
    }
    this.wasFiring = fireHeld

    this.stepBullets(t)
    this.stepMissiles(t)
  }

  private updateSeeker(s: FlightSample, dt: number) {
    const spec = weaponById[this.selected]
    if (spec.guidance !== 'ir' || this.ammoCounts[this.selected] <= 0 || s.grounded || s.crashed) {
      this.seekerTargetId = undefined
      this.seekerTimer = 0
      return
    }
    const basis = aircraftBasis(s)
    const cosLimit = Math.cos(spec.seekerHalfAngle)

    // Pick best live target with IR signature inside the forward cone (air drones prioritized).
    let bestId: string | undefined
    let bestScore = -Infinity
    for (const rt of this.targetList) {
      if (rt.destroyed || rt.spec.irSignature <= 0) continue
      const pose = targetPoseAt(rt.spec, s.time)
      const dx = pose.x - s.x,
        dy = pose.y - s.y,
        dz = pose.z - s.z
      const dist = Math.hypot(dx, dy, dz)
      if (dist < spec.minRange * 0.5 || dist > spec.maxRange * 1.15) continue
      const cosAng = (dx * basis.forward[0] + dy * basis.forward[1] + dz * basis.forward[2]) / dist
      if (cosAng < cosLimit) continue
      // Drones get priority bonus; sticking to current tracked target avoids oscillation.
      const score =
        cosAng + (rt.spec.kind === 'drone' ? 0.5 : 0) + (rt.spec.id === this.seekerTargetId ? 0.05 : 0)
      if (score > bestScore) {
        bestScore = score
        bestId = rt.spec.id
      }
    }

    if (!bestId) {
      this.seekerTargetId = undefined
      this.seekerTimer = 0
      return
    }
    if (bestId !== this.seekerTargetId) {
      this.seekerTargetId = bestId
      this.seekerTimer = dt
    } else {
      this.seekerTimer = Math.min(spec.lockTime, this.seekerTimer + dt)
    }
  }

  private launch(s: FlightSample, weapon: WeaponId) {
    const spec = weaponById[weapon]
    const basis = aircraftBasis(s)
    const jetVel = aircraftVelocity(s, basis)
    const used = spec.capacity - this.ammoCounts[weapon]
    const station = used % spec.mountOffsets.length
    const origin = mountWorldPosition(s, spec.mountOffsets[station], basis)
    const id = this.nextProjectileId++
    this.ammoCounts[weapon]--

    if (spec.category === 'gun') {
      const roundIdx = this.gunRoundIndex++
      const dir = applySpread(basis.forward, basis.right, basis.up, spec.spreadRad, roundIdx + 1)
      const velocity: Vec3 = [
        jetVel[0] + dir[0] * spec.muzzleSpeed,
        jetVel[1] + dir[1] * spec.muzzleSpeed,
        jetVel[2] + dir[2] * spec.muzzleSpeed,
      ]
      this.bullets.push({
        id,
        weapon,
        fireTime: s.time,
        origin,
        velocity,
        drag: spec.drag,
        damage: spec.damage,
        maxFlightTime: spec.maxFlightTime,
        prevPos: origin,
      })
      this.events.push({
        type: 'fire',
        time: s.time,
        id,
        weapon,
        station,
        origin,
        velocity,
        forward: dir,
      })
      if (roundIdx % 3 === 0) {
        this.audioQueue.push({ type: 'gun', time: s.time, position: origin })
      }
      return
    }

    // AIM-9X launch
    const locked = this.seekerTargetId !== undefined && this.seekerTimer >= spec.lockTime
    const targetId = locked ? this.seekerTargetId : undefined
    const velocity: Vec3 = [
      jetVel[0] + basis.forward[0] * spec.muzzleSpeed,
      jetVel[1] + basis.forward[1] * spec.muzzleSpeed,
      jetVel[2] + basis.forward[2] * spec.muzzleSpeed,
    ]
    const firstSample: MissileSample = {
      time: s.time,
      x: origin[0],
      y: origin[1],
      z: origin[2],
      fx: basis.forward[0],
      fy: basis.forward[1],
      fz: basis.forward[2],
      burning: true,
    }
    const samples: MissileSample[] = [firstSample]
    const missile: LiveMissile = {
      id,
      weapon,
      fireTime: s.time,
      targetId,
      x: origin[0],
      y: origin[1],
      z: origin[2],
      vx: velocity[0],
      vy: velocity[1],
      vz: velocity[2],
      fx: basis.forward[0],
      fy: basis.forward[1],
      fz: basis.forward[2],
      age: 0,
      lostLock: !targetId,
      samples,
      sampleTick: 0,
    }
    this.missiles.push(missile)
    this.missileRecords.set(id, {
      fireTime: s.time,
      endTime: s.time + spec.maxFlightTime,
      samples,
    })
    this.events.push({
      type: 'fire',
      time: s.time,
      id,
      weapon,
      station,
      origin,
      velocity,
      forward: basis.forward,
      targetId,
    })
    this.audioQueue.push({ type: 'missile', time: s.time, position: origin })
    // Reset seeker after launch so second missile acquires freshly
    this.seekerTargetId = undefined
    this.seekerTimer = 0
  }

  private stepBullets(time: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]
      const age = time - b.fireTime
      const nextPos = projectilePositionAt(b.origin, b.velocity, age, b.drag)

      // Swept check against all live targets along [prevPos, nextPos]
      let bestHit: { rt: TargetRuntime; frac: number; pos: Vec3 } | undefined
      for (const rt of this.targetList) {
        if (rt.destroyed) continue
        const pose = targetPoseAt(rt.spec, time)
        const frac = segmentSphereHit(b.prevPos, nextPos, [pose.x, pose.y, pose.z], rt.spec.radius)
        if (frac !== null && (!bestHit || frac < bestHit.frac)) {
          bestHit = {
            rt,
            frac,
            pos: [
              lerp(b.prevPos[0], nextPos[0], frac),
              lerp(b.prevPos[1], nextPos[1], frac),
              lerp(b.prevPos[2], nextPos[2], frac),
            ],
          }
        }
      }

      if (bestHit) {
        const hitTime = time - WEAPON_DT * (1 - bestHit.frac)
        this.applyHit(b.id, b.weapon, bestHit.rt, bestHit.pos, b.damage, hitTime)
        this.projectileEndTimes.set(b.id, hitTime)
        this.bullets.splice(i, 1)
        continue
      }

      // Check terrain / sea impact along segment
      const ground = this.groundAt(nextPos[0], nextPos[2])
      if (nextPos[1] <= ground) {
        const prevGround = this.groundAt(b.prevPos[0], b.prevPos[2])
        const denom = b.prevPos[1] - prevGround - (nextPos[1] - ground)
        const frac = denom > 1e-4 ? Math.max(0, Math.min(1, (b.prevPos[1] - prevGround) / denom)) : 1
        const hitPos: Vec3 = [
          lerp(b.prevPos[0], nextPos[0], frac),
          Math.max(ground, lerp(b.prevPos[1], nextPos[1], frac)),
          lerp(b.prevPos[2], nextPos[2], frac),
        ]
        const hitTime = time - WEAPON_DT * (1 - frac)
        const surface = ground <= 0.05 ? 'water' : 'ground'
        this.events.push({
          type: 'impact',
          time: hitTime,
          projectileId: b.id,
          position: hitPos,
          surface,
          weapon: b.weapon,
        })
        this.audioQueue.push({ type: 'impact', time: hitTime, position: hitPos })
        this.projectileEndTimes.set(b.id, hitTime)
        this.bullets.splice(i, 1)
        continue
      }

      if (age >= b.maxFlightTime) {
        this.projectileEndTimes.set(b.id, time)
        this.bullets.splice(i, 1)
        continue
      }

      b.prevPos = nextPos
    }
  }

  private stepMissiles(time: number) {
    const spec = aim9xSpec
    const maxLatAccel = spec.maxTurnG * GRAVITY
    const gimbalCos = Math.cos((65 * Math.PI) / 180)

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]
      const prevPos: Vec3 = [m.x, m.y, m.z]
      m.age += WEAPON_DT

      const speed = Math.hypot(m.vx, m.vy, m.vz) || 1
      let dirX = m.vx / speed,
        dirY = m.vy / speed,
        dirZ = m.vz / speed

      // Guidance toward locked target with proportional navigation & G-limit
      let ax = 0,
        ay = -GRAVITY * 0.15,
        az = 0
      const targetRt = m.targetId ? this.targetMap.get(m.targetId) : undefined
      if (targetRt && !targetRt.destroyed && !m.lostLock) {
        const tp = targetPoseAt(targetRt.spec, time)
        const rx = tp.x - m.x,
          ry = tp.y - m.y,
          rz = tp.z - m.z
        const dist = Math.hypot(rx, ry, rz) || 1
        const losX = rx / dist,
          losY = ry / dist,
          losZ = rz / dist
        const cosOff = losX * dirX + losY * dirY + losZ * dirZ
        if (cosOff < gimbalCos) {
          m.lostLock = true
        } else {
          // Closing velocity and lead intercept point
          const rvx = tp.vx - m.vx,
            rvy = tp.vy - m.vy,
            rvz = tp.vz - m.vz
          // Desired unit vector toward predicted intercept
          const tGo = Math.min(3.0, dist / Math.max(200, speed))
          const ix = rx + tp.vx * tGo,
            iy = ry + tp.vy * tGo,
            iz = rz + tp.vz * tGo
          const iLen = Math.hypot(ix, iy, iz) || 1
          const desX = ix / iLen,
            desY = iy / iLen,
            desZ = iz / iLen

          // Lateral steering acceleration orthogonal to current velocity
          const proj = desX * dirX + desY * dirY + desZ * dirZ
          let latX = desX - dirX * proj,
            latY = desY - dirY * proj,
            latZ = desZ - dirZ * proj
          // Add proportional navigation LOS-rate damping
          const rDotLos = rvx * losX + rvy * losY + rvz * losZ
          const omX = (rvx - losX * rDotLos) / dist
          const omY = (rvy - losY * rDotLos) / dist
          const omZ = (rvz - losZ * rDotLos) / dist
          const closing = Math.max(120, -rDotLos)
          const gain = 4.2 * closing
          latX = latX * (speed * 7.5) + omX * gain
          latY = latY * (speed * 7.5) + omY * gain
          latZ = latZ * (speed * 7.5) + omZ * gain

          // Remove forward component and clamp to maxTurnG
          const fwdComp = latX * dirX + latY * dirY + latZ * dirZ
          latX -= dirX * fwdComp
          latY -= dirY * fwdComp
          latZ -= dirZ * fwdComp
          const latMag = Math.hypot(latX, latY, latZ)
          if (latMag > maxLatAccel) {
            const scale = maxLatAccel / latMag
            latX *= scale
            latY *= scale
            latZ *= scale
          }
          ax = latX
          ay = latY
          az = latZ
        }
      }

      // Rocket motor thrust & aerodynamic drag
      const burning = m.age <= spec.boostTime
      if (burning && speed < spec.maxSpeed) {
        const thrust = Math.min(spec.boostAccel, (spec.maxSpeed - speed) / WEAPON_DT)
        ax += dirX * thrust
        ay += dirY * thrust
        az += dirZ * thrust
      } else {
        ax -= m.vx * spec.drag
        ay -= m.vy * spec.drag
        az -= m.vz * spec.drag
      }

      m.vx += ax * WEAPON_DT
      m.vy += ay * WEAPON_DT
      m.vz += az * WEAPON_DT
      const nextSpeed = Math.hypot(m.vx, m.vy, m.vz) || 1
      if (nextSpeed > spec.maxSpeed) {
        const sScale = spec.maxSpeed / nextSpeed
        m.vx *= sScale
        m.vy *= sScale
        m.vz *= sScale
      }
      m.x += m.vx * WEAPON_DT
      m.y += m.vy * WEAPON_DT
      m.z += m.vz * WEAPON_DT
      dirX = m.vx / nextSpeed
      dirY = m.vy / nextSpeed
      dirZ = m.vz / nextSpeed
      m.fx = dirX
      m.fy = dirY
      m.fz = dirZ

      const nextPos: Vec3 = [m.x, m.y, m.z]
      m.sampleTick++
      // Sample every 4 ticks (30 Hz) for smooth replay & display-clock interpolation
      if (m.sampleTick % 4 === 0) {
        m.samples.push({
          time,
          x: m.x,
          y: m.y,
          z: m.z,
          fx: m.fx,
          fy: m.fy,
          fz: m.fz,
          burning,
        })
      }

      // Swept proximity hit check against live targets
      let hitRt: TargetRuntime | undefined
      let hitFrac = 2
      for (const rt of this.targetList) {
        if (rt.destroyed) continue
        const pose = targetPoseAt(rt.spec, time)
        const frac = segmentSphereHit(
          prevPos,
          nextPos,
          [pose.x, pose.y, pose.z],
          rt.spec.radius + spec.proximityRadius,
        )
        if (frac !== null && frac < hitFrac) {
          hitFrac = frac
          hitRt = rt
        }
      }

      if (hitRt) {
        const hitTime = time - WEAPON_DT * (1 - hitFrac)
        const hitPos: Vec3 = [
          lerp(prevPos[0], nextPos[0], hitFrac),
          lerp(prevPos[1], nextPos[1], hitFrac),
          lerp(prevPos[2], nextPos[2], hitFrac),
        ]
        m.samples.push({
          time: hitTime,
          x: hitPos[0],
          y: hitPos[1],
          z: hitPos[2],
          fx: m.fx,
          fy: m.fy,
          fz: m.fz,
          burning,
        })
        const rec = this.missileRecords.get(m.id)!
        rec.endTime = hitTime
        this.applyHit(m.id, m.weapon, hitRt, hitPos, spec.damage, hitTime)
        this.missiles.splice(i, 1)
        continue
      }

      // Terrain / sea hit
      const ground = this.groundAt(m.x, m.z)
      if (m.y <= ground) {
        const hitPos: Vec3 = [m.x, ground, m.z]
        m.samples.push({
          time,
          x: hitPos[0],
          y: hitPos[1],
          z: hitPos[2],
          fx: m.fx,
          fy: m.fy,
          fz: m.fz,
          burning: false,
        })
        const rec = this.missileRecords.get(m.id)!
        rec.endTime = time
        this.events.push({
          type: 'impact',
          time,
          projectileId: m.id,
          position: hitPos,
          surface: ground <= 0.05 ? 'water' : 'ground',
          weapon: m.weapon,
        })
        this.audioQueue.push({ type: 'explosion', time, position: hitPos })
        this.missiles.splice(i, 1)
        continue
      }

      // Burnout / self-destruct
      if (m.age >= spec.maxFlightTime) {
        m.samples.push({
          time,
          x: m.x,
          y: m.y,
          z: m.z,
          fx: m.fx,
          fy: m.fy,
          fz: m.fz,
          burning: false,
        })
        const rec = this.missileRecords.get(m.id)!
        rec.endTime = time
        this.events.push({
          type: 'impact',
          time,
          projectileId: m.id,
          position: nextPos,
          surface: 'air',
          weapon: m.weapon,
        })
        this.audioQueue.push({ type: 'impact', time, position: nextPos })
        this.missiles.splice(i, 1)
      }
    }
  }

  private applyHit(
    projectileId: number,
    weapon: WeaponId,
    rt: TargetRuntime,
    position: Vec3,
    damage: number,
    time: number,
  ) {
    this.events.push({
      type: 'hit',
      time,
      projectileId,
      targetId: rt.spec.id,
      position,
      weapon,
      damage,
    })
    rt.hp -= damage
    if (rt.hp <= 0 && !rt.destroyed) {
      rt.destroyed = true
      rt.destroyTime = time
      const pose = targetPoseAt(rt.spec, time)
      const destroyPos: Vec3 = [pose.x, pose.y, pose.z]
      this.events.push({
        type: 'destroy',
        time,
        targetId: rt.spec.id,
        position: destroyPos,
        weapon,
        kind: rt.spec.kind,
      })
      this.audioQueue.push({ type: 'explosion', time, position: destroyPos })
    }
  }

  /**
   * Computes HUD symbology for the displayed aircraft state s (display clock or replay).
   */
  hudState(s: FlightSample): WeaponHudState {
    const snap = this.snapshotAt(s.time)
    const spec = weaponById[snap.selected]
    const basis = aircraftBasis(s)

    let targetsAlive = 0
    const markers: { x: number; y: number; z: number; kind: TargetSpec['kind']; locked: boolean }[] = []

    // Find closest target in front for gun lead or missile seeker display
    let bestGunTarget: { pos: TargetPose; dist: number } | undefined
    let lockTargetId: string | undefined
    let lockPosition: Vec3 | undefined
    let lockRange: number | undefined
    let lockProgress = 0
    let locked = false
    let shoot = false

    const cosGunCone = Math.cos((20 * Math.PI) / 180)
    const cosSeeker = Math.cos(aim9xSpec.seekerHalfAngle)
    let bestGunScore = Infinity

    for (const ts of snap.targets) {
      if (ts.destroyed) continue
      targetsAlive++
      const tSpec = this.targetMap.get(ts.id)!.spec
      const pose = targetPoseAt(tSpec, s.time)
      const dx = pose.x - s.x,
        dy = pose.y - s.y,
        dz = pose.z - s.z
      const dist = Math.hypot(dx, dy, dz) || 1
      const cosAng = (dx * basis.forward[0] + dy * basis.forward[1] + dz * basis.forward[2]) / dist

      if (cosAng > 0.7 && dist < 8000) {
        markers.push({
          x: pose.x,
          y: pose.y,
          z: pose.z,
          kind: ts.kind,
          locked: false,
        })
      }

      if (snap.selected === 'gun' && cosAng >= cosGunCone && dist <= gunSpec.maxRange) {
        // Prefer air drones slightly when aiming near them, else nearest boresight target
        const score = dist * (1.25 - cosAng) * (ts.kind === 'drone' ? 0.7 : 1)
        if (score < bestGunScore) {
          bestGunScore = score
          bestGunTarget = { pos: pose, dist }
        }
      }
    }

    if (snap.selected === 'aim9x' && snap.ammo.aim9x > 0 && !s.grounded && !s.crashed) {
      // Use live seeker state when close to live simulation time, else deterministic check
      const nearLive = this.prevState && Math.abs(s.time - this.prevState.time) < 0.15
      if (nearLive && this.seekerTargetId) {
        const rt = this.targetMap.get(this.seekerTargetId)
        const ts = snap.targets.find((item) => item.id === this.seekerTargetId)
        if (rt && ts && !ts.destroyed) {
          const pose = targetPoseAt(rt.spec, s.time)
          const dist = Math.hypot(pose.x - s.x, pose.y - s.y, pose.z - s.z)
          lockTargetId = rt.spec.id
          lockPosition = [pose.x, pose.y, pose.z]
          lockRange = dist
          lockProgress = Math.min(1, this.seekerTimer / aim9xSpec.lockTime)
          locked = lockProgress >= 1
          shoot = locked && dist >= aim9xSpec.minRange && dist <= aim9xSpec.maxRange
        }
      } else {
        // Deterministic seeker preview during replay
        let bestScore = -Infinity
        for (const ts of snap.targets) {
          if (ts.destroyed) continue
          const rt = this.targetMap.get(ts.id)!
          if (rt.spec.irSignature <= 0) continue
          const pose = targetPoseAt(rt.spec, s.time)
          const dx = pose.x - s.x,
            dy = pose.y - s.y,
            dz = pose.z - s.z
          const dist = Math.hypot(dx, dy, dz)
          if (dist < aim9xSpec.minRange * 0.5 || dist > aim9xSpec.maxRange * 1.15) continue
          const cosAng = (dx * basis.forward[0] + dy * basis.forward[1] + dz * basis.forward[2]) / dist
          if (cosAng < cosSeeker) continue
          const score = cosAng + (ts.kind === 'drone' ? 0.5 : 0)
          if (score > bestScore) {
            bestScore = score
            lockTargetId = ts.id
            lockPosition = [pose.x, pose.y, pose.z]
            lockRange = dist
            lockProgress = 1
            locked = true
            shoot = dist >= aim9xSpec.minRange && dist <= aim9xSpec.maxRange
          }
        }
      }
      if (lockTargetId) {
        for (const m of markers) {
          if (
            lockPosition &&
            Math.abs(m.x - lockPosition[0]) < 0.01 &&
            Math.abs(m.z - lockPosition[2]) < 0.01
          ) {
            m.locked = locked
          }
        }
      }
    }

    let pipper: Vec3 | undefined
    let pipperRange: number | undefined
    if (snap.selected === 'gun' && !s.grounded) {
      const p = computeGunPipper(
        s,
        bestGunTarget ? bestGunTarget.pos : undefined,
        bestGunTarget
          ? { x: bestGunTarget.pos.vx, y: bestGunTarget.pos.vy, z: bestGunTarget.pos.vz }
          : undefined,
        this.groundAt,
      )
      pipper = p.point
      pipperRange = p.range
    }

    return {
      selected: snap.selected,
      label: spec.label,
      ammo: snap.ammo[snap.selected],
      gunAmmo: snap.ammo.gun,
      missileAmmo: snap.ammo.aim9x,
      pipper,
      pipperRange,
      lockTargetId,
      lockPosition,
      lockRange,
      lockProgress,
      locked,
      shoot,
      targetsAlive,
      targetsTotal: snap.targets.length,
      markers,
    }
  }

  /**
   * Pure reconstruction of the entire combat state at any simulation timestamp `time`.
   * Used by both the display clock (src/render/motion.ts) and replay/rewind so every
   * projectile, missile, target, rail store, and explosion renders smoothly at `s.time`.
   */
  snapshotAt(time: number): WeaponSnapshot {
    let selected: WeaponId = 'gun'
    const ammo: Record<WeaponId, number> = {
      gun: gunSpec.capacity,
      aim9x: aim9xSpec.capacity,
    }
    const rails: [boolean, boolean] = [true, true]
    const destroyedAt = new Map<string, number>()
    const projectiles: ActiveProjectileSnapshot[] = []
    const missiles: ActiveMissileSnapshot[] = []
    const missileTrails: {
      id: number
      fireTime: number
      endTime: number
      samples: readonly MissileSample[]
    }[] = []
    const effects: EffectEventSnapshot[] = []
    let muzzleFlash = 0

    for (const ev of this.events) {
      if (ev.time > time) break
      if (ev.type === 'select') {
        selected = ev.weapon
      } else if (ev.type === 'fire') {
        ammo[ev.weapon] = Math.max(0, ammo[ev.weapon] - 1)
        if (ev.weapon === 'aim9x' && (ev.station === 0 || ev.station === 1)) {
          rails[ev.station] = false
        }
        const age = time - ev.time
        if (ev.weapon === 'gun') {
          if (age >= 0 && age < 0.045) muzzleFlash = Math.max(muzzleFlash, 1 - age / 0.045)
          const endTime = this.projectileEndTimes.get(ev.id) ?? ev.time + gunSpec.maxFlightTime
          if (time < endTime) {
            projectiles.push({
              id: ev.id,
              weapon: ev.weapon,
              position: projectilePositionAt(ev.origin, ev.velocity, age, gunSpec.drag),
              velocity: projectileVelocityAt(ev.velocity, age, gunSpec.drag),
              age,
            })
          }
        } else if (ev.weapon === 'aim9x') {
          const rec = this.missileRecords.get(ev.id)
          if (rec && rec.samples.length > 0) {
            if (time <= rec.endTime + 4.0) {
              missileTrails.push({
                id: ev.id,
                fireTime: rec.fireTime,
                endTime: rec.endTime,
                samples: rec.samples,
              })
            }
            if (time < rec.endTime) {
              const pose = sampleMissileTrack(rec.samples, time)
              missiles.push({
                id: ev.id,
                position: [pose.x, pose.y, pose.z],
                forward: [pose.fx, pose.fy, pose.fz],
                age,
                burning: pose.burning,
                fireTime: ev.time,
                samples: rec.samples,
              })
            }
          }
        }
      } else if (ev.type === 'destroy') {
        destroyedAt.set(ev.targetId, ev.time)
        effects.push({
          type: 'explosion',
          id: effects.length + 1,
          time: ev.time,
          position: ev.position,
          kind: ev.kind,
        })
      } else if (ev.type === 'impact') {
        if (ev.weapon === 'aim9x' && ev.surface !== 'air') {
          effects.push({
            type: 'explosion',
            id: ev.projectileId * 10 + 1,
            time: ev.time,
            position: ev.position,
          })
        } else if (ev.surface === 'ground') {
          effects.push({
            type: 'groundImpact',
            id: ev.projectileId * 10 + 2,
            time: ev.time,
            position: ev.position,
          })
        } else if (ev.surface === 'air') {
          effects.push({
            type: 'airBurnout',
            id: ev.projectileId * 10 + 3,
            time: ev.time,
            position: ev.position,
          })
        }
      }
    }

    const targets: TargetSnapshot[] = this.targetList.map((rt) => {
      const destroyTime = destroyedAt.get(rt.spec.id)
      const destroyed = destroyTime !== undefined
      const sampleTime = destroyed ? destroyTime : time
      const pose = targetPoseAt(rt.spec, sampleTime)
      return {
        id: rt.spec.id,
        kind: rt.spec.kind,
        x: pose.x,
        y: pose.y,
        z: pose.z,
        heading: pose.heading,
        pitch: pose.pitch ?? 0,
        roll: pose.roll ?? 0,
        destroyed,
        destroyTime,
      }
    })

    return {
      time,
      selected,
      ammo,
      rails,
      muzzleFlash,
      targets,
      projectiles,
      missiles,
      missileTrails,
      effects,
    }
  }
}

export function sampleMissileTrack(samples: readonly MissileSample[], time: number): MissileSample {
  if (samples.length === 1 || time <= samples[0].time) return samples[0]
  const last = samples[samples.length - 1]
  if (time >= last.time) return last
  let lo = 0,
    hi = samples.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (samples[mid].time <= time) lo = mid
    else hi = mid
  }
  const a = samples[lo],
    b = samples[hi]
  const f = b.time > a.time ? (time - a.time) / (b.time - a.time) : 0
  const fx = lerp(a.fx, b.fx, f),
    fy = lerp(a.fy, b.fy, f),
    fz = lerp(a.fz, b.fz, f)
  const len = Math.hypot(fx, fy, fz) || 1
  return {
    time,
    x: lerp(a.x, b.x, f),
    y: lerp(a.y, b.y, f),
    z: lerp(a.z, b.z, f),
    fx: fx / len,
    fy: fy / len,
    fz: fz / len,
    burning: f < 0.5 ? a.burning : b.burning,
  }
}
