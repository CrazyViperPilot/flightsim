import { afterEach, describe, expect, it, vi } from 'vitest'
import { FlightAudio, maxSources } from '../src/audio'
import type { Surroundings } from '../src/audio/levels'
import { loopRate, loops, shots } from '../src/audio/synth'
import {
  GUN_HOLD,
  GUN_TAIL,
  SOUND_SPEED,
  createWeaponAudioFrame,
  selectWeaponAudio,
  type WeaponAudioListener,
} from '../src/audio/weapons'
import type { FlightState } from '../src/contracts'
import { WeaponSystem } from '../src/weapons'
import type { TargetSpec, WeaponEvent } from '../src/weapons/types'

const baseFlight: FlightState = {
  time: 0,
  x: 0,
  y: 400,
  z: 0,
  heading: 0,
  pitch: 0,
  roll: 0,
  speed: 150,
  verticalSpeed: 0,
  aoa: 0.03,
  g: 1,
  fuel: 1,
  rpm: 0.8,
  gearPosition: 0,
  noseCompression: 0,
  leftCompression: 0,
  rightCompression: 0,
  noseSteer: 0,
  noseSpin: 0,
  leftSpin: 0,
  rightSpin: 0,
  aileron: 0,
  elevator: 0,
  rudder: 0,
  brakePosition: 0,
  gear: false,
  grounded: false,
  crashed: false,
  throttle: 0.5,
  airbrake: false,
}

function listener(overrides: Partial<WeaponAudioListener> = {}): WeaponAudioListener {
  return {
    x: 0,
    y: 400,
    z: 0,
    heading: 0,
    look: 0,
    external: false,
    seeker: 'off',
    crashed: false,
    ...overrides,
  }
}

function gunFire(time: number, id: number): WeaponEvent {
  return {
    type: 'fire',
    time,
    id,
    weapon: 'gun',
    station: 0,
    origin: [-0.98, 400.24, -2.25],
    velocity: [0, 0, -1200],
    forward: [0, 0, -1],
  }
}

function missileFire(time: number, id: number, station = 0): WeaponEvent {
  return {
    type: 'fire',
    time,
    id,
    weapon: 'aim9x',
    station,
    origin: [station === 0 ? -4.95 : 4.95, 399.99, 1.85],
    velocity: [0, 0, -185],
    forward: [0, 0, -1],
  }
}

function destroyEvent(
  time: number,
  x: number,
  y: number,
  z: number,
  weapon: 'gun' | 'aim9x' = 'aim9x',
): WeaponEvent {
  return {
    type: 'destroy',
    time,
    targetId: 't1',
    position: [x, y, z],
    weapon,
    kind: 'drone',
  }
}

function gunImpact(time: number, id: number, x: number, y: number, z: number): WeaponEvent {
  return {
    type: 'impact',
    time,
    projectileId: id,
    position: [x, y, z],
    surface: 'ground',
    weapon: 'gun',
  }
}

describe('Kanone · Dauerton mit Beginn, Verlauf und Auslauf', () => {
  const burst: WeaponEvent[] = Array.from({ length: 18 }, (_, i) => gunFire(1 + i / 60, i + 1))
  const lastShot = 1 + 17 / 60

  it('startet sofort beim ersten Schuss, bleibt während des Feuerstoßes aktiv und läuft kurz aus', () => {
    const before = selectWeaponAudio(burst, 0.95, 0.99, listener())
    expect(before.gun).toBe(0)
    expect(before.shots).toHaveLength(0)

    const start = selectWeaponAudio(burst, 0.99, 1.0, listener())
    expect(start.gun).toBeGreaterThan(0.4)
    // Dauerton statt Einzelsound pro Schuss
    expect(start.shots).toHaveLength(0)

    const mid = selectWeaponAudio(burst, 1.1, 1.12, listener())
    expect(mid.gun).toBeCloseTo(start.gun, 3)
    expect(mid.shots).toHaveLength(0)

    const hold = selectWeaponAudio(burst, lastShot, lastShot + GUN_HOLD * 0.5, listener())
    expect(hold.gun).toBeCloseTo(start.gun, 3)

    const tail = selectWeaponAudio(
      burst,
      lastShot + GUN_HOLD,
      lastShot + (GUN_HOLD + GUN_TAIL) * 0.5,
      listener(),
    )
    expect(tail.gun).toBeGreaterThan(0)
    expect(tail.gun).toBeLessThan(start.gun)

    const done = selectWeaponAudio(
      burst,
      lastShot + GUN_TAIL - 0.01,
      lastShot + GUN_TAIL + 0.01,
      listener(),
    )
    expect(done.gun).toBe(0)
  })

  it('klingt in der Außenansicht lauter und heller als im Cockpit', () => {
    const inside = selectWeaponAudio(burst, 1.05, 1.07, listener({ external: false }))
    const outside = selectWeaponAudio(burst, 1.05, 1.07, listener({ external: true }))
    expect(outside.gun).toBeGreaterThan(inside.gun * 1.2)
    expect(outside.gunTone).toBeGreaterThan(inside.gunTone * 2)
  })
})

describe('Einzelereignisse · Raketenstart, Explosion, Einschläge und Waffenwechsel', () => {
  it('erzeugt genau einen Ton pro AIM-9X-Start (sofort) und pro Explosion', () => {
    const events: WeaponEvent[] = [
      { type: 'select', time: 0.5, weapon: 'aim9x' },
      missileFire(1.0, 1, 0),
      missileFire(1.6, 2, 1),
      {
        type: 'hit',
        time: 2.0,
        projectileId: 1,
        targetId: 't1',
        position: [0, 400, -340],
        weapon: 'aim9x',
        damage: 10,
      },
      destroyEvent(2.0, 0, 400, -340, 'aim9x'),
      {
        type: 'impact',
        time: 2.5,
        projectileId: 2,
        position: [340, 20, 0],
        surface: 'ground',
        weapon: 'aim9x',
      },
    ]
    const counts = { click: 0, missile: 0, explosion: 0, impact: 0 }
    const missilePans: number[] = []
    let prev = 0
    for (let i = 1; i <= 6 * 60; i++) {
      const t = i / 60
      const frame = selectWeaponAudio(events, prev, t, listener())
      for (const s of frame.shots) {
        counts[s.kind]++
        if (s.kind === 'missile') missilePans.push(s.pan)
      }
      prev = t
    }
    expect(counts.click).toBe(1)
    expect(counts.missile).toBe(2)
    expect(counts.explosion).toBe(2)
    expect(counts.impact).toBe(0)
    // Linke und rechte Flügelspitze
    expect(missilePans[0]).toBeLessThan(0)
    expect(missilePans[1]).toBeGreaterThan(0)
  })

  it('begrenzt Einschläge der Kanone stark in der Anzahl und hält sie leiser als Explosionen', () => {
    const events: WeaponEvent[] = Array.from({ length: 60 }, (_, i) =>
      gunImpact(1 + i / 60, i + 1, 0, 20, -340),
    )
    let impacts = 0
    let maxImpactGain = 0
    let prev = 0
    for (let i = 1; i <= 5 * 60; i++) {
      const t = i / 60
      const frame = selectWeaponAudio(events, prev, t, listener({ external: true }))
      for (const s of frame.shots) {
        if (s.kind === 'impact') {
          impacts++
          maxImpactGain = Math.max(maxImpactGain, s.gain)
        }
      }
      prev = t
    }
    expect(impacts).toBeGreaterThanOrEqual(4)
    expect(impacts).toBeLessThanOrEqual(10)

    const exp = selectWeaponAudio([destroyEvent(1, 0, 20, -340)], 1.0, 2.5, listener({ external: true }))
    expect(exp.jump).toBe(true) // sanity: 1.5s is a jump
    const expStep = selectWeaponAudio(
      [destroyEvent(1, 0, 20, -340)],
      1 + Math.hypot(0, -380, -340) / SOUND_SPEED - 0.02,
      1 + Math.hypot(0, -380, -340) / SOUND_SPEED + 0.02,
      listener({ external: true }),
    )
    expect(expStep.shots).toHaveLength(1)
    expect(maxImpactGain).toBeLessThan(expStep.shots[0].gain * 0.5)
  })
})

describe('Schallverzögerung, Entfernung, Panorama und Innen/Außen', () => {
  it('verzögert entfernte Explosionen mit 340 m/s und macht sie leiser und dumpfer', () => {
    const nearPos: [number, number, number] = [0, 400, -680] // 2.0 s delay
    const farPos: [number, number, number] = [0, 400, -1700] // 5.0 s delay
    const nearEvents: WeaponEvent[] = [destroyEvent(1.0, ...nearPos)]
    const farEvents: WeaponEvent[] = [destroyEvent(1.0, ...farPos)]

    // Vor Ankunft still
    expect(selectWeaponAudio(nearEvents, 2.9, 2.98, listener()).shots).toHaveLength(0)
    // Bei exakt 1 + 680/340 = 3.0 s Ankunft
    const nearHit = selectWeaponAudio(nearEvents, 2.98, 3.02, listener({ external: true }))
    expect(nearHit.shots).toHaveLength(1)
    expect(nearHit.shots[0].kind).toBe('explosion')
    // Danach nicht erneut
    expect(selectWeaponAudio(nearEvents, 3.02, 3.06, listener()).shots).toHaveLength(0)

    expect(selectWeaponAudio(farEvents, 5.9, 5.98, listener({ external: true })).shots).toHaveLength(0)
    const farHit = selectWeaponAudio(farEvents, 5.98, 6.02, listener({ external: true }))
    expect(farHit.shots).toHaveLength(1)
    expect(farHit.shots[0].gain).toBeLessThan(nearHit.shots[0].gain * 0.65)
    expect(farHit.shots[0].cutoff).toBeLessThan(nearHit.shots[0].cutoff * 0.7)

    // Im Cockpit gedämpfter als außen
    const nearCockpit = selectWeaponAudio(nearEvents, 2.98, 3.02, listener({ external: false }))
    expect(nearCockpit.shots[0].gain).toBeLessThan(nearHit.shots[0].gain)
    expect(nearCockpit.shots[0].cutoff).toBeLessThan(nearHit.shots[0].cutoff * 0.5)
  })

  it('verteilt entfernte Ereignisse nach links und rechts und dreht mit dem Blick', () => {
    const rightEv: WeaponEvent[] = [destroyEvent(1.0, 680, 400, 0)]
    const leftEv: WeaponEvent[] = [destroyEvent(1.0, -680, 400, 0)]
    const r = selectWeaponAudio(rightEv, 2.98, 3.02, listener())
    const l = selectWeaponAudio(leftEv, 2.98, 3.02, listener())
    expect(r.shots[0].pan).toBeGreaterThan(0.5)
    expect(l.shots[0].pan).toBeLessThan(-0.5)

    // Nach links blicken legt ein Ereignis voraus nach rechts
    const aheadEv: WeaponEvent[] = [destroyEvent(1.0, 0, 400, -680)]
    const looked = selectWeaponAudio(aheadEv, 2.98, 3.02, listener({ look: Math.PI / 2 }))
    expect(looked.shots[0].pan).toBeGreaterThan(0.5)
  })

  it('verpasst bei schnellem Anflug auf die Explosion keine Wellenfront', () => {
    // Jet fliegt mit 250 m/s nach Norden (-Z) auf Explosion bei z = -1500 zu
    const events: WeaponEvent[] = [destroyEvent(1.0, 0, 400, -1500)]
    let hits = 0
    for (let i = 1; i <= 5 * 30; i++) {
      const prevT = (i - 1) / 30
      const t = i / 30
      const frame = selectWeaponAudio(events, prevT, t, listener({ z: -250 * t, prevZ: -250 * prevT }))
      hits += frame.shots.filter((s) => s.kind === 'explosion').length
    }
    expect(hits).toBe(1)
  })
})

describe('Suchton der AIM-9X · nur im Cockpit', () => {
  it('spielt Knurren bei Erfassung, klaren Ton bei festem Lock und bleibt außen stumm', () => {
    const off = selectWeaponAudio([], 1.0, 1.02, listener({ seeker: 'off', external: false }))
    expect(off.seekerGrowl).toBe(0)
    expect(off.seekerLock).toBe(0)

    const track = selectWeaponAudio([], 1.0, 1.02, listener({ seeker: 'tracking', external: false }))
    expect(track.seekerGrowl).toBeGreaterThan(0)
    expect(track.seekerLock).toBe(0)

    const locked = selectWeaponAudio([], 1.0, 1.02, listener({ seeker: 'locked', external: false }))
    expect(locked.seekerLock).toBeGreaterThan(0)
    expect(locked.seekerGrowl).toBe(0)

    const extTrack = selectWeaponAudio([], 1.0, 1.02, listener({ seeker: 'tracking', external: true }))
    const extLock = selectWeaponAudio([], 1.0, 1.02, listener({ seeker: 'locked', external: true }))
    expect(extTrack.seekerGrowl + extTrack.seekerLock).toBe(0)
    expect(extLock.seekerGrowl + extLock.seekerLock).toBe(0)
  })
})

describe('Determinismus bei 30, 72 und 120 FPS sowie Wiederholung (0,25× bis 2× und Spulen)', () => {
  function runScenario() {
    const targets: TargetSpec[] = [
      { id: 'drone-1', kind: 'drone', hp: 1, radius: 6, irSignature: 1, x: 0, y: 400, z: -1800 },
      { id: 'box-1', kind: 'container', hp: 1, radius: 5, irSignature: 0, x: -0.98, y: 399, z: -800 },
    ]
    const sys = new WeaponSystem(targets, () => 20)
    for (let i = 0; i <= 10 * 120; i++) {
      const t = i / 120
      const s = { ...baseFlight, time: t, z: -150 * t }
      const switchWeapon = i === 120 // 1.0 s
      const fire = (t >= 0.25 && t <= 0.5) || (t >= 2.0 && t <= 2.05)
      sys.step(s, { fire, switchWeapon })
    }
    expect(sys.destroyedCount()).toBe(2)
    return sys.events
  }

  const scenarioEvents = runScenario()

  function playback(fps: number, rate = 1) {
    const frame = createWeaponAudioFrame()
    const counts = { click: 0, missile: 0, explosion: 0, impact: 0 }
    const arrivalTimes: { kind: string; time: number }[] = []
    let gunStart = -1
    let gunEnd = -1
    let wasGun = false
    const totalSteps = Math.round((10 * fps) / rate)
    let prevT = 0
    for (let i = 1; i <= totalSteps; i++) {
      const t = (i * rate) / fps
      selectWeaponAudio(
        scenarioEvents,
        prevT,
        t,
        listener({ z: -150 * t, prevZ: -150 * prevT, external: true }),
        frame,
      )
      if (frame.gun > 0 && !wasGun) gunStart = t
      if (frame.gun === 0 && wasGun) gunEnd = t
      wasGun = frame.gun > 0
      for (const s of frame.shots) {
        counts[s.kind]++
        arrivalTimes.push({ kind: s.kind, time: t })
      }
      prevT = t
    }
    return { counts, arrivalTimes, gunStart, gunEnd }
  }

  it('liefert gleiche Ergebnisse bei 30, 72 und 120 Bildern pro Sekunde', () => {
    const r30 = playback(30)
    const r72 = playback(72)
    const r120 = playback(120)

    expect(r120.counts.click).toBe(1)
    expect(r120.counts.missile).toBe(1)
    expect(r120.counts.explosion).toBe(2)

    expect(r30.counts).toEqual(r120.counts)
    expect(r72.counts).toEqual(r120.counts)
    expect(Math.abs(r30.gunStart - r120.gunStart)).toBeLessThan(0.05)
    expect(Math.abs(r72.gunStart - r120.gunStart)).toBeLessThan(0.05)
    expect(Math.abs(r30.gunEnd - r120.gunEnd)).toBeLessThan(0.05)
    expect(Math.abs(r72.gunEnd - r120.gunEnd)).toBeLessThan(0.05)

    for (let i = 0; i < r120.arrivalTimes.length; i++) {
      expect(r30.arrivalTimes[i].kind).toBe(r120.arrivalTimes[i].kind)
      expect(Math.abs(r30.arrivalTimes[i].time - r120.arrivalTimes[i].time)).toBeLessThan(0.05)
      expect(r72.arrivalTimes[i].kind).toBe(r120.arrivalTimes[i].kind)
      expect(Math.abs(r72.arrivalTimes[i].time - r120.arrivalTimes[i].time)).toBeLessThan(0.03)
    }
  })

  it('stimmt in der Wiederholung bei 0,25×, 0,5×, 1× und 2× überein', () => {
    const r1 = playback(60, 1)
    expect(playback(60, 0.25).counts).toEqual(r1.counts)
    expect(playback(60, 0.5).counts).toEqual(r1.counts)
    expect(playback(60, 2).counts).toEqual(r1.counts)
  })

  it('spielt bei Sprüngen vorwärts und rückwärts keine übersprungenen Töne nach', () => {
    // Sprung vorwärts über Waffenwechsel, Raketenstart und Explosionen hinweg
    const forward = selectWeaponAudio(scenarioEvents, 0.1, 8.0, listener({ z: -1200, prevZ: -15 }))
    expect(forward.jump).toBe(true)
    expect(forward.shots).toHaveLength(0)
    expect(forward.gun).toBe(0)

    // Sprung rückwärts über den gesamten Kampf zurück
    const backward = selectWeaponAudio(scenarioEvents, 8.0, 0.1, listener({ z: -15, prevZ: -1200 }))
    expect(backward.jump).toBe(true)
    expect(backward.shots).toHaveLength(0)
    expect(backward.gun).toBe(0)

    // Danach normales Abspielen reproduziert dieselben Töne erneut
    expect(playback(60, 1).counts).toEqual(playback(60, 1).counts)
  })
})

describe('Stille ohne Waffen, Synthese, Quellengrenze und aufgeräumte Schnittstelle', () => {
  afterEach(() => void vi.unstubAllGlobals())

  it('bleibt ohne Waffen komplett stumm', () => {
    const frame = selectWeaponAudio([], 0, 0.016, listener())
    expect(frame.gun).toBe(0)
    expect(frame.seekerGrowl).toBe(0)
    expect(frame.seekerLock).toBe(0)
    expect(frame.shots).toHaveLength(0)
  })

  it('hat drainAudioEvents() von WeaponSystem entfernt', () => {
    const sys = new WeaponSystem([], () => 20) as unknown as Record<string, unknown>
    expect(sys.drainAudioEvents).toBeUndefined()
  })

  it('erzeugt deterministische, begrenzte Waffenklänge ohne Sprung an Schleifenenden', () => {
    const t0 = performance.now()
    const l = loops()
    const s = shots()
    const elapsed = performance.now() - t0
    expect(elapsed).toBeLessThan(2000)

    for (const key of ['gun', 'seekerGrowl', 'seekerLock'] as const) {
      const data = l[key]
      expect(data.length / loopRate, key).toBeGreaterThan(0.25)
      let peak = 0
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]))
      expect(peak, key).toBeLessThanOrEqual(1)
      expect(peak, key).toBeGreaterThan(0.1)
    }

    for (const key of ['missile', 'explosion', 'impact', 'weaponClick'] as const) {
      const data = s[key]
      expect(data.length, key).toBeGreaterThan(100)
      let peak = 0
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]))
      expect(peak, key).toBeLessThanOrEqual(1)
      expect(peak, key).toBeGreaterThan(0.1)
      expect(Math.abs(data[0]), key).toBeLessThan(0.05)
      expect(Math.abs(data[data.length - 1]), key).toBeLessThan(0.05)
    }
  })

  it('hält im FlightAudio die Grenze von 24 Quellen ein, bewahrt Pull-up und legt ohne Waffen pro Bild nichts an', () => {
    const log = { created: 0, running: new Set<object>(), started: [] as any[] }
    const param = () => ({
      value: 0,
      setTargetAtTime() {},
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    })
    const node = () => {
      log.created++
      const params = new Map<string, object>()
      const n: any = new Proxy(
        {
          connect: (to: object) => to,
          disconnect() {},
          start() {
            log.running.add(n)
            log.started.push(n)
          },
          stop() {
            log.running.delete(n)
          },
        },
        {
          get(target: any, key: string) {
            if (key in target) return target[key]
            if (!params.has(key)) params.set(key, param())
            return params.get(key)
          },
        },
      )
      return n
    }
    class Context {
      currentTime = 0
      sampleRate = 48000
      state = 'running'
      destination = {}
      resume = async () => {}
      suspend = async () => {}
      decodeAudioData = async () => ({ duration: 7 })
      createBuffer = (_: number, length: number, sampleRate: number) => ({
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: () => new Float32Array(length),
        copyToChannel() {},
      })
      createGain = node
      createOscillator = node
      createBufferSource = node
      createBiquadFilter = node
      createStereoPanner = node
      createDynamicsCompressor = node
      createWaveShaper = node
    }
    vi.stubGlobal('AudioContext', Context)
    vi.stubGlobal('fetch', async () => {
      throw Error('blocked')
    })

    const audio = new FlightAudio()
    audio.start()
    audio.pause(false)

    // Ohne aktive Waffen: keine Knoten pro Bild
    const quiet: Surroundings = { external: false, look: 0, burner: 0, rain: 0, ground: () => 0 }
    audio.update({ ...baseFlight, time: 1 }, quiet)
    const steadyCreated = log.created
    for (let i = 1; i <= 60; i++) {
      audio.update({ ...baseFlight, time: 1 + i / 60, z: -i * 2.5 }, quiet)
    }
    expect(log.created).toBe(steadyCreated)

    // Mit vielen gleichzeitigen Waffenereignissen + Pull-up: Grenze <= 24 und Pull-up wird nicht verdrängt
    const events: WeaponEvent[] = []
    for (let i = 0; i < 12; i++) {
      const t = 2 + i * 0.05
      events.push(missileFire(t, i + 1, i % 2))
      events.push(destroyEvent(t, 0, 400, -10))
    }
    const weaponAround: Surroundings = {
      ...quiet,
      external: true,
      weapons: { events, seeker: 'locked' },
    }
    // Sturzflug löst Pull-up aus
    const startedBeforeAlert = log.started.length
    audio.update({ ...baseFlight, time: 2.0, y: 120, verticalSpeed: -80 }, weaponAround)
    expect(log.started.length).toBeGreaterThan(startedBeforeAlert)
    const pullUpSource = log.started[log.started.length - 1]
    expect(log.running.has(pullUpSource)).toBe(true)

    for (let i = 1; i <= 30; i++) {
      audio.update({ ...baseFlight, time: 2 + i * 0.03, y: 120, verticalSpeed: -80 }, weaponAround)
      expect(log.running.size).toBeLessThanOrEqual(maxSources)
    }
    // Pull-up wurde durch Waffengeräusche nicht abgebrochen
    expect(log.running.has(pullUpSource)).toBe(true)
    expect(maxSources).toBeLessThanOrEqual(24)

    // Nach seek() sofort Ruhe bei Einzeltönen
    const steadyRunning = log.running.size
    audio.seek()
    expect(log.running.size).toBeLessThanOrEqual(steadyRunning)
  })
})
