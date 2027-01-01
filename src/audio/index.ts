import type { FlightState } from '../contracts.js'
import { hash } from '../world/height'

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

/** Procedural, original aircraft ambience and cockpit effects. Call start() from a user gesture. */
export class FlightAudio {
  private ctx?: AudioContext
  private master?: GainNode
  private limiter?: DynamicsCompressorNode
  private engine?: PannerNode
  private gains: Record<string, GainNode> = {}
  private oscillators: OscillatorNode[] = []
  private filters: BiquadFilterNode[] = []
  private started = false
  private paused = false
  private vol = 0.7
  private lastGround = false
  private lastGear = false
  private lastStall = false
  private nextAlert = 0
  private roll?: AudioBuffer
  start(): void {
    if (this.started) {
      void this.ctx?.resume()
      return
    }
    const C =
      (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }).AudioContext ||
      (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!C) return
    this.ctx = new C()
    const c = this.ctx
    this.master = c.createGain()
    this.master.gain.value = this.vol
    this.limiter = c.createDynamicsCompressor()
    this.limiter.threshold.value = -12
    this.limiter.knee.value = 8
    this.limiter.ratio.value = 8
    this.limiter.attack.value = 0.004
    this.limiter.release.value = 0.18
    this.master.connect(this.limiter)
    this.limiter.connect(c.destination)
    const engine = c.createPanner()
    engine.panningModel = 'equalpower'
    engine.positionZ.value = 3
    engine.refDistance = 3
    engine.connect(this.master)
    this.engine = engine
    const makeGain = (name: string) => {
      const g = c.createGain()
      g.gain.value = 0
      g.connect(['noise', 'idle', 'whine', 'afterburner'].includes(name) ? engine : this.master!)
      this.gains[name] = g
      return g
    }
    const osc = (type: OscillatorType, freq: number, name: string) => {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = freq
      const g = makeGain(name)
      o.connect(g)
      o.start()
      this.oscillators.push(o)
      return o
    }
    const idle = osc('sawtooth', 48, 'idle')
    idle.detune.value = -7
    const idle2 = osc('sine', 96, 'idle')
    idle2.detune.value = 4
    const whine = osc('sine', 480, 'whine')
    const after = osc('triangle', 74, 'afterburner')
    const noise = c.createBufferSource()
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.7
    noise.buffer = buf
    noise.loop = true
    const filt = c.createBiquadFilter()
    filt.type = 'lowpass'
    filt.frequency.value = 700
    const ng = makeGain('noise')
    noise.connect(filt)
    filt.connect(ng)
    noise.start()
    this.filters.push(filt)
    const wind = c.createBiquadFilter()
    wind.type = 'bandpass'
    wind.frequency.value = 900
    wind.Q.value = 0.7
    const wg = makeGain('wind')
    noise.connect(wind)
    wind.connect(wg)
    this.filters.push(wind)
    const rumble = c.createBiquadFilter()
    rumble.type = 'lowpass'
    rumble.frequency.value = 120
    const rg = makeGain('rumble')
    noise.connect(rumble)
    rumble.connect(rg)
    this.filters.push(rumble)
    const stall = osc('square', 880, 'stall')
    stall.frequency.value = 880

    // Computed on the start button, where a short pause goes unnoticed.
    this.roll = rollingThunder(c)
    this.started = true
    this.lastGround = false
    this.lastGear = false
    this.lastStall = false
    void c.resume()
  }
  volume(v: number): void {
    this.vol = Math.max(0, Math.min(1, v))
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.04)
  }
  private set(name: string, value: number, time: number) {
    const g = this.gains[name]
    if (g) g.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), time, 0.12)
  }
  update(s: FlightState, lookYaw = 0): void {
    const c = this.ctx
    if (!c || !this.started) return
    if (this.engine) {
      this.engine.positionX.setTargetAtTime(-Math.sin(lookYaw) * 3, c.currentTime, 0.08)
      this.engine.positionZ.setTargetAtTime(Math.cos(lookYaw) * 3, c.currentTime, 0.08)
    }
    const t = c.currentTime,
      r = Math.max(0, Math.min(1, s.rpm)),
      speed = Math.max(0, s.speed),
      thrust = Math.max(r, s.throttle * 0.7)
    const idleHz = 42 + r * 78
    this.oscillators[0]?.frequency.setTargetAtTime(idleHz, t, 0.16)
    this.oscillators[1]?.frequency.setTargetAtTime(idleHz * 2.03, t, 0.16)
    this.oscillators[2]?.frequency.setTargetAtTime(360 + r * 1550, t, 0.2)
    this.oscillators[3]?.frequency.setTargetAtTime(55 + r * 35, t, 0.2)
    this.set('idle', 0.045 + 0.08 * r, t)
    this.set('whine', 0.018 + 0.12 * r * r, t)
    this.set('noise', 0.025 + 0.18 * thrust, t)
    this.set('afterburner', r > 0.88 ? (r - 0.88) * 0.62 : 0, t)
    this.set('wind', Math.min(0.32, (speed / 420) * 0.3), t)
    this.set('rumble', s.grounded ? 0.1 : 0, t)
    this.set('stall', 0, t)
    if (this.filters[0]) this.filters[0].frequency.setTargetAtTime(350 + thrust * 2200, t, 0.2)
    if (this.filters[1]) this.filters[1].frequency.setTargetAtTime(250 + speed * 3, t, 0.25)
    if (this.filters[2]) this.filters[2].frequency.setTargetAtTime(55 + speed * 0.22, t, 0.2)
    const stallNow = s.aoa > Math.PI / 8 || (s.speed < 48 && !s.grounded)
    if (stallNow && t >= this.nextAlert) {
      this.pulse(880, 0.13, 0.06)
      this.nextAlert = t + 0.55
    }
    this.lastStall = stallNow
    if (s.gear !== this.lastGear) {
      this.click()
      this.lastGear = s.gear
    }
    if (s.grounded && !this.lastGround && speed > 18) this.pulse(110, 0.25, 0.16)
    this.lastGround = s.grounded
    if (s.crashed) {
      this.set('idle', 0, t)
      this.set('noise', 0, t)
      this.pulse(72, 0.8, 0.32)
    }
  }
  pause(paused: boolean): void {
    this.paused = paused
    if (!this.ctx) return
    if (paused) {
      this.master?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08)
      void this.ctx.suspend()
    } else {
      void this.ctx.resume()
      if (this.master) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.1)
    }
  }
  click(): void {
    this.pulse(1250, 0.025, 0.08)
  }
  /** A clap that arrives now. Metres, 0 to 1, and -1 left to 1 right of the view. */
  thunder(distance: number, strength: number, pan: number): void {
    const c = this.ctx
    if (!c || !this.started || c.state === 'closed' || this.paused) return
    const { gain, cutoff, swell } = thunderTone(distance, strength)
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      level = c.createGain(),
      side = c.createStereoPanner()
    source.buffer = this.roll!
    source.playbackRate.value = 1.12 - 0.3 * strength
    filter.type = 'lowpass'
    filter.frequency.value = cutoff
    level.gain.setValueAtTime(0, c.currentTime)
    level.gain.linearRampToValueAtTime(gain, c.currentTime + swell)
    side.pan.value = 0.7 * Math.max(-1, Math.min(1, pan))
    source.connect(filter).connect(level).connect(side).connect(this.master!)
    source.onended = () => side.disconnect()
    source.start()
  }
  private pulse(freq: number, duration: number, level: number) {
    const c = this.ctx
    if (!c || c.state === 'closed' || this.paused) return
    const o = c.createOscillator(),
      g = c.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(freq, c.currentTime)
    o.frequency.exponentialRampToValueAtTime(Math.max(35, freq * 0.6), c.currentTime + duration)
    g.gain.setValueAtTime(level, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration)
    o.connect(g)
    g.connect(this.master!)
    o.start()
    o.stop(c.currentTime + duration + 0.01)
  }
}
