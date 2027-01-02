import { hash } from '../world/height'

// Original sounds, computed from fixed seeds without an audio file. Mono
// samples at loopRate, full scale is 1. Loops are sums of whole periods,
// so their last sample runs into the first one without a seam.

export const loopRate = 24000
const size = 1 << 16 // 2.7 s, long enough to hide the repetition

const sine = new Float64Array(size)
const reversed = new Uint32Array(size)
for (let i = 0; i < size; i++) {
  sine[i] = Math.sin((2 * Math.PI * i) / size)
  reversed[i] = (reversed[i >> 1] >> 1) | (i & 1 ? size / 2 : 0)
}

/** Noise with the given amplitude over the frequency in Hz. Inverse FFT, radix 2. */
function spectrum(amplitude: (hz: number) => number, seed: number) {
  const re = new Float64Array(size),
    im = new Float64Array(size)
  for (let k = 1; k < size / 2; k++) {
    const a = amplitude((k * loopRate) / size)
    const phase = Math.floor(hash(k, seed) * size)
    const to = reversed[k]
    re[to] = a * sine[(phase + size / 4) % size]
    im[to] = a * sine[phase]
  }
  for (let half = 1; half < size; half *= 2) {
    const stride = size / (2 * half)
    for (let j = 0; j < half; j++) {
      const s = sine[j * stride],
        c = sine[j * stride + size / 4]
      for (let i = j; i < size; i += 2 * half) {
        const o = i + half
        const x = re[o] * c - im[o] * s,
          y = re[o] * s + im[o] * c
        re[o] = re[i] - x
        im[o] = im[i] - y
        re[i] += x
        im[i] += y
      }
    }
  }
  return normalized(re)
}

/** Equal loudness for all loops. The soft limit only touches rare peaks. */
function normalized(data: ArrayLike<number>, rms = 0.2) {
  let sum = 0
  for (let i = 0; i < data.length; i++) sum += data[i] ** 2
  const scale = rms / Math.sqrt(sum / data.length),
    out = new Float32Array(data.length)
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(data[i] * scale)
  return out
}
function shape(data: Float32Array, f: (v: number, turn: number) => number) {
  const out = new Float32Array(data.length)
  for (let i = 0; i < out.length; i++) out[i] = f(data[i], i / data.length)
  return normalized(out)
}
// A swell or flutter with a whole number of periods per loop.
const wave = (turn: number, periods: number) => Math.sin(2 * Math.PI * periods * turn)

/** Broad hump around `peak`, falling by `slope` orders to both sides. */
const hump = (hz: number, peak: number, slope = 1) => (2 / (hz / peak + peak / hz)) ** slope
/** A tone that wavers by a few Hz. */
function tone(hz: number, at: number, width: number) {
  const off = (hz - at) / width
  return off > 5 || off < -5 ? 0 : Math.exp(-off * off)
}

function rainDrops() {
  const bed = spectrum((f) => hump(f, 2600, 1.4), 21)
  const data = bed.map((v) => v * 0.28)
  for (let drop = 0; drop < 950; drop++) {
    const start = Math.floor(hash(drop, 22) * size),
      pitch = (2 * Math.PI * (700 + 3200 * hash(drop, 23) ** 2)) / loopRate,
      level = 0.08 + 0.75 * hash(drop, 24) ** 5,
      length = loopRate * (0.0015 + 0.005 * hash(drop, 25))
    for (let i = 0; i < 6 * length; i++)
      data[(start + i) % size] += level * Math.sin(pitch * i) * Math.exp(-i / length)
  }
  return normalized(data, 0.17)
}

// A pulsed horn, closed at both ends of the period.
function stallHorn() {
  const length = Math.round(0.3 * loopRate)
  return Float32Array.from({ length }, (_, i) => {
    const t = i / loopRate
    const gate = Math.min(1, t / 0.008) * Math.min(1, Math.max(0, (0.19 - t) / 0.012))
    const partial = (n: number) => Math.sin(2 * Math.PI * 930 * n * t)
    return 0.5 * gate * (partial(1) + 0.45 * partial(2) + 0.25 * partial(3))
  })
}

// M61A1 20mm Vulcan rotary cannon at 60 rounds/s, wrapped seamlessly over 36 rounds (0.6 s).
function gunLoop() {
  const rounds = 36
  const period = loopRate / 60 // 400 samples per round at 24 kHz
  const length = rounds * period
  const data = new Float32Array(length)
  // Two-pass wrapped brown noise so the loop seam is continuous.
  const noise = new Float32Array(length)
  let low = 0
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < length; i++) {
      low = 0.88 * low + 0.34 * (2 * hash(i, 70) - 1)
      if (pass === 1) noise[i] = low
    }
  }
  const pulseLen = Math.round(0.036 * loopRate)
  for (let r = 0; r < rounds; r++) {
    const start = r * period
    const gain = 0.88 + 0.24 * hash(r, 71)
    const detune = 0.96 + 0.08 * hash(r, 72)
    for (let k = 0; k < pulseLen; k++) {
      const idx = (start + k) % length
      const u = k / loopRate
      const attack = Math.min(1, u / 0.0012)
      const thump =
        Math.sin(2 * Math.PI * (64 * detune * u + 1.35 * (1 - Math.exp(-u / 0.0022)))) *
        Math.exp(-u / 0.0095)
      const mech =
        (0.42 * Math.sin(2 * Math.PI * 185 * detune * u) * Math.exp(-u / 0.0055) +
          0.2 * Math.sin(2 * Math.PI * 430 * u) * Math.exp(-u / 0.003)) *
        attack
      const blast = 1.25 * noise[idx] * attack * Math.exp(-u / 0.007)
      data[idx] += gain * (thump + mech + blast)
    }
  }
  for (let i = 0; i < length; i++) {
    const t = i / loopRate
    data[i] += 0.28 * Math.sin(2 * Math.PI * 60 * t) + 0.16 * Math.sin(2 * Math.PI * 120 * t)
  }
  return normalized(data, 0.34)
}

// AIM-9X IR seeker tracking growl: low gritty tone, 0.5 s exact whole cycles.
function seekerGrowl() {
  const length = Math.round(0.5 * loopRate)
  return Float32Array.from({ length }, (_, i) => {
    const t = i / loopRate
    const mod = 0.62 + 0.26 * Math.sin(2 * Math.PI * 26 * t) + 0.12 * Math.sin(2 * Math.PI * 52 * t)
    const carrier =
      0.65 * Math.sin(2 * Math.PI * 220 * t) +
      0.32 * Math.sin(2 * Math.PI * 440 * t) +
      0.16 * Math.sin(2 * Math.PI * 660 * t) +
      0.12 * Math.sin(2 * Math.PI * 180 * t) +
      0.1 * Math.sin(2 * Math.PI * 260 * t)
    return 0.45 * mod * carrier
  })
}

// AIM-9X IR seeker solid lock: higher, clear continuous tone (distinct from 930 Hz pulsed stall horn).
function seekerLock() {
  const length = Math.round(0.5 * loopRate)
  return Float32Array.from({ length }, (_, i) => {
    const t = i / loopRate
    const mod = 0.92 + 0.08 * Math.sin(2 * Math.PI * 12 * t)
    return 0.52 * mod * (Math.sin(2 * Math.PI * 1240 * t) + 0.16 * Math.sin(2 * Math.PI * 2480 * t))
  })
}

export function loops() {
  return {
    // F110 at 53 % revolutions: the compressor sings above a light rush of air.
    idle: spectrum(
      (f) =>
        hump(f, 240, 1.1) +
        2.2 * tone(f, 1130, 5) +
        1.3 * tone(f, 1695, 7) +
        1.2 * tone(f, 2260, 9) +
        3 * tone(f, 96, 1.5),
      1,
    ),
    // Full dry thrust: a broad roar with the hum of both shafts.
    thrust: shape(
      spectrum((f) => hump(f, 170, 1.15) + 3 * tone(f, 118, 2) + 1.6 * tone(f, 236, 3), 2),
      (v, turn) => v * (1 + 0.1 * wave(turn, 7) + 0.08 * wave(turn, 19)),
    ),
    // The steepened pressure peaks of a hot jet make the burner crackle.
    burner: shape(
      spectrum((f) => hump(f, 85, 1.05) + 0.12 * hump(f, 1400), 3),
      (v, turn) =>
        (v + 2.6 * Math.max(0, v) ** 2) *
        (1 + 0.16 * wave(turn, 23) + 0.12 * wave(turn, 37) + 0.1 * wave(turn, 5)),
    ),
    // Blade tones at full revolutions.
    whine: spectrum(
      (f) =>
        tone(f, 2640, 9) + 0.5 * tone(f, 3960, 13) + 0.28 * tone(f, 5280, 18) + 0.02 * hump(f, 3200, 3),
      4,
    ),
    // Pink noise. Filters turn it into wind, air brake and wheels.
    noise: spectrum((f) => 1 / Math.sqrt(f + 15), 5),
    cabin: spectrum((f) => hump(f, 420, 1.3) + 2.5 * tone(f, 199, 1.5) + 1.4 * tone(f, 398, 2), 6),
    // Shaking felt as rattles, so small speakers carry it too.
    buffet: shape(
      spectrum((f) => hump(f, 48, 2) + 0.5 * hump(f, 190, 2), 7),
      (v, turn) => v * (1 + 0.55 * wave(turn, 31) + 0.35 * wave(turn, 43)),
    ),
    // Hydraulic motor.
    gear: spectrum((f) => {
      let sum = 0.05 * hump(f, 900)
      for (let n = 1; n < 12; n++) sum += tone(f, 88 * n, 1.2 + 0.4 * n) / n ** 0.6
      return sum + 0.5 * tone(f, 1310, 8)
    }, 8),
    brakes: shape(
      spectrum((f) => 0.35 * hump(f, 430, 2) + 1.3 * tone(f, 1460, 10) + 0.7 * tone(f, 2190, 16), 9),
      (v, turn) => v * (1 + 0.5 * wave(turn, 29)),
    ),
    rain: rainDrops(),
    stall: stallHorn(),
    gun: gunLoop(),
    seekerGrowl: seekerGrowl(),
    seekerLock: seekerLock(),
  }
}

/** Short sounds that play once. */
export function shots() {
  const make = (
    seconds: number,
    f: (t: number, noise: number, white: number, high: number) => number,
  ) => {
    let low = 0,
      prevWhite = 0
    return Float32Array.from({ length: Math.round(seconds * loopRate) }, (_, i) => {
      const t = i / loopRate
      const white = 2 * hash(i, 31) - 1
      // Brown noise, white noise is too sharp next to the engine.
      low = 0.96 * low + 0.28 * white
      const high = 0.5 * (white - prevWhite)
      prevWhite = white
      // Open and close every sound at zero.
      return Math.tanh(f(t, low, white, high)) * Math.min(1, t / 0.002, (seconds - t) / 0.02)
    })
  }
  const turn = (hz: number) => Math.sin(2 * Math.PI * hz)
  const reverbPeals = [
    { start: 0.14, level: 0.55, decay: 0.38 },
    { start: 0.33, level: 0.42, decay: 0.48 },
    { start: 0.62, level: 0.3, decay: 0.62 },
    { start: 1.05, level: 0.2, decay: 0.78 },
    { start: 1.58, level: 0.12, decay: 0.85 },
  ]
  const explosion = () => {
    const seconds = 3.2
    const length = Math.round(seconds * loopRate)
    const pealDecay = reverbPeals.map((p) => Math.exp(-1 / (loopRate * p.decay)))
    const pealStart = reverbPeals.map((p) => Math.round(p.start * loopRate))
    const pealEnv = new Float64Array(reverbPeals.length)
    let low = 0,
      prevWhite = 0,
      punchEnv = 1,
      crackEnv = 1,
      bodyEnv = 1,
      pitchEnv = 1
    const kPunch = Math.exp(-1 / (loopRate * 0.24))
    const kCrack = Math.exp(-1 / (loopRate * 0.038))
    const kBody = Math.exp(-1 / (loopRate * 0.48))
    const kPitch = Math.exp(-1 / (loopRate * 0.045))
    return Float32Array.from({ length }, (_, i) => {
      const t = i / loopRate
      const white = 2 * hash(i, 31) - 1
      low = 0.96 * low + 0.28 * white
      const high = 0.5 * (white - prevWhite)
      prevWhite = white
      const punch =
        1.9 * turn(32 * t + 10 * (1 - pitchEnv)) * punchEnv + 0.9 * (0.6 * white + 0.4 * high) * crackEnv
      const body = 2.4 * low * Math.min(1, t / 0.012) * bodyEnv
      let tail = 0
      for (let p = 0; p < reverbPeals.length; p++) {
        if (i === pealStart[p]) pealEnv[p] = reverbPeals[p].level
        if (i >= pealStart[p]) {
          const u = (i - pealStart[p]) / loopRate
          tail += pealEnv[p] * (u < 0.04 ? u / 0.04 : 1)
          pealEnv[p] *= pealDecay[p]
        }
      }
      punchEnv *= kPunch
      crackEnv *= kCrack
      bodyEnv *= kBody
      pitchEnv *= kPitch
      const reverb = (1.6 * low + 0.14 * white) * tail
      const raw = (punch + body + reverb) * Math.min(1, (seconds - t) / 0.6)
      return Math.tanh(raw) * Math.min(1, t / 0.002, (seconds - t) / 0.02)
    })
  }
  return {
    // Rubber: a falling screech over the thud of the struts.
    squeal: make(0.5, (t, n) => {
      const cycles = 760 * t + 24 * (1 - Math.exp(-t / 0.06))
      const screech = turn(cycles) + 0.6 * turn(2 * cycles) + 0.4 * turn(3.02 * cycles)
      return (
        screech * (0.35 + 0.5 * n) * Math.exp(-t / 0.13) +
        1.1 * turn(62 * t) * Math.exp(-t / 0.09) +
        0.5 * n * Math.exp(-t / 0.1)
      )
    }),
    // Two strikes, the leg and then its lock.
    clunk: make(0.42, (t, n) => {
      const strike = (u: number) =>
        u < 0
          ? 0
          : 0.9 * turn(92 * u) * Math.exp(-u / 0.06) +
            0.5 * turn(415 * u) * Math.exp(-u / 0.03) +
            0.3 * turn(1270 * u) * Math.exp(-u / 0.016) +
            0.5 * n * Math.exp(-u / 0.02)
      return strike(t) + 0.7 * strike(t - 0.085)
    }),
    // The flame catches with a soft blow.
    ignition: make(1.1, (t, n) => {
      const swell = Math.min(1, t / 0.05) * Math.exp(-t / 0.28)
      return swell * (1.2 * turn(44 * t + 1.6 * (1 - Math.exp(-t / 0.08))) + 1.4 * n)
    }),
    crash: make(1.8, (t, n) => 2.6 * n * Math.exp(-t / 0.4) + 1.4 * turn(41 * t) * Math.exp(-t / 0.3)),
    click: make(0.045, (t) => 0.8 * turn(1250 * t - 5600 * t * t) * Math.exp(-t / 0.012)),
    // Stands in for the spoken "Pull up" until its file has arrived.
    whoop: make(0.8, (t) => {
      const u = t % 0.4
      const cycles = 480 * u + 1100 * u * u
      return (0.7 * turn(cycles) + 0.3 * turn(2 * cycles)) * Math.min(1, u / 0.015, (0.4 - u) / 0.06)
    }),
    // AIM-9X launch: rail snap, bright rocket hiss and deep motor roar fading with distance.
    missile: make(2.4, (t, low, white, high) => {
      const dist = 5 + 35 * t + 120 * t * t
      const hissFade = 1 / (1 + dist / 48)
      const roarFade = 1 / (1 + dist / 145)
      const rail =
        (0.95 * turn(135 * t + 3 * (1 - Math.exp(-t / 0.015))) + 0.65 * white) * Math.exp(-t / 0.032)
      const hiss = (1.1 * high + 0.65 * white) * hissFade * Math.min(1, t / 0.018)
      const roar =
        (1.65 * low + 0.55 * turn(72 * t + 0.4 * Math.sin(2 * Math.PI * 19 * t))) *
        roarFade *
        Math.min(1, t / 0.03)
      return (rail + hiss + roar) * Math.min(1, (2.4 - t) / 0.45)
    }),
    // Explosion: deep shockwave punch followed by fireball roar and valley reverberation.
    explosion: explosion(),
    // 20mm cannon impact: short, dry thud with brief grit.
    impact: make(0.22, (t, low, _white, high) => {
      const thud = 1.1 * turn(105 * t + 3.5 * (1 - Math.exp(-t / 0.014))) * Math.exp(-t / 0.042)
      const grit = (0.85 * low + 0.45 * high) * Math.exp(-t / 0.05)
      return thud + grit
    }),
    // Weapon selector switch: crisp two-stage tactile click.
    weaponClick: make(0.055, (t) => {
      const a = 0.85 * turn(1650 * t) * Math.exp(-t / 0.008)
      const u = t - 0.014
      const b = u > 0 ? 0.65 * turn(2350 * u) * Math.exp(-u / 0.009) : 0
      return a + b
    }),
  }
}
