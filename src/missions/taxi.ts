import type { FlightState } from '../contracts'

// Apron 08, taxiway centre and southern connector, in world metres (+Z south).
export const taxi = { stand: 191, start: 1225, lane: 124, turn: 1320, hold: 77, stop: 93, radius: 15 }
const { start, lane, turn, hold, stop, radius } = taxi
export type TaxiState = Pick<FlightState, 'x' | 'z' | 'speed' | 'heading' | 'grounded'>

// Pass the middle of the southbound leg before the hold can score.
export function taxiStep(s: TaxiState, passed: boolean) {
  const { x, z, speed, grounded, heading } = s
  const stopError = Math.abs(x - stop)
  const lateral = Math.abs(z - turn)
  const yawError = Math.abs(Math.atan2(Math.cos(heading), -Math.sin(heading)))
  if (!grounded) return { title: 'Abgehoben', text: 'Bleibe beim Rolltraining am Boden.', score: 0 }
  if (
    (!passed && z > (start + turn) / 2 + 9) ||
    (x < lane - 13 && lateral > 13) ||
    z > turn + 13 ||
    z < start - 18
  )
    return {
      title: 'Rollweg verlassen',
      text: 'Folge den Pfeilen über den südlichen Rollweg. Erst links auf 180°, dann rechts auf 270°.',
      score: 0,
    }
  if (x < hold + 9)
    return {
      title: 'Rollhalt überfahren',
      text: 'Die Flugzeugnase muss vor der gelben Haltelinie bleiben.',
      score: 0,
    }
  if (speed > 10.3)
    return {
      title: 'Zu schnell',
      text: 'Unter 20 kt bleiben. Schub zurücknehmen und mit der Radbremse dosieren.',
      score: 0,
    }
  if (passed && stopError <= 6 && lateral <= 6 && speed < 0.25 && yawError <= Math.PI / 6) {
    return {
      title: 'Rollhalt erreicht',
      text:
        'Vor Bahn 36 gestoppt. Abstand zur Zielmitte ' +
        Math.hypot(stopError, lateral).toFixed(1) +
        ' m.',
      score: Math.round(100 - stopError * 3 - lateral * 4 - yawError * 35),
    }
  }
}

export function taxiHint(s: TaxiState, passed: boolean, xr: boolean) {
  const { x, z, speed } = s
  const kt = Math.round(speed * 1.94384)
  const prefix = xr ? kt + ' KT · ' : 'Rolltraining · '
  if (speed > 7.7) return prefix + (xr ? 'X BREMSEN' : 'Schub zurück · B zum Bremsen')
  if (x > 181 && speed < 0.3)
    return xr ? 'LINKER STICK ↑ · ROLLEN' : 'Halle 08 · W kurz für Schub · Q / E lenken · B bremsen'
  if (!passed) {
    if (x > lane + radius + 1) return prefix + 'Links in ' + Math.round(x - lane - radius) + ' m'
    if (z < start + radius) return prefix + 'Links auf 180°'
    return prefix + 'Südwärts · 180°'
  }
  if (z < turn - radius - 1) return prefix + 'Rechts in ' + Math.round(turn - radius - z) + ' m'
  if (x > lane - radius) return prefix + 'Rechts auf 270°'
  if (x > stop + 6) return prefix + 'Halt in ' + Math.round(x - stop) + ' m'
  if (
    Math.abs(z - turn) > 6 ||
    Math.abs(Math.atan2(Math.cos(s.heading), -Math.sin(s.heading))) > Math.PI / 6
  )
    return prefix + 'Auf 270° ausrichten'
  return prefix + (xr ? 'X · HALTEN' : 'B halten · Stopp im gelben Feld')
}
