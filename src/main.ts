import './ui/style.css'
import {
  createElement,
  Keyboard,
  Plane,
  Volume2,
  VolumeX,
  Settings,
  Play,
  RectangleGoggles,
  ChevronLeft,
  ChevronRight,
  Pause,
  Camera,
  ScanLine,
  Check,
  X,
  type IconNode,
} from 'lucide'
import { missions, type Day } from './missions'
import type { Quality } from './contracts'
import { FlightAudio } from './audio'
import type { Game } from './game'
import { exportTrace } from './recording'

const icons: Record<string, IconNode> = {
  keys: Keyboard,
  plane: Plane,
  settings: Settings,
  play: Play,
  vr: RectangleGoggles,
  prev: ChevronLeft,
  next: ChevronRight,
  target: ScanLine,
  camera: Camera,
  pause: Pause,
}
const el = (id: string) => document.getElementById(id)!
document
  .querySelectorAll<HTMLElement>('[data-icon]')
  .forEach((n) => n.replaceWith(createElement(icons[n.dataset.icon!])))
const audio = new FlightAudio()
const modal = el('modal') as HTMLDialogElement
let demo = false,
  id = 0,
  game: Game | undefined,
  mode: 'menu' | 'flying' | 'paused' | 'end' | 'loading' | 'replay' = 'menu'
const defaults = {
  quality: 'Balanced' as Quality,
  day: 'day' as Day,
  volume: 0.55,
  muted: false,
  assist: true,
  stats: false,
  grip: false,
  sensitivity: 1,
  deadzone: 0.12,
}
const settings = { ...defaults }
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('viper.options') || '{}'))
} catch {}
export type Options = typeof settings
function save() {
  try {
    localStorage.setItem('viper.options', JSON.stringify(settings))
  } catch {}
  audio.volume(settings.muted ? 0 : settings.volume)
  el('sound').replaceChildren(createElement(settings.muted ? VolumeX : Volume2))
  el('sound').setAttribute('aria-pressed', String(settings.muted))
  game?.configure()
}
save()
const tiles = missions.map((m, i) => {
  const b = document.createElement('button')
  b.className = m.spawn === 'apron' ? 'mission apron' : 'mission'
  b.style.setProperty('--pos', (i % 3) * 50 + '% ' + (i < 3 ? 0 : 100) + '%')
  b.innerHTML = '<small>0' + (i + 1) + '</small><b>' + m.name + '</b>'
  b.append(createElement(Check))
  b.onclick = () => select(i)
  el('missions').append(b)
  return b
})
function select(i: number) {
  id = (i + missions.length) % missions.length
  tiles.forEach((b, j) => b.setAttribute('aria-pressed', String(j === id)))
  el('demo').hidden = missions[id].spawn !== 'valley'
  el('mission').textContent = missions[id].name
  el('mission').classList.toggle('long', missions[id].name.length > 10)
  el('description').textContent = missions[id].description
  el('count').innerHTML = '<b>0' + (id + 1) + '</b> / ' + String(missions.length).padStart(2, '0')
}
const requested = new URLSearchParams(location.search).get('mission')
const spawn = requested === 'taxi' ? 'apron' : requested === 'valley' ? 'valley' : 'air'
select(missions.findIndex((m) => m.spawn === spawn))
el('hangar').onclick = () => location.assign(import.meta.env.BASE_URL + 'hangar.html')
el('prev').onclick = () => select(id - 1)
el('next').onclick = () => select(id + 1)
el('sound').onclick = () => {
  settings.muted = !settings.muted
  save()
}
function popup(title: string, html: string, close?: () => void) {
  el('content').innerHTML = '<div class="bar"><h2>' + title + '</h2></div>' + html
  if (close) {
    const x = document.createElement('button')
    x.ariaLabel = 'Schließen'
    x.append(createElement(X))
    x.onclick = close
    el('content').querySelector('.bar')!.append(x)
  }
  modal.oncancel = (e) => {
    e.preventDefault()
    close?.()
  }
  modal.onclick = (e) => {
    if (e.target === modal) close?.()
  }
  if (!modal.open) modal.showModal()
}
const close = () => modal.close()
const back = () => (mode === 'paused' ? pauseMenu() : close())
const row = (a: string, b: string) =>
  '<div class="row"><strong>' + a + '</strong><span>' + b + '</span></div>'
function help() {
  const controls = [
    ['Nase hoch / runter', '↓ / ↑'],
    ['Rollen · Seitenruder', '← → oder A D · Q E'],
    ['Rolltraining · Bugrad lenken', 'Q E oder ← →'],
    ['Schub erhöhen / senken', 'W / S'],
    ['Fahrwerk · Luftbremse · Radbremse', 'G · F · B halten'],
    ['Landelicht · Positionslichter', 'L · J'],
    ['Anzeigen und Licht zurücksetzen', 'V'],
    ['Blick · Zentrieren', 'Ziehen · Doppelklick'],
    ['Kamera · Pause · Neustart', 'C · Esc · R'],
    ['Hilfe · Flugdaten', 'H · T'],
  ]
  popup(
    'Steuerung',
    controls.map(([a, b]) => row(a, b)).join('') +
      '<p class="modaltext"><b>Quest Touch</b><br>Rechter Stick für Nick und Roll, linker für Schub und Seitenruder. Im Greifmodus die Grifftasten halten und die Hände wie Stick und Schubhebel bewegen. Mit dem Trigger Schalter betätigen.</p>' +
      row('A · B · X · Y', 'Fahrwerk · Luftbremse · Bremse · Sitz') +
      row('Linken Stick drücken', 'Pause / Weiter'),
    back,
  )
}
function options() {
  const slider = (key: string, min = 0, max = 1) =>
    '<input type="range" id="' + key + '" min="' + min + '" max="' + max + '" step=".01">'
  const check = (key: string) => '<input type="checkbox" id="' + key + '">'
  const choices = (key: string, items: string[][]) =>
    '<select id="' +
    key +
    '">' +
    items.map(([v, label]) => '<option value="' + v + '">' + label + '</option>').join('') +
    '</select>'
  const field = (title: string, html: string) => '<label class="row">' + title + html + '</label>'
  popup(
    'Einstellungen',
    field(
      'Grafik',
      choices('quality', [
        ['Performance', 'Performance'],
        ['Balanced', 'Ausgewogen'],
        ['Ultra', 'Ultra'],
      ]),
    ) +
      field(
        'Atmosphäre',
        choices('day', [
          ['day', 'Tag'],
          ['sunset', 'Abendrot'],
          ['night', 'Nacht'],
          ['overcast', 'Bewölkt'],
        ]),
      ) +
      field('Lautstärke', slider('volume')) +
      field('Flughilfen', check('assist')) +
      field('Quest · Greifsteuerung', check('grip')) +
      field('Empfindlichkeit', slider('sensitivity', 0.3, 1.5)) +
      field('Totzone', slider('deadzone', 0.02, 0.35)) +
      field('Leistungsdaten', check('stats')) +
      '<button class="full primary" id="ok">Übernehmen</button><button class="full" id="trace">Letzten Flug als JSON speichern</button>',
    back,
  )
  for (const n of el('content').querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')) {
    const value = settings[n.id as keyof Options]
    if (n instanceof HTMLInputElement && n.type === 'checkbox') n.checked = Boolean(value)
    else n.value = String(value)
  }
  el('trace').onclick = async () => {
    if (!(await exportTrace().catch(() => false)))
      el('trace').textContent = 'Noch keine Flugdaten gespeichert'
  }
  el('ok').onclick = () => {
    for (const n of el('content').querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      'input,select',
    )) {
      const val =
        n instanceof HTMLSelectElement ? n.value : n.type === 'checkbox' ? n.checked : n.valueAsNumber
      Object.assign(settings, { [n.id]: val })
    }
    save()
    back()
  }
}
el('settings').onclick = options
el('help').onclick = help
function menu() {
  mode = 'menu'
  game?.stop()
  audio.pause(true)
  close()
  el('flight').hidden = el('gui').hidden = true
  el('menu').hidden = false
}
function error(text: string) {
  menu()
  popup('Flug nicht verfügbar', '<p class="modaltext" id="error"></p>', close)
  el('error').textContent = text
}
function pauseMenu() {
  mode = 'paused'
  game?.pause(true)
  audio.pause(true)
  popup(
    'Pausiert',
    '<p class="modaltext">' +
      missions[id].name +
      ' · ' +
      missions[id].goal +
      '</p><button class="full primary" id="resume">Weiterfliegen</button><button class="full" id="restart">Neu starten</button><button class="full" id="replay">Wiederholung</button><button class="full" id="controls">Steuerung</button><button class="full" id="options">Einstellungen</button><button class="full" id="exit">Hauptmenü</button>',
    resume,
  )
  el('resume').onclick = resume
  el('options').onclick = options
  el('controls').onclick = help
  bindings()
}
function resume() {
  close()
  mode = 'flying'
  game?.pause(false)
  audio.pause(false)
  el('flight').focus()
}
function bindings() {
  el('exit').onclick = menu
  el('restart').onclick = () => void start(false, demo)
  el('replay').onclick = () => {
    if (game?.replay()) {
      previousMode = mode
      mode = 'replay'
      close()
      el('flight').focus()
    }
  }
}
function finish(title: string, text: string, score: number) {
  if (mode !== 'flying') return
  mode = 'end'
  game?.pause(true)
  audio.pause(true)
  const key = 'viper.best.' + id
  let best = score
  if (!demo)
    try {
      best = Math.max(score, Number(localStorage.getItem(key)) || 0)
      localStorage.setItem(key, String(best))
    } catch {}
  popup(
    title,
    '<p class="modaltext">' +
      text +
      '</p>' +
      row('Punkte', score + ' / 100') +
      (demo ? row('Demo', 'Ohne Bestwertung') : row('Bestwert', String(best))) +
      '<button class="full primary" id="restart">Neu starten</button><button class="full" id="replay">Wiederholung</button><button class="full" id="exit">Hauptmenü</button>',
  )
  bindings()
}
let previousMode = mode as string
function togglePause() {
  if (mode === 'replay') {
    game?.endReplay()
    return
  }
  if (mode === 'paused') resume()
  else if (mode === 'flying') pauseMenu()
}
function endReplay() {
  if (mode === 'replay') {
    if (previousMode === 'end') {
      mode = 'end'
      modal.showModal()
    } else pauseMenu()
  }
}
async function start(vr: boolean, preview = false) {
  if (mode === 'loading' || (game?.xr() && mode === 'flying')) return
  demo = preview && !vr && missions[id].spawn === 'valley'
  audio.start()
  mode = 'loading'
  popup('Flugvorbereitung', '<p class="modaltext">Cockpit und Flugdynamik werden geladen …</p>')
  try {
    if (vr && (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-vr')))) {
      menu()
      popup(
        'VR-Modus',
        '<p class="modaltext">Öffne diese Seite über HTTPS im Browser deiner Meta Quest 3 und wähle erneut „VR-Modus“. Hier kannst du den Flug auf dem Bildschirm starten.</p><button class="full primary" id="desktop">Flug starten</button>',
        close,
      )
      el('desktop').onclick = () => void start(false)
      return
    }
    const session = vr
      ? await navigator.xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] })
      : undefined
    game ??= await (
      await import('./game')
    ).createGame(settings, audio, { finish, error, menu, togglePause, endReplay })
    el('flight').hidden = false
    await game.start(id, session, demo)
    mode = 'flying'
    el('gui').hidden = vr
    el('menu').hidden = true
    close()
    el('flight').focus()
    audio.pause(false)
  } catch (e) {
    error(String(e))
  }
}
el('demo').onclick = () => void start(false, true)
el('start').onclick = () => void start(false)
el('vr').onclick = () => void start(true)
el('pause').onclick = togglePause
el('view').onclick = () => game?.camera()
document.addEventListener('keydown', (e) => {
  if (e.repeat || modal.open || game?.xr()) return
  if (mode === 'menu') {
    if (e.code === 'ArrowRight') select(id + 1)
    if (e.code === 'ArrowLeft') select(id - 1)
    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) void start(false)
  } else if (mode === 'flying' || mode === 'replay') {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      togglePause()
    }
    if (e.code === 'KeyC') game?.camera()
    if (e.code === 'KeyR') void start(false, demo)
    if (e.code === 'KeyH' && mode === 'flying') {
      pauseMenu()
      help()
    }
    if (e.code === 'KeyT') {
      settings.stats = !settings.stats
      save()
    }
  }
})
modal.addEventListener('close', () => {
  if (mode !== 'replay') previousMode = mode
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'flying' && !game?.xr()) pauseMenu()
})
