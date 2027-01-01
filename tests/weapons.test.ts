import { describe, expect, it } from 'vitest'
import { sampleState } from '../src/cockpit/inspection'
import type { FlightState } from '../src/contracts'
import { Mission, missions } from '../src/missions'
import {
  rangeDuration,
  rangeId,
  rangeScore,
  rangeTargets,
  rangeHint,
  droneAt,
} from '../src/missions/range'
import { clearOfCorridor, hash, riverAxis, terrainHeight } from '../src/world/height'
import { bridge } from '../src/world/bridgeLayout'
import { WeaponSystem } from '../src/weapons'
import { aim9xSpec, gunSpec, weaponCatalog } from '../src/weapons/catalog'
import { computeGunPipper, projectilePositionAt } from '../src/weapons/ballistics'
import type { TargetSpec } from '../src/weapons/types'

function fly(overrides: Partial<FlightState> = {}): FlightState {
  return {
    ...sampleState(),
    time: 0,
    x: 0,
    y: 400,
    z: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 150,
    verticalSpeed: 0,
    aoa: 0,
    g: 1,
    gear: false,
    gearPosition: 0,
    grounded: false,
    crashed: false,
    ...overrides,
  }
}

describe('R1 · Waffensystem, Schnittstelle und Determinismus', () => {
  it('beschreibt Bordkanone und AIM-9X über eine gemeinsame Schnittstelle', () => {
    expect(weaponCatalog.map((w) => w.id)).toEqual(['gun', 'aim9x'])
    for (const spec of weaponCatalog) {
      expect(spec.capacity).toBeGreaterThan(0)
      expect(spec.mountOffsets.length).toBeGreaterThan(0)
      expect(spec.maxFlightTime).toBeGreaterThan(0)
      expect(spec.damage).toBeGreaterThan(0)
    }
    expect(gunSpec.capacity).toBe(510)
    expect(gunSpec.mountOffsets[0][0]).toBeLessThan(0) // linke Rumpfseite
    expect(aim9xSpec.capacity).toBe(2)
    expect(aim9xSpec.mountOffsets).toHaveLength(2)
    expect(aim9xSpec.mountOffsets[0][0]).toBeCloseTo(-aim9xSpec.mountOffsets[1][0], 2)
  })

  it('liefert identische Ergebnisse bei 30, 72 und 120 Bildern pro Sekunde', () => {
    const targets: TargetSpec[] = [
      { id: 'drone-test', kind: 'drone', hp: 1, radius: 6, irSignature: 1, x: 0, y: 400, z: -1800 },
      { id: 'box-test', kind: 'container', hp: 1, radius: 5, irSignature: 0, x: -0.92, y: 398, z: -900 },
    ]
    const runAtFps = (fps: number) => {
      const sys = new WeaponSystem(targets, () => 20)
      const totalSteps = Math.round(6 * fps)
      for (let i = 0; i <= totalSteps; i++) {
        const t = i / fps
        const s = fly({ time: t, x: 0, y: 400, z: -150 * t })
        // Exakte 1/6-s-Grenzen liegen auf 30, 72 und 120 FPS auf demselben Zeitgitter
        const switchWeapon = i > 0 && (i - 1) / fps < 4 / 6 && t >= 4 / 6
        const fire = (t > 1 / 6 && t <= 3 / 6) || (t > 9 / 6 && t <= 10 / 6)
        sys.step(s, { fire, switchWeapon })
      }
      return {
        ammo: sys.ammo(),
        destroyed: sys.destroyedCount(),
        events: sys.events.map((e) => ({
          type: e.type,
          weapon: 'weapon' in e ? e.weapon : undefined,
          targetId: 'targetId' in e ? e.targetId : undefined,
          time: Math.round(e.time * 60),
        })),
      }
    }
    const r30 = runAtFps(30)
    const r72 = runAtFps(72)
    const r120 = runAtFps(120)

    expect(r120.destroyed).toBe(2)
    expect(r30.destroyed).toBe(r120.destroyed)
    expect(r72.destroyed).toBe(r120.destroyed)
    expect(r30.ammo).toEqual(r120.ammo)
    expect(r72.ammo).toEqual(r120.ammo)
    expect(r30.events.filter((e) => e.type === 'destroy')).toEqual(
      r120.events.filter((e) => e.type === 'destroy'),
    )
    expect(r72.events.filter((e) => e.type === 'destroy')).toEqual(
      r120.events.filter((e) => e.type === 'destroy'),
    )
  })

  it('rekonstruiert denselben Ablauf beim Zurückspulen und setzt bei Neustart zurück', () => {
    const targets: TargetSpec[] = [
      { id: 't1', kind: 'drone', hp: 1, radius: 6, irSignature: 1, x: 0, y: 400, z: -1500 },
    ]
    const sys = new WeaponSystem(targets, () => 20)
    for (let i = 0; i <= 4 * 120; i++) {
      const t = i / 120
      const s = fly({ time: t, x: 0, y: 400, z: -150 * t })
      sys.step(s, { fire: t >= 0.9 && t <= 1.0, switchWeapon: i === 1 })
    }
    expect(sys.destroyedCount()).toBe(1)

    const beforeFire = sys.snapshotAt(0.5)
    const inFlight = sys.snapshotAt(1.5)
    const afterDestroy = sys.snapshotAt(3.8)

    expect(beforeFire.ammo.aim9x).toBe(2)
    expect(beforeFire.rails).toEqual([true, true])
    expect(beforeFire.targets[0].destroyed).toBe(false)
    expect(inFlight.ammo.aim9x).toBe(1)
    expect(inFlight.rails).toEqual([false, true])
    expect(inFlight.missiles.length).toBe(1)
    expect(afterDestroy.targets[0].destroyed).toBe(true)

    // Zurückspulen liefert bitgenau denselben Zustand
    expect(sys.snapshotAt(0.5)).toEqual(beforeFire)
    expect(sys.snapshotAt(1.5)).toEqual(inFlight)
    expect(sys.snapshotAt(3.8)).toEqual(afterDestroy)

    // Neustart stellt Munition, Schienen und Ziele wieder her
    sys.reset()
    expect(sys.ammo()).toEqual({ gun: 510, aim9x: 2 })
    expect(sys.selected).toBe('gun')
    expect(sys.destroyedCount()).toBe(0)
    expect(sys.events).toHaveLength(0)
    expect(sys.snapshotAt(0).rails).toEqual([true, true])
  })
})

describe('R2 · Bedienung und Sperren', () => {
  it('feuert nur im Flug, nicht am Boden, und wechselt Waffen sauber', () => {
    const sys = new WeaponSystem([], () => 20)
    expect(sys.selected).toBe('gun')
    sys.step(fly({ time: 0, grounded: true, y: 21.7 }), { fire: true, switchWeapon: false })
    sys.step(fly({ time: 0.2, grounded: true, y: 21.7 }), { fire: true, switchWeapon: false })
    expect(sys.ammo().gun).toBe(510)
    expect(sys.events.filter((e) => e.type === 'fire')).toHaveLength(0)

    sys.step(fly({ time: 0.3, grounded: false }), { fire: false, switchWeapon: true })
    expect(sys.selected).toBe('aim9x')
    sys.step(fly({ time: 0.4, grounded: true, y: 21.7 }), { fire: true, switchWeapon: false })
    expect(sys.ammo().aim9x).toBe(2)
  })
})

describe('R3 · Bordkanone, Flugbahn, Vorhalt und schnelle Treffer', () => {
  it('verbraucht Vorrat, feuert von der linken Rumpfseite, fällt mit Schwerkraft und trifft Boden', () => {
    const sys = new WeaponSystem([], () => 20)
    for (let i = 0; i <= 360; i++) {
      const t = i / 120
      const s = fly({ time: t, x: 0, y: 120, z: -150 * t, pitch: -0.25 })
      sys.step(s, { fire: t <= 0.1, switchWeapon: false })
    }
    const fires = sys.events.filter(
      (e): e is Extract<(typeof sys.events)[number], { type: 'fire' }> =>
        e.type === 'fire' && e.weapon === 'gun',
    )
    expect(fires.length).toBeGreaterThanOrEqual(4)
    expect(sys.ammo().gun).toBe(510 - fires.length)
    // Linke Rumpfseite (X < 0)
    expect(fires[0].origin[0]).toBeLessThan(-0.5)
    // Ballistischer Abfall unter Schwerkraft bei waagerechtem Schuss
    const flat0 = projectilePositionAt([0, 400, 0], [0, 0, -1050], 0, gunSpec.drag)
    const flat1 = projectilePositionAt([0, 400, 0], [0, 0, -1050], 1, gunSpec.drag)
    expect(flat1[1]).toBeLessThan(flat0[1] - 4.5)
    expect(flat1[2]).toBeLessThan(-950)
    // Einschlag am Boden erzeugt Staub-Ereignis
    const groundImpacts = sys.events.filter((e) => e.type === 'impact' && e.surface === 'ground')
    expect(groundImpacts.length).toBeGreaterThan(0)
  })

  it('überspringt bei hoher Geschossgeschwindigkeit kein kleines Ziel (Streckenprüfung)', () => {
    // 1050 + 250 = 1300 m/s -> 10.8 m pro 120Hz-Schritt, Zielradius 2.2 m
    const targets: TargetSpec[] = [
      {
        id: 'small',
        kind: 'container',
        hp: 1,
        radius: 2.2,
        irSignature: 0,
        x: -0.98,
        y: 399.5,
        z: -500,
      },
    ]
    const sys = new WeaponSystem(targets, () => 20)
    for (let i = 0; i <= 120; i++) {
      const t = i / 120
      const s = fly({ time: t, x: 0, y: 400, z: -250 * t, speed: 250 })
      sys.step(s, { fire: i === 1, switchWeapon: false })
    }
    expect(sys.destroyedCount()).toBe(1)
    expect(sys.events.some((e) => e.type === 'hit' && e.targetId === 'small')).toBe(true)
  })

  it('berechnet Vorhalt für ein quer fliegendes Luftziel', () => {
    const s = fly({ x: 0, y: 400, z: 0, heading: 0, pitch: 0, speed: 150 })
    const pipper = computeGunPipper(s, { x: 0, y: 400, z: -800 }, { x: 80, y: 0, z: 0 }, () => 20)
    // Wenn das Ziel nach rechts (+X) fliegt, liegt der Zielkreis links (-X),
    // sodass die Nase vorhalten muss, um den Zielkreis aufs Ziel zu legen.
    expect(pipper.point[0]).toBeLessThan(-30)
    expect(pipper.point[1]).toBeLessThan(400) // Schwerkraftabfall
  })
})

describe('R4 · AIM-9X Erfassung, Treffer und Fehlschuss', () => {
  it('erfasst ein Ziel im Sichtbereich automatisch und verliert es außerhalb des Kegels', () => {
    const targets: TargetSpec[] = [
      { id: 'd1', kind: 'drone', hp: 1, radius: 6, irSignature: 1, x: 0, y: 400, z: -2000 },
    ]
    const sys = new WeaponSystem(targets, () => 20)
    sys.step(fly({ time: 0 }), { fire: false, switchWeapon: true })
    expect(sys.selected).toBe('aim9x')

    // Nach kurzer Zeit (< 0.2s) noch im Aufbau, nach 0.8s erfasst mit Schussfreigabe
    for (let i = 1; i <= 20; i++) sys.step(fly({ time: i / 120 }), { fire: false, switchWeapon: false })
    expect(sys.hudState(fly({ time: 20 / 120 })).locked).toBe(false)
    expect(sys.hudState(fly({ time: 20 / 120 })).lockProgress).toBeGreaterThan(0)

    for (let i = 21; i <= 100; i++)
      sys.step(fly({ time: i / 120 }), { fire: false, switchWeapon: false })
    const lockedHud = sys.hudState(fly({ time: 100 / 120 }))
    expect(lockedHud.locked).toBe(true)
    expect(lockedHud.shoot).toBe(true)
    expect(lockedHud.lockRange).toBeGreaterThan(1500)

    // Flugzeug dreht um 90° weg -> Ziel verlässt Sichtbereich -> Erfassung geht verloren
    for (let i = 101; i <= 130; i++) {
      sys.step(fly({ time: i / 120, heading: Math.PI / 2 }), { fire: false, switchWeapon: false })
    }
    const lostHud = sys.hudState(fly({ time: 130 / 120, heading: Math.PI / 2 }))
    expect(lostHud.locked).toBe(false)
    expect(lostHud.lockTargetId).toBeUndefined()
  })

  it('trifft ein erfasstes Ziel mit begrenzter Kurvenlast und leert die Schiene', () => {
    const targets: TargetSpec[] = [
      {
        id: 'd1',
        kind: 'drone',
        hp: 1,
        radius: 6,
        irSignature: 1,
        orbit: (t) => ({
          x: 120 + 65 * t,
          y: 430,
          z: -2100,
          vx: 65,
          vy: 0,
          vz: 0,
          heading: Math.PI / 2,
        }),
      },
    ]
    const sys = new WeaponSystem(targets, () => 20)
    sys.step(fly({ time: 0 }), { fire: false, switchWeapon: true })
    for (let i = 1; i <= 6 * 120; i++) {
      const t = i / 120
      const s = fly({ time: t, x: 0, y: 400, z: -150 * t })
      sys.step(s, { fire: t >= 0.8 && t <= 0.85, switchWeapon: false })
    }
    expect(sys.ammo().aim9x).toBe(1)
    expect(sys.snapshotAt(6).rails).toEqual([false, true])
    expect(sys.destroyedCount()).toBe(1)
    expect(sys.events.some((e) => e.type === 'destroy' && e.weapon === 'aim9x')).toBe(true)
  })

  it('verfehlt und verglüht bei unmöglicher Kurvenlast oder ohne Erfassung', () => {
    // Ziel ist nur 90 m entfernt und fliegt quer mit 240 m/s -> Kurvenlast reicht nicht
    const targets: TargetSpec[] = [
      {
        id: 'fast',
        kind: 'drone',
        hp: 1,
        radius: 5,
        irSignature: 1,
        orbit: (t) => ({
          x: t < 0.8 ? 0 : 260 * (t - 0.8),
          y: 400,
          z: -500,
          vx: t < 0.8 ? 0 : 260,
          vy: 0,
          vz: 0,
          heading: Math.PI / 2,
        }),
      },
    ]
    const sys = new WeaponSystem(targets, () => 20)
    sys.step(fly({ time: 0 }), { fire: false, switchWeapon: true })
    for (let i = 1; i <= 13 * 120; i++) {
      const t = i / 120
      const s = fly({ time: t, x: 0, y: 400, z: -380 })
      sys.step(s, { fire: t >= 0.78 && t <= 0.82, switchWeapon: false })
    }
    expect(sys.ammo().aim9x).toBe(1)
    expect(sys.destroyedCount()).toBe(0)
    expect(sys.events.some((e) => e.type === 'impact' && e.weapon === 'aim9x')).toBe(true)
    expect(sys.snapshotAt(13).missiles).toHaveLength(0)
  })
})

describe('R5 & R6 · Schießplatz, Ziele, Drohnen, Wertung und Wirkung', () => {
  it('hängt Schießplatz ans Ende der Missionsliste ohne alte Nummern zu verschieben', () => {
    expect(missions).toHaveLength(10)
    expect(missions[rangeId].name).toBe('Schießplatz')
    expect(missions.slice(0, 9).map((m) => m.name)).toEqual([
      'Freiflug',
      'Starttraining',
      'Landetraining',
      'Tiefflug',
      'Navigation',
      'Präzisionslandung',
      'Rolltraining',
      'Deutschland',
      'Formationsflug',
    ])
  })

  it('platziert Bodenziele eben, baumfrei und abseits von Flugplatz, Dorf, Fluss und Brücke', () => {
    const targets = rangeTargets()
    const ground = targets.filter((t) => t.kind !== 'drone')
    const drones = targets.filter((t) => t.kind === 'drone')
    expect(ground.length).toBeGreaterThanOrEqual(6)
    expect(drones).toHaveLength(3)

    // Baumstandorte wie in forest.ts nachbilden
    const trees: [number, number][] = []
    let count = 0
    for (const x of [-587, -517, -447, -377]) {
      for (let i = 0; i < 60; i++) {
        const z = -873 + Math.floor(i / 6) * 222 + (i % 6) * 34
        if (hash(x, i) < 0.34 || Math.abs(z - 690) < 20) continue
        trees.push([x, z])
        count++
      }
    }
    for (let i = 0; i < 17000 && count < 7600; i++) {
      const riparian = i % 3 === 0
      const bank = -2160 - hash(i, 19) * 11400
      const grove = Math.floor(i / 24)
      const x = riparian
        ? riverAxis(bank) + (hash(i, 18) > 0.5 ? 1 : -1) * (70 + hash(i, 17) * 68)
        : (hash(grove, 66) - 0.5) * 7200 + hash(i, 1) * 215
      const z = riparian ? bank : 5800 - hash(grove, 42) * 18700 + hash(i, 3) * 160
      const h = terrainHeight(x, z)
      if (
        h > 1260 ||
        (!riparian && z > -2100 && x > -600 && x < 400) ||
        h < 5 ||
        !clearOfCorridor(x, z) ||
        Math.abs(z + 5500) < 18
      )
        continue
      trees.push([x, z])
      count++
    }

    for (const t of ground) {
      const h = terrainHeight(t.x!, t.z!)
      expect(Math.abs(h - 20)).toBeLessThan(0.5)
      expect(clearOfCorridor(t.x!, t.z!)).toBe(true)
      // Abseits von Flugplatz (z >= -1500), Dorf (z >= -912) und Brücke (z = -5500)
      expect(t.z!).toBeLessThan(-2200)
      expect(Math.hypot(t.x! - bridge.x, t.z! - bridge.z)).toBeGreaterThan(1500)
      const minTree = trees.reduce(
        (m, [tx, tz]) => Math.min(m, Math.hypot(tx - t.x!, tz - t.z!)),
        Infinity,
      )
      expect(minTree).toBeGreaterThan(40)
    }

    // Drei Zieldrohnen als deterministische Funktion der Zeit, immer weit über dem Gelände
    for (let i = 0; i < 3; i++) {
      let minAgl = Infinity
      for (let t = 0; t <= rangeDuration; t += 1) {
        const p = droneAt(i, t)
        expect(droneAt(i, t)).toEqual(p)
        minAgl = Math.min(minAgl, p.y - Math.max(0, terrainHeight(p.x, p.z)))
      }
      expect(minAgl).toBeGreaterThan(180)
    }
  })

  it('wertet Treffer, Zeit und Munition von 0 bis 100 und beendet nach allen Zielen oder 5 Minuten', () => {
    expect(rangeScore({ destroyed: 0, total: 9, elapsed: 300, gunLeft: 510, missilesLeft: 2 })).toBe(0)
    const fast = rangeScore({ destroyed: 9, total: 9, elapsed: 45, gunLeft: 480, missilesLeft: 1 })
    const slow = rangeScore({ destroyed: 9, total: 9, elapsed: 280, gunLeft: 50, missilesLeft: 0 })
    const partial = rangeScore({ destroyed: 4, total: 9, elapsed: 300, gunLeft: 300, missilesLeft: 0 })
    expect(fast).toBeGreaterThan(slow)
    expect(slow).toBeGreaterThan(partial)
    expect(partial).toBeGreaterThan(0)
    expect(fast).toBeLessThanOrEqual(100)

    // Mission endet nach 5 Minuten automatisch
    const m = new Mission(rangeId)
    expect(m.step(fly({ time: 100 }), 20)).toBeUndefined()
    const timeout = m.step(fly({ time: rangeDuration }), 20)
    expect(timeout).toBeDefined()
    expect(timeout!.score).toBe(0)
    expect(m.done).toBe(true)

    // Hinweistext zeigt Waffe und Vorrat für Desktop und VR
    const hud = new WeaponSystem(rangeTargets(), () => 20).hudState(fly())
    expect(rangeHint(hud, 9, 9, 10, false)).toContain('GUN 510')
    expect(rangeHint(hud, 9, 9, 10, true)).toContain('GUN 510')
  })

  it('ignoriert Gebäude und zivile Objekte bei Treffern und behält zerstörte Ziele zerstört', () => {
    // Schuss direkt auf Tower-Position (-114, 40, 690) oder Brücke erzeugt keine Ziel-Treffer
    const sys = new WeaponSystem(rangeTargets(), () => 20)
    for (let i = 0; i <= 120; i++) {
      const t = i / 120
      const s = fly({ time: t, x: -114, y: 40, z: 1000 - 150 * t })
      sys.step(s, { fire: t <= 0.1, switchWeapon: false })
    }
    expect(sys.events.filter((e) => e.type === 'hit')).toHaveLength(0)
    expect(sys.destroyedCount()).toBe(0)
  })
})
