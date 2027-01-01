// Cuts the engine loops in public/audio from two CC0 recordings with FFmpeg.
// Sources, authors and licences: public/licenses/engine-sounds.txt
// Usage: node tools/engine-loops.mjs <freesound-322178.mp3> <freesound-104883.mp3>
import { execFileSync } from 'node:child_process'

const [f16, f4] = process.argv.slice(2)
if (!f16 || !f4) throw Error('Two recordings expected, see the head of this file')
const rate = 32000,
  fade = 0.6, // s, the end dissolves into the beginning
  margin = 0.1, // s of the same period before and after, hides the padding of MP3
  rms = 0.2 // like the generated loops of src/audio/synth.ts
const cuts = [
  // name, source, start and length in s, tone
  ['engine-idle', f16, 24, 6, 'highpass=f=35'],
  ['engine-thrust', f4, 12.4, 5.8, 'highpass=f=35,bass=g=8:f=200'],
  ['engine-burner', f4, 23, 4.8, 'highpass=f=28,bass=g=7:f=110'],
]
for (const [name, source, start, seconds, tone] of cuts) {
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', source, '-af', tone, '-ss', start, '-t', seconds + fade].concat(
      ['-ac', 1, '-ar', rate, '-f', 'f32le', '-'].map(String),
    ),
    { maxBuffer: 1 << 26 },
  )
  const wave = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
  const length = Math.round(seconds * rate),
    blend = Math.round(fade * rate)
  if (wave.length < length + blend) throw Error(source + ' is too short')
  // Level of both ends, so that a slow drift does not pulse with the loop.
  const level = (from) =>
    Math.sqrt(wave.slice(from, from + blend).reduce((a, v) => a + v * v, 0) / blend)
  const drift = level(length) / level(0)
  const at = (i) => wave[i] / drift ** (i / length)
  const loop = Float32Array.from({ length }, (_, i) => {
    if (i >= blend) return at(i)
    const t = (Math.PI / 2) * (i / blend)
    return at(i) * Math.sin(t) + at(length + i) * Math.cos(t)
  })
  const scale = rms / Math.sqrt(loop.reduce((a, v) => a + v * v, 0) / length)
  const pad = Math.round(margin * rate)
  const out = Float32Array.from({ length: length + 2 * pad }, (_, i) =>
    Math.tanh(loop[(i - pad + length) % length] * scale),
  )
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'f32le', '-ar', rate, '-ac', 1, '-i', '-', '-c:a', 'libmp3lame']
      .concat(['-b:a', '112k', '-map_metadata', -1, '-fflags', '+bitexact', `public/audio/${name}.mp3`])
      .map(String),
    { input: Buffer.from(out.buffer) },
  )
  console.log(name, seconds + ' s', 'drift', (20 * Math.log10(drift)).toFixed(1) + ' dB')
}
