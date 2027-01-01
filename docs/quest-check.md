# Quest 3 · Testflug-Checkliste und Geräteprotokoll

**Stand:** M1 vorbereitet, **Geräteabnahme (M2) offen.** Es liegen noch keine Messwerte von einer physischen Quest 3 vor. Emulator- oder Browserwerte zählen nicht als Gerätemessung. Für P22–P25 bleibt die [Geräteabnahme](../PROJECT_STATUS.md#geräteabnahme) offen.

## Checkliste für deinen Testflug (Schritt für Schritt)

Bei Unwohlsein sofort abbrechen und kurz notieren, nach wie vielen Minuten es auftrat.

### 1. Starten und Eckdaten notieren

1. Im Sitzen die Quest 3 aufsetzen und im Quest Browser [den Simulator über HTTPS](https://crazyviperpilot.github.io/flightsim/) öffnen.
2. Kurz notieren: Datum, Uhrzeit, Quest-Systemversion, Browserversion und den aktuellen Commit der [Pages-Bereitstellung](https://github.com/CrazyViperPilot/flightsim/actions/workflows/viper.yml).

### 2. Kurzprüfung in allen drei Profilen

Für **Performance**, **Ausgewogen** und **Ultra** jeweils:

1. Unter **Einstellungen** das Grafikprofil wählen und mit **Übernehmen** bestätigen.
2. **Freiflug** im **VR-Modus** starten, geradeaus schauen und mit **Y** die Sitzposition zentrieren. Prüfen, ob Horizont und HUD in beiden Augen sauber liegen.
3. **Tiefflug** (selbst fliegen) und **Landetraining** (Bahn 36, nach dem Aufsetzen mit **X** bremsen) kurz anfliegen.
4. Jeden Flug über **Hauptmenü** beenden. Alle Flüge bleiben automatisch im Browser gespeichert.

### 3. Cockpit, Steuerung und Komfort prüfen

1. Im **Rolltraining** ab Halle 08 mit dem linken Stick Schub und Richtung steuern und mit **X** vor der Haltelinie anhalten.
2. Im **Freiflug bei Nacht** beide Seitenkonsolen mit beiden Controllern testen: Schalter erreichen, HUD und Displays einzeln ausschalten und mit **RESET** wiederherstellen. Einmal zwischen Stick- und Greifsteuerung wechseln und einen Controller kurz ablegen.
3. Kurz notieren: Sitzposition, Lesbarkeit der Instrumente, Erreichbarkeit der Schalter, Haptik und Ton.

### 4. Dauerlauf (30 Minuten)

1. Ein festes Profil wählen (z. B. **Ausgewogen**) und den **Freiflug bei Tag** im **VR-Modus** starten.
2. 30 Minuten lang Platzrunden mit Links- und Rechtskurven, Anflügen, Aufsetzen und Durchstarten fliegen.
3. Unterwegs einmal den linken Stick drücken (Pause), **Weiterfliegen** wählen und einmal **Neu starten** drücken. Pausen zählen nicht in die Messung hinein, und der Abschnitt vor dem Neustart bleibt erhalten.
4. Nach 30 Minuten über **Hauptmenü** beenden. (Für einen Vergleich des Tiefenpuffers optional einen kurzen Gegenflug mit [`?depth=log`](https://crazyviperpilot.github.io/flightsim/?depth=log) anhängen.)

### 5. Messdaten exportieren und übergeben

1. Im Hauptmenü **Einstellungen → Flüge als JSON speichern** antippen. Alle gespeicherten Flüge landen gemeinsam in einer Datei `viper-telemetrie.json`.
2. Die Datei `viper-telemetrie.json` zusammen mit deinen Notizen aus der Tabelle unten für M2/M3 übergeben.

---

## Protokoll zum Ausfüllen (M2)

| Angabe | Eintrag |
| --- | --- |
| Datum, Uhrzeit, Quest-System- und Browserversion | — |
| URL und ausgelieferter Commit | — |
| Dauerlauf: Profil, Tageszeit, Wetter, Tiefenmodus, tatsächliche Hz | — |
| Externe Messung (falls genutzt): CPU/GPU in ms, Speicher, Hinweise auf Drosselung | — |
| Sitzposition, Lesbarkeit (Tag & Nacht), Reichweite, Haptik, Ton | — |
| Auffälligkeiten, Abbruchgrund oder Reproduktionsschritte | — |
| Ergebnis und offene Punkte | offen |

| Mission und Beobachtung | Performance | Ausgewogen | Ultra |
| --- | --- | --- | --- |
| Freiflug · Horizont und HUD in beiden Augen, Zentrierung mit Y | offen | offen | offen |
| Tiefflug · sechs Ringe, Sicht auf Talbrücke und Ufer | offen | offen | offen |
| Landetraining · Bahn 36, Ablesbarkeit bis Stillstand, Bremsen mit X | offen | offen | offen |

**Leistungsziel** sind 72 Hz und mindestens 95 % der Bildintervalle innerhalb von 1000 / 72 ms (rund 13,89 ms) ohne längere thermisch bedingte Einbrüche. Die [XR-Sitzung](../src/xr/index.ts) fordert 72 Hz an, sofern das Gerät sie meldet; die tatsächliche Präsentationsrate im Headset sollte bei Bedarf zusätzlich über das Geräte-Profiling geprüft werden.

## Aufbau des JSON-Exports

[Der Recorder](../src/recording.ts) speichert abgeschlossene, beendete und neu gestartete Flüge automatisch in IndexedDB (nicht während des laufenden Flugs). Auch ein Neustart überschreibt den vorherigen Flug nicht mehr. Gespeichert werden höchstens **20 Flüge** und insgesamt höchstens **4 MB** (ältere Flüge entfallen zuerst; die Flugspur `frames` wird beim Speichern auf höchstens 180 Stützpunkte verdichtet). Ältere Einzel-Aufzeichnungen aus früheren Versionen bleiben lesbar und werden beim nächsten Speichern oder Export automatisch übernommen.

Die exportierte Datei `viper-telemetrie.json` hat das Format `version: 2`:

- Auf oberster Ebene stehen `version` (`2`), `exportedAt`, `budgetMs` (`1000 / 72`) und `flights` (alle gespeicherten Flüge in zeitlicher Reihenfolge).
- Jeder Eintrag in `flights[]` enthält `mission`, `model`, `quality`, `xr`, `depth`, `recordedAt`, die verdichtete Flugspur `frames`, die Sekundenfenster `metrics[]` sowie `summary`:
  - `summary.frames` – Gesamtzahl der gemessenen Bildintervalle ohne Pausen (auch der erste Übergangsframe direkt nach dem Weiterfliegen wird ausgeblendet).
  - `summary.inBudget` und `summary.inBudgetRatio` – exakte Anzahl und exakter Anteil (`0..1`) der Bilder mit Intervall `<= 1000/72 ms`, direkt gezählt und nicht aus den 1-ms-Klassen geschätzt.
  - `summary.p95Ms` – 95.-Perzentil in ms als Obergrenze der jeweiligen 1-ms-Klasse (`1..100`; `100` steht für die Sammelklasse `>= 100 ms`, `null` bei alten Aufzeichnungen ohne Histogramm).
  - `summary.bucketMs` (`1`), `summary.overflowMs` (`100`) und `summary.histogram` – 101 Zähler für die Klassen `[0, 1) ms` bis `[99, 100) ms` sowie Index `100` als Sammelklasse für `>= 100 ms`.

Hinweis: Der Export misst App-Bildintervalle. Ein emulierter Browserlauf kann ebenfalls `xr: true` liefern, ersetzt aber keine Messung auf der Quest 3.

## Auswertungsskript

Mit Node.js im Verzeichnis der exportierten Datei `viper-telemetrie.json` ausführen. Das Skript liest das neue Mehrfach-Format (`version: 2`) und bleibt mit älteren Einzel-Exports kompatibel.

```bash
node --input-type=module - viper-telemetrie.json <<'JS'
import { readFileSync } from 'node:fs'

const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const flights = Array.isArray(raw?.flights) ? raw.flights : [raw]
if (!flights.length) throw Error('Keine Flüge im Export')

const p95FromHistogram = (hist, bucketMs = 1, overflowMs = 100) => {
  if (!Array.isArray(hist) || !hist.length) return null
  const total = hist.reduce((s, n) => s + (Number.isSafeInteger(n) && n > 0 ? n : 0), 0)
  if (!total) return null
  const target = Math.floor((total * 95 + 99) / 100)
  let seen = 0
  for (let i = 0; i < hist.length; i++) {
    seen += hist[i] > 0 ? hist[i] : 0
    if (seen >= target) return i >= overflowMs ? overflowMs : (i + 1) * bucketMs
  }
  return overflowMs
}

const rows = []
let xrFrames = 0
let xrInBudget = 0
let xrHistFrames = 0
const xrHist = new Array(101).fill(0)

for (const [i, f] of flights.entries()) {
  const s = f.summary
  let frames = s?.frames ?? 0
  let inBudget = s?.inBudget ?? 0
  if (!s && Array.isArray(f.metrics)) {
    for (const m of f.metrics) {
      if (Number.isSafeInteger(m.frames) && m.frames > 0 && Number.isSafeInteger(m.overBudget)) {
        frames += m.frames
        inBudget += m.frames - m.overBudget
      }
    }
  }
  const hist = Array.isArray(s?.histogram) ? s.histogram : []
  const p95Ms = s?.p95Ms ?? p95FromHistogram(hist, s?.bucketMs ?? 1, s?.overflowMs ?? 100)
  const ratio = frames > 0 ? inBudget / frames : null
  rows.push({
    flug: i + 1,
    mission: f.mission,
    quality: f.quality,
    depth: f.depth,
    xr: Boolean(f.xr),
    frames,
    imBudgetProzent: ratio === null ? null : +(ratio * 100).toFixed(2),
    p95Ms,
    ueber100ms: hist.length > 100 ? hist[100] : null,
    ziel95: ratio === null ? null : ratio >= 0.95,
  })
  if (f.xr === true && frames > 0) {
    xrFrames += frames
    xrInBudget += inBudget
    if (hist.length === xrHist.length) {
      xrHistFrames += frames
      for (let b = 0; b < xrHist.length; b++) xrHist[b] += hist[b]
    }
  }
}

console.table(rows)
if (xrFrames > 0) {
  console.log('XR gesamt:', {
    frames: xrFrames,
    inBudget: xrInBudget,
    imBudgetProzent: +((xrInBudget / xrFrames) * 100).toFixed(2),
    p95Ms: xrHistFrames === xrFrames ? p95FromHistogram(xrHist) : null,
  })
} else {
  console.log('Hinweis: Kein Flug mit xr: true enthalten.')
}
JS
```

## Vorprüfung in Chromium (kein Geräteersatz)

In Paket F wurden auf Build [114a3e7](https://github.com/CrazyViperPilot/flightsim/commit/114a3e7e5ea21fb52db5c95ca4c67f8e6d6b6d65) (Chromium mit SwiftShader und IWER 2.10.0) drei [Playwright-Tests](../tests/browser.spec.ts) für Neuzentrierung, Controller, Projektionsschicht/Tiefenpuffer und JSON-Download erfolgreich geprüft. Diese Tests prüfen den Datenweg und die Bedienung, liefern aber keine Leistungswerte für die Quest 3.

```sh
VITE_BASE_PATH=/flightsim/ npm run build
VITE_BASE_PATH=/flightsim/ npm run e2e -- --grep 'Quest 3|Desktopflug, Schub'
```
