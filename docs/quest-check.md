# Quest 3 · Geräteprotokoll

**Geräteabnahme offen.** Am 1. Januar 2027 stand für Paket F keine physische Quest 3 zur Verfügung. Der 30-Minuten-Lauf wurde nicht durchgeführt. Es liegen keine Messwerte für Bildzeiten, CPU, GPU, Speicher oder Temperatur am Gerät vor. Für P22–P25 bleibt die [Geräteabnahme](../PROJECT_STATUS.md#geräteabnahme) ausstehend.

## Protokoll zum Ausfüllen

Je Durchlauf eine Kopie anlegen. Ein fehlender Messwert bleibt offen. Bei Unwohlsein abbrechen und die erreichte Dauer eintragen.

| Angabe | Eintrag |
| --- | --- |
| Datum, Uhrzeit, Tester, Quest 3, System- und Browserversion | — |
| URL, ausgelieferter Commit, Profil, Tageszeit, Wetter, Flughilfen | — |
| Mission, Startpunkt, Steuerung, Tiefenmodus, tatsächliche Hz | — |
| Messwerkzeug, Rohdaten, Start, Ende, Pausen und Neustarts | — |
| Gemessene Präsentationsintervalle gesamt, davon im Budget, Anteil, p95 und Maximum in ms | — |
| CPU- und GPU-Zeit in ms, Speicher in MB, jeweils Anfang / Mitte / Ende | — |
| Längste Einbrüche mit Zeitpunkt, Dauer und Hinweisen auf Drosselung | — |
| App-Export je Flugabschnitt, Auffälligkeiten, Reproduktionsschritte | — |
| Ergebnis und offene Punkte | offen |

**Leistungsziel** sind 72 Hz und mindestens 95 % der Bildintervalle innerhalb von 1000 / 72 ms (rund 13,89 ms), ohne längere thermisch bedingte Einbrüche. Den Anteil aus den tatsächlich im Headset gemessenen Intervallen berechnen. Die [XR-Sitzung](../src/xr/index.ts) fordert 72 Hz nur bei gemeldeter Unterstützung an. Die erreichte Frequenz separat prüfen. Für jeden Abschnitt die Zahl der Intervalle im Budget durch die Gesamtzahl der gemessenen Intervalle teilen. Für das Gesamtergebnis die Zähler vor der Division addieren.

## Ablauf auf dem Gerät

1. Im Sitzen den [Simulator über HTTPS](https://crazyviperpilot.github.io/flightsim/) im Quest Browser öffnen. Den Commit der aktiven [Pages-Bereitstellung](https://github.com/CrazyViperPilot/flightsim/actions/workflows/viper.yml) festhalten. Profil und Atmosphäre unter **Einstellungen** wählen, Mission auswählen, **VR-Modus** starten, geradeaus blicken und mit **Y** zentrieren.
2. **Kurzprüfungen** je Profil durchführen. Für jede Zelle Ergebnis und bei Fehlern Flugzeit, Eingabe und Beobachtung eintragen. Im Tiefflug selbst fliegen. Die Demo läuft nur am Desktop.

| Mission und Beobachtung | Performance | Ausgewogen | Ultra |
| --- | --- | --- | --- |
| Freiflug · Horizont und HUD mit jedem Auge und bei Kopfdrehung, Zentrierung mit Y | offen | offen | offen |
| Tiefflug · sechs Ringe, Sicht auf Talbrücke und Ufer in Kurven | offen | offen | offen |
| Landetraining · Bahn 36, Ablesbarkeit bis zum Aufsetzen, Bremsen mit X | offen | offen | offen |

3. **Bedienung** im Rolltraining ab Halle 08 prüfen. Mit dem linken Stick Schub und Richtung steuern, den Pfeilen folgen und mit X vor der Haltelinie stoppen. Im Freiflug bei Nacht beide Konsolen mit beiden Controllern erreichen, HUD und Displays einzeln ausschalten und mit RESET wiederherstellen. Helligkeit, Haptik und Ton beurteilen. Beide Hände gleichzeitig verwenden, zwischen Sticks und Greifsteuerung wechseln, einen Controller ablegen und wieder aufnehmen. Auf hängenbleibende Eingaben achten.
4. **Dauerlauf** mit einem dokumentierten Profil und durchgehender externer Aufzeichnung durchführen. Als reproduzierbare Variante im Freiflug bei Tag 30 Minuten in Platznähe bleiben. In jedem Zehn-Minuten-Abschnitt dieselbe Platzrunde mit Links- und Rechtskurven, Anflug, Aufsetzen und erneutem Start fliegen. Den linken Stick drücken, **Weiterfliegen** und einmal **Neu starten** prüfen. Pausen und Ladezeiten markieren und die Messung um diese Zeiten verlängern. Die Kurven und Landungen zu Beginn und am Ende bei vergleichbarer Szene gegenüberstellen. Nach dem letzten Abschnitt über **Hauptmenü** beenden.
5. **Export** unter **Einstellungen → Letzten Flug als JSON speichern** sichern und pro Lauf eindeutig benennen. Vor dem nächsten Flug prüfen, ob Mission, Profil und `xr: true` passen. Der Standardname lautet `viper-telemetrie.json`.

## Vorprüfung in Chromium

Geprüfter Build [114a3e7](https://github.com/CrazyViperPilot/flightsim/commit/114a3e7e5ea21fb52db5c95ca4c67f8e6d6b6d65) mit Node.js 24.24.0, Chromium 158.0.8127.0, SwiftShader und IWER 2.10.0. Freiflug bei Tag, Ausgewogen, Browserfenster 800 × 540 Pixel. Alle drei ausgewählten [Playwright-Tests](../tests/browser.spec.ts) bestanden.

- Ohne Projektionsschicht funktionierten Schub, Pause, Neuzentrierung mit Y nach 45 cm seitlicher Bewegung und Weiterfliegen mit dem rechten Trigger.
- Mit emulierter Projektionsschicht waren Himmel und Instrumentenbrett in beiden Augen unterscheidbar. Beim umgekehrten Tiefenpuffer wurden keine WebGL-Fehler gemeldet.
- Der Desktop-Test bei Nacht prüfte unter anderem Wiederholung, Neustart und JSON-Download.

In einem zusätzlichen emulierten Freiflug wurde nach Sitzungsende der Export aus dem Hauptmenü gelesen. Er enthielt `xr: true`, `quality: "Balanced"`, `depth: "logarithmic"` und sieben Messfenster. Dieser Test prüft den Datenweg. Aussagen zur Leistung oder Lesbarkeit auf der Quest sind damit nicht möglich.

Zur Wiederholung der drei Browserprüfungen nach `npm ci` mit installiertem Chromium bei Bedarf `CHROMIUM_PATH` auf die ausführbare Datei setzen.

```sh
VITE_BASE_PATH=/flightsim/ npm run build
VITE_BASE_PATH=/flightsim/ npm run e2e -- --grep 'Quest 3|Desktopflug, Schub'
```

## Was der Export belegt

[Das Spiel](../src/game.ts) beginnt bei jedem Neustart eine neue Aufzeichnung. [Der Recorder](../src/recording.ts) hält in IndexedDB nur den zuletzt gespeicherten Flug. Beim Beenden kann dieser den Abschnitt vor dem Neustart überschreiben. Für den gesamten Dauerlauf deshalb die externe Messung weiterlaufen lassen. Wer beide App-Exporte braucht, führt zusätzlich getrennte Flüge mit Export dazwischen durch.

- `frames` auf oberster Ebene enthält eine begrenzte Flugspur. `metrics[].frames` zählt dagegen App-Intervalle pro Messfenster. `metrics[].overBudget` zählt davon alle über 1/72 s. Pausen unterbrechen die Messfenster. `time` ist Simulationszeit.
- Für den Anteil innerhalb des Budgets alle Zähler über die Fenster summieren. Ein Mittelwert der gerundeten FPS oder der einzelnen Prozentwerte wäre bei unterschiedlich langen Fenstern irreführend. Einzelne Bildzeiten, p95 und die tatsächliche Präsentation im Headset lassen sich daraus nicht rekonstruieren.
- Für einen Vergleich des Tiefenpuffers denselben Flug mit [`?depth=log`](https://crazyviperpilot.github.io/flightsim/?depth=log) wiederholen. Nur bei unterschiedlichen `depth`-Werten wurden zwei Modi verglichen.

Mit Node.js 24 im Verzeichnis der exportierten Datei ausführen. Die Ausgabe beschreibt nur die App-Intervalle dieses Flugs. Auch eine emulierte Sitzung kann `xr: true` liefern.

```bash
node --input-type=module - viper-telemetrie.json <<'JS'
import { readFileSync } from 'node:fs'
const { xr, mission, quality, depth, metrics } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
if (xr !== true || !Array.isArray(metrics) || !metrics.length) throw Error('Keine XR-Messfenster')
let gesamt = 0, langsam = 0
for (const { frames, overBudget } of metrics) {
  if (!Number.isSafeInteger(frames) || frames < 1 ||
      !Number.isSafeInteger(overBudget) || overBudget < 0 || overBudget > frames)
    throw Error('Ungültige Frame-Zähler')
  gesamt += frames
  langsam += overBudget
}
console.log({ mission, quality, depth, gesamt, langsam,
  imBudgetProzent: 100 * (gesamt - langsam) / gesamt })
JS
```
