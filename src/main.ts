import { aerobaticsId } from './missions/aerobatics'
import { version } from '../package.json'
import { formationId } from './missions/formation'
import { rangeId } from './missions/range'
import { mountains, mountainNames } from './world/mountainSites'
import { scenery, scenicNames, approachScenic, type Scenic } from './world/scenicSites'
import './ui/style.css'
import {
  createElement,
  Keyboard,
  Map as MapIcon,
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
  Binoculars,
  ScanLine,
  Check,
  X,
  type IconNode,
} from 'lucide'
import {
  aboveClouds,
  lowFlights,
  berlinPass,
  fieldPass,
  forestPass,
  lakePass,
  cloudApproach,
  approachCity,
  approachLandscape,
  landscapeHint,
  landscapes,
  mapPercent,
  cities,
  coordinates,
  halfWidth,
  halfDepth,
  margin,
  type Departure,
} from './world/germany'
import { airports, airportCodes, depart } from './world/airports'
import { approachCastle, castleNames, castles, type Castle } from './world/castleSites'
import { cityNames, sites } from './world/citySites'
import { storedWeather, type Weather } from './world/weatherFront'
import { missions, type Day } from './missions'
import type { Quality } from './contracts'
import { FlightAudio } from './audio'
import type { Game } from './game'
import { exportTrace } from './recording'
import { fitDefaults, fitRanges, type FitSettings } from './xr/fit'

const icons: Record<string, IconNode> = {
  keys: Keyboard,
  map: MapIcon,
  binoculars: Binoculars,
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
  weather: 'dry' as Weather,
  // Flashes of a thunderstorm. Off in the headset until chosen there.
  lightning: true,
  turbulence: true,
  gVision: true,
  lightningXR: false,
  volume: 0.55,
  muted: false,
  // Off by default. Saves without this marker still hold the former default.
  assist: false,
  assistChosen: true,
  stats: false,
  grip: false,
  ...fitDefaults,
  radio: true,
  radioCaptions: true,
  wingman: false,
  weapons: false,
  sensitivity: 1,
  deadzone: 0.12,
}
const settings = { ...defaults }
try {
  const { rain, ...stored } = JSON.parse(localStorage.getItem('viper.options') || '{}')
  if (!stored.assistChosen) delete stored.assist
  Object.assign(settings, stored, { weather: storedWeather({ ...stored, rain }) })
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
  if (m.spawn === 'germany') b.classList.add('germany')
  if (m.name.length > 12) b.classList.add('compact')
  if (i === formationId) b.classList.add('formation')
  if (i === aerobaticsId) b.classList.add('aerobatics')
  if (i === rangeId) b.classList.add('range')
  b.style.setProperty('--pos', (i % 3) * 50 + '% ' + (i < 3 ? 0 : 100) + '%')
  b.innerHTML = '<small>' + String(i + 1).padStart(2, '0') + '</small><b>' + m.name + '</b>'
  b.append(createElement(Check))
  b.onclick = () => select(i)
  el('missions').append(b)
  return b
})
function select(i: number) {
  id = (i + missions.length) % missions.length
  tiles.forEach((b, j) => b.setAttribute('aria-pressed', String(j === id)))
  el('pick').hidden = missions[id].spawn !== 'germany'
  el('demo').hidden = id !== 3
  el('mission').textContent = missions[id].name
  el('mission').classList.toggle('long', missions[id].name.length > 10)
  el('description').textContent = missions[id].description
  el('count').innerHTML =
    '<b>' + String(id + 1).padStart(2, '0') + '</b> / ' + String(missions.length).padStart(2, '0')
}
const params = new URLSearchParams(location.search)
const requested = params.get('mission')
const spawn =
  requested === 'germany'
    ? 'germany'
    : requested === 'taxi'
      ? 'apron'
      : requested === 'valley'
        ? 'valley'
        : 'air'
select(
  requested === 'aerobatics' ? aerobaticsId : requested === 'range'
    ? rangeId
    : requested === 'formation'
      ? formationId
      : missions.findIndex((m) => m.spawn === spawn),
)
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
let departure = approachCity('Berlin')
let city = 'Berlin'
const directStart = new Map([
  ['clouds', cloudApproach],
  ['above', aboveClouds],
  ['berlin', berlinPass],
  ['fields', fieldPass],
  ['forest', forestPass],
  ['koenigssee', lakePass],
  ['zugspitze', 'Gipfelstation · Zugspitze'],
  ['roethbach', 'Röthbachfall'],
  ['todtnau', 'Todtnauer Wasserfall'],
  ['offshore', 'Nordsee · Borkum Riffgrund'],
  ['ferry', 'Fähre · Bodensee'],
  ['rhine', 'Frachter · Rhein'],
]).get(params.get('start') ?? '')
if (spawn === 'germany' && directStart) {
  city = directStart
  departure =
    lowFlights.get(city) ?? (city in scenery ? approachScenic(city as Scenic) : approachLandscape(city))
  el('pick').textContent = 'Startort · ' + city
}
el('pick').onclick = () => {
  popup(
    'Startort',
    `
    <div id="atlas"><img alt="Deutschland mit Nachbarregionen" src="${import.meta.env.BASE_URL}germany/overview.webp" draggable="false"><span id="pin"></span></div>
    <div class="row"><select id="city" aria-label="Stadt, Landschaft oder Flughafen"><option value="" disabled>Kartenpunkt</option></select><span id="coords"></span></div>
    <label class="row" id="parking" hidden>Auf dem Vorfeld starten<input type="checkbox" id="apron"></label>
    <p class="modaltext"><span id="approach"></span> <a href="${import.meta.env.BASE_URL}licenses/NOTICE.txt" target="_blank" rel="noopener">© GeoBasis-DE / BKG (2026) · dl-de/by-2-0 · weitere Quellen</a></p>
    <button class="full primary" id="confirm">Startort übernehmen</button>`,
    close,
  )
  const atlas = el('atlas')
  const select = el('city') as HTMLSelectElement
  const featured = document.createElement('optgroup')
  featured.label = '3D-Städte mit Wahrzeichen'
  for (const name of cityNames) featured.append(new Option(name, name))
  const other = document.createElement('optgroup')
  other.label = 'Weitere Startorte'
  for (const name of Object.keys(cities)) if (!(name in sites)) other.append(new Option(name, name))
  const fields = document.createElement('optgroup')
  fields.label = 'Flughäfen'
  for (const key of airportCodes) fields.append(new Option(key + ' · ' + airports[key].name, key))
  const nature = document.createElement('optgroup')
  nature.label = 'Landschaften'
  for (const name of Object.keys(landscapes)) nature.append(new Option(name, name))
  const heritage = document.createElement('optgroup')
  heritage.label = 'Burgen und Schlösser'
  for (const name of castleNames) heritage.append(new Option(name, name))
  const maritime = document.createElement('optgroup')
  maritime.label = 'Häfen, Leuchttürme und Industrie'
  for (const name of scenicNames) if (!(name in mountains)) maritime.append(new Option(name, name))
  const alpine = document.createElement('optgroup')
  alpine.label = 'Berge, Wasserfälle und Stauseen'
  for (const name of mountainNames) alpine.append(new Option(name, name))
  const low = document.createElement('optgroup')
  low.label = 'Tiefflüge'
  for (const name of lowFlights.keys()) low.append(new Option(name, name))
  select.append(featured, low, heritage, alpine, maritime, nature, fields, other)
  const apron = el('apron') as HTMLInputElement
  let point = departure
  apron.onchange = () => {
    if (point.airport) place(depart(point.airport, apron.checked), point.airport)
  }
  function place(p: Departure, name = '') {
    point = p
    el('parking').hidden = !p.airport
    apron.checked = !!p.apron
    el('approach').textContent =
      p.airport && p.apron
        ? 'Zur Bahn ' +
          airports[p.airport].strips[0].low +
          ' der gelben Linie folgen. W kurz für Schub, Q/E lenken, B bremsen.'
        : p.airport
          ? 'Bahn ' + airports[p.airport].strips[0].low + ' · W für Schub · ab 150 kt mit ↓ abheben.'
          : p.city
            ? sites[p.city].name + ' · 6 km Anflug · Z für Stadtblick.'
            : p.scenic
              ? '5 km Anflug · ' + p.heightAGL + ' m über Grund · Z für ' + scenery[p.scenic].view + '.'
              : name in castles
                ? '5 km Anflug · ' + p.heightAGL + ' m über Grund · Z für Burgblick.'
                : name in landscapes
                  ? landscapeHint(name)
                  : name
                    ? '9 km Anflug von Süden.'
                    : 'Freier Startpunkt.'
    const pass = lowFlights.get(name)
    if (pass)
      el('approach').textContent =
        pass.heightAGL +
        ' m über Grund · Kurs ' +
        String(pass.heading).padStart(3, '0') +
        '° · ' +
        (name === berlinPass
          ? 'Fernsehturm rechts.'
          : name === forestPass
            ? 'Über die Baumwipfel bei Todtnau.'
            : name === lakePass
              ? 'Vom Südufer über den See nach Norden.'
              : 'Über Äcker und Feldhecken.')
    select.value = name
    Object.assign(el('pin').style, mapPercent(p))
    el('confirm').removeAttribute('disabled')
    el('coords').textContent = coordinates(p)
  }
  for (const name of [
    'Hamburg',
    'Berlin',
    'Köln',
    'Frankfurt',
    'Dresden',
    'München',
    'Stuttgart',
    'Hannover',
  ] as const) {
    const label = document.createElement('span')
    const [x, z] = cities[name]
    label.textContent = name
    Object.assign(label.style, mapPercent({ x, z }))
    label.onclick = (e) => {
      e.stopPropagation()
      place(approachCity(name), name)
    }
    atlas.append(label)
  }
  select.onchange = () => {
    const field = airportCodes.find((key) => key === select.value)
    const name = select.value
    const pass = lowFlights.get(name)
    if (pass) place(pass, name)
    else if (field) place(depart(field, apron.checked), name)
    else if (name in scenery) place(approachScenic(name as Scenic), name)
    else if (name in castles) place(approachCastle(name as Castle), name)
    else if (name in landscapes) place(approachLandscape(name), name)
    else place(approachCity(name as keyof typeof cities), name)
  }
  atlas.onclick = (e) => {
    const rect = atlas.getBoundingClientRect()
    const p = {
      x: (((e.clientX - rect.x) / rect.width) * 2 - 1) * halfWidth,
      z: (((e.clientY - rect.y) / rect.height) * 2 - 1) * halfDepth,
    }
    if (margin(p) < 0) {
      el('coords').textContent = 'Zu nah am Kartenrand'
      el('confirm').setAttribute('disabled', '')
      return
    }
    place(p)
  }
  place(point, city)
  el('confirm').onclick = () => {
    departure = point
    city = select.value
    el('pick').textContent =
      'Startort · ' + (city || coordinates(point)) + (point.apron ? ' · Vorfeld' : '')
    close()
  }
}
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
    ['Kunstflugrauch', 'O'],
    ['Funk anfragen / bestätigen', 'U · optional'],
    ['Feuern · Waffe wechseln', 'Leertaste · X'],
    ['Landelicht · Positionslichter', 'L · J'],
    ['Anzeigen und Licht zurücksetzen', 'V'],
    ['Blick · Zentrieren', 'Ziehen · Doppelklick'],
    ['Kamera · Pause · Neustart', 'C · Esc · R'],
    ['Deutschlandkarte · Fernglas', 'M · Z'],
    ['Tastatur und DED nah zeigen', 'I'],
    ['Hilfe · Flugdaten', 'H · T'],
  ]
  popup(
    'Steuerung',
    controls.map(([a, b]) => row(a, b)).join('') +
      '<p class="modaltext"><b>Quest Touch</b><br>Rechter Stick für Nick und Roll, linker für Schub und Seitenruder. Im Greifmodus die Grifftasten halten und die Hände wie Stick und Schubhebel bewegen. Mit dem Trigger Schalter betätigen; ohne Schalter im Strahl feuert der rechte Trigger und der linke wechselt die Waffe.</p>' +
      row('A · B · X · Y', 'Fahrwerk · Luftbremse · Bremse · Sitz') +
      row('Cockpit · COM 1', 'Funk anfragen / bestätigen') +
      row('Rechten Stick drücken', 'Kunstflugrauch') +
      row('Linken Stick drücken', 'Pause / Weiter'),
    back,
  )
}
function centimetres(metres: number) {
  const cm = Math.round(metres * 100)
  return (cm > 0 ? '+' : '') + cm + ' cm'
}
function options() {
  const slider = (key: string, min = 0, max = 1) =>
    '<input type="range" id="' + key + '" min="' + min + '" max="' + max + '" step=".01">'
  // Size and seat show their value, or the default could not be found again.
  const readouts: Record<string, (value: number) => string> = {
    cockpitScale: (v) => Math.round(v * 100) + ' %',
    seatForward: centimetres,
    seatHeight: centimetres,
  }
  const fitting = (key: keyof FitSettings) =>
    '<span>' + slider(key, ...fitRanges[key]) + ' <output for="' + key + '"></output></span>'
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
      field(
        'Wetter · Deutschland',
        choices('weather', [
          ['dry', 'Trocken'],
          ['rain', 'Regen'],
          ['changeable', 'Wechselhaft'],
        ]),
      ) +
      field('Blitze bei Gewitter', check('lightning')) +
      field('Quest · Blitze bei Gewitter', check('lightningXR')) +
      field('Lautstärke', slider('volume')) +
      field('Funkverkehr', check('radio')) +
      field('Funk-Untertitel', check('radioCaptions')) +
      field('Flügelmann · Freiflug und Deutschland', check('wingman')) +
      field('Waffen · Freiflug (Trainingsgebiet)', check('weapons')) +
      field('Flughilfen', check('assist')) +
      field('Turbulenz', check('turbulence')) +
      field('Grauschleier bei hoher Last', check('gVision')) +
      field('Quest · Greifsteuerung', check('grip')) +
      field('Quest · Cockpitgröße', fitting('cockpitScale')) +
      field('Quest · Sitz vor/zurück', fitting('seatForward')) +
      field('Quest · Sitzhöhe', fitting('seatHeight')) +
      field('Empfindlichkeit', slider('sensitivity', 0.3, 1.5)) +
      field('Totzone', slider('deadzone', 0.02, 0.35)) +
      field('Leistungsdaten', check('stats')) +
      '<button class="full primary" id="ok">Übernehmen</button><button class="full" id="trace">Flüge als JSON speichern</button>',
    back,
  )
  for (const n of el('content').querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')) {
    const value = settings[n.id as keyof Options]
    if (n instanceof HTMLInputElement && n.type === 'checkbox') n.checked = Boolean(value)
    else n.value = String(value)
    const readout = readouts[n.id]
    if (readout && n instanceof HTMLInputElement) {
      const output = el('content').querySelector('output[for=' + n.id + ']')!
      const show = () => (output.textContent = readout(n.valueAsNumber))
      n.oninput = show
      show()
    }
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
// GitHub Pages sends the time of the deployment as Last-Modified.
el('build').textContent =
  'Version ' +
  version +
  ' · ' +
  new Date(document.lastModified).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'medium' })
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
  demo = preview && !vr && id === 3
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
    await game.start(id, session, demo, departure)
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
el('mapToggle').onclick = () => {
  el('overview').hidden = !el('overview').hidden
  el('mapToggle').setAttribute('aria-pressed', String(!el('overview').hidden))
}
el('cityView').onclick = () => game?.cityView()
el('icpView').onclick = () => {
  game?.nextCloseUp()
  // Keys for flying go to the flight again, not to the button.
  el('flight').focus()
}
el('view').onclick = () => game?.camera()
document.addEventListener('keydown', (e) => {
  if (e.repeat || modal.open || game?.xr()) return
  if (mode === 'menu') {
    if (e.code === 'ArrowRight') select(id + 1)
    if (e.code === 'ArrowLeft') select(id - 1)
    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) void start(false)
  } else if (mode === 'replay') {
    if (e.code === 'Space' || e.code === 'Escape') {
      e.preventDefault()
      if (e.code === 'Space') game?.toggleReplay()
      else togglePause()
    }
  } else if (mode === 'flying') {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      togglePause()
    }
    if (e.code === 'KeyM' && !el('mapToggle').hidden) el('mapToggle').click()
    if (e.code === 'KeyZ' && !el('cityView').hidden) game?.cityView()
    if (e.code === 'KeyI') game?.nextCloseUp()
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
  // The picture of a replay stops in a hidden tab, its sound would go on.
  if (document.hidden && mode === 'replay') game?.endReplay()
})
