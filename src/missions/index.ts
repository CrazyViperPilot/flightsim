import type { FlightState, Spawn } from '../contracts'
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
    description: 'Richte die Maschine auf die Landebahn aus und setze sanft auf.',
    goal: 'Bahn 36 · Mit Flughilfe dem Gleitpfad folgen · B zum Bremsen',
  },
  {
    name: 'Tiefflug',
    spawn: 'valley',
    description: 'Folge dem Tal durch die Berge und bleibe unter 500 Metern über Grund.',
    goal: 'Fliege auf niedriger Höhe durch alle Ringe.',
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
]
export type Point = [number, number, number]
export const valley: Point[] = [
  [0, 350, -1600],
  [-260, 325, -4200],
  [200, 310, -7000],
  [420, 380, -9400],
  [0, 310, -13000],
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
  constructor(public id: number) {}
  get points() {
    return this.id === 3 ? valley : this.id === 4 ? route : []
  }
  get target() {
    return this.points[this.index]
  }
  step(s: FlightState, ground: number) {
    if (this.done) return
    if (s.crashed) return this.finish('Flug beendet', 'Die Maschine wurde beschädigt.', 0)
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
    if (this.target) {
      const [x, y, z] = this.target
      if (
        Math.hypot(s.x - x, s.y - y, s.z - z) < (this.id === 3 ? 160 : 290) &&
        (this.id !== 3 || s.y - ground <= 500)
      ) {
        this.index++
        if (!this.target) return this.finish('Route geschafft', 'Alle Kontrollpunkte durchflogen.', 100)
      }
    }
    this.lastVertical = s.verticalSpeed
  }
  finish(title: string, text: string, score: number) {
    this.done = true
    return { title, text, score }
  }
}
