import { Aerobatics, aerobaticsId } from './aerobatics'
import { Formation, formationId } from './formation'
import { RangeMission, rangeId, type RangeProgress } from './range'
import type { FlightState, Spawn } from '../contracts'
import { valley, ceiling, crossGate, type Point } from './valley'
export { valley, type Point } from './valley'
import { margin } from '../world/germany'
import { taxi, taxiStep } from './taxi'
import type { ObstacleId } from '../world/obstacles'
export type Day = 'night' | 'day' | 'sunset' | 'overcast'
export const missions: { name: string; spawn: Spawn; description: string; goal: string }[] = [
  {
    name: 'Freiflug',
    spawn: 'air',
    description: 'Erkunde die Küste und die Berglandschaft in deinem eigenen Tempo.',
    goal: 'Freier Flug · C für Außenansicht',
  },
  {
    name: 'Starttraining',
    spawn: 'runway',
    description: 'Gib vollen Schub, hebe ab und steige sicher auf 1.500 Fuß.',
    goal: 'W für Schub · Ab 150 kt mit ↓ abheben · G für Fahrwerk',
  },
  {
    name: 'Landetraining',
    spawn: 'approach',
    description:
      'Richte die Maschine auf die Landebahn aus und setze sanft auf. Flughilfen in den Einstellungen halten den Gleitpfad.',
    goal: 'Bahn 36 · Flach sinken und sanft aufsetzen · B zum Bremsen',
  },
  {
    name: 'Tiefflug',
    spawn: 'valley',
    description:
      'Durchfliege sechs Ringe über dem Fluss und der Talbrücke. Bleibe unter 500 m über Grund.',
    goal: 'Orange durchfliegen · Türkis zeigt den nächsten Ring',
  },
  {
    name: 'Navigation',
    spawn: 'air',
    description: 'Finde den richtigen Kurs und durchfliege alle Kontrollpunkte der Route.',
    goal: 'Durchfliege die goldenen Ringe in Reihenfolge.',
  },
  {
    name: 'Präzisionslandung',
    spawn: 'approach',
    description: 'Triff die Aufsetzzone bei Sonnenuntergang und erreiche deine Bestwertung.',
    goal: 'Setze weich auf der Mittellinie in der markierten Zone auf.',
  },
  {
    name: 'Rolltraining',
    spawn: 'apron',
    description: 'Folge den türkisen Pfeilen ab Halle 08. Halte vor Bahn 36 im gelben Feld.',
    goal: 'Unter 20 kt · Q / E lenken · B bremsen',
  },
  {
    name: 'Deutschland',
    spawn: 'germany',
    description: 'Starte an einem von 29 Flughäfen oder erkunde Deutschland aus der Luft.',
    goal: 'Deutschland · Freiflug',
  },
  {
    name: 'Formationsflug',
    spawn: 'air',
    description:
      'Bleibe drei Minuten links hinter der F-16. Nach 15 Sekunden zählt die mittlere Abweichung.',
    goal: '44 m zurück · 22 m links · 6 m tiefer · Mindestens 18 m Abstand',
  },
  {
    name: 'Schießplatz',
    spawn: 'valley',
    description: 'Bekämpfe Bodenziele und Zieldrohnen im Tal mit der 20-mm-Bordkanone und zwei AIM-9X.',
    goal: 'Leertaste Feuer · X Waffe wechseln · 5 Minuten für alle Ziele',
  },
  {
    name: 'Kunstflug',
    spawn: 'valley',
    description: 'Zeige fünf Figuren in drei Minuten. Starte mit Vollschub und einer Rolle. Die Flughilfe ruht während der Show.',
    goal: 'Rolle · Vollschub, ← oder → halten · O für Rauch',
  },
]
export const route: Point[] = [
  [0, 1100, 3300],
  [1000, 1900, -500],
  [4200, 2750, -3600],
  [8700, 2450, -4000],
  [12500, 1250, -1800],
]
export function landingScore(s: FlightState, sink: number) {
  const heading = Math.abs(Math.atan2(Math.sin(s.heading), Math.cos(s.heading)))
  return Math.max(
    0,
    Math.round(
      100 - Math.abs(s.x) * 1.3 - Math.abs(s.z - 1150) * 0.025 - Math.abs(sink) * 4 - heading * 60,
    ),
  )
}
export class Mission {
  index = 0
  touchdown: number | null = null
  lastVertical = 0
  done = false
  private lastSample?: FlightState
  readonly passes: { time: number; error: number; points: number }[] = []
  readonly formation?: Formation
  readonly aerobatics?: Aerobatics
  readonly range?: RangeMission
  constructor(public id: number) {
    if (id === formationId) this.formation = new Formation()
    if (id === aerobaticsId) this.aerobatics = new Aerobatics()
    if (id === rangeId) this.range = new RangeMission()
  }
  get points() {
    return this.id === 3 ? valley : this.id === 4 ? route : []
  }
  get target() {
    return this.points[this.index]
  }
  step(s: FlightState, ground: number, obstacle?: ObstacleId, rangeProgress?: RangeProgress) {
    if (this.done) return
    if (obstacle) {
      if (obstacle === 'bridge')
        return this.finish('Kollision · Talbrücke', 'Die Maschine hat die Stahlbrücke berührt.', 0)
      const object =
        obstacle === 'tower'
          ? 'Tower'
          : obstacle.startsWith('hangar-')
            ? 'Halle 0' + obstacle.slice(-1)
            : 'Servicefahrzeug'
      return this.finish(
        'Kollision · ' + object,
        'Die Maschine hat ein Hindernis am Flugplatz berührt.',
        0,
      )
    }
    if (missions[this.id].spawn === 'germany' && margin(s) < 0)
      return this.finish('Kartenrand erreicht', 'Du hast das Fluggebiet verlassen.', 0)
    if (s.crashed) return this.finish('Flug beendet', 'Die Maschine wurde beschädigt.', 0)
    if (this.aerobatics) {
      const result = this.aerobatics.step(s)
      if (result) return this.finish(result.title, result.text, result.score)
      return
    }
    if (this.formation) {
      const result = this.formation.step(s)
      if (result) return this.finish(result.title, result.text, result.score)
      return
    }
    if (this.range) {
      const result = this.range.step(s, rangeProgress)
      if (result) return this.finish(result.title, result.text, result.score)
      return
    }
    if (missions[this.id].spawn === 'apron') {
      if (Math.abs(s.x - taxi.lane) <= 12 && Math.abs(s.z - (taxi.start + taxi.turn) / 2) <= 9)
        this.index = 1
      const result = taxiStep(s, this.index === 1)
      if (result) return this.finish(result.title, result.text, result.score)
      return
    }
    if (this.id === 1 && s.y > 457.2 && !s.gear)
      return this.finish('Start geschafft', '1.500 ft erreicht und Fahrwerk eingefahren.', 100)
    if (this.id === 2 || this.id === 5) {
      if (s.grounded && this.touchdown === null) {
        const valid = Math.abs(s.x) < 30 && Math.abs(s.z) < 1500 && s.gear
        if (!valid)
          return this.finish('Bahn verfehlt', 'Setze mit ausgefahrenem Fahrwerk auf der Bahn auf.', 0)
        this.touchdown = landingScore(s, this.lastVertical)
      }
      if (this.touchdown !== null && s.grounded) {
        if (Math.abs(s.x) > 30 || Math.abs(s.z) > 1500)
          return this.finish('Bahn verlassen', 'Bremse nach dem Aufsetzen bis zum Stillstand.', 0)
        if (s.speed < 4)
          return this.finish(
            'Landung geschafft',
            'Bewertet wurden Sinkrate, Ausrichtung und Aufsetzpunkt.',
            this.touchdown,
          )
      }
    }
    if (this.id === 3 && this.target) {
      if (s.y - ground > ceiling)
        return this.finish(
          'Höhenlimit überschritten',
          'Bleibe auf der gesamten Strecke unter 500 m über Grund.',
          0,
        )
      const last = this.lastSample
      this.lastSample = s
      if (!last) return
      const hit = crossGate(last, s, this.target)
      if (!hit) return
      if (!hit.points)
        return this.finish(
          'Ring ' + (this.index + 1) + ' verfehlt',
          'Abstand zur Ringmitte beim Vorbeiflug ' + Math.round(hit.error) + ' m.',
          0,
        )
      this.passes.push({
        time: last.time + hit.t * (s.time - last.time),
        error: hit.error,
        points: hit.points,
      })
      this.index++
      if (!this.target) {
        const mean = this.passes.reduce((sum, pass) => sum + pass.error, 0) / this.passes.length
        const score = Math.round(
          this.passes.reduce((sum, pass) => sum + pass.points, 0) / this.passes.length,
        )
        return this.finish(
          'Talstrecke geschafft',
          'Alle sechs Ringe durchflogen. Mittlerer Abstand zur Ringmitte ' + mean.toFixed(1) + ' m.',
          score,
        )
      }
    } else if (this.target) {
      const [x, y, z] = this.target
      if (Math.hypot(s.x - x, s.y - y, s.z - z) < 290) {
        this.index++
        if (!this.target) return this.finish('Route geschafft', 'Alle Kontrollpunkte durchflogen.', 100)
      }
    }
    this.lastVertical = s.verticalSpeed
  }
  finish(title: string, text: string, score: number) {
    if (this.aerobatics && text !== this.aerobatics.breakdown) text += ' · ' + this.aerobatics.breakdown
    this.done = true
    return { title, text, score }
  }
}
