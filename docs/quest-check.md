# Quest 3 · Testflug-Checkliste und Geräteprotokoll

**Stand:** M1 integriert, **erste Quest-3-Messwerte (M2) vorhanden**, **M3 umgesetzt (Nachmessung auf der Quest 3 offen).** Gemessen bei 72 Hz auf einer echten Quest 3: Deutschland bei Berlin (Ausgewogen, 110 s) 61,2 % pünktlich, p95 30 ms, JavaScript 9 ms, geradeaus ~61 FPS, ab >45° Schräglage 40 FPS (33 verspätete Bilder/s bei ~700.000 Dreiecken), steiler Steigflug ~70 FPS; Tiefflug im Übungstal Ultra 95,6 %, Ausgewogen 96,3 %, Performance 98,3 % pünktlich. Die Nachmessung von M3 (Ziel ≥ 95 % pünktlich über Deutschland, auch in Kurven) und der 30-Minuten-Dauerlauf bleiben offen. Emulator- oder Browserwerte zählen nicht als Gerätemessung. Für P22–P25 bleibt die [Geräteabnahme](../PROJECT_STATUS.md#geräteabnahme) offen.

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

### 4. Dauerlauf (30 Minuten) und Deutschland-Vergleich (M3)

1. Für den direkten Vorher-Nachher-Vergleich über Deutschland in **Ausgewogen** zuerst normal starten (nutzt in WebXR die schlanke Geländeshader-Variante `lite`, z. B. [Berlin](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=berlin), geradeaus und Kurven >45° fliegen) und anschließend optional gegen [`?ground=full`](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=berlin&ground=full) (bisheriger Shader `full`) vergleichen.
2. Ein festes Profil wählen (z. B. **Ausgewogen**) und den **Freiflug bei Tag** im **VR-Modus** starten.
3. 30 Minuten lang Platzrunden mit Links- und Rechtskurven, Anflügen, Aufsetzen und Durchstarten fliegen.
4. Unterwegs einmal den linken Stick drücken (Pause), **Weiterfliegen** wählen und einmal **Neu starten** drücken. Pausen zählen nicht in die Messung hinein, und der Abschnitt vor dem Neustart bleibt erhalten.
5. Nach 30 Minuten über **Hauptmenü** beenden. (Für einen Vergleich des Tiefenpuffers optional einen kurzen Gegenflug mit [`?depth=log`](https://crazyviperpilot.github.io/flightsim/?depth=log) anhängen.)

### 5. Messdaten exportieren und übergeben

1. Im Hauptmenü **Einstellungen → Flüge als JSON speichern** antippen. Alle gespeicherten Flüge landen gemeinsam in einer Datei `viper-telemetrie.json`.
2. Die Datei `viper-telemetrie.json` zusammen mit deinen Notizen aus der Tabelle unten für M2/M3 übergeben.

---

## Protokoll zum Ausfüllen (M2 / M3-Nachmessung)

| Angabe | Eintrag |
| --- | --- |
| Datum, Uhrzeit, Quest-System- und Browserversion | — |
| URL und ausgelieferter Commit | — |
| Dauerlauf: Profil, Tageszeit, Wetter, Tiefenmodus, Geländevariante (`lite`/`full`), tatsächliche Hz | — |
| Externe Messung (falls genutzt): CPU/GPU in ms, Speicher, Hinweise auf Drosselung | — |
| Sitzposition, Lesbarkeit (Tag & Nacht), Reichweite, Haptik, Ton | — |
| Auffälligkeiten, Abbruchgrund oder Reproduktionsschritte | — |
| Ergebnis und offene Punkte | Erste Messwerte (Berlin 61,2 %, Übungstal 95,6–98,3 %); M3-Nachmessung & 30-Minuten-Lauf offen |

| Mission und Beobachtung | Performance | Ausgewogen | Ultra |
| --- | --- | --- | --- |
| Freiflug · Horizont und HUD in beiden Augen, Zentrierung mit Y | offen | offen | offen |
| Tiefflug · sechs Ringe, Sicht auf Talbrücke und Ufer | 98,3 % pünktlich | 96,3 % pünktlich | 95,6 % pünktlich |
| Deutschland (Berlin, Kurven >45°) · `lite` vs. `?ground=full` | offen | vorher 61,2 % (`full`), `lite` offen | offen |
| Landetraining · Bahn 36, Ablesbarkeit bis Stillstand, Bremsen mit X | offen | offen | offen |

**Leistungsziel** sind 72 Hz (bzw. die gemeldete Bildrate der XR-Sitzung) und **mindestens 95 % pünktliche Bilder** ohne längere thermisch bedingte Einbrüche. Ein Bild gilt als **verspätet**, wenn sein Intervall größer als das **1,5-Fache des Sollintervalls** ist (bei 72 Hz also > 20,83 ms, bei 90 Hz > 16,67 ms). Ein gleichmäßiger 72-Hz-Lauf mit normaler Streuung um das Sollintervall gilt so als pünktlich, während ausgelassene Takte und 36-Hz-Einbrüche sicher als verspätet gezählt werden. Die [XR-Sitzung](../src/xr/index.ts) fordert 72 Hz an, sofern das Gerät sie meldet; die tatsächliche Präsentationsrate im Headset sollte bei Bedarf zusätzlich über das Geräte-Profiling geprüft werden.

## Aufbau des JSON-Exports

[Der Recorder](../src/recording.ts) speichert abgeschlossene, beendete und neu gestartete Flüge automatisch in IndexedDB (nicht während des laufenden Flugs). Auch ein Neustart überschreibt den vorherigen Flug nicht mehr. Gespeichert werden höchstens **20 Flüge** und insgesamt höchstens **4 MB** (ältere Flüge entfallen zuerst; die Flugspur `frames` wird beim Speichern auf höchstens 180 Stützpunkte verdichtet). Aufzeichnungen aus Version 2 und ältere Einzel-Aufzeichnungen bleiben lesbar; fehlende Werte bleiben dabei `null` und werden nicht geschätzt.

Die exportierte Datei `viper-telemetrie.json` hat das Format `version: 3`:

- Auf oberster Ebene stehen `version` (`3`), `exportedAt`, `defaultTargetHz` (`72`), `lateMultiplier` (`1.5`) und `flights` (alle gespeicherten Flüge in zeitlicher Reihenfolge).
- Jeder Eintrag in `flights[]` enthält `mission`, `model`, `quality`, `xr`, `depth`, `ground` (`"lite"` oder `"full"` über Deutschland, `null` im Übungstal und bei älteren Aufzeichnungen), `recordedAt`, die gemeldete XR-Bildrate (`frameRate` als Zahl in Hz oder `null`, `frameRates` als chronologische Folge der gemeldeten Bildraten und `frameRateChanged` als Kennzeichen für Bildratenwechsel während des Flugs), die verdichtete Flugspur `frames`, die Sekundenfenster `metrics[]` (mit `overBudget` als Zahl verspäteter Bilder `> 1,5 × Sollintervall` in diesem Fenster und `frameRate`) sowie `summary`:
  - `summary.frames` – Gesamtzahl der gemessenen Bildintervalle ohne Pausen (auch der erste Übergangsframe direkt nach dem Weiterfliegen wird ausgeblendet).
  - `summary.lateFrames`, `summary.onTimeFrames` und `summary.onTimeRatio` – exakt gezählte verspätete (`Intervall > 1,5 × Sollintervall`) und pünktliche Bilder sowie deren Anteil (`0..1`), direkt gezählt und nicht aus den 1-ms-Klassen geschätzt (`null` bei alten v1/v2-Dateien). Das Sollintervall ist `1000 / frameRate` ms oder `1000 / 72` ms, wenn die XR-Sitzung keine Bildrate meldet.
  - `summary.p95Ms` und `summary.histogram` – 95.-Perzentil der Bildintervalle in ms (Obergrenze der jeweiligen 1-ms-Klasse `1..100`; `100` steht für die Sammelklasse `>= 100 ms`) und 101 Zähler für `[0, 1) ms` bis `[99, 100) ms` plus `>= 100 ms` an Index `100` (`null` bei v1-Aufzeichnungen ohne Histogramm).
  - `summary.cpuP95Ms` und `summary.cpuHistogram` – **reine CPU-Zeit der Renderfunktion `render()` in [`src/game.ts`](../src/game.ts) ohne GPU-Zeit**, in denselben 1-ms-Klassen (`0..99 ms` + Sammelklasse `>= 100 ms`) mit `p95` (`null` bei v1/v2-Aufzeichnungen). Sie zeigt, wie viel Zeit JavaScript und das Einreichen der WebGL-Befehle auf der CPU benötigen; die eigentliche GPU-Ausführungszeit ist darin ausdrücklich nicht enthalten.

Hinweis: Der Export misst App-Bildintervalle und Render-CPU-Zeit ohne GPU-Zeit. Ein emulierter Browserlauf kann ebenfalls `xr: true` liefern, ersetzt aber keine Messung auf der Quest 3.

## Auswertungsskript

Mit Node.js im Verzeichnis der exportierten Datei `viper-telemetrie.json` ausführen. Das Skript liest `version: 3`, `version: 2` und ältere Einzel-Exports; fehlende Werte bleiben `null` und werden nicht geschätzt.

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
let xrLateFrames = 0
let xrLateCounted = 0
let xrHistFrames = 0
let xrCpuFrames = 0
const xrHist = new Array(101).fill(0)
const xrCpuHist = new Array(101).fill(0)

for (const [i, f] of flights.entries()) {
  const s = f.summary
  let frames = s?.frames ?? 0
  if (!s && Array.isArray(f.metrics)) {
    for (const m of f.metrics) {
      if (Number.isSafeInteger(m.frames) && m.frames > 0) frames += m.frames
    }
  }
  const lateFrames =
    typeof s?.lateFrames === 'number' && Number.isSafeInteger(s.lateFrames) ? s.lateFrames : null
  const onTimeRatio =
    lateFrames !== null && frames > 0 ? (frames - lateFrames) / frames : null
  const hist = Array.isArray(s?.histogram) && s.histogram.length ? s.histogram : null
  const cpuHist = Array.isArray(s?.cpuHistogram) && s.cpuHistogram.length ? s.cpuHistogram : null
  const p95Ms = s?.p95Ms ?? (hist ? p95FromHistogram(hist, s?.bucketMs ?? 1, s?.overflowMs ?? 100) : null)
  const cpuP95Ms =
    s?.cpuP95Ms ?? (cpuHist ? p95FromHistogram(cpuHist, s?.bucketMs ?? 1, s?.overflowMs ?? 100) : null)
  const rates = Array.isArray(f.frameRates) && f.frameRates.length
    ? f.frameRates
    : typeof f.frameRate === 'number'
      ? [f.frameRate]
      : []
  const hz = rates.length > 1 ? rates.join('->') : (rates[0] ?? null)

  rows.push({
    flug: i + 1,
    mission: f.mission,
    quality: f.quality,
    depth: f.depth,
    ground: f.ground === 'full' || f.ground === 'lite' ? f.ground : null,
    xr: Boolean(f.xr),
    hz,
    hzGeaendert: Boolean(f.frameRateChanged || rates.length > 1),
    frames,
    verspaetet: lateFrames,
    puenktlichProzent: onTimeRatio === null ? null : +(onTimeRatio * 100).toFixed(2),
    p95Ms,
    cpuP95MsOhneGpu: cpuP95Ms,
    ueber100ms: hist && hist.length > 100 ? hist[100] : null,
    ziel95: onTimeRatio === null ? null : onTimeRatio >= 0.95,
  })

  if (f.xr === true && frames > 0) {
    xrFrames += frames
    if (lateFrames !== null) {
      xrLateFrames += lateFrames
      xrLateCounted += frames
    }
    if (hist && hist.length === xrHist.length) {
      xrHistFrames += frames
      for (let b = 0; b < xrHist.length; b++) xrHist[b] += hist[b]
    }
    if (cpuHist && cpuHist.length === xrCpuHist.length) {
      xrCpuFrames += frames
      for (let b = 0; b < xrCpuHist.length; b++) xrCpuHist[b] += cpuHist[b]
    }
  }
}

console.table(rows)
if (xrFrames > 0) {
  const allLateKnown = xrLateCounted === xrFrames
  console.log('XR gesamt (cpuP95MsOhneGpu = Render-CPU-Zeit ohne GPU-Zeit):', {
    frames: xrFrames,
    verspaetet: allLateKnown ? xrLateFrames : null,
    puenktlichProzent: allLateKnown ? +(((xrFrames - xrLateFrames) / xrFrames) * 100).toFixed(2) : null,
    p95Ms: xrHistFrames === xrFrames ? p95FromHistogram(xrHist) : null,
    cpuP95MsOhneGpu: xrCpuFrames === xrFrames ? p95FromHistogram(xrCpuHist) : null,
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
