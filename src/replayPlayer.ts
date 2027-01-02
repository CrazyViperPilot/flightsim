import { Quaternion, type PerspectiveCamera, type Vector3 } from 'three'
import type { FlightState } from './contracts'
import type { FlightAudio } from './audio'
import { thunderclaps } from './world/lightning'
import { ReplayClock } from './replayClock'
import { ReplayCamera, type ReplayMode } from './replayCamera'
import './replay.css'

function stamp(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export function replayPlayer(
  frames: FlightState[],
  ground: (x: number, z: number) => number,
  audio: FlightAudio,
  exit: () => void,
  camera: PerspectiveCamera,
  eye: Vector3,
) {
  const clock = new ReplayClock(frames[0].time, frames[frames.length - 1].time)
  const lens = new ReplayCamera(frames, ground)
  const inverse = new Quaternion()
  const bar = document.createElement('section')
  bar.id = 'film'
  bar.setAttribute('aria-label', 'Wiederholung')
  bar.innerHTML = `
 <div><input id="film-time" type="range" min="0" step="any" aria-label="Zeitleiste"><output></output></div>
 <button id="film-play">Pause</button>
 <select id="film-speed" aria-label="Tempo">
 <option value="0.25">0,25×</option><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
 <select id="film-camera" aria-label="Kamera">
 <option value="auto">Automatik</option><option value="follow">Verfolger</option>
 <option value="pass">Vorbeiflug</option><option value="wing">Flügelspitze</option>
 <option value="front">Von vorn</option><option value="free">Freie Außenkamera</option></select>
 <button id="film-exit">Beenden</button>`
  const slider = bar.querySelector('input')!
  const output = bar.querySelector('output')!
  const play = bar.querySelector('button')!
  const speed = bar.querySelector<HTMLSelectElement>('#film-speed')!
  const mode = bar.querySelector<HTMLSelectElement>('#film-camera')!
  const length = clock.end - clock.start
  slider.max = String(length)
  let sounding = false,
    second = -1
  function zoom(value: number) {
    if (camera.zoom === value) return
    camera.zoom = value
    camera.updateProjectionMatrix()
  }
  function sync() {
    const elapsed = clock.time - clock.start
    slider.valueAsNumber = elapsed
    if (second !== Math.floor(elapsed)) {
      second = Math.floor(elapsed)
      output.value = stamp(elapsed) + ' / ' + stamp(length)
      slider.setAttribute('aria-valuetext', output.value)
    }
    if (sounding !== clock.playing) {
      sounding = clock.playing
      audio.pause(!sounding)
    }
    const label = clock.playing ? 'Pause' : clock.time === clock.end ? 'Noch einmal' : 'Start'
    if (play.textContent !== label) play.textContent = label
  }
  let claps = thunderclaps()
  function toggle() {
    if (clock.time === clock.end) audio.seek()
    clock.toggle(performance.now())
    sync()
  }
  function seek(t: number) {
    audio.seek()
    claps = thunderclaps()
    clock.seek(t >= length ? clock.end : clock.start + t, performance.now())
    sync()
  }
  slider.oninput = () => seek(slider.valueAsNumber)
  slider.onkeydown = (e) => {
    if (e.key === 'Home' || e.key === 'End' || e.key.startsWith('Arrow')) {
      e.preventDefault()
      seek(
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? length
            : clock.time - clock.start + (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 1),
      )
    }
  }
  speed.onchange = () => {
    audio.radio?.stop()
    clock.rate(Number(speed.value), performance.now())
    sync()
  }
  play.onclick = toggle
  bar.querySelector<HTMLButtonElement>('#film-exit')!.onclick = exit
  const gui = document.getElementById('gui')!
  gui.hidden = true
  document.body.append(bar)
  audio.seek()
  sync()
  return {
    attitude: lens.attitude,
    get claps() {
      return claps
    },
    toggle,
    get playing() {
      return clock.playing
    },
    get normalSpeed() {
      return speed.value === '1'
    },
    get free() {
      return mode.value === 'free'
    },
    sample(now: number, yaw: number, pitch: number, distance: number) {
      const s = lens.sample(
        clock.tick(now),
        mode.value as ReplayMode,
        camera.aspect,
        yaw,
        pitch,
        distance,
      )
      zoom(lens.zoom)
      inverse.copy(lens.attitude).invert()
      camera.position.copy(lens.offset).applyQuaternion(inverse).sub(eye)
      camera.quaternion.copy(inverse).multiply(lens.rotation)
      sync()
      return s
    },
    close() {
      audio.pause(true)
      audio.seek()
      zoom(1)
      bar.remove()
      gui.hidden = false
    },
  }
}
