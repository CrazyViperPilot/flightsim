// One mono MP3 with a sample index. Flite runs only when rebuilding the assets.
import { execFileSync } from 'node:child_process'
import { writeFileSync, statSync } from 'node:fs'

const digits = 'zero one two three four five six seven eight niner'.split(' ')
const pilotDigits = Object.fromEntries(digits.map((word, i) => ['p' + i, word]))

const tower = {
  taxi: 'Viper One, cleared to taxi, runway',
  takeoff: 'Viper One, runway',
  wind: 'wind calm, cleared for takeoff.',
  hold: 'Viper One, hold position, runway',
  land: 'Viper One, cleared to land, runway',
  cont: 'Viper One, continue approach, runway',
  lowpass: 'Viper One, cleared low approach, runway',
  around: 'Viper One, go around! Check gear!',
  welcome: 'Viper One, welcome back.',
  vacatedAck: 'Viper One, roger, taxi to apron.',
  depart: 'Viper One, good departure. Have a nice flight.',
  noticeTakeoff: 'Viper One, next time call before departure. Have a nice flight.',
  noticeLand: 'Viper One, next time call before landing. Welcome back.',
  range: 'Viper One, range is hot. Cleared in.',
  hit: 'Hit confirmed.',
  clear: 'Range clear.',
  left: 'Left',
  right: 'Right',
  center: 'Center',
  ...digits,
}
const wing = {
  position: 'Viper One, two is in position.',
  close: 'Too close! Break away!',
  end: 'Viper One, breaking off. Good flying.',
}
const pilot = {
  roger: 'Roger, Viper One.',
  pcall: 'Viper One.',
  pleft: 'Left',
  pright: 'Right',
  pcenter: 'Center',
  ...pilotDigits,
  reqTaxi: 'Tower, Viper One, request taxi, runway',
  reqTakeoff: 'Tower, Viper One, ready for departure, runway',
  reqLand: 'Tower, Viper One, request landing, runway',
  reqLowPass: 'Tower, Viper One, request low approach, runway',
  reqVacate: 'Tower, Viper One, clear of runway',
  rbTaxi: 'Cleared to taxi, runway',
  rbTakeoff: 'Cleared for takeoff, runway',
  rbLand: 'Cleared to land, runway',
  rbLowPass: 'Cleared low approach, runway',
  rbHold: 'Holding position, runway',
  rbCont: 'Continuing approach, runway',
  rbAround: 'Going around, Viper One.',
  traffic: 'Falcon three, turning base.',
  traffic2: 'Tower, Eagle six, runway vacated.',
}
const index = {}
const chunks = []
const pad = Buffer.alloc(2400)
let offset = 0
for (const [voice, phrases] of [
  ['slt', tower],
  ['rms', wing],
  ['awb', pilot],
]) {
  for (const [name, text] of Object.entries(phrases)) {
    const pcm = execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      "flite=text='" + text + "':voice=" + voice,
      '-af',
      'silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse,highpass=f=340,lowpass=f=3300,equalizer=f=2200:t=q:w=0.8:g=4,acompressor=threshold=-22dB:ratio=4:attack=6:release=90:makeup=4,alimiter=limit=0.85:level=true',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-f',
      's16le',
      '-',
    ])
    if (!pcm.length) throw Error(name)
    index[name] = [offset, pcm.length / 2]
    chunks.push(pcm, pad)
    offset += (pcm.length + pad.length) / 2
  }
}
const path = 'public/audio/radio.mp3'
execFileSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    's16le',
    '-ar',
    '16000',
    '-ac',
    '1',
    '-i',
    '-',
    '-b:a',
    '40k',
    path,
  ],
  { input: Buffer.concat(chunks) },
)
if (statSync(path).size > 1e6) throw Error('Radio exceeds 1 MB')
writeFileSync('src/radio/clips.json', JSON.stringify(index, null, 2) + '\n')
