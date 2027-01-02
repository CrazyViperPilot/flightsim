import { RadioSound } from './radio'
import type { FlightState } from '../contracts.js'
import { hash } from '../world/height'
import { flightEvents, flightLevels, remember, silent, type Before, type Surroundings } from './levels'
import { loopRate, loops, shots } from './synth'
import {
  createWeaponAudioFrame,
  selectWeaponAudio,
  type WeaponAudioListener,
  type WeaponShot,
} from './weapons'

/** Loudness 0 to 1, upper limit in Hz and seconds of swelling at a distance in metres. */
export function thunderTone(distance: number, strength: number) {
  return {
    // Silent at 20 km, a little beyond the last thunder of lightning.ts.
    gain: ((strength * 0.9) / (1 + (distance / 5500) ** 1.6)) * Math.max(0, 1 - (distance / 20000) ** 2),
    cutoff: 70 + 2600 * Math.exp(-distance / 2300),
    swell: 0.012 + 0.9 * (1 - Math.exp(-distance / 5000)),
  }
}

// Eight seconds of rolling thunder without an audio file. Brown noise with a
// little crackle, shaped by overlapping peals that start hard and ebb away.
function rollingThunder(c: BaseAudioContext) {
  const buffer = c.createBuffer(1, c.sampleRate * 8, c.sampleRate)
  const data = buffer.getChannelData(0)
  const peals = Array.from({ length: 15 }, (_, i) => ({
    start: i === 0 ? 0 : 6.2 * hash(i, 61) ** 1.5,
    level: i === 0 ? 1 : 0.25 + 0.6 * hash(i, 62),
    length: 0.22 + 0.75 * hash(i, 63),
  }))
  let low = 0,
    peak = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / c.sampleRate,
      white = 2 * hash(i, 64) - 1
    low = low * 0.985 + white * 0.1
    let envelope = 0
    for (const { start, level, length } of peals)
      if (t >= start) envelope += level * Math.exp((start - t) / length)
    data[i] = (low + 0.12 * white) * envelope * Math.min(1, (8 - t) / 1.5)
    peak = Math.max(peak, Math.abs(data[i]))
  }
  // Gentle saturation keeps the body of the roll audible next to the engine.
  for (let i = 0; i < data.length; i++) data[i] = Math.tanh((3.5 * data[i]) / peak)
  return buffer
}

// A parameter that ignores changes too small to hear, so that a steady flight
// adds nothing to the automation of the audio thread.
class Knob {
  private last = NaN
  constructor(private param: AudioParam) {}
  to(value: number, time: number, glide: number) {
    if (Math.abs(value - this.last) <= 0.004 * Math.abs(this.last)) return
    this.last = value
    this.param.setTargetAtTime(value, time, glide)
  }
}

type Shot = {
  source: AudioBufferSourceNode
  gain: GainNode
  alert?: boolean
  extra?: AudioNode[]
}

/** Simultaneous sources: the loops, which never stop, and the short sounds. */
export const maxSources = 24
// Period of the recorded loops in seconds, from tools/engine-loops.mjs.
const periods = { idle: 6, thrust: 5.8, burner: 4.8, escort: 5.8 }
// Engine loops that overlap for a moment while the recordings fade in.
const swapping = 4
// 95 % of a change within 0.2 s, also between cockpit and outside view.
const glide = 0.065

function createGraph(c: BaseAudioContext) {
  const buffer = (data: Float32Array<ArrayBuffer>) => {
    const b = c.createBuffer(1, data.length, loopRate)
    b.copyToChannel(data, 0)
    return b
  }
  const entries = <K extends string>(all: Record<K, Float32Array<ArrayBuffer>>) =>
    Object.fromEntries(Object.entries(all).map(([k, v]) => [k, buffer(v as never)])) as Record<
      K,
      AudioBuffer
    >
  const sounds = entries(loops())
  const gain = (to: AudioNode, value = 0) => {
    const g = c.createGain()
    g.gain.value = value
    g.connect(to)
    return g
  }
  // A limit that cannot overshoot: straight up to 0.6, then bending towards 0.97.
  const clip = c.createWaveShaper()
  clip.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = i / 2048 - 1,
      a = Math.abs(x) * 2
    return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.37 * Math.tanh((a - 0.6) / 0.37))
  })
  clip.connect(c.destination)
  const half = gain(clip, 0.5)
  // Volume and pause hold for everything, warnings included.
  const master = gain(half)
  const gate = gain(master)
  const duck = gain(gate, 1)
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -12
  limiter.knee.value = 8
  limiter.ratio.value = 8
  limiter.attack.value = 0.004
  limiter.release.value = 0.18
  limiter.connect(duck)
  const world = gain(limiter, 1)
  const alerts = gain(gate, 1)

  let sources = 0
  const play = (sound: AudioBuffer, ...to: AudioNode[]) => {
    const s = c.createBufferSource()
    s.buffer = sound
    s.loop = true
    to.forEach((node) => s.connect(node))
    s.start()
    sources++
    return s
  }
  const filter = (type: BiquadFilterType, frequency: number, q: number, to: AudioNode) => {
    const f = c.createBiquadFilter()
    f.type = type
    f.frequency.value = frequency
    f.Q.value = q
    f.connect(to)
    return f
  }
  const enginePan = c.createStereoPanner(),
    escortPan = c.createStereoPanner()
  enginePan.connect(world)
  escortPan.connect(world)
  const hull = filter('lowpass', 800, 0.5, enginePan),
    far = filter('lowpass', 800, 0.5, escortPan),
    gunHull = filter('lowpass', 1400, 0.7, world)
  const gains = {
    idle: gain(hull),
    thrust: gain(hull),
    burner: gain(hull),
    whine: gain(enginePan),
    cabin: gain(world),
    canopy: gain(world),
    wind: gain(world),
    buffet: gain(world),
    airbrake: gain(world),
    gear: gain(world),
    roll: gain(world),
    brakes: gain(world),
    rain: gain(world),
    escort: gain(far),
  }
  const gunGain = gain(gunHull)
  const seekerGrowlGain = gain(world)
  const seekerLockGain = gain(world)
  const stall = gain(alerts)
  const air = filter('bandpass', 300, 0.5, gains.wind),
    wheels = filter('lowpass', 100, 0.7, gains.roll)
  // The engine has a second fader, which swaps the generated loop for a recording.
  const voice = (sound: AudioBuffer, to: AudioNode) => {
    const fader = gain(to, 1),
      source = play(sound, fader)
    return { to, fader, source, rate: new Knob(source.playbackRate) }
  }
  const engine = {
    idle: voice(sounds.idle, gains.idle),
    thrust: voice(sounds.thrust, gains.thrust),
    burner: voice(sounds.burner, gains.burner),
    escort: voice(sounds.thrust, gains.escort),
  }
  function replace(name: keyof typeof engine, recording: AudioBuffer) {
    const { to, fader, source } = engine[name],
      t = c.currentTime
    const next = (engine[name] = voice(recording, to))
    sources--
    // The files repeat 0.1 s at either end, out of reach of the codec's padding.
    next.source.loopStart = 0.1
    next.source.loopEnd = 0.1 + periods[name]
    next.source.playbackRate.value = source.playbackRate.value
    next.fader.gain.value = 0
    next.fader.gain.setTargetAtTime(1, t, 0.1)
    fader.gain.setTargetAtTime(0, t, 0.1)
    source.onended = () => fader.disconnect()
    source.stop(t + 0.6)
  }
  const whine = play(sounds.whine, gains.whine)
  for (const name of ['cabin', 'buffet', 'gear', 'brakes', 'rain'] as const)
    play(sounds[name], gains[name])
  play(sounds.gun, gunGain)
  play(sounds.seekerGrowl, seekerGrowlGain)
  play(sounds.seekerLock, seekerLockGain)
  play(sounds.stall, stall)
  play(
    sounds.noise,
    air,
    wheels,
    filter('bandpass', 1500, 0.5, gains.canopy),
    filter('bandpass', 520, 0.7, gains.airbrake),
  )
  return {
    master: master.gain,
    gate: gate.gain,
    world,
    alerts,
    sources,
    shots: entries(shots()),
    roll: rollingThunder(c),
    levels: Object.entries(gains).map(
      ([name, g]) => [name as keyof typeof gains, new Knob(g.gain)] as const,
    ),
    gun: new Knob(gunGain.gain),
    gunTone: new Knob(gunHull.frequency),
    seekerGrowl: new Knob(seekerGrowlGain.gain),
    seekerLock: new Knob(seekerLockGain.gain),
    duck: new Knob(duck.gain),
    stall: new Knob(stall.gain),
    engineTone: new Knob(hull.frequency),
    enginePan: new Knob(enginePan.pan),
    escortTone: new Knob(far.frequency),
    escortPan: new Knob(escortPan.pan),
    windTone: new Knob(air.frequency),
    rollTone: new Knob(wheels.frequency),
    engine,
    replace,
    whineRate: new Knob(whine.playbackRate),
  }
}

/** Engine, air, gear, rain, weapons and warnings of a flight. Call start() from a user gesture. */
export class FlightAudio {
  radio?: RadioSound
  private ctx?: AudioContext
  private graph?: ReturnType<typeof createGraph>
  private voice?: AudioBuffer
  private levels = silent()
  private before?: Before
  private slowing = 0
  private playing: Shot[] = []
  private paused = true
  private sleep?: ReturnType<typeof setTimeout>
  private vol = 0.7
  private nextCall = 0
  private weaponFrame = createWeaponAudioFrame()
  private weaponListener: WeaponAudioListener = {
    x: 0,
    y: 0,
    z: 0,
    prevX: 0,
    prevY: 0,
    prevZ: 0,
    heading: 0,
    look: 0,
    external: false,
    seeker: 'off',
    crashed: false,
  }
  /** Begins a flight in silence. pause(false) opens the sound. */
  start(): void {
    if (!this.ctx) {
      const C =
        (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }).AudioContext ||
        (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!C) return
      this.ctx = new C()
      // Computed on the start button, where a short pause goes unnoticed.
      this.graph = createGraph(this.ctx)
      this.radio = new RadioSound(this.ctx, this.graph.world)
      this.graph.master.value = this.vol
      void this.load(this.ctx)
    }
    this.radio?.load()
    this.paused = true
    this.graph!.gate.setTargetAtTime(0, this.ctx.currentTime, 0.015)
    this.cut()
    this.before = undefined
    clearTimeout(this.sleep)
    void this.ctx.resume()
  }
  // Without the files, for example offline, the generated sounds stay in place.
  private async load(c: BaseAudioContext) {
    const { replace } = this.graph!
    const fetched = (name: string, use: (sound: AudioBuffer) => void) =>
      fetch(import.meta.env.BASE_URL + 'audio/' + name + '.mp3')
        .then(async (file) => {
          if (file.ok) use(await c.decodeAudioData(await file.arrayBuffer()))
        })
        .catch(() => {})
    await Promise.all([
      fetched('pull-up', (sound) => (this.voice = sound)),
      fetched('engine-idle', (sound) => replace('idle', sound)),
      fetched('engine-burner', (sound) => replace('burner', sound)),
      fetched('engine-thrust', (sound) => {
        replace('thrust', sound)
        replace('escort', sound)
      }),
    ])
  }
  volume(v: number): void {
    this.vol = Math.max(0, Math.min(1, v))
    if (this.ctx) this.graph?.master.setTargetAtTime(this.vol, this.ctx.currentTime, 0.04)
  }
  update(s: FlightState, around: Surroundings): void {
    const c = this.ctx,
      g = this.graph
    if (!c || !g) return
    const t = c.currentTime
    const prev = this.before
    const happened = prev && flightEvents(prev, s, around.burner)
    const jump = !happened || happened.jump
    if (jump) {
      this.cut()
      this.slowing = 0
    } else {
      const dt = s.time - prev.time
      if (dt > 0)
        this.slowing += ((prev.speed - s.speed) / dt - this.slowing) * (1 - Math.exp(-dt / 0.2))
      const near = around.external ? 0.7 : 1
      if (happened.touchdown) this.shot(g.shots.squeal, 0.75 * near * happened.touchdown)
      if (happened.locked) this.shot(g.shots.clunk, 0.5 * near)
      if (happened.ignition) this.shot(g.shots.ignition, around.external ? 0.9 : 0.6)
      if (happened.crash) this.shot(g.shots.crash, 1)
    }

    const l = flightLevels(this.levels, s, around, this.slowing)
    const pace = jump ? 0.01 : glide
    for (const [name, knob] of g.levels) knob.to(l[name], t, pace)
    g.engineTone.to(l.engineTone, t, pace)
    g.enginePan.to(l.enginePan, t, pace)
    g.escortTone.to(l.escortTone, t, pace)
    g.escortPan.to(l.escortPan, t, pace)
    g.windTone.to(l.windTone, t, pace)
    g.rollTone.to(l.rollTone, t, pace)
    // Idle was recorded at 53 % revolutions, thrust at 100 %.
    g.engine.idle.rate.to(l.spool / 0.53, t, pace)
    g.engine.thrust.rate.to(0.55 + 0.45 * l.spool, t, pace)
    g.whineRate.to(l.spool, t, pace)

    // Speech first, and everything else (including weapons) steps back behind a warning.
    g.stall.to(l.stall && !l.pullUp ? 0.5 : 0, t, 0.01)
    g.duck.to(l.pullUp ? 0.25 : l.stall ? 0.6 : 1, t, l.pullUp ? 0.015 : glide)
    if (l.pullUp && t >= this.nextCall) {
      const call = this.voice ?? g.shots.whoop
      this.shot(call, 1.5, g.alerts)
      this.nextCall = t + call.duration + 0.3
    }

    // Weapon audio from the deterministic event log at displayed simulation time s.time.
    if (around.weapons) {
      const wl = this.weaponListener
      wl.x = s.x
      wl.y = s.y
      wl.z = s.z
      wl.prevX = prev ? prev.x : s.x
      wl.prevY = prev ? prev.y : s.y
      wl.prevZ = prev ? prev.z : s.z
      wl.heading = s.heading
      wl.look = around.look
      wl.external = around.external
      wl.seeker = around.weapons.seeker
      wl.crashed = s.crashed
      const wf = selectWeaponAudio(
        around.weapons.events,
        jump ? NaN : prev!.time,
        s.time,
        wl,
        this.weaponFrame,
      )
      if (wf.jump && !jump) this.cut()
      g.gun.to(wf.gun, t, jump ? 0.008 : 0.012)
      g.gunTone.to(wf.gunTone, t, jump ? 0.008 : 0.04)
      g.seekerGrowl.to(wf.seekerGrowl, t, jump ? 0.008 : 0.015)
      g.seekerLock.to(wf.seekerLock, t, jump ? 0.008 : 0.015)
      for (let i = 0; i < wf.shots.length; i++) this.playWeaponShot(wf.shots[i])
    } else {
      g.gun.to(0, t, 0.012)
      g.seekerGrowl.to(0, t, 0.015)
      g.seekerLock.to(0, t, 0.015)
    }

    this.before = remember(this.before, s, around.burner)
  }
  /** Clear one-shot sounds and event history, even on a short forward seek. */
  seek() {
    this.cut()
    this.before = undefined
  }
  pause(paused: boolean): void {
    if (paused) this.radio?.stop()
    this.paused = paused
    const c = this.ctx
    if (!c) return
    clearTimeout(this.sleep)
    this.graph!.gate.setTargetAtTime(paused ? 0 : 1, c.currentTime, paused ? 0.015 : 0.05)
    // Fade before the context stops, or its last sample would click.
    if (paused) this.sleep = setTimeout(() => void c.suspend(), 90)
    else void c.resume()
  }
  click(): void {
    if (this.graph) this.shot(this.graph.shots.click, 0.15)
  }
  /** A clap that arrives now. Metres, 0 to 1, and -1 left to 1 right of the view. */
  thunder(distance: number, strength: number, pan: number): void {
    const c = this.ctx
    if (!c || this.paused) return
    const { gain, cutoff, swell } = thunderTone(distance, strength)
    const filter = c.createBiquadFilter(),
      side = c.createStereoPanner()
    filter.type = 'lowpass'
    filter.frequency.value = cutoff
    side.pan.value = 0.7 * Math.max(-1, Math.min(1, pan))
    filter.connect(side).connect(this.graph!.world)
    const shot = this.shot(this.graph!.roll, 0, filter, [filter, side])
    if (!shot) {
      filter.disconnect()
      side.disconnect()
      return
    }
    shot.source.playbackRate.value = 1.12 - 0.3 * strength
    shot.gain.gain.setValueAtTime(0, c.currentTime)
    shot.gain.gain.linearRampToValueAtTime(gain, c.currentTime + swell)
  }
  private playWeaponShot(w: WeaponShot): void {
    const c = this.ctx,
      g = this.graph
    if (!c || !g || this.paused) return
    if (w.kind === 'click') {
      this.shot(g.shots.weaponClick, w.gain)
      return
    }
    const buffer =
      w.kind === 'missile'
        ? g.shots.missile
        : w.kind === 'explosion'
          ? g.shots.explosion
          : g.shots.impact
    const filter = c.createBiquadFilter(),
      side = c.createStereoPanner()
    filter.type = 'lowpass'
    filter.frequency.value = w.cutoff
    filter.Q.value = 0.7
    side.pan.value = Math.max(-1, Math.min(1, w.pan))
    filter.connect(side).connect(g.world)
    const shot = this.shot(buffer, w.gain, filter, [filter, side])
    if (!shot) {
      filter.disconnect()
      side.disconnect()
      return
    }
    if (w.kind === 'missile') {
      const now = c.currentTime
      filter.frequency.setValueAtTime(w.cutoff, now)
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, w.cutoff * 0.16), now + 2.2)
    }
  }
  private shot(
    sound: AudioBuffer,
    level: number,
    to: AudioNode = this.graph!.world,
    extra?: AudioNode[],
  ): Shot | undefined {
    const c = this.ctx
    if (!c || this.paused) return
    const isAlert = to === this.graph!.alerts
    // Reserve one slot for radio speech; oldest non-alert sound gives way so spoken warnings stay intact.
    const limit = maxSources - 1 - swapping - this.graph!.sources
    if (this.playing.length >= limit) {
      const victimIdx = isAlert ? 0 : this.playing.findIndex((s) => !s.alert)
      if (victimIdx < 0) return
      const [victim] = this.playing.splice(victimIdx, 1)
      this.stop(victim)
    }
    const source = c.createBufferSource(),
      gain = c.createGain()
    source.buffer = sound
    gain.gain.value = level
    source.connect(gain).connect(to)
    const shot: Shot = { source, gain, alert: isAlert, extra }
    source.onended = () => {
      gain.disconnect()
      extra?.forEach((n) => n.disconnect())
      const at = this.playing.indexOf(shot)
      if (at >= 0) this.playing.splice(at, 1)
    }
    source.start()
    this.playing.push(shot)
    return shot
  }
  private stop({ source, gain }: Shot) {
    const t = this.ctx!.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setTargetAtTime(0, t, 0.006)
    source.stop(t + 0.03)
  }
  /** Ends all short sounds and silences continuous weapon loops on restart or seek. */
  private cut() {
    this.radio?.stop()
    this.playing.splice(0).forEach((shot) => this.stop(shot))
    this.nextCall = 0
    if (this.ctx && this.graph) {
      const t = this.ctx.currentTime
      this.graph.gun.to(0, t, 0.008)
      this.graph.seekerGrowl.to(0, t, 0.008)
      this.graph.seekerLock.to(0, t, 0.008)
    }
  }
}
