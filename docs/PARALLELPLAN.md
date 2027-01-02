# VIPER · Parallelplan für die F‑16C Block 50

**Aktuell ist [Runde 3](#7-runde-3--wetter-formation-und-tiefflug)** mit den Paketen H, J, K, L, M und N. Die Abschnitte 1 bis 6 dokumentieren die abgeschlossenen Runden 1 und 2.

**Ziel der ersten Runde** ist ein glaubwürdigeres Cockpit bei Tag, Abendrot, Nacht und Regen. Beschriftungen, Instrumente und die Sicht nach draußen müssen beim Fliegen gut lesbar bleiben.

**Startpunkt** ist der geprüfte Spielstand `e62141c` mit dem Königssee-Tiefflug. Der Plan konkretisiert [P11, P15, P18 und P22–P25](../PROJECT_STATUS.md) und ergänzt die [Projektaufträge](PROMPTS.md). Auf dem Ausgangsstand bestanden die 23 Tests der sieben unten genannten Vitest-Dateien.

## 1. Aufgaben verteilen

Eine Person oder ein Hauptagent übernimmt die Integration **I**. Nach dem Festlegen des gemeinsamen Basis-Commits starten **A, B und C gleichzeitig**. I sichert währenddessen Vergleichsbilder und prüft den Ausgangsstand. Bei drei verfügbaren Agenten kann I zusätzlich A übernehmen.

| Paket | Auftrag | Eigener Branch | Abhängigkeit |
| --- | --- | --- | --- |
| A · **integriert** (Codex) | Lack, Metall und Gebrauchsspuren | `cockpit/material` | Gemeinsame Basis |
| B · **integriert** (Codex) | Instrumentenglas und Beleuchtung | `cockpit/licht` | Gemeinsame Basis |
| C · **integriert** (Claude) | Kanzel innen und außen | `cockpit/kanzel` | Gemeinsame Basis |
| I · **integriert** (Codex) | Referenzbilder, gemeinsame Dateien, Abnahme | `cockpit/integration` | Start sofort, Endabnahme nach A–C |

**Startauftrag zum Kopieren**

> Übernimm Paket [A, B oder C] aus `docs/PARALLELPLAN.md`. Lies `AGENTS.md`, deinen Abschnitt und die Aufrufer deiner Dateien. Arbeite vom vereinbarten Basis-Commit aus. Ändere ausschließlich die dir zugeordneten Dateien. Führe die Paketprüfungen aus und übergib deinen eigenen Commit mit dem Bericht aus Abschnitt 5. Melde nötige Änderungen an gemeinsamen Schnittstellen frühzeitig an I.

### Vergleichsbasis für die Abnahme

A, B und C lagen bei Übernahme von I bereits auf `main`. Der letzte Stand vor A war `aa8c50570a5ec73cd9308c6f7569d854416fbadd`. Gegenüber `e62141c` enthält er bereits die Änderungen an Tiefenpuffer, Schatten und Gelände. Als Gegenstück dient der zusammengeführte Stand `b6d7ebb3781dc0bb77411d4e22ce487f08bb2a0b`. Die Reservierung `13c9924` änderte nur den Paketstatus.

Der Vergleich mit `git diff --name-only aa8c505 b6d7ebb -- src tests` und die Einzelprüfung von `ae5fef9`, `b6e4dff` und `5f43ea6` bestätigen die Schreibbereiche aus Abschnitt 3. In `lighting.ts` änderte sich nur `wearTile()`. Augenpunkt, Bedienflächen, Schalterlogik, Flugphysik und gemeinsame Schnittstellen sind unverändert.

### Vorbereitung durch I für weitere Runden

- [ ] Basis-Commit mit dem Plan festlegen und allen Beteiligten dieselbe vollständige Commit-ID mitteilen. Bei einer neueren Basis zuerst die unten genannten Schnittstellen vergleichen.
- [ ] Pro Agent ein separates Arbeitsverzeichnis verwenden. Bei einem gemeinsamen lokalen Klon kann I im Repository-Stamm einmalig folgende Befehle ausführen. In getrennten Cloud-Checkouts genügt jeweils ein eigener Branch ab derselben Basis.

```bash
BASE=$(git rev-parse HEAD)
echo "$BASE"
git worktree add -b cockpit/material ../viper-material "$BASE"
git worktree add -b cockpit/licht ../viper-licht "$BASE"
git worktree add -b cockpit/kanzel ../viper-kanzel "$BASE"
git worktree add -b cockpit/integration ../viper-integration "$BASE"
```

- [ ] In frischen Arbeitsverzeichnissen jeweils `npm ci` ausführen. Für gleichzeitige lokale Vorschauen `npm run dev -- --port 5174 --strictPort` nutzen, für B und C entsprechend 5175 und 5176.
- [ ] Referenzen vor der ersten Zusammenführung sichern. Für jede Aufnahme Commit, Szene, Kameraposition, Auflösung, Profil, Wetter und Simulationszeit festhalten. Vergleichsbilder zunächst unter `.cache/` im jeweiligen Arbeitsverzeichnis ablegen.

## 2. Gemeinsame Spielregeln

- **Dateibesitz** – Nur I ändert bei Bedarf `src/cockpit/index.ts`, `src/cockpit/finish.ts`, `src/game.ts`, `src/hangar.ts`, `tests/browser.spec.ts` und die gemeinsame Dokumentation. Für weitere Dateien zuerst die Zuständigkeit klären.
- **Schnittstellen** – `src/contracts.ts`, Augenpunkt, Bedienflächen, Flugphysik und Schalterlogik bleiben in Runde 1 stabil. Bei einer benötigten Erweiterung meldet der Agent Signatur, Einheit, Standardwert und betroffene Aufrufer. I integriert und testet die kleinste kompatible Änderung zuerst. Nur davon abhängige Arbeiten warten.
- **Darstellung** – Bestehende eigene Materialien und Texturen weiterentwickeln. Muster mit festem Seed erzeugen, Animationen an die Simulationszeit binden. Zusätzliche Renderdurchgänge oder Texturen mit gemessenen Kosten begründen.
- **Koordination** – I führt den Status in einer gemeinsamen Aufgabenliste. Jeder Agent meldet nur seinen Stand als `offen → aktiv → prüfbereit → integriert` oder `blockiert` mit konkretem Grund. Gemeinsame Dateien bleiben während der Parallelphase bei I.

## 3. Drei unabhängige Arbeitsaufträge

### A · Lack und Gebrauchsspuren

**Schreibbereich** umfasst `src/cockpit/enamel.glsl`, ausschließlich `wearTile()` in `src/cockpit/lighting.ts` sowie optional die neue Datei `tests/cockpitWear.test.ts`.

- [x] Matt lackierte Flächen, blank geriebene Kanten und Metall im Streiflicht unterscheidbar machen. Kratzer auf großen Flächen zurücknehmen. Abnutzung an häufig berührten Kanten konzentrieren.
- [x] Die bestehende 128-mm-Kachel beibehalten. Rot enthält Kratzer, Grün Abplatzer, Blau die Körnung. `panelLighting()`, `mfdBrightness` und die Berechnung des Lichtscheins auf den Rahmen bleiben stabil.
- [x] Im Hangar dieselbe Konsole frontal und schräg vergleichen. Keine flimmernden Kanten, überdeckten Buchstaben oder wandernden Muster bei Kopfbewegung.

**Prüfung** mit `npx vitest run tests/cockpitLighting.test.ts tests/hardware.test.ts` und `npm run build`.

**Abschluss A · Codex** hat den Stand `11b15f8` mit der überarbeiteten Oberfläche verglichen. Der [Code und die Tests](https://github.com/CrazyViperPilot/flightsim/commit/ae5fef99dc5b81a43b004153705f9b78020fc0b1) basieren nach dem Abgleich mit den parallelen Geländetests auf `aa8c505`. Der Lack reflektiert das Licht breiter als Metall. Kratzer laufen fein aus, kleine Abplatzer häufen sich an Griffen, Tasten und den Innenkanten der Seitenkonsolen. Die Schnittstellen bleiben unverändert.

- [Bildvergleich am rechten Display](images/block50-lack.webp) mit dem alten Stand links und dem neuen rechts. Oben ist die Frontalansicht, unten der schräge Blick. Hangar bei Tag in Chromium mit SwiftShader, 1440 × 960 Pixel, 0 s, 56° vertikales Sichtfeld. Kamerapositionen in Metern `(0.35, -0.396, -0.27)` und `(0.07, -0.265, -0.36)`, Blickziel `(0.35, -0.396, -0.65)`.
- Im Playwright-Vergleich blieben die Bilddaten der Frontalansicht nach der Rückkehr zur selben Kameraposition identisch. Zusätzlich wurden die Seitenkonsole und das Instrumentenbrett bei Nacht geprüft. Die Nahaufnahmen benötigen weiterhin 28 bzw. 27 Renderaufrufe und 14 Texturen. Die Bildzeiten des Software-Renderers schwankten unter paralleler Last. Die Messung auf der Quest 3 bleibt Teil der Geräteabnahme.
- `npx vitest run tests/cockpitLighting.test.ts tests/hardware.test.ts tests/cockpitWear.test.ts` bestand mit 8 Tests, `npm test` mit 208 Tests. `npm run build` und `git diff --check` waren erfolgreich.

### B · Instrumentenglas und Beleuchtung

**Schreibbereich** umfasst `src/cockpit/dialGlass.ts`, `src/cockpit/displays.ts`, `src/cockpit/annunciators.ts` und optional `tests/cockpitReadability.test.ts`.

- [x] Reflexe der Rundinstrumente blickwinkelabhängig abstimmen. Zeiger, Skalen und Warnlampen müssen auch bei Nacht und gedimmten Displays erkennbar bleiben.
- [x] Bestehende `PanelLighting`-Werte lesen. `sources.x/y` stehen für linkes und rechtes Display, `z` für die Tasten und `w` für das Flutlicht. Die fünf Helligkeitsstufen und die getrennten Ein-/Ausschalter der Displays erhalten.
- [x] Linkes und rechtes Display einzeln ausschalten, alle fünf Stufen durchgehen, Lampentest und RESET prüfen. Eine ausgeschaltete Anzeige darf keinen Restinhalt zeigen.

**Prüfung** mit `npx vitest run tests/avionics.test.ts tests/standby.test.ts tests/cockpitLighting.test.ts` und `npm run build`.

**Abschluss B · Codex** hat die Reflexe über den Zeigern abgeschwächt und den Lichtschein am Glasrand an die vorhandenen Lichtquellen gekoppelt. Die Warnschrift hat mehr Kontrast. Ausgeschaltete Displays überspringen das Zeichnen von Karte und Instrumentenseite. Die Schnittstellen bleiben unverändert. [Code und Tests](https://github.com/CrazyViperPilot/flightsim/commit/b6e4dffdec9545e61d0347561954b474849da687) basieren auf `01679c2`.

- [Bildvergleich](images/block50-instrumentenglas.webp) mit dem alten Stand links und dem neuen rechts. Die Reihen zeigen Tag, Nacht mit Displaystufe 1 und den Lampentest bei Nacht. Hangar in Chromium mit SwiftShader, 1200 × 720 Pixel, 0 s. Kamera in Metern bei `(-0.145, -0.395, -0.395)` mit Blick auf `(0, -0.523, -0.65)` und 42° vertikalem Sichtfeld. Beim Lampentest von `(-0.34, -0.16, -0.4)` auf `(-0.39, -0.148, -0.71)` mit 30°.
- Playwright prüfte bei Tag und Nacht alle fünf Stufen auf ENG, ADI und SYS. Beim Abschalten war jedes Pixel der betroffenen Displayfläche einheitlich dunkel. Die Helligkeit der Gegenseite blieb gleich. Lampentest und RESET wurden im Hangar geprüft. Eine echte Kraftstoffwarnung bleibt laut Test auch nach RESET aktiv.
- Unverändert 23 Renderaufrufe und 11 Texturen beim schrägen Blick auf die Instrumente. Die Bildzeit eines einzelnen synchronisierten Software-Frames lag tagsüber vor und nach der Änderung bei rund 1,17 bzw. 1,11 Sekunden. Die Quest-3-Messung steht aus.
- `npx vitest run tests/avionics.test.ts tests/standby.test.ts tests/cockpitLighting.test.ts tests/cockpitReadability.test.ts` bestand mit 13 Tests, `npm test` mit 210 Tests. `npm run build` und `git diff --check` waren erfolgreich.

### C · Kanzel und Reflexionen

**Schreibbereich** umfasst `src/cockpit/canopy.glsl`, `src/aircraft/glazing.ts` und optional `tests/canopyReflection.test.ts`.

- [x] Reflexionen von Himmel und Cockpit an Blickwinkel und Tageszeit anpassen. Die Sicht nach vorn und das HUD freihalten. Seitliche Reflexe bei Kopfbewegungen auf Sprünge prüfen.
- [x] Bestehende Shader-Eingaben aus `finish.ts`, `canopyWeather()` und `setSky(mode, wet, studio)` erhalten. Für Innen- und Außenansicht dieselbe Sonnenrichtung verwenden.
- [x] Trockenflug, Regen, Nacht und Rückkehr ins Hangarstudio vergleichen. Nach dem Zurückspulen müssen Tropfen bei gleichem Flugzustand wieder an denselben Stellen erscheinen.

**Prüfung** mit `npx vitest run tests/atmosphere.test.ts tests/motorways.test.ts tests/block50.test.ts` und `npm run build`.

**Abschluss C · Claude** hat den Stand `01679c2` mit der überarbeiteten Haube verglichen. [Code und Tests](https://github.com/CrazyViperPilot/flightsim/commit/5f43ea6bb3ff7c4889752746e33f87d2634788a4) liegen im vereinbarten Schreibbereich, die Schnittstellen bleiben unverändert.

- **Innen** spiegelt das Glas tagsüber einen blassen Dunst, unter Wolken ein neutrales Grau und bei Abendrot warme Farben auf der sonnenabgewandten Seite. Zuvor war der Farbton immer braun. Die HUD-Scheibe bleibt frei, bei 6 cm seitlich verschobenem Kopf maß der Test höchstens 2 von 255 Helligkeitsstufen. Das Spiegelbild des Blendschutzes läuft weich aus. Nachts fangen die Regentropfen das Licht der Displays ein.
- **Außen** ist die Haube bei direktem Blick klarer und spiegelt zum Rand hin stärker. Bei Regen im Abendrot reflektiert sie den grauen Himmel und kehrt danach zu den Abendfarben zurück.
- [Bildvergleich](images/block50-kanzel.webp) mit dem alten Stand links und dem neuen rechts. Von oben nach unten Bewölkung, Abendrot, Regen bei Nacht und Außenansicht bei Regen im Abendrot. Testaufbau mit Cockpit, Flugzeug und Talregion aus dem Spielcode in Chromium mit SwiftShader, 960 × 600 Pixel, 64° vertikales Sichtfeld, Position `(0, 1500, 9000)` m, Kurs 0°. Simulationszeit 0 s, beim Nachtregen 12 s.
- Im Pixelvergleich stimmten die Tropfen nach dem Rücksprung von 30 s auf 12 s exakt überein. Beim Schwenk in Schritten von 5,7° und bei seitlichen Kopfbewegungen von 5 mm traten keine Sprünge auf. Die Zahl der Renderaufrufe blieb in allen verglichenen Szenen gleich. Bei Regen kommt ein Texturzugriff im Haubenshader hinzu.
- Nach dem Zusammenführen mit Paket B bestanden `npm test` mit 217 Tests, `npm run verify`, `npm run validate`, `npm run build` und `npm run hangar`. Die Browsersuite bestand mit 35 Tests in Chromium mit SwiftShader, aufgeteilt auf zwei gleichzeitige Läufe. Die Paketprüfung samt `tests/canopyReflection.test.ts` bestand mit 17 Tests.
- Offen bleiben die Messung auf der Quest 3 und die übrigen Vergleichsszenen der Abnahme in Abschnitt 4.

Jeder Agent führt zusätzlich seine neu angelegten Testdateien aus und liefert mindestens ein vergleichbares Vorher-Nachher-Bildpaar.

## 4. Integration und Abnahme durch I

**Vorgeschlagene Reihenfolge** ist A → B → C. Nach A die Oberflächen prüfen, nach B das Zusammenspiel von Licht und Lack, nach C die Durchsicht bei Gegenlicht. Bei einem Fehler nur das betroffene Paket zur Korrektur zurückgeben. Unabhängige Pakete können weiterlaufen.

| Vergleichsszene | Was muss erkennbar sein? |
| --- | --- |
| `hangar.html?view=panel` bei Tag und Nacht | Lesbare Beschriftung, abgestufte Displayhelligkeit, funktionierender RESET |
| `hangar.html?view=analog` bei schrägem Blick | Zeiger und Skalen bleiben durch das Glas sichtbar |
| `?mission=germany&start=koenigssee` bei Abendrot | HUD, Horizont und Ufer bleiben beim Wechsel mit **C** erkennbar |
| Deutschlandflug ab A5 · Bensheim mit Regen, danach Freiflug | Regen endet und die Tagesbeleuchtung kehrt zurück |
| WebXR mit IWER und anschließend auf echter Quest 3 | Sitzposition, Stereo, Neuzentrierung und beide Controller getrennt dokumentieren |

**Übernahme der Ergebnisse**

1. I vergleicht pro Branch die geänderten Dateien mit dem Schreibbereich, etwa mit `git diff --name-only "$BASE"...cockpit/material`. In einer neuen Shell zuerst `BASE` auf die festgehaltene Commit-ID setzen.
2. Im Integrationsverzeichnis übernimmt I jeweils einen geprüften Branch, etwa mit `git merge --no-ff cockpit/material`. Bei getrennten Klonen können die Agenten ihre Änderungen mit `git format-patch --stdout "$BASE"..HEAD > ../paket-a.patch` übergeben. Pro Paket einen eigenen Dateinamen wählen. I prüft den Patch und wendet ihn mit `git am ../paket-a.patch` an.
3. I wiederholt nach jeder Übernahme die Paketprüfung und schaut sich die betroffene Vergleichsszene an. Bei Konflikten den Dateibesitz klären und gemeinsam mit dem zuständigen Agenten auflösen.

**Gemeinsame Prüfungen** vom Integrationsstand aus durchführen. Playwright nutzt Port 4189. Die vollständige Browsersuite einmal zentral und ohne parallele Bildaufnahmen auf derselben Maschine ausführen.

```bash
npm test
npm run verify
npm run validate
VITE_BASE_PATH=/flightsim/ npm run build
npm run hangar
VITE_BASE_PATH=/flightsim/ npm run e2e
git diff --check "$BASE" HEAD
```

Nur I übernimmt die vereinbarten Änderungen nach `main` und prüft anschließend GitHub Actions und den Dateivergleich auf Pages.

### Abnahme von A, B und C · Paket I

**[Vorher und nachher](images/block50-integration.webp)** zeigt links `aa8c505` und rechts den integrierten Stand `b6d7ebb`. Beide Builds liefen in Chromium 156 mit SwiftShader bei 960 × 600 Pixeln, Pixeldichte 1, ohne Regen. Für die Aufnahmen blieb die Simulation bei 0 s stehen. Die Bedienleisten sind ausgeblendet.

- **Zeilen 1 und 2** zeigen das Instrumentenbrett bei Tag und Nacht in der festen Hangarbeleuchtung. Die Kamera blickt von `(0, -0.264, -0.07)` m auf `(0, -0.365, -0.665)` m. Die Beschriftungen sind in beiden Lichtstimmungen lesbar.
- **Zeile 3** zeigt die Rundinstrumente bei Tag von `(0, -0.478, -0.345)` m aus. Die Kamera wurde aus der Ansicht `analog` um 0,2 rad nach rechts geschwenkt. Der Reflex über dem Höhenmesser lässt die Zeigerränder und Skalenstriche erkennen.
- **Zeilen 4 und 5** zeigen den Königssee im Profil Ausgewogen bei Abendrot, Kurs 008°, 190 m über dem See. Die Außenkamera und der Cockpitblick entsprechen den Startansichten vor und nach dem Druck auf **C**. Im Cockpit bleiben HUD, Ufer und Horizont gleichzeitig erkennbar.

**Bildzeit und Renderaufrufe** im Hangar bei gleicher Kamera und Beleuchtung. Median aus fünf Bildern nach einem Aufwärmbild, vom Beginn des Zeichenaufrufs bis zum synchronen Auslesen eines Pixels. Gezählt wurden die WebGL-Zeichenaufrufe pro Bild.

| Szene | Vorher | Integriert | Aufrufe vorher / integriert |
| --- | ---: | ---: | ---: |
| Panel bei Tag | 1.997 ms | 1.321 ms | 36 / 36 |
| Panel bei Nacht | 1.404 ms | 1.516 ms | 36 / 36 |
| Rundinstrumente frontal bei Tag | 1.219 ms | 1.162 ms | 22 / 22 |

Die Zahl der Renderaufrufe blieb gleich. Die Tagesmessungen des Panels streuten zwischen 1.303 und 2.427 ms vor der Integration und zwischen 1.084 und 1.720 ms danach. Daraus lässt sich kein belastbarer Geschwindigkeitsgewinn auf einer Grafikkarte ableiten.

Die **[Browserprüfungen](https://github.com/CrazyViperPilot/flightsim/commit/484a9e90b87773c02fa8c46c47586d5629fa134a)** in `tests/browser.spec.ts` erfassen die Helligkeit direkt an den Drehzahl- und Kraftstoffbalken des rechten Displays, den Kamerawechsel bei Abendrot und die Bedienung nach dem Neuzentrieren.

- Im Nachtmodus steigt der Grünanteil bei jeder der fünf Stufen. RESET stellt die dritte Stufe wieder her.
- Am Königssee bleibt das Abendrot beim Wechsel von der Außenansicht ins Cockpit und zurück erhalten. Der separate A5-Test prüft den Wechsel von Regen und Bewölkung bei Bensheim zu trockenem Freiflug bei Tag.
- **IWER** emuliert die Quest 3. Links regelt der Stick den Schub und pausiert auf Druck. Nach 45 cm seitlicher Kopfbewegung zentriert Y die Sitzposition neu. Erst dann erreicht der rechte Strahl die Schaltfläche „Weiterfliegen“ mit dem Trigger. Der separate Stereotest prüft Himmel und Instrumentenbrett in beiden Augen.
- **Quest 3** war in der Testumgebung nicht verfügbar. Reale Sitzposition, Stereolesbarkeit, Tracking, Haptik und der 30-Minuten-Lauf mit dem Ziel von mindestens 95 % pünktlicher Bilder (Intervall höchstens 1,5 × Sollintervall) bleiben Teil der [Geräteabnahme](../PROJECT_STATUS.md#geräteabnahme).

**Prüfprotokoll** mit Node.js 24.22.3 nach `npm ci --no-audit --no-fund`

- `npx vitest run tests/{cockpitLighting,hardware,cockpitWear,avionics,standby,cockpitReadability,atmosphere,motorways,block50,canopyReflection}.test.ts` bestand mit 34 Tests, `npm test` mit 217 Tests in 44 Dateien.
- `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `npx prettier --check tests/browser.spec.ts` und `git diff --check aa8c505 HEAD` bestanden. Vite meldete beim Flugzeugmodul 851,74 kB gegenüber der Warngrenze von 850 kB.
- Die drei geänderten Fälle bestanden lokal in zwei gezielten Playwright-Läufen. Gemeinsam wiederholbar mit `VITE_BASE_PATH=/flightsim/ npm run e2e -- --grep 'Neuzentrierung|Königssee|MFD BRT'`.
- Den vollständigen seriellen Lauf mit `VITE_BASE_PATH=/flightsim/ npm run e2e` und den SHA-256-Vergleich der veröffentlichten Dateien protokolliert [VIPER CI and Pages](https://github.com/CrazyViperPilot/flightsim/actions/workflows/viper.yml?query=branch%3Amain) beim Push auf `main`.

## 5. Übergabe pro Agent

```text
Paket und Status
Basis-Commit / eigener Commit
Geänderte Dateien und sichtbare Wirkung
Schnittstellen oder benötigte Entscheidung
Ausgeführte Prüfungen und Ergebnis
Vergleichsbilder mit Szene, Profil und Zeit
Messwerte, bekannte Einschränkungen und offene Geräteprüfung
```

## 6. Runde 2 · Landschaft, Rollverhalten und Schatten

Alle Pakete sind integriert. Von Paket F steht noch der Lauf auf der echten Quest 3 aus, er gehört jetzt zu [Paket M](#paket-m--quest-leistung).

| Paket | Eigener Bereich | Erstes überprüfbares Ergebnis |
| --- | --- | --- |
| D · Deutschlandkarte · **integriert** (Codex) | `src/world/countryside.glsl`, `src/world/regionalCover.ts`, `tests/forestMargin.test.ts` | [Waldkanten am Königssee und im Schwarzwald](#paket-d--deutschlandkarte) |
| E · Rollverhalten · **integriert** (Codex) | `tests/roll.test.ts` | [Messwerte für axiale Rollen und Fassrolle](#paket-e--rollverhalten) |
| F · Quest 3 · **Protokoll integriert** (Codex) | [Geräteprotokoll](quest-check.md) | Drei Browserprüfungen bestanden. 30-Minuten-Lauf auf echter Quest 3 offen, kein Gerät verfügbar |
| P08 · Trainingsgelände · **integriert** (Codex) | `src/world/index.ts`, `src/world/trainingTerrain.ts`, `tests/world.test.ts` | [Höhenvergleich auf der Talroute und beiden Anflügen](#paket-p08--trainingsgelände) |
| G · Flugzeugschatten · **integriert** (Claude) | `src/aircraft/groundShadow.ts`, Aufruf in `src/game.ts`, `tests/groundShadow.test.ts` | [Schatten der F‑16 im Tiefflug auf beiden Karten](#paket-g--flugzeugschatten) |

### Paket D · Deutschlandkarte

Der [Bildvergleich](images/waldkanten.webp) zeigt links die Basis `64f50d8629fbdeb7b227271f43c6d1b78947bc07` und rechts die überarbeiteten Waldkanten. Reservierung `ed08e6c`. Der Übergang vom Feld zum Wald hat jetzt einen Grassaum. Am Rand fallen die Baumkronen in Gruppen niedriger und schmaler aus. Die Standorte bleiben gleich. Der Geländeshader verwendet für Waldboden und Felsfreilegung dieselbe höhen- und hangabhängige Waldmaske. Die Abfragen für Straßen, Siedlungen und Wasser bleiben am ursprünglichen Ort.

**Vergleichsflug** mit `germanyTerrain()` und Tageslicht aus `outdoorLighting()`, ohne Regen, Flugzeug oder Nachbearbeitung. Chromium 158 mit SwiftShader, 960 × 540 Pixel, 54° vertikales Sichtfeld, volle Vegetation. Die Kamera folgt ab dem jeweiligen Tiefflugstart dem Kurs mit 205 m/s bei konstanter Höhe über Grund. Jede Tabellenzeile zeigt einen identischen Ausschnitt von 800 × 300 Pixeln aus beiden Durchläufen.

| Zeile | Strecke und Höhe über Grund | Zeit | Blickrichtung und Neigung nach unten | Renderaufrufe und Texturen vorher wie nachher |
| --- | --- | ---: | --- | --- |
| 1 | Königssee · 008° · 190 m | 0 s | 324° · 20° | 11 und 16 |
| 2 | Königssee · 008° · 190 m | 12 s | 288° · 24° | 10 und 17 |
| 3 | Schwarzwald · 224° · 135 m | 0 s | 224° · 20° | 8 und 17 |
| 4 | Schwarzwald · 224° · 135 m | 6 s | 189° · 26° | 8 und 17 |

Auch am Königssee bei 6 s und im Schwarzwald bei 12 s blieben die Anzahlen gleich. Beim Aufbau einer Vegetationskachel kommen pro Waldbaum bis zu zwei Abfragen der Umgebung hinzu. Die Bildzeit auf einer echten Quest 3 wurde nicht gemessen.

**Prüfung** mit `npm test` (219 Tests), `npm run verify`, `npm run validate` und `VITE_BASE_PATH=/flightsim/ npm run build`. Der neue Test prüft beide Vegetationsschichten an einer Lichtung und im Waldinneren. Auf der Basis schlug er erwartungsgemäß fehl. Die drei Startprüfungen mit `VITE_BASE_PATH=/flightsim/ npm run e2e -- --grep 'Tiefflug starten · (Schwarzwald|Königssee|Felder der Börde)'` bestanden.

### Paket E · Rollverhalten

[Erste Messung](https://github.com/CrazyViperPilot/flightsim/commit/afecfed91b9036d743d33f089ef03243f8917462) auf Basis von `3f558c7eb5f10c201df82125583216e77359fe7f`, reserviert mit `4fc5d0d`. Die folgenden Werte stammen aus der Nachprüfung mit korrigiertem Klappenmischer.

**Axiale Rollen** im Deutschland-Freiflug ab 205 m/s, 1.450 m über ebenem Gelände auf 100 m, Schubhebel 42 %. Ab dem ersten Simulationsschritt voller seitlicher Ausschlag, Nick- und Giersteuerung neutral. Die Geschwindigkeit kann sich während der Rolle ändern.

| Richtung | Assistenz | Zeit für 360° | Mittlere Rollrate | Spitzenrate | Endgeschwindigkeit | Höhenänderung |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Links | an | 3,263 s | 110,3 °/s | 126,5 °/s | 214,881 m/s | −25,6 m |
| Rechts | an | 3,259 s | 110,5 °/s | 126,9 °/s | 214,897 m/s | −25,8 m |
| Links | aus | 3,268 s | 110,2 °/s | 127,0 °/s | 215,191 m/s | −27,3 m |
| Rechts | aus | 3,264 s | 110,3 °/s | 126,9 °/s | 215,183 m/s | −27,3 m |

**Ursache und Korrektur.** Im [Ausgangsversuch](https://github.com/CrazyViperPilot/flightsim/blob/e006a4bea8aee2828f843486ce4c302c7a3340d9/docs/PARALLELPLAN.md#paket-e--rollverhalten) lag die Endgeschwindigkeit rechts rund 46 m/s höher. Der Mischer in `public/jsbsim/f16.xml` addierte die spiegelverkehrt definierten Flaperonstellungen. Dadurch änderte der Rollbefehl den gemeinsamen Auftrieb und Widerstand. Bei einer Rechtsrolle wurde der Widerstand sogar negativ. Nach der [Korrektur des Mischers](ARCHITECTURE.md#flugmodell-und-referenz) unterscheiden sich die Endgeschwindigkeiten mit Assistenz um 0,016 m/s und ohne Assistenz um 0,009 m/s. Die Differenzen sind aus den ungerundeten Messwerten berechnet. Die Messungen beschreiben den Simulator.

**Fassrolle** im separaten Versuch ohne Assistenz. Bei 205 m/s zunächst 0,70 s mit 65 % Nickausschlag ziehen, dann bei gleichem Zug 60 % nach rechts rollen. Ab dem Rollkommando dauert die Drehung 5,740 s. Bei 90°, 180° und 270° liegt der Jet jeweils 42,5 m, 71,4 m und 42,8 m über der Ausgangshöhe. Bei 360° liegt er 0,6 m darüber und 170,6 m rechts der Startlinie. Wegen des geänderten Auftriebs beginnt das Rollen 0,15 s früher als im Ausgangsversuch. Der Test prüft den Steig- und Sinkverlauf sowie den seitlichen Versatz. Er bewertet keine vollständige Stabilisierung nach dem Ausleiten.

**Messverfahren** mit JSBSim-WASM bei 120 Hz. Der Test integriert die körperfeste Rollrate `velocities/p-rad_sec` in Steuerrichtung mit der Trapezregel und interpoliert den Zeitpunkt der 360°-Marke innerhalb des letzten Zeitschritts. Die mittlere Rate ist 360° geteilt durch diese Zeit. Spitzenrate und Flugzustände stammen aus den diskreten Schritten. So verfälscht der Sprung des Rollwinkels bei ±180° die Messung nicht.

**Reproduktion** mit `npx vitest run tests/{roll,simulation,taxi,valley-flight}.test.ts --silent=false`. Der Rolltest vergleicht Geschwindigkeit und Höhe bei jeder Vierteldrehung und die Zeit für 360°. Der Anflugtest prüft den gemeinsamen Klappenwinkel bei neutralem und vollem seitlichem Ausschlag. Alle 17 Tests bestanden mit der Korrektur. Mit der vorherigen XML-Datei schlugen beide Richtungsvergleiche und beide Klappentests fehl.

### Paket P08 · Trainingsgelände

[Auftrag](PROMPTS.md#p08--terrain) auf Basis von `ff860f34932ad9818896ad04ce1e95797d92e74d`, reserviert mit `a87cf1c`. Das Gelände nutzt im Tal zusätzliche Höhenpunkte und behält dort dieselben Dreiecke in beiden Detailstufen. Im übrigen Gebiet bleiben Zwischenpunkte erhalten, wenn ihre Höhe um mehr als 220 m vom Mittel der Endpunkte abweicht. Beide Stufen teilen sich die Vertexattribute. Flugphysik, Baumstandorte und Deutschlandkarte bleiben unverändert.

**Größte gemessene Höhendifferenz in Metern** auf der Geraden zwischen jeweils zwei Ringmitten, beginnend am Start. Alle 10 m in Z-Richtung vergleicht der Test die interpolierte Höhe des jeweiligen Dreiecks mit `terrainHeight`. Die letzte Spalte misst direkt die Differenz zwischen beiden Darstellungen.

| Profil | Nah vorher | Fern vorher | Nah und fern jetzt | Wechsel vorher → jetzt |
| --- | ---: | ---: | ---: | ---: |
| Performance | 16,68 | 32,71 | 5,19 | 32,38 → 0,00 |
| Ausgewogen | 10,72 | 29,08 | 2,75 | 28,73 → 0,00 |
| Ultra | 5,20 | 16,68 | 1,24 | 15,35 → 0,00 |

- Auf zwei weiteren Messlinien mit je 160 m seitlichem Versatz beträgt die größte Abweichung zur Simulation je Profil 6,53 m, 4,93 m und 3,55 m. Der Wechsel der Detailstufe bleibt dort unter 1 cm.
- Landetraining und Präzisionslandung haben denselben Anflug auf Bahn 36. Auf der Mittellinie von Z = 7.000 bis −1.500 m stimmen beide Detailstufen in allen Profilen mit der Bodenhöhe von 20 m überein.
- Der Test vergleicht die Randsegmente aller 16 Kacheln auf Zentimeter gerundet und prüft drei Bergpositionen, an denen die alte Fernstufe um mehr als 750 m von der Nahstufe abwich. Alle 7.600 Baumpositionen halten die Sperrbereiche an Ufern und Straße frei. An Brücke und Rampen berücksichtigt die Prüfung auch den Kronenradius.

**[Bildvergleich](images/trainingsgelaende.webp)** mit altem Stand links und neuem Stand rechts. Oben ist die Nahstufe erzwungen, unten die Fernstufe. Kamera in Metern bei `(-175, 275, -10250)` mit Ziel `(210, 60, -10950)`, 54° vertikales Sichtfeld. Trainingswelt ohne Flugzeug bei Tag, 0 s, Performance, Chromium 158 mit SwiftShader, 896 × 504 Pixel je Ansicht.

Beim Umschalten änderte sich in den unkomprimierten Aufnahmen an 13,43 % der Pixel mindestens ein RGB-Kanal um 10 oder mehr von 255 Stufen. Nach der Änderung waren es 1,98 %. Beide Ansichten benötigen weiterhin je neun Zeichenaufrufe. Die Dreieckszahl der Szene steigt nah von 80.736 auf 82.566 und fern von 61.976 auf 66.376. Die Bildzeit auf einer echten Quest 3 wurde nicht gemessen.

**Prüfungen** bestanden mit `npm test` (223 Tests, davon 10 in `tests/world.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `npx prettier --check src/world/trainingTerrain.ts src/world/index.ts tests/world.test.ts` und `git diff --check`. Die vier Browserfälle mit `VITE_BASE_PATH=/flightsim/ npm run e2e -- --grep 'Talbrücke|Talflug|Alpenflug|Rolltraining ab'` bestanden mit Chromium 158 über `CHROMIUM_PATH`. Vite meldete für das Flugzeugmodul 853,11 kB bei einer Warngrenze von 850 kB.

### Paket G · Flugzeugschatten

Offener Punkt aus [P18](../PROJECT_STATUS.md), reserviert mit `ecc8b10`, geprüft auf `7582b43` mit P08. Bisher war der Schatten nur über ebenem Flugplatzgelände bis 42 m Höhe zu sehen. Jetzt folgt er auf beiden Karten dem Gelände und dem Meer. Mit der Entfernung wird er weicher und verschwindet zwischen 380 und 900 m, gemessen entlang der Lichtrichtung. Bei Tag entspricht das rund 240 bis 580 m Flughöhe über ebenem Boden, bei Abendrot rund 55 bis 130 m.

**[Bildvergleich](images/flugzeugschatten.webp)** mit altem Stand links und neuem Stand rechts. Oben das Trainingstal bei `(-60, 90, -2600)` m, 70 m über Grund. Unten der Startpunkt am Königssee, 130 m über Grund. Spielszene im Profil Ausgewogen bei Tag, 0 s, Außenkamera, Flugzustand fest gesetzt, Chromium mit SwiftShader, Ausschnitte von 740 × 330 Pixeln. Die Bilder entstanden vor der Zusammenführung mit P08.

- **Abschattung** – Steht ein Berg zwischen Sonne und Flugzeug, entfällt der Schatten, etwa am Königssee bei Abendrot. Bei Bewölkung und Regen bleibt nur der schwache Schatten bis 42 m Höhe, bei Nacht keiner.
- **Kosten** – Ein Zeichenaufruf und 128 Dreiecke, kein zusätzlicher Renderdurchgang. Die Berechnung dauerte in Node.js auf dem Testrechner pro Bild rund 0,01 ms auf der Deutschlandkarte und 0,07 ms im Trainingsgebiet. Die Bildzeit auf einer echten Quest 3 wurde nicht gemessen.
- **Sichtprüfung** zusätzlich mit `?depth=log`, im Profil Performance, auf dem Vorfeld und über dem Meer.
- **Grenzen** – An Hängen des Trainingsgebiets blendet der Schatten zwischen 5 % und 15 % Steigung aus, weil das gezeichnete Gelände dort von `terrainHeight` abweicht. Er liegt immer auf dem Boden, also unter Baumkronen, Dächern und Brücken.

**Prüfungen** bestanden mit `npm test` (231 Tests, davon 8 in `tests/groundShadow.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check`. Alle 36 Browserfälle bestanden in Chromium mit SwiftShader, aufgeteilt auf zwei gleichzeitige Läufe.

## 7. Runde 3 · Wetter, Formation und Tiefflug

**Ziel** ist mehr Erlebnis beim Fliegen. Das Spiel soll gut aussehen und flüssig laufen. Im Zweifel gehen Optik und Bildrate vor Realismus. Gebäudekollisionen und eine zweite Physik-Engine gehören nicht zu dieser Runde.

| Paket | Status | Eigener Bereich | Abhängigkeit |
| --- | --- | --- | --- |
| [H · Wetterfronten](#paket-h--wetterfronten) | **integriert** (Claude) | `src/world/weatherFront.ts`, `rain.ts`, `clouds.ts`, `cloudVolume.ts`, `cloudVolume.glsl`, `sky.ts`, `sky.glsl` und `lighting.ts` in `src/world/`, `src/aircraft/groundShadow.ts` | – |
| [J · Gewitter](#paket-j--gewitter) | **integriert** (Claude) | `src/world/lightning.ts`, `weatherFront.ts`, `clouds.ts`, `cloudVolume.ts`, `cloudVolume.glsl`, `sky.ts`, `sky.glsl`, `src/audio/index.ts`, `src/cockpit/canopy.glsl` | H integriert |
| [K · Formationsflug](#paket-k--formationsflug) | **integriert** (Codex) | `src/aircraft/wingman.ts` (neu), `src/aircraft/index.ts`, `src/missions/formation.ts` (neu), `src/missions/index.ts` | – |
| [L · Tiefflugeffekte](#paket-l--tiefflugeffekte) | **integriert** (Codex) | `src/world/lowPass.ts`, `tests/lowPass.test.ts` | – |
| [M · Quest-Leistung](#paket-m--quest-leistung) | **M1 integriert, M2 erste Messungen, M3 integriert** (Gemini) | `src/recording.ts`, `docs/quest-check.md` | M1 fertig, M3 umgesetzt, Nachmessung & Dauerlauf auf Quest 3 offen |
| [M3 · Flüssiges VR über Deutschland](#m3--flüssiges-vr-über-deutschland) | **integriert** (Gemini), Nachmessung auf Quest 3 offen | `src/world/groundShader.ts` (neu), `countryside.glsl`, `coast.glsl`, `water.glsl`, `germanyTerrain.ts`, `src/recording.ts`, `src/game.ts`, `tests/groundShader.test.ts` (neu) | G2-Dateien unberührt, Desktop-Block für X unverändert |
| [N · Sound](#paket-n--sound) | **integriert**, Hörtest offen (Claude) | `src/audio/`, `public/audio/` (neu), `public/licenses/`, `tests/audio.test.ts` (neu) | – |
| [O · Kunstflug](#paket-o--kunstflug) | **integriert** (Codex), Probeflug offen | `src/missions/aerobatics.ts`, `src/render/displaySmoke.ts`, `tests/aerobatics.test.ts` | K, P, Q, R und U integriert |
| [P · Kino-Wiederholung](#paket-p--kino-wiederholung) | **integriert** (Codex) | `src/replay*.ts`, `tests/replay.test.ts` | Desktop und Touch |
| [Q · Flugphysik-Feinschliff](#paket-q--flugphysik-feinschliff) | **integriert**, Probeflug offen (Codex) | `src/simulation/`, `public/jsbsim/`, `src/render/gVision.ts` (neu), `tests/envelope.test.ts` (neu), `tests/turbulence.test.ts` (neu) | – |
| [R · Waffen-Grundlage](#paket-r--waffen-grundlage) | **integriert**, Probeflug offen (Gemini) | `src/weapons/` (neu), `src/missions/range.ts` (neu), `src/missions/index.ts`, `src/cockpit/displays.ts`, `src/xr/index.ts`, `tests/weapons.test.ts` (neu) | – |
| [S · Cockpitgröße in VR](#paket-s--cockpitgröße-in-vr) | **integriert**, Quest-Eindruck offen (Claude) | `src/xr/fit.ts`, `tests/xrFit.test.ts`, `tests/support/cockpitFit.*` | – |
| [T · Waffentöne](#paket-t--waffentöne) | **integriert**, Hörtest offen (Gemini) | `src/audio/weapons.ts` (neu), `src/audio/synth.ts`, `src/audio/index.ts`, `src/weapons/index.ts`, `src/weapons/types.ts`, `tests/weaponAudio.test.ts` (neu) | N, P und R integriert |
| [U · Funkverkehr](#paket-u--funkverkehr) | **integriert** (Codex), Hörtest offen | `src/radio/`, `src/audio/radio.ts`, Funkbausteine und Tests | K, N, P, R · kleiner Anschluss mit T |
| [V · Funkverfahren](#paket-v--funkverfahren) | **integriert** (Gemini), Hörtest offen | `src/radio/`, `tools/radio.mjs`, `public/audio/radio.mp3`, `tests/radio.test.ts` | U integriert |
| [W · Feinschliff Funk und Kunstflug](#paket-w--feinschliff-funk-und-kunstflug) | **integriert** (Gemini), Quest-Eindruck offen | `src/radio/index.ts`, `src/missions/aerobatics.ts`, `src/cockpit/index.ts`, `src/game.ts`, `tests/radio.test.ts`, `tests/aerobatics.test.ts`, `tests/xrFit.test.ts` | O, S und V integriert |
| [X · Städte aus der Luft](#paket-x--städte-aus-der-luft) | **integriert** (Codex), Geräteprüfung offen | Stadtbild, Siedlungen und Geländeshader in `src/world/`, Stadttests | M3 integriert, unabhängig von W |
| [G1 · Licht, Himmel und Wolken](#paket-g1--licht-himmel-und-wolken) | **integriert** (Claude), Quest-Eindruck offen | `lighting.ts`, `sky.ts`, `sky.glsl`, `clouds.ts`, `cloudVolume.ts`, `cloudVolume.glsl`, `lightning.ts` und `aerial.glsl` in `src/world/`, `src/render/finish.ts` | H und J integriert, unabhängig von X und Z |
| [G2 · Übungstal](#paket-g2--übungstal) | **integriert** (Claude), Messung auf PC und Quest offen | `trainingTerrain.ts`, `forest.ts`, `landscape.ts`, `index.ts` und neu `valleyPlan.ts`, `valleyRelief.ts`, `valleyGround.ts`, `valleyGround.glsl`, `valleyLamps.ts`, `stars.ts` in `src/world/`, `tests/trainingValley.test.ts` (neu) | G1 und Y integriert, unabhängig von X |
| [Z · Messerflug und Lichterketten](#paket-z--messerflug-und-lichterketten) | **integriert** (Gemini), Probeflug offen | `src/missions/aerobatics.ts`, `tests/aerobatics.test.ts`, `src/world/runwayLayer.ts`, `src/world/powerLines.ts`, `tests/lightsAndWires.test.ts` (neu) | unabhängig von X und G1 |
| [Y · Ruckelfreie Cockpit-Anzeigen](#paket-y--ruckelfreie-cockpit-anzeigen) | **integriert** (Claude), Nachmessung am PC offen | `displays.ts`, `movingMap.ts`, `standby.ts`, `dataEntry.ts`, `annunciators.ts`, `finish.ts`, `canopy.glsl`, `refresh.ts` (neu) und `index.ts` in `src/cockpit/`, `tests/cockpitRefresh.test.ts` (neu) | unabhängig von X, G1 und Z |
| [CP1 · Cockpitfront nach Vorbild](#paket-cp1--cockpitfront-nach-vorbild) | **integriert** (Claude), Quest-Eindruck offen | `src/cockpit/`, `tests/cockpit*.test.ts`, `tests/support/cockpit*`, `tools/export-cockpit.mjs` | S und Y integriert, unabhängig von G2, M3 und X |
| [CP2 · Seitenpulte nach Vorbild](#paket-cp2--seitenpulte-nach-vorbild) | **integriert** (Claude), Quest-Eindruck offen | `src/cockpit/`, `tests/cockpit*.test.ts`, `tests/support/cockpit*` | CP1 integriert, unabhängig von M3 und X |
| [CP3 · UFC mit ICP und DED](#paket-cp3--ufc-mit-icp-und-ded) | **integriert** (Claude), Quest-Eindruck offen | `ufc.ts`, `waypoints.ts`, `keypad.ts`, `closeUp.ts` (neu), `dataEntry.ts`, `avionics.ts`, `displays.ts`, `signals.ts`, `index.ts` in `src/cockpit/`, `tests/ufc.test.ts`, `waypoints.test.ts`, `keypad.test.ts` (neu), kleine Verdrahtung in `src/game.ts` und `src/xr/index.ts` | CP1, CP2 und Y integriert, unabhängig von X |
| [CP4 · Bildschirme mit Seiten](#paket-cp4--bildschirme-mit-seiten) | integriert, Eindruck auf der Quest 3 offen (Claude) · Basis `23aaddb` | `src/cockpit/`, neue Seitenlogik ohne Three.js, `tests/mfd*.test.ts` (neu), kleine Verdrahtung in `src/game.ts` und `src/xr/` | CP1 bis CP3 und Y integriert, unabhängig von G4 |
| [G4 · Wald, Hänge, Felder und Stadtrand](#paket-g4--wald-hänge-felder-und-stadtrand) | aktiv (Codex) · Basis `63d7bf9` | Deutschlandboden in `src/world/`, zugehörige Tests | nach X und M3, unabhängig von CP3 |
| [WB1 · Freifallbomben Mk 82](#paket-wb1--freifallbomben-mk-82) | aktiv (Gemini) · Basis `6d76f70` | `src/weapons/`, `src/missions/range.ts`, `src/audio/`, `src/aircraft/`, `src/cockpit/` (HUD, SMS, UFC, Checkliste), kleine Verdrahtung in `src/game.ts` und `src/xr/`, Tests | R, T, Y, CP3 und CP4 integriert, unabhängig von G4 |

**Reihenfolge** – H, J, K, L, M1, M3, N, O, P, Q, R, S, T, U, V, W, Y, G1, G2, Z, CP1 und CP2 sind integriert. Die Hörtests zu N, T, U und V sowie die persönlichen Abnahmen bzw. Gerätemessungen von M2/M3, O, Q, R, S, W, Y, G1, G2, Z, CP1 und CP2 stehen noch aus.

### Regeln für Runde 3

- **Reservieren** – Vor der ersten Codeänderung `main` holen, in der Tabelle `offen` durch `aktiv (Name) · Basis <Commit>` ersetzen und nur diese Zeile nach `main` pushen. Wird der Push abgelehnt, neu holen und prüfen, ob das Paket noch frei ist.
- **Gemeinsame Dateien** – `src/game.ts`, `src/main.ts`, `src/world/germanyTerrain.ts`, `src/hangar.ts` und `tests/browser.spec.ts` gehören keinem Paket. Die Logik liegt im eigenen Modul, dort stehen nur Aufruf und Verdrahtung. Vor dem Push `main` übernehmen und die Prüfungen auf dem gemeinsamen Stand wiederholen.
- **Zeit** – Alle Effekte hängen von Simulationszeit, Position und festem Seed ab. Pause hält sie an. Die Wiederholung zeigt bei gleicher Zeit dasselbe Bild.
- **Kosten** – Renderaufrufe, Dreiecke und Texturen vorher und nachher in derselben Szene angeben. Im Profil Performance und in WebXR keine zusätzlichen Renderdurchgänge.
- **Fertig** ist ein Paket, wenn seine Abnahmepunkte erfüllt sind, ein Bildvergleich unter `docs/images/` liegt, der Bericht nach Abschnitt 5 hier ergänzt ist, [PROJECT_STATUS.md](../PROJECT_STATUS.md) stimmt und der Stand auf `main` liegt. Bei M1 und N entfällt der Bildvergleich.

**Gemeinsame Prüfungen** für jedes Paket, zusätzlich zu den neuen Testdateien:

```bash
npm test
npm run verify
npm run validate
VITE_BASE_PATH=/flightsim/ npm run build
npm run hangar
VITE_BASE_PATH=/flightsim/ npm run e2e
git diff --check
```

**Startauftrag zum Kopieren**

> Übernimm Paket [H, J, K, L, M, N, Q oder R] aus Abschnitt 7 von `docs/PARALLELPLAN.md`. Lies `AGENTS.md`, die Regeln für Runde 3, deinen Paketabschnitt und die Aufrufer deiner Dateien. Reserviere das Paket auf `main`. Schreibe zuerst die Tests, setze dann um, prüfe auf dem aktuellen `main` und pushe das Ergebnis mit Bericht nach `main`.

### Paket H · Wetterfronten

**Ergebnis** – Auf der Deutschlandkarte zieht eine Regenfront auf. Du siehst sie als dunkle Wolkenwand, fliegst in Bewölkung und Regen hinein und auf der anderen Seite wieder ins Licht.

**Ausgangslage** – Regen war ein Schalter. `configure()` in `src/game.ts` stellte damit Himmel, Licht, Wolken, Haube und Gelände für die ganze Karte auf einmal um. Die Geländeshader lasen `wetness` und `overcast` bereits als Gleitkommazahlen.

- [x] `weatherFront.ts` liefert mit `weatherAt(x, z, time)` die Werte `cover` und `rain`, jeweils von 0 bis 1. Die Front ist ein breites Band mit unregelmäßigem Rand, zieht mit dem Wolkenwind von 6,4 m/s nach Osten und 1,1 m/s nach Süden und wiederholt sich in großem Abstand.
- [x] Übergang bei 205 m/s über etwa 20 bis 40 s. Bewölkung setzt vor dem Regen ein.
- [x] Himmel, Sonnenlicht, Dunst, Nässe, Regentropfen, Haube und Flugzeugschatten folgen den Werten am Flugzeug stufenlos. Jede Wolkenbank nutzt den Wert an ihrer eigenen Position, damit die Front von Weitem sichtbar ist.
- [x] Die Himmelsreflexion der F‑16 nur in wenigen Stufen neu berechnen, nicht in jedem Bild.
- [x] Einstellung **Regen · Deutschland** durch **Wetter · Deutschland** mit Trocken, Regen und Wechselhaft ersetzen. Gespeicherte Optionen mit `rain: true` weiter als Regen lesen. Der bisherige Dauerregen bleibt unverändert.

**Abnahme**

- `tests/weatherFront.test.ts` prüft Wertebereich, Übergangsdauer, Bewölkung vor Regen, gleiche Ausgabe bei gleicher Zeit und höchstens kleine Änderungen zwischen zwei Bildern.
- Ein Browsertest wählt Wechselhaft, fliegt ohne Seitenfehler und prüft danach wieder Trocken. Die vorhandenen Regentests bestehen mit der neuen Auswahl.
- Bildreihe vor, in und hinter der Front aus Cockpit und Außenansicht, dazu Abendrot und Nacht.

**Abschluss H · Claude** – Basis `823764e`, reserviert mit `82c0550`, umgesetzt mit [`a60c1f2`](https://github.com/CrazyViperPilot/flightsim/commit/a60c1f21c1e96228b2f06f093e0cb2e0e3759cf1).

**[Bildreihe](images/wetterfront.webp)** mit den Spalten vor, in und hinter der Front. Zeilen von oben: Außenansicht bei Tag, Cockpit bei Tag, Außenansicht bei Abendrot, Cockpit bei Nacht. Spielszene im Profil Ausgewogen auf dem Startkurs von Berlin nach Norden, 900 m über dem Meer, Flugzustand fest gesetzt auf 50, 115 und 172 s bei 205 m/s. Chromium mit SwiftShader, 960 × 540 Pixel, im Bild auf 640 × 360 verkleinert.

- **Verlauf** – Die Bänder liegen von Westsüdwest nach Ostnordost und wiederholen sich alle 80 km. Auf den üblichen Nordkursen zieht es in 18 bis 42 s zu. Der Regen folgt erst, wenn der Himmel mindestens zu 40 % bedeckt ist. Ab Berlin beginnt die Bewölkung bei 205 m/s nach rund 80 s, der volle Regen nach rund 110 s.
- **Fernsicht** – Zusätzlich zu den Wolkenbänken zeichnet der Himmelsshader eine dunkle Wand, der Geländeshader den Schatten der Front am Boden. Beide verwenden denselben Umriss wie `weatherAt()`. Oberhalb der Wolken kehrt das Licht zurück.
- **Bestehendes Wetter** – Trocken, Bewölkt und Dauerregen sind im Vergleich mit `82c0550` pixelgleich. Geprüft an 21 Bildern am Königssee bei Tag, Abendrot und Nacht, in Ausgewogen mit Cockpit und Außenansicht, in Performance mit Außenansicht.
- **Schnittstelle für J** – `weatherAt(x, z, time)` liefert `cover` und `rain`, `frontShader` dieselben Werte als `frontAt(xz, time)` in GLSL. In `cloudVolume.glsl` enthält `layer` Kachel, Deckkraft, Bewölkung und Regen der einzelnen Bank.
- **Weitere Dateien** – Verdrahtung in `src/game.ts`, `src/main.ts`, `src/world/index.ts`, `src/world/germanyTerrain.ts` und `src/cockpit/index.ts`. Stufenloser Übergang auch in `src/aircraft/glazing.ts`, `src/aircraft/skyReflection.ts`, `src/aircraft/index.ts` und `src/cockpit/canopy.glsl`.

**Kosten** in derselben Szene, Außenansicht bei Tag, Trocken und Wechselhaft:

| Profil und Ort | Renderaufrufe | Dreiecke |
| --- | --- | --- |
| Ausgewogen, vor der Front (50 s) | 149 → 149 | 498.034 → 498.034 |
| Ausgewogen, in der Front (115 s) | 141 → 80 | 341.972 → 318.296 |
| Performance, vor der Front (50 s) | 82 → 82 | 290.172 → 290.172 |
| Performance, in der Front (115 s) | 75 → 76 | 127.410 → 127.410 |

In der Front kommen die Regentropfen als ein Aufruf hinzu. Am Desktop entfällt dort der Eigenschatten der F‑16. Es gibt keinen zusätzlichen Renderdurchgang pro Bild. Bei Wechselhaft entstehen beim Start drei zusätzliche Himmelsreflexionen für die F‑16, zusammen rechnerisch rund 19 MB. Die Wolkenverteilung mit Front braucht in Node.js auf dem Testrechner rund 0,03 statt 0,01 ms pro Bild. Der Mehraufwand der Shader wurde nicht gemessen.

**Grenzen** – Licht, Dunst und nasser Boden gelten für die ganze Sichtweite nach dem Wert am Flugzeug. Nur Wolken, Himmelswand und Bodenschatten zeigen die Front an ihrem wahren Ort. Häuser und Bäume erhalten den Bodenschatten nicht. Bildzeit und Eindruck auf einer echten Quest 3 sind nicht geprüft.

**Prüfungen** bestanden mit `npm test` (249 Tests, davon 18 in `tests/weatherFront.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check`. Alle 37 Browserfälle bestanden in Chromium mit SwiftShader, aufgeteilt auf zwei gleichzeitige Läufe. Der neue Browserfall liest gespeicherte Optionen mit `rain: true` als Regen, fliegt bei Wechselhaft in den Regen und prüft danach Trocken. `?depth=log` ist zusätzlich im Profil Performance in der Front geprüft.

### Paket J · Gewitter

**Ergebnis** – Im Kern einer Front blitzt es. Wolken, Landschaft und Cockpit leuchten kurz auf, der Donner folgt je nach Entfernung.

**Voraussetzung** – `weatherAt()` aus Paket H. Gewitter gibt es nur bei **Wechselhaft** und dort, wo `rain` nahe 1 liegt.

- [x] `lightning.ts` berechnet aus Seed und Simulationszeit eine feste Folge von Einschlägen mit Ort, Zeitpunkt und Stärke. Die Zeitpunkte bleiben auch nach dem Zurückspulen gleich.
- [x] Jeder Blitz hellt die nahen Wolken von innen auf und hebt für Sekundenbruchteile das Umgebungslicht. Ein Teil zeigt zusätzlich einen verzweigten Blitzkanal, höchstens ein Zeichenaufruf.
- [x] Im Cockpit streift der Lichtschein Haube und Instrumentenbrett. HUD und Displays bleiben lesbar.
- [x] Donner als erzeugtes Geräusch ohne Audiodatei. Verzögerung ist die Entfernung geteilt durch 343 m/s, mit der Entfernung leiser und dumpfer. Pause und Lautstärke gelten auch für den Donner.
- [x] **Blitzschutz** – Höchstens zwei Helligkeitswechsel pro Sekunde, kein vollflächiges Weiß. Eine Einstellung schaltet Blitze ab. In WebXR sind sie anfangs aus.

**Abnahme**

- `tests/lightning.test.ts` prüft gleiche Folge bei gleichem Seed, Grenze der Helligkeitswechsel in jedem Zeitfenster von einer Sekunde, Verzögerung des Donners und keine Blitze außerhalb der Front.
- Bildpaar mit und ohne Blitz bei Tag und Nacht, jeweils außen und im Cockpit.
- Hörprobe am Desktop. Der Eindruck im Headset bleibt Teil von M2.

**Abschluss J · Claude** – Basis `d0adfad`, reserviert mit `6c8ceb4`, umgesetzt mit [`089b9ae`](https://github.com/CrazyViperPilot/flightsim/commit/089b9ae1a683c8ebf0efb21e4d4db8f11e4a4a79).

**[Bildpaare](images/gewitter.webp)** links ohne und rechts mit Blitz. Zeilen von oben: Außenansicht bei Tag, Cockpit bei Tag, Außenansicht bei Nacht, Cockpit bei Nacht. Spielszene im Profil Ausgewogen, 900 m über dem Meer, Einschlag 4,5 km voraus, 0,08 s nach Beginn. Flugzustand fest gesetzt, Chromium mit SwiftShader, 960 × 540 Pixel, im Bild auf 800 × 450 verkleinert.

- **Folge** – Alle Einschläge liegen bei über 90 % Regen und hängen nur von Seed und Simulationszeit ab. In einer Front sind es im Umkreis von 12 km 6 bis 20 pro Minute, gut 40 % davon mit Blitzkanal bis zum Boden.
- **Blitzschutz** – Ein Blitz steigt in 0,07 s an und klingt in 0,55 s ab. Zwischen zwei Blitzen liegen mindestens 1,3 s, auch wenn mehrere Orte gleichzeitig getroffen werden. Bei einem Einschlag in 800 m Entfernung waren höchstens 0,36 % der Pixel weiß (alle Kanäle ab 245), geprüft bei Tag, Abendrot und Nacht, innen und außen.
- **Einstellungen** – **Blitze bei Gewitter** gilt am Bildschirm und ist anfangs an. **Quest · Blitze bei Gewitter** gilt in WebXR und ist anfangs aus. Beide schalten nur das Licht, der Donner bleibt.
- **Donner** – Er kommt an, sobald der Schall mit 343 m/s das fliegende Flugzeug erreicht, und ist bis 18 km zu hören. Am Ausgang gemessen hebt er den Pegel gegenüber dem Triebwerk bei 82 % Drehzahl aus 500 m um rund 12 dB, aus 3,5 km um 7 dB und aus 10 km um 1 dB an. Das Geräusch entsteht beim Druck auf den Startknopf in rund 0,1 s.
- **Kosten** – Ein Zeichenaufruf mit höchstens 300 Dreiecken, solange ein Blitzkanal leuchtet, sonst keiner. Den Aufwand der Shader habe ich nicht gemessen.
- **Bestehendes Wetter** – Trocken, Bewölkt und Dauerregen sind in 21 Bildern pixelgleich mit dem Stand vor H.
- **Weitere Dateien** – Verdrahtung in `src/game.ts`, `src/main.ts`, `src/world/index.ts`, `src/cockpit/index.ts` und `src/cockpit/finish.ts`.

**Grenzen** – Das Umgebungslicht steigt in der ganzen Szene gleichmäßig nach der Entfernung zum Flugzeug. Nur Wolken und Himmel leuchten am Ort des Einschlags. Schlagen mehrere Blitze gleichzeitig ein, ist der für das Flugzeug hellste zu sehen. Spiegelungen auf Wasser und F‑16 zeigen den Blitz nicht. Den Donner habe ich nur gemessen, nicht gehört. Die Hörprobe am Desktop und der Eindruck im Headset (M2) stehen aus.

**Prüfungen** bestanden mit `npm test` (273 Tests, davon 13 in `tests/lightning.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check`. Alle 38 Browserfälle bestanden in Chromium mit SwiftShader, aufgeteilt auf zwei gleichzeitige Läufe. Danach entstand nur noch das Donnergeräusch früher, vier betroffene Fälle bestanden erneut. Der neue Browserfall wartet im Flug auf einen Blitz und schaltet die Blitze danach ab. `?depth=log` ist zusätzlich im Profil Performance geprüft. Vite meldet für das Flugzeugmodul weiterhin mehr als 850 kB.

### Paket K · Formationsflug

**Ergebnis** – Eine zweite F‑16 fliegt mit. Im Freiflug begleitet sie dich als Flügelmann. In der neuen Mission **Formationsflug** hältst du deine Position an einem Führungsflugzeug und bekommst eine Wertung.

**Ausgangslage** – `createAircraft()` lädt ein Modell mit beweglichen Teilen, Schatten und Nachbrenner. Zweimal geladen läge die Geometrie doppelt im Speicher. Missionen werden über ihre Nummer angesprochen, etwa `mission.id === 3` in `src/game.ts`. Auch die Bestwerte hängen an dieser Nummer.

- [x] **K1 Modell** – Das zweite Flugzeug teilt Geometrie und Texturen mit dem ersten. Fahrwerk, Klappen, Düse und Positionslichter bewegen sich unabhängig. In der Ferne genügt eine vereinfachte Darstellung.
- [x] **K2 Mission** – Das Führungsflugzeug folgt einer festen Bahn als Funktion der Simulationszeit, mit Geradeausflug, sanften Kurven und Höhenwechseln. Dauer rund drei Minuten im Trainingsgebiet. Ein zweiter JSBSim-Lauf ist nicht nötig.
- [x] Die Sollposition liegt versetzt hinter dem Führungsflugzeug. Hinweise für Abstand, Höhe und Seite erscheinen am Desktop und in VR. Gewertet wird die mittlere Abweichung, nach einer kurzen Zeit zum Aufschließen. Zu große Nähe beendet die Mission.
- [x] Die Mission am Ende der Liste ergänzen, damit Nummern und Bestwerte erhalten bleiben. Das Menü mit neun Karten im Quer- und Hochformat prüfen und die Karte mit eigenem Bild versehen. Die Browsertests erwarten neun Missionen.
- [x] **K3 Flügelmann** – Im Freiflug über eine Einstellung zuschaltbar. Er folgt deinem Flugweg leicht verzögert, hält Abstand und bleibt mindestens 30 m über dem Gelände. Am Boden und nach einem Absturz ist er ausgeblendet. In der Wiederholung fliegt er dieselbe Bahn.

**Abnahme**

- `tests/formation.test.ts` prüft eine ruckfreie Bahn innerhalb der Flugleistungen und über dem Gelände, Wertung in der Sollposition und daneben, Abbruch bei zu großer Nähe und die gleiche Flügelmannposition beim Zurückspulen.
- Ein Browsertest startet die Mission und prüft den Hinweistext. Alte Bestwerte bleiben erhalten.
- Bilder aus Cockpit und Außenansicht bei Tag und Nacht. Mehrkosten des zweiten Flugzeugs für alle drei Profile angeben.

#### Abnahme K · Formationsflug

**Stand** – Basis `82c055031aaf19e0bafb6849de63dbc429c3600c`, Reservierung `cd81f4e`, umgesetzt in `1df1b99f19` auf `4d20d6b`. Die [neunte Karte](https://crazyviperpilot.github.io/flightsim/?mission=formation) verwendet den neuen Bestwertschlüssel `viper.best.8`. Die Schlüssel 0 bis 7 bleiben erhalten.

- **Mission** – `src/missions/formation.ts` und `src/missions/index.ts` führen drei Minuten durch das Trainingsgebiet. Die Sollposition liegt 44 m hinter, 22 m links und 6 m unter der Führung. Die Hinweise zeigen die nötige Korrektur. Nach 15 s zählt der zeitgewichtete mittlere Positionsfehler. 0 m ergeben 100 Punkte, 50 m ergeben 50 Punkte. Unter 18 m Abstand zur Führung endet der Flug sofort.
- **Freiflug** – Unter **Einstellungen → Flügelmann** für die Trainingskarte und Deutschland zuschaltbar. `src/aircraft/wingman.ts` liest die Flugspur mit 0,15 s Verzögerung, versetzt die Maschine 32 m nach rechts und hält mindestens 30 m Bodenfreiheit. Die Kamera lässt sich mit C wechseln. Am Boden und nach einem Absturz ist der Begleiter ausgeblendet.
- **Darstellung** – `src/aircraft/index.ts` teilt die GLB-Geometrie, Texturen und Himmelsreflexion. Die zweite Maschine hat eigene Gelenke, Düsenstellung und Lichter. Ab 95 m in Performance und WebXR, sonst ab 220 m, genügt eine vereinfachte Silhouette. Kein zusätzlicher Renderdurchgang. `src/game.ts` bindet Darstellung und Hinweise ein. `src/main.ts` und `src/ui/style.css` ergänzen Auswahl, Einstellungen und Kartenraster.

**Bildvergleich** – Trainingsgebiet beim Luftstart, Simulationszeit 0 s, Ausgewogen, 1024 × 576, Chromium mit SwiftShader. Jeweils dieselbe Kamera und derselbe Flugzustand. Für die Vergleichsaufnahme war die zweite F-16 ausgeblendet. Die Menükarte zeigt beide Modelle aus einer eigenen Perspektive bei Abendrot.

| Ansicht | Ohne Führung | Mit Führung |
| --- | --- | --- |
| Tag im Cockpit | [Vorher](images/formation-day-cockpit-off.webp) | [Nachher](images/formation-day-cockpit.webp) |
| Tag außen | [Vorher](images/formation-day-external-off.webp) | [Nachher](images/formation-day-external.webp) |
| Nacht im Cockpit | [Vorher](images/formation-night-cockpit-off.webp) | [Nachher](images/formation-night-cockpit.webp) |
| Nacht außen | [Vorher](images/formation-night-external-off.webp) | [Nachher](images/formation-night-external.webp) |

**Kosten** – Tagsüber in der Außenansicht, wie oben, jeweils ohne → mit Führung. Zeichenaufrufe und Dreiecke aus den im Spiel gezählten Renderdurchgängen, geladene Texturen aus `renderer.info.memory.textures`. Die Profile liefen nacheinander in derselben Sitzung. Der Texturzähler enthält auch bereits geladene Ressourcen.

| Profil | Zeichenaufrufe | Dreiecke | Texturen |
| --- | ---: | ---: | ---: |
| Performance | 99 → 137 | 154980 → 172688 | 51 → 51 |
| Ausgewogen | 161 → 226 | 314828 → 339072 | 34 → 34 |
| Ultra | 161 → 226 | 394016 → 418260 | 51 → 51 |

**Prüfungen** – `npm test` (285 Tests, davon acht in `tests/formation.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check` bestanden. Vite warnt weiterhin beim Flugzeugmodul über 850 kB. Beide neuen Playwright-Fälle bestanden auf dem Pages-Pfad. Sie prüfen vier Fenstergrößen, Missionsstart, Hinweise, Erhalt eines alten Bestwerts und die gespeicherte Flügelmann-Option. Die vollständige Browserprüfung läuft zusätzlich in GitHub Actions. Die Lesbarkeit im echten Headset und die Bildrate auf der Quest 3 bleiben Teil der Geräteprüfung.

### Paket L · Tiefflugeffekte

**Ergebnis** – Dicht über Wasser ziehst du Gischt hinter dir her, über trockenen Feldern eine Staubfahne.

- [x] `germanyTerrain()` um `surfaceAt(x, z)` mit den Ergebnissen Wasser, Feld oder nichts erweitern. Im Trainingsgebiet liefert `lowPass.ts` dieselbe Auskunft.
- [x] Der Effekt beginnt unter etwa 40 m über Grund und wird mit Tempo, geringer Höhe und Schub stärker. Darüber und im Stand entfällt er.
- [x] Gischt ist hell und fällt schnell zurück. Staub nimmt die Farbe des Feldes an, steigt langsam und verweht mit dem Wind. Bei Regen gibt es keinen Staub.
- [x] Die Fahne bleibt am Ort ihrer Entstehung stehen, auch in Kurven. Sie entsteht aus Flugweg und Simulationszeit. Nach Neustart oder Sprung in der Wiederholung bleibt kein Rest zurück.
- [x] Ein Zeichenaufruf für alle Partikel, im Profil Performance und in WebXR deutlich weniger Partikel. Weiche Übergänge zum Boden und kein Partikel direkt vor dem Cockpit.

**Abnahme**

- `tests/lowPass.test.ts` prüft Höhengrenze, Wahl zwischen Gischt, Staub und nichts, Obergrenze der Partikel und gleiche Fahne bei gleicher Zeit.
- Bildpaare über dem Königssee, der Börde und dem Meer im Trainingsgebiet, zusätzlich bei Abendrot und mit `?depth=log`.

**Übergabe L** – Reservierung `c541338` auf Basis `cd81f4e`, Umsetzung `62e468d` auf `c8f1543` mit H, J, K und M1.

- `src/world/lowPass.ts` rekonstruiert die letzten drei Sekunden aus den Aufzeichnungen des laufenden Flugs. Die Zeitpunkte liegen 25 ms auseinander. Ein fester Seed bestimmt die Streuung. Die Kamera kann sich unabhängig von den Partikeln bewegen. Nach einem Neustart gilt nur die neue Aufzeichnung. Beim Zurückspulen bleiben spätere Positionen unberücksichtigt.
- `src/world/germanyTerrain.ts` gibt über `surfaceAt(x, z)` Wasser, Feld mit Farbwert oder `undefined` zurück. Die Feldfarbe stammt aus der vorhandenen Anbautextur. Im Trainingsgebiet stellt `src/world/index.ts` die bemalte Talkarte bereit. Das Meer beginnt unterhalb der Nulllinie des Geländes.
- `src/game.ts` übergibt den Flugweg, die lokale Regenstärke von H (0 bis 1) und die Profilwahl. Ab dem ersten Regen entfällt der Staub. Gischt fällt in höchstens 1,55 s zurück. Staub zieht mit dem Wolkenwind nach Osten und Süden. Über 40 m entstehen keine neuen Partikel. Die vorhandene Fahne klingt am Entstehungsort aus.
- Alle Partikel teilen sich ein instanziertes Mesh. Ausgewogen und Ultra erlauben höchstens 960 Partikel, Performance und WebXR höchstens 240. Kein zusätzlicher Renderdurchgang. Die Abfragen nutzen insgesamt 5 MiB Pixeldaten im Arbeitsspeicher, wenn beide Karten geladen sind.

**[Bildvergleich](images/tiefflug.webp)** – Links ist die Fahne ausgeblendet, rechts sichtbar. Die ersten fünf Aufnahmen entstanden auf `4d20d6b` mit L. Die letzte zeigt zusätzlich den Flügelmann auf `3c020c9` mit L. Außenkamera in Chromium 158 mit SwiftShader, simulierte Zeit 4 s, fest vorgegebener Flugweg mit 205 m/s und 95 % Schub. Tag und Ausgewogen mit umgekehrtem Tiefenpuffer, sofern in der Tabelle nichts anderes steht. Die Zähler umfassen dieselben Szenendurchgänge wie die Telemetrie. Texturen laut `renderer.info.memory` nach dem Aufwärmen.

| Szene · Position X/Z in m · Höhe über Grund | Partikel | Zeichenaufrufe ohne → mit | Dreiecke ohne → mit | Texturen ohne → mit |
| --- | ---: | ---: | ---: | ---: |
| Königssee · 173750/405750 · 8 m | 79 | 139 → 140 | 509524 → 509682 | 52 → 52 |
| Börde · 79712/−81500 · 7 m | 789 | 146 → 147 | 271280 → 272858 | 54 → 54 |
| Meer · 11200/−4200 · 7 m | 349 | 163 → 164 | 319228 → 319926 | 36 → 36 |
| Börde · Abendrot · 7 m | 789 | 147 → 148 | 271280 → 272858 | 55 → 55 |
| Königssee · Performance · `?depth=log` · 8 m | 20 | 73 → 74 | 237774 → 237814 | 30 → 30 |
| Meer · mit Flügelmann · 7 m | 349 | 226 → 227 | 332978 → 333676 | 36 → 36 |

**Zusatzprobe in Chromium** – 114 Stichproben auf der Flussachse im Abstand von 100 m ergaben Wasser. Brückendeck und 61 Punkte der Startbahn blieben frei. Bei einem festen Testflug über einem Feld ergaben die Werte aus `weatherAt()` 789 Staubpartikel im Trockenen und null bei leichtem sowie vollem Regen. Über Wasser blieben es bei allen drei Regenstärken 349 Gischtpartikel.

**Grenzen** – Die Geländeabfrage folgt den Kartenrastern. Ufer und Feldränder können daher um einige Meter abweichen. Für die gesamte Fahne gilt der Regen am Flugzeug. Die Bildzeit und der Stereoeindruck auf der Quest 3 bleiben Teil von M2.

**Prüfungen** – `npm test -- --maxWorkers=2 --testTimeout=60000` (294 Tests, davon neun in `tests/lowPass.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check` bestanden. Vite meldet weiterhin das Flugzeugmodul über 850 kB.

**Browserprüfung** – `VITE_BASE_PATH=/flightsim/ npm run e2e` in Chromium 158 mit SwiftShader und verlängerten Zeitlimits. Auf `3c020c9` mit L bestanden 39 von 41 Fällen mit zwei parallelen Testprozessen. Die beiden übrigen erwarteten nach Deutschland den Freiflug und starteten stattdessen die neue Formation. K korrigierte in `f34671d` ausschließlich die Tests für den Menüumlauf und diese beiden Kartenwechsel. Alle drei geänderten Fälle bestanden im gezielten Nachlauf. Damit sind alle 41 Fälle abgedeckt.

### Paket M · Quest-Leistung

**Ergebnis** – Belastbare Messwerte von einer echten Quest 3 und danach gezielte Verbesserungen. Ziel sind 72 Hz (bzw. die gemeldete XR-Bildrate) und mindestens 95 % pünktliche Bilder (Intervall höchstens 1,5 × Sollintervall).

**Ausgangslage** – Das [Geräteprotokoll](quest-check.md) aus Paket F liegt bereit. Der Export enthält nur Bildzähler pro Sekunde und den zuletzt gespeicherten Flug. Ein p95 lässt sich daraus nicht berechnen.

- [x] **M1 Vorbereitung, ohne Gerät** – `Recorder` zählt die Bildintervalle zusätzlich in Klassen von 1 ms. Daraus p95 und Anteil im Budget im Export angeben. Mehrere Flüge speichern und gemeinsam exportieren. Vorhandene Aufzeichnungen bleiben lesbar. Das Protokoll auf eine kurze Checkliste für den Testflug kürzen.
- [ ] **M2 Messung durch Daniel** – Kurzprüfung in allen drei Profilen und 30 Minuten Dauerlauf nach Protokoll. Zusätzlich Sitzposition, Lesbarkeit, Reichweite, Haptik und Ton notieren. Export und Notizen an das Paket übergeben.
- [ ] **M3 Auswertung** – Die größten Bremsen nach Messwerten ordnen und höchstens drei davon beheben. Jede Änderung einzeln am Gerät vergleichen. Eigene Dateien erst nach M2 festlegen und mit laufenden Paketen abstimmen.

**Abnahme**

- `tests/recording.test.ts` prüft Klassengrenzen, p95 an bekannten Zahlenreihen, Pausen ohne Einfluss auf die Messung und das Lesen alter Aufzeichnungen.
- Ausgefülltes Protokoll mit Browserversion, Commit, Profil und Messwerten. SwiftShader- und IWER-Werte zählen nicht als Gerätemessung.
- Paket M ist erst nach der Messung vom Gerät abgeschlossen. Bis dahin bleibt P22 in [PROJECT_STATUS.md](../PROJECT_STATUS.md) offen.

**Abschluss M1 · Gemini** – Status `M1 integriert, M2 offen`. Basis `c541338`, reserviert mit `cea517f`, auf dem aktuellen `main` (`13d5b7e` nach Paket H) integriert und geprüft. Bei M1 entfällt ein Bildvergleich.

- **Geänderte Dateien** – `src/recording.ts`, `tests/recording.test.ts` (neu), `docs/quest-check.md` sowie je eine Zeile Verdrahtung in `src/game.ts` (`recorder.pause(value)`) und `src/main.ts` (Schaltflächentext `Flüge als JSON speichern`).
- **Messung und Format** – `Recorder` führt ein vorallokiertes `Uint32Array(101)` für 1-ms-Klassen (`0..99 ms`) und eine Sammelklasse ab `100 ms`. In `sample()` entstehen pro Bild keine neuen Objekte und es wird während des Flugs nicht gespeichert. `pause(true/false)` schließt Pausen sowie den ersten Übergangsframe nach dem Weiterfliegen aus. Pro Flug liefert `summary` neben dem Histogramm das `p95Ms` (Obergrenze der 95.-Perzentil-Klasse, begrenzt auf `100` für die Sammelklasse) und den exakt gezählten Budget-Anteil `inBudget` / `inBudgetRatio` für Intervalle `<= 1000/72 ms`.
- **Mehrere Flüge und Kompatibilität** – IndexedDB speichert unter `traces` bis zu 20 Flüge und höchstens 4 MB (gespeicherte Flugspur auf maximal 180 Stützpunkte verdichtet, während `recorder.frames` im Speicher für Desktop-Replay unverändert bleibt). Neustarts und Mehrfachflüge überschreiben vorherige Flüge nicht mehr; doppelte `save()`-Aufrufe desselben beendeten Flugs werden vermieden. Alte Einzel-Aufzeichnungen unter `last` und im bisherigen Einzel-JSON-Format bleiben lesbar und werden beim Export bzw. nächsten Speichern übernommen. Der Export schreibt `viper-telemetrie.json` im Format `version: 2`.
- **Checkliste und Skript** – [docs/quest-check.md](quest-check.md) beginnt mit einer kurzen Schritt-für-Schritt-Checkliste für den Testflug auf der Quest 3. Das Node.js-Auswertungsskript und die Exportbeschreibung sind auf `version: 2` (inklusive Altformat-Kompatibilität) umgestellt.
- **Kosten und offene Punkte** – Keine neuen Renderaufrufe, Dreiecke, Texturen oder Renderdurchgänge. Keine Messwerte von einer echten Quest 3 vorhanden; M2 (Gerätemessung durch Daniel), M3 (Optimierung nach Messwerten) und P22 in [PROJECT_STATUS.md](../PROJECT_STATUS.md) bleiben offen.

**Prüfungen** mit Node.js 22.23.5 und Google Chrome 158.0.8127.36 (SwiftShader) auf Stand `13d5b7e` + M1:

- TDD-Vorlauf: `npx vitest run tests/recording.test.ts` vor Umsetzung wie erwartet fehlgeschlagen (11 von 11 Tests rot).
- `npm test`: bestanden (48 Testdateien, 260 Tests, davon 11 in `tests/recording.test.ts` und 3 in `tests/mission.test.ts`).
- `npm run verify`: bestanden (`loadModel(f16)= true`, `trim complete`, 10-s-Geradeausflug stabil).
- `npm run validate`: bestanden (`public/f16.glb 1355416 bytes, 0 errors, 0 warnings`).
- `VITE_BASE_PATH=/flightsim/ npm run build`: bestanden (`tsc && vite build` ohne Fehler; bekannte Vite-Chunk-Warnung bei `aircraft` 856,53 kB > 850 kB).
- `npm run hangar`: bestanden.
- `npx prettier --check src/recording.ts src/game.ts src/main.ts tests/recording.test.ts`: bestanden.
- `git diff --check`: bestanden (ohne Ausgabe).
- Browserprüfungen (alle 37 Tests aus `tests/browser.spec.ts` mit `CHROMIUM_PATH=/usr/bin/google-chrome`, in drei disjunkten Läufen gegen die 10-Minuten-Befehlsgrenze):
  - `VITE_BASE_PATH=/flightsim/ CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e -- --grep-invert 'Deutschland'`: bestanden (16 / 16 in 4,8 min).
  - `VITE_BASE_PATH=/flightsim/ CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e -- --grep 'Deutschland' --grep-invert 'blick'`: bestanden (11 / 11 in 5,4 min).
  - `VITE_BASE_PATH=/flightsim/ CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e -- --grep 'Deutschland.*blick'`: bestanden (10 / 10 in 4,1 min).
- Node-Auswertungsskript aus `docs/quest-check.md` gegen Beispiel-JSON im Format `version: 2` und Altformat ausgeführt: bestanden (Tabellenausgabe und `XR gesamt` korrekt).

**Korrektur M1 · Gemini** – Status `M1 integriert, M2 offen`. Basis `6c8ceb4`, reserviert mit `51d82a8`, auf dem aktuellen `main` (`b385884` nach H, J, K und L) integriert und geprüft.

- **Geänderte Dateien** – `src/recording.ts`, `src/game.ts`, `tests/recording.test.ts`, `tests/mission.test.ts`, `docs/quest-check.md`, `docs/PARALLELPLAN.md`, `PROJECT_STATUS.md`.
- **Korrigierte Messung** – Ein Bild zählt nun als **verspätet**, wenn sein Intervall größer als das **1,5-Fache des Sollintervalls** ist (`1000 / frameRate` ms bei gemeldeter XR-Bildrate, sonst `1000 / 72` ms). Neues Ziel: mindestens **95 % pünktliche Bilder**. Damit erreicht ein gleichmäßiger 72-Hz-Lauf mit ±1 ms Streuung 100 % pünktliche Bilder statt zuvor rund 50 %, während 36 Hz (0 %) und ausgelassene Einzelbilder (z. B. jedes zehnte Bild doppelt = 90 %) sauber erfasst werden.
- **XR-Bildrate und CPU-Zeit** – Jeder Flug speichert `frameRate` (Zahl in Hz oder `null`), `frameRates` (chronologische Folge der gemeldeten Raten) und `frameRateChanged` (`true` bei Wechsel während des Flugs) sowie `frameRate` pro Sekundenfenster in `metrics[]`. Zusätzlich misst `render()` in `src/game.ts` die **reine CPU-Zeit der Renderfunktion ohne GPU-Zeit** in denselben 1-ms-Klassen (`0..99 ms` + Sammelklasse `>= 100 ms`) mit `cpuP95Ms` und `cpuHistogram`. Die Leistungsanzeige (`#stats`) nennt nun verspätete Frames (und ggf. die XR-Hz) statt `Frames > 13,89 ms`.
- **Exportversion und Altkompatibilität** – Exportformat auf `version: 3` erhöht (`defaultTargetHz: 72`, `lateMultiplier: 1.5`). Dateien aus Version 2 und ältere v1-Aufzeichnungen bleiben über `parseExport()`, `loadTraces()` und das Node-Auswertungsskript in [docs/quest-check.md](quest-check.md) lesbar; fehlende Werte (`lateFrames`, `onTimeFrames`, `onTimeRatio`, `cpuP95Ms`, `cpuHistogram`, `frameRate`) bleiben `null` und werden nicht geschätzt.
- **Angepasster Bestandstest** – In `tests/mission.test.ts` wurde das Testintervall für ein verspätetes Bild bewusst von `0,02 s` (20 ms) auf `0,025 s` (25 ms) angehoben, weil die Verspätungsgrenze bei 72 Hz bewusst von `1/72 s` (~13,89 ms) auf `1,5/72 s` (~20,83 ms) geändert wurde.
- **Kosten und offene Punkte** – Keine neuen Objekte pro Bild (zweites vorallokiertes `Uint32Array(101)` für CPU-Zeit, primitive Zahlvergleiche für `frameRate`), kein Speichern während des Flugs, keine zusätzlichen Renderaufrufe, Dreiecke oder Texturen. Keine Messwerte von einer physischen Quest 3 vorhanden; M2, M3 und P22 bleiben offen.

**Prüfungen der Korrektur** mit Node.js 22.23.5 und Google Chrome 158.0.8127.36 (SwiftShader) auf Stand `b385884` + M1-Korrektur:

- TDD-Vorlauf: `npx vitest run tests/recording.test.ts` vor Umsetzung wie erwartet fehlgeschlagen (12 von 16 Tests rot).
- `npm test`: bestanden (51 Testdateien, 299 Tests, davon 16 in `tests/recording.test.ts` und 3 in `tests/mission.test.ts`).
- `npm run verify`: bestanden (`loadModel(f16)= true`, `trim complete`, 10-s-Geradeausflug stabil).
- `npm run validate`: bestanden (`public/f16.glb 1355416 bytes, 0 errors, 0 warnings`).
- `VITE_BASE_PATH=/flightsim/ npm run build`: bestanden (`tsc && vite build` ohne Fehler; bekannte Vite-Chunk-Warnung `aircraft` 859,81 kB > 850 kB).
- `npm run hangar`: bestanden.
- `npx prettier --check src/recording.ts src/game.ts tests/recording.test.ts tests/mission.test.ts`: bestanden.
- `git diff --check`: bestanden (ohne Ausgabe).
- Browserprüfungen (alle 41 Tests aus `tests/browser.spec.ts` mit `CHROMIUM_PATH=/usr/bin/google-chrome`, in drei disjunkten Läufen):
  - `VITE_BASE_PATH=/flightsim/ CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e -- --grep 'Deutschland' --grep-invert 'blick'`: bestanden (12 / 12 in 5,7 min).
  - `VITE_BASE_PATH=/flightsim/ CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e -- --grep-invert 'Deutschland'`: bestanden (19 / 19 in 5,2 min).
  - `VITE_BASE_PATH=/flightsim/ CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e -- --grep 'Deutschland.*blick'`: bestanden (10 / 10 in 3,9 min).
- Node-Auswertungsskript aus `docs/quest-check.md` gegen Beispiel-JSON in `version: 3`, `version: 2` und Altformat v1 ausgeführt: bestanden (v3-Werte inklusive `hzGeaendert` und `cpuP95MsOhneGpu` korrekt; fehlende Felder in v2 und v1 bleiben `null`).

#### M3 · Flüssiges VR über Deutschland

**Stand** – Status **integriert, Nachmessung auf Quest 3 offen** (Gemini). Basis `77e7752`, Reservierung `4dea3d2`, TDD-Tests `f863a69`, Umsetzung und Vergleichsbilder `81e8488` auf `feature/m3-vr-germany`, zusammengeführt mit aktuellem `main` (`c1db375` inklusive Paketen G2, CP1 und CP2).

**Messwerte auf einer echten Quest 3 bei 72 Hz (M2-Zwischenstand)**

- Deutschland bei Berlin, Ausgewogen, 110 s: 61,2 % pünktliche Bilder, 95. Perzentil 30 ms, JavaScript 9 ms. Geradeaus im Schnitt 61 FPS, bei über 45° Schräglage 40 FPS und 33 verspätete Bilder pro Sekunde, bei gleicher Dreieckszahl (rund 700.000).
- Im steilen Steigflug rund 70 FPS.
- Tiefflug im Übungstal: Ultra 95,6 %, Ausgewogen 96,3 %, Performance 98,3 % pünktlich.
- Folgerung (noch nicht bewiesen): Die Kosten je Bodenpixel im Geländeshader bremsen.

**Ziel** – Mindestens 95 % pünktliche Bilder auf der Quest 3 über Deutschland, auch in Kurven, bei möglichst gleichem Aussehen (bei pixelgleichem Desktop in allen Profilen).

**Analyse der Pixelkosten im Geländeshader (nach Kosten geordnet)**

Im bisherigen WebXR-Pfad (`simple = true`: `detailedWater = 0`, `rockDetail = 0`, `gardenActive = 0`) führte **jedes** Bodenpixel unabhängig von Typ und Entfernung **20 unbedingte Texturzugriffe** aus — davon **10 auf 4×-anisotrope Texturen** (`map`, `rasterMap` ×2, `cropMap`, `natureMap` ×6), was bei Schräglage (>45°) die Texel-Bandbreite auf mobilen Tile-GPUs vervielfacht — plus ungenutzte, aber im Programm übersetzte Desktop-Zweige (`gardenMap`, `rockDetail`-Triplanar, 7-Schritt-Wasser-Raymarching mit 12 Zugriffen), 11× `dFdx`/`dFdy`/`fwidth`, ~15× `sin`/`cos` und 2× `exp` für Nachtlichter auch am Tag. Zum Vergleich: `aerial.glsl` benötigt 0 Texturzugriffe (3–4× `exp`, 1× `pow`, 2× `length`), `alpineRock.glsl` (nur Gipfel/Wasserfälle) 5× `strataMap`.

| Bodentyp (nach Kosten) | Texturzugriffe vorher (VR `full`) | Teure Rechnungen vorher (pro Pixel) | Texturzugriffe nachher (VR `lite`) | Einsparung |
| --- | ---: | --- | ---: | ---: |
| **Küste** (Nord-/Ostsee < 4,2 km) | **26** (20 + 3 `coastMap` + 3 Wasser) | Alle Feld-/Wald-/Ort-/Fels-ALU + Küstenbrandung + 2× `waveMap` + 3× `pow` Glint + `aerial` | **10–11** (2× `coastMap` + 1× `waveMap`, kein `reachMask`) | **−58 %** |
| **Wasser** (Fluss/See < 4,2 km) | **23** (20 + 2 `waveMap` + `reachMask`) | Alle ungenutzten Land-/Ort-/Fels-ALU + 3× `pow` Glint + übersetzte 7-Schritt-Spiegelung | **8–9** (1× `waveMap`, kein `reachMask`, Spiegelung wegkompiliert) | **−61 %** |
| **Fels** (Alpen < 4,2 km) | **20** (inkl. 2× `rockMap`, 6× `natureMap`) | `facetNormal` (`dFdx`/`dFdy`/`cross`/`normalize`), `wallDx`/`wallDy`, alle Feld-/Ort-ALU | **9** (1× `rockMap` nur bei `alpine > 0,001`, kein `facetNormal`) | **−55 %** |
| **Ort** (Siedlung < 4,2 km) | **20** (inkl. `yardSeed`, `occupied`) | 2× `sin` Straßennetz, 2× `cos` Rasen/Fugen, 2× `exp` + `fwidth` Nachtlichter auch am Tag | **8** Tag / **7** Nacht (prozeduraler Hash statt Textur, Gärten/Lichter gegated) | **−60 % / −65 %** |
| **Feld** (< 560 m nah / 0,56–10,3 km) | **20** (inkl. `plotMap`, 6× `natureMap`) | 11× `sin`/`cos` für Reihen/Furchen/Schwaden + `dFdx`/`dFdy` + Fels-/Ort-ALU | **9** nah / **7–8** mittel (1× `natureMap` + `soil` nur < 560 m, weich ausgeblendet) | **−55 % bis −65 %** |
| **Wald** (< 4,2 km / 4,2–10,3 km) | **20** (inkl. `fringe` aniso + `grove` + `crownShade`) | `dFdx`/`dFdy(localKm)` + alle ungenutzten Feld-/Ort-/Fels-ALU | **8** nah / **7** mittel (1× `textureLod(rasterMap, 1.5)`, kein `crownShade`) | **−60 % bis −65 %** |
| **Ferne** (> 10,3 km, Flachland) | **20** (trotz `region == 0`!) | Vollständige Nahbereichs-ALU obwohl `surface` mit 0 gewichtet verworfen wird | **4** Tag / **3** Nacht (`map`, `detailMap`, `cropMap`, tagsüber `cloudShadow`; Alpen +1) | **−80 % / −85 %** |

**Umsetzung und Schnittstellen**

- **Compile-Time-Umschaltung (`src/world/groundShader.ts`, `countryside.glsl`, `coast.glsl`, `water.glsl`)** – Zwei getrennte `MeshLambertMaterial`-Instanzen (`customProgramCacheKey`: `germany-ground-full` vs. `germany-ground-lite`) teilen dieselben Uniforms. Für `lite` wird `#define GROUND_LITE` vor dem Fragment-Shader vorangestellt; es gibt keinen per-Pixel-Uniform-Schalter zwischen den Varianten. Alle Desktop-Zweige (`gardenActive`, `gardenMap`, `rockDetail`, `plotMap`, `detailedWater`, `reliefMap`, `skylineMap`) werden für `lite` vollständig aus dem Shader herauskompiliert.
- **Übersichtlichkeit für Paket X & Desktop-Parität** – In `countryside.glsl`, `coast.glsl` und `water.glsl` steht der kompakte `#ifdef GROUND_LITE`-Block klar kommentiert oberhalb von `#else`; der gesamte bestehende Desktop-Code im `#else`-Zweig blieb **bytegleich zu `4dea3d2`** (automatisch geprüft: 18.066 / 2.090 / 7.166 Bytes). Desktop ist damit in allen Profilen (Performance, Ausgewogen, Ultra) pixelgleich.
- **Stetigkeit & Erkennbarkeit** – Feine Bodenstruktur (`soil`) blendet über `1. - smoothstep(260., 560., rangeM)` mittelwertfrei aus; `shadowTile` ist auf das 8-km-Kachelfenster mit schwarzem Rand beschränkt; Wald-, Orts-, Nachtlicht-, Fels- (`alpine > 0.001`) und Nässe-Zweige (`wetness > 0.001 && road > 0.001`) greifen exakt an ihren Masken ohne Sprung oder Flimmern (Nachtlicht-Antialiasing über `fwidth(km)`, Wasser-Mipmaps über `textureGrad`).
- **Vorab-Übersetzung & Vergleichsschalter (`src/world/germanyTerrain.ts`, `src/game.ts`, `src/recording.ts`)** – `country.precompile(renderer, scene, camera)` übersetzt vor dem Flugstart beide Varianten (`full` und `lite`) auf einem isolierten Probe-Mesh gegen die aktive Szene, damit der Wechsel in VR nicht hakt. `?ground=full` erzwingt in WebXR den bisherigen Shader; `Trace.ground` (`"lite" | "full" | null`) protokolliert die verwendete Variante im JSON-Export (`version: 3`, rückwärtskompatibel für v1/v2/v3-Altdaten), `#stats` zeigt `Boden lite`/`Boden full`. `docs/quest-check.md`, `README.md` und `PROJECT_STATUS.md` sind ergänzt. Keine Dateien von Paket G2 geändert; keine neuen Abhängigkeiten.

**WebXR-Bildvergleich und Kosten** – IWER Meta Quest 3, Profil Ausgewogen, eingefrorener Flugzustand `t = 0 s`, Chromium mit SwiftShader, 960 × 540 (im Gitter 640 × 360 je Feld, links Vorher `?ground=full`, rechts Nachher `lite`):

- **[Tag · Berlin, Börde, Schwarzwald, Königssee](images/m3-vr-day.webp)**
- **[Nacht · Berlin, Börde, Schwarzwald, Königssee](images/m3-vr-night.webp)**

| Szene (WebXR · Ausgewogen) | Draw Calls vorher → nachher | Dreiecke vorher → nachher | WebGL-Texturen vorher → nachher | Mittlere Abweichung (0–255) | Helligkeit vorher → nachher |
| --- | ---: | ---: | ---: | ---: | ---: |
| Berlin · Tag | 128 → 128 | 721.684 → 721.684 | 53 → 51 | 0,07 | 101,1 → 101,1 |
| Börde · Tag | 118 → 118 | 393.684 → 393.684 | 43 → 41 | 1,02 | 101,5 → 102,2 |
| Schwarzwald · Tag | 122 → 122 | 794.520 → 794.520 | 46 → 44 | 0,93 | 96,7 → 96,8 |
| Königssee · Tag | 114 → 114 | 656.884 → 656.884 | 46 → 44 | 1,89 | 70,4 → 70,2 |
| Berlin · Nacht | 128 → 128 | 721.428 → 721.428 | 52 → 50 | 0,04 | 43,0 → 43,0 |
| Börde · Nacht | 120 → 120 | 393.428 → 393.428 | 42 → 40 | 0,55 | 39,6 → 39,9 |
| Schwarzwald · Nacht | 122 → 122 | 794.264 → 794.264 | 45 → 43 | 0,44 | 35,7 → 35,7 |
| Königssee · Nacht | 114 → 114 | 656.628 → 656.628 | 45 → 43 | 1,02 | 28,2 → 28,1 |

Keine zusätzlichen Renderaufrufe, Dreiecke, Texturen oder Renderdurchgänge (2 ungenutzte Desktop-Texturen werden im `lite`-Pfad nicht gebunden).

**Prüfungen** (Node.js 22.23.5, Google Chrome `/usr/bin/google-chrome` mit SwiftShader)

- TDD-Vorlauf: `npx vitest run tests/groundShader.test.ts tests/recording.test.ts` vor Umsetzung rot (`groundShader` fehlt + `recording` 1 Fail); nach Umsetzung 24/24 grün.
- Gemeinsame Prüfungen auf dem zusammengeführten Stand (`c1db375` inkl. G2, CP1 und CP2):
  - `npm test -- --maxWorkers=2 --testTimeout=30000`: bestanden (70 Dateien, 537 Tests, davon 7 in `tests/groundShader.test.ts` und 17 in `tests/recording.test.ts`; G2s `tests/trainingValley.test.ts` benötigte auf dieser VM > 5 s).
  - `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build` (0 Warnungen), `npm run hangar`, `git diff --check`: alle bestanden.
  - Bytegleichheitsprüfung der Desktop-`#else`-Pfade in `countryside.glsl`, `coast.glsl`, `water.glsl` gegen `4dea3d2`: bestanden (0 Bytes Abweichung).
  - Node-Auswertungsskript aus `docs/quest-check.md` gegen Beispiel-JSON (`lite`, `full`, `null`): bestanden.
  - Playwright-Browsersuite (`VITE_BASE_PATH=/flightsim/ CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e`): 56/57 lokal in disjunkten Blöcken bestanden (inklusive neuem IWER-Test `Quest 3 mit IWER · Deutschland nutzt lite-Geländeshader, ?ground=full erzwingt full und Export nennt Variante`, erneut bestanden auf `c1db375`); `Funkverfahren` im Übungstal verpasste lokal in SwiftShader das kurze 2-s-Untertitelfenster (vollständige Suite zusätzlich in GitHub Actions auf `main` geprüft).

**Offene Punkte** – Die tatsächliche Bildrate und der Anteil pünktlicher Bilder (Ziel ≥ 95 %, auch bei >45° Schräglage über Berlin) sowie der visuelle Eindruck im Headset müssen auf einer echten Quest 3 im Vergleich `lite` vs. `?ground=full` von Daniel gemessen werden; die Wirkung auf der Quest wird ausdrücklich nicht behauptet. P22 in [PROJECT_STATUS.md](../PROJECT_STATUS.md) bleibt daher „In Umsetzung“.

### Paket N · Sound

**Ergebnis** – Die F‑16 klingt kräftig und lebendig. Du hörst, wie das Triebwerk hochläuft, der Nachbrenner zündet, die Luft in engen Kurven am Rumpf reißt und das Fahrwerk verriegelt. Innen und außen klingt es deutlich verschieden.

**Ausgangslage** – `FlightAudio` in `src/audio/index.ts` mischt vier Dauertöne mit gefiltertem Rauschen. Alle Pegel hängen nur an Drehzahl, Schub und Tempo. Außenansicht, G-Kräfte, Luftbremse, Regen und die zweite F‑16 sind nicht zu hören. Das Fahrwerk ergibt nur ein Klicken. Der Donner aus Paket J ist fertig und behält seinen Klang.

- [x] **Triebwerk** – Kurze, nahtlos wiederholte Aufnahmen für Leerlauf, hohen Schub und Nachbrenner überblenden und mit der Drehzahl in der Tonhöhe ändern. Der Nachbrenner zündet hörbar und folgt `burner()` aus `src/aircraft/exhaust.ts`, damit Ton und Flamme zusammenpassen.
- [x] **Aufnahmen** – Nur CC0, gemeinfrei oder CC BY. Quelle, Urheber, Lizenz und Bearbeitung unter `public/licenses/` festhalten. Zusammen höchstens 1,5 MB. Erst nach dem Start des Tons laden, bis dahin und bei Ladefehlern klingt das erzeugte Triebwerk weiter. Findet sich keine passende Aufnahme, das Triebwerk im Code verbessern und das im Bericht nennen.
- [x] **Innen und außen** – Im Cockpit gedämpft, mit Lüftung und Rauschen an der Haube. In der Außenansicht lauter und abhängig vom Blickwinkel, vorn mehr Pfeifen, hinten mehr Grollen. Der Wechsel dauert etwa 0,2 s und knackt nicht.
- [x] **Flugmanöver** – Luftrauschen wächst mit Staudruck statt nur mit Tempo. Ab etwa 5 g und bei großem Anstellwinkel kommt ein tiefes Rütteln dazu, die ausgefahrene Luftbremse rauscht.
- [x] **Mechanik** – Fahrwerk läuft hörbar, solange sich `gearPosition` bewegt, und rastet am Ende ein. Aufsetzen mit Reifenquietschen je nach Sinkrate. Rollgeräusch folgt dem Tempo, Bremsen sind zu hören.
- [x] **Umgebung** – Regen prasselt je nach Regenstärke auf die Haube und hört mit dem sichtbaren Regen auf. Die zweite F‑16 aus Paket K klingt aus ihrer Richtung und wird mit der Entfernung leiser.
- [x] **Warnungen** – Ein klarer Ton für Strömungsabriss und die Ansage „Pull up“, wenn bei gleichbleibendem Flugweg in wenigen Sekunden Bodenkontakt droht. Kein Alarm bei ausgefahrenem Fahrwerk im normalen Landeanflug. Die Ansage als Aufnahme mit freier Lizenz oder im Code erzeugen, nicht über die Sprachausgabe des Browsers, weil Pause und Lautstärke dort nicht greifen.
- [x] **Mischung** – Warnungen bleiben über Triebwerk und Donner verständlich, nichts übersteuert. Lautstärke, Stummschaltung, Pause und Wiederholung gelten für alle Geräusche. Nach Neustart oder Sprung in der Wiederholung läuft kein altes Geräusch weiter.

**Schreibbereich** – Die Pegel in einer reinen Funktion aus `FlightState` und Umgebung berechnen, getrennt von Web Audio. In `src/game.ts` nur Ansicht, Regenstärke, Höhe über Grund und Position der zweiten F‑16 an `audio.update()` übergeben. L und M ändern dieselbe Datei, deshalb vor dem Push `main` übernehmen.

**Kosten** – Keine neuen Objekte pro Bild. Dauergeräusche einmal anlegen und nur ihre Pegel ändern, höchstens 24 gleichzeitige Quellen. Größe des Downloads und Rechenzeit von `audio.update()` vorher und nachher angeben.

**Abnahme**

- `tests/audio.test.ts` prüft die Pegel für Leerlauf, Vollschub und Nachbrenner, den Unterschied zwischen innen und außen, Rütteln nur bei hoher Last, Fahrwerk nur während der Bewegung, Bodenwarnung im Sturzflug und keine Warnung im Landeanflug.
- Ein Browsertest prüft Start, Pause, Stummschaltung und Ansichtswechsel ohne Seitenfehler, zusätzlich einen Flug mit blockierten Audiodateien.
- Das gemischte Signal für Leerlauf, Vollschub, enge Kurve und Landung in Chromium als Datei ausgeben. Spitzenpegel unter 0 dBFS, kein hörbarer Sprung an den Schleifenenden. Die vier Hörproben übergeben, aber nicht einchecken.
- **Hörtest durch Daniel** am Desktop und auf der Quest 3. Bis dahin bleibt P14 in [PROJECT_STATUS.md](../PROJECT_STATUS.md) offen.

**Abschluss N · Claude** – Basis `0a287f8`, reserviert mit `b385884`, umgesetzt mit `c3cdff5` und `4f109e2`, geprüft auf dem gemeinsamen Stand `9e54013` mit der Korrektur von M1.

- **Aufnahmen** – Der Leerlauf stammt von einer belgischen F-16, hoher Schub und Nachbrenner von einer F-4 Phantom, beide CC0 von Freesound. Eine passende freie Aufnahme einer F-16 mit gleichmäßigem Vollschub fand sich nicht. Quellen und Bearbeitung stehen in [engine-sounds.txt](../public/licenses/engine-sounds.txt), `tools/engine-loops.mjs` schneidet die Schleifen. Bis zum Laden und bei Ladefehlern spielt das erzeugte Triebwerk aus `src/audio/synth.ts`.
- **Ansage** – „Pull up, pull up“ ist mit der freien Sprachsynthese CMU Flite erzeugt ([Lizenz](../public/licenses/flite.txt)). Ohne die Datei ertönt ein erzeugter Warnton.
- **Pegel** – `flightLevels()` und `flightEvents()` in `src/audio/levels.ts` kommen ohne Web Audio aus. `src/audio/index.ts` setzt sie in Klang um. Außen ist es bei Vollschub rund 3 dB lauter als innen, oberhalb von 2 kHz deutlich mehr.
- **Warnungen** – Der Strömungsabriss meldet sich ab 22,5° Anstellwinkel oder unter 48 m/s in der Luft. „Pull up“ kommt, wenn der gerade Flugweg in höchstens 4 s den Boden trifft, auch vor ansteigendem Gelände. Mit ausgefahrenem Fahrwerk gilt das erst ab 10 m/s Sinkrate. Der Anflug in JSBSim bis zum Stillstand und die Demo im Tal lösen keinen Alarm aus. Alle anderen Geräusche treten bei einer Warnung zurück.
- **Wiederholung** – Sie hat jetzt Ton. Bei Neustart und Zeitsprung enden alle kurzen Geräusche. Wird der Tab während der Wiederholung verdeckt, endet sie, damit der Ton nicht weiterläuft.
- **Abweichungen vom Plan** – `audio.update()` erhält statt der Höhe über Grund die Geländeabfrage, sonst bliebe ansteigendes Gelände unbemerkt. Hinzu kommt der Wert von `burner()`, weil `exhaust.ts` sonst Three.js in das Startpaket zöge. Ob die Radbremse greift, ergibt sich aus der Verzögerung. So ist sie auch in der Wiederholung zu hören.
- **Weitere Dateien** – Verdrahtung in `src/game.ts` und `src/main.ts`. `src/aircraft/wingman.ts` gibt die Position der zweiten F-16 heraus. Zwei neue Fälle in `tests/browser.spec.ts`. `tools/sound.mjs` erzeugt die Hörproben.

**Hörproben** – `CHROMIUM_PATH=… node tools/sound.mjs` lässt JSBSim vier Szenen fliegen und gibt den Mix in Chromium aus, bei voller Lautstärke:

| Szene | Dauer | Spitze | Mittel |
| --- | ---: | ---: | ---: |
| Leerlauf, nach 6 s von innen nach außen (`leerlauf.wav`) | 12 s | −11,4 dBFS | −24,4 dBFS |
| Vollschub mit Nachbrenner, nach 16 s nach außen (`vollschub.wav`) | 24 s | −2,5 dBFS | −14,5 dBFS |
| Enge Kurve, nach 14 s nach außen (`kurve.wav`) | 22 s | −3,4 dBFS | −16,9 dBFS |
| Landung im Cockpit (`landung.wav`) | 34 s | −4,1 dBFS | −20,7 dBFS |

Im Ausgang begrenzt eine Kennlinie jeden Wert auf unter −0,2 dBFS. An den Schleifenenden der drei Aufnahmen ist in Chromium kein Sprung messbar. Eine Spracherkennung (PocketSphinx, 15 Cockpit-Ansagen zur Auswahl) verstand „Pull up“ vor dem Einbau der Aufnahmen im vollen Nachbrenner innen und außen.

**Kosten** – Vorher und nachher in Chromium auf demselben Rechner:

| Messwert | Vorher | Nachher |
| --- | ---: | ---: |
| `audio.update()` pro Bild | 9 bis 12,5 µs | 3 µs |
| Erzeugen der Klänge beim ersten Start | 105 bis 156 ms | 261 bis 284 ms |
| Audiodateien | 0 kB | 253 kB |
| Dauergeräusche | 5 Quellen | 12 Quellen, insgesamt höchstens 24 |

Pro Bild entstehen im Audiomodul keine neuen Objekte und keine Knoten.

**Grenzen** – Ich habe den Ton nur gemessen, nicht gehört. Der Hörtest am Desktop und auf der Quest 3 steht aus, ebenso die Dauer des ersten Starts auf der Quest. P14 bleibt deshalb offen. Donner aus 500 m hebt den Pegel im Cockpit um 13 dB, aus 3,5 km um 11,5 dB und aus 10 km um 4 dB. Er tritt damit stärker hervor als nach Paket J, sein Klang ist unverändert. Ein Absturz beendet die Mission sofort, der Aufschlag ist daher nur in der Wiederholung zu hören.

**Prüfungen** – `npm test` (332 Tests, davon 33 in `tests/audio.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check` bestanden. `npm run e2e -- --trace off` bestand mit 43 von 43 Fällen. Danach kam auf `main` nur `c937f62` mit Änderungen an Plan und Projektstand hinzu. Vite meldet weiterhin das Flugzeugmodul über 850 kB.

### Paket Q · Flugphysik-Feinschliff

**Ergebnis** – Die F‑16 wird in großer Höhe und im Tiefflug nicht mehr unrealistisch schnell, zieht kräftig bis etwa 9 g und fliegt länger mit einer Tankfüllung. Turbulenz und ein Grauschleier bei hoher Last machen den Flug lebendiger.

**Ausgangslage** – Gemessen auf `3b026bb` mit JSBSim-WASM bei 120 Hz im Deutschlandflug ohne Flughilfe, Start mit 205 m/s:

| Flug | Heute | Ziel |
| --- | --- | --- |
| Waagerecht in 1.000 m, Vollschub | Mach 1,46 | Mach 1,15 bis 1,25 |
| Waagerecht in 11.000 m, Vollschub | Mach 2,69 | Mach 1,9 bis 2,1 |
| Voll ziehen aus Mach 1,34 in 3.000 m | 10,5 g | höchstens 9,3 g |
| Voll ziehen mit rund 220 m/s in 3.100 m | 5,1 g | mindestens 6 g |
| Dauernachbrenner in 1.000 m bis zum leeren Tank | etwas unter 3 min | mindestens 6 min |
| Schub weg und voll ziehen | reißt ab und fängt sich von selbst | bleibt so |

Das Modell startet mit 3.000 lb Kraftstoff bei 6.972 lb Fassungsvermögen der beiden internen Tanks. `FlightState.fuel` teilt fest durch 3.000. Nach dem Leerfliegen zeigte die Drehzahl zeitweise 135 %. Der Steuerweg am Höhenruder ist in `model.ts` auf 68 % begrenzt. Wind und Turbulenz gibt es nicht.

- [x] **Tempo** – Höchstgeschwindigkeit über Widerstand oder Schubtabellen nach Mach und Höhe anpassen. Keine harte Grenze und kein Eingriff in die Position. Start, Steigen und Beschleunigen sollen sich bis Mach 0,9 kaum ändern.
- [x] **Lastgrenze** – Der Steuerbefehl wird vor 9 g weich begrenzt, bei mittlerem Tempo steht mehr Ruderweg zur Verfügung. Negative Last bis etwa −3 g. Feine Eingaben bleiben so sanft wie bisher.
- [x] **Kraftstoff** – Interne Tanks voll beginnen, Anzeige und Warnung auf die neue Füllmenge beziehen. Wird der Jet durch das Gewicht spürbar träge, mit weniger Füllung starten und den Verbrauch anpassen. Die Zielzeit gilt weiter. Drehzahl mit leerem Tank korrigieren.
- [x] **Turbulenz** – Böen über die Windwerte von JSBSim einspeisen, stetig und mit festem Seed aus Position und Simulationszeit berechnet. Ruhig in großer Höhe, leicht im Tiefflug über Bergen, stärker in den Fronten aus Paket H und im Gewitter aus Paket J. Am Boden und im Landetraining aus. Eine Einstellung schaltet sie ab, in VR ist sie schwächer voreingestellt.
- [x] **Grauschleier** – Bei anhaltend hoher Last wird der Bildrand grau und dunkel, kurz danach klärt sich die Sicht. Er setzt erst nach ein bis zwei Sekunden über etwa 7 g ein, nimmt nie die ganze Sicht und lässt sich abschalten. Der Verlauf folgt der Flugaufzeichnung und stimmt auch nach einem Sprung in der Wiederholung. Keine zusätzlichen Renderdurchgänge, in WebXR für beide Augen.

**Nicht ändern** – Gewicht und Widerstand von Außenlasten gehören nicht zu diesem Paket. `src/audio/` gehört N, die Waffen gehören R.

**Kosten** – Kosten von `model.step()` vorher und nachher angeben. Keine neuen Objekte pro Bild. Höchstens ein zusätzlicher Renderaufruf für den Grauschleier, und nur solange er sichtbar ist.

**Abnahme**

- `tests/envelope.test.ts` fliegt alle Zeilen der Tabelle mit dem echten JSBSim-Modell. Dazu kommen ein Looping ab 1.000 m über Grund und 400 kt, ein Start und eine Landung.
- `tests/turbulence.test.ts` prüft gleiche Böen bei gleicher Zeit und Position, stetigen Verlauf, Grenzen der Stärke und Ruhe am Boden.
- Die Tests in `tests/roll.test.ts`, `tests/simulation.test.ts` und `tests/valley-flight.test.ts` bestehen weiter. Die Demo durchfliegt alle Ringe. Angepasste Grenzwerte einzeln begründen.
- README und [ARCHITECTURE.md](ARCHITECTURE.md) nennen die geänderten Modellannahmen. Bilder des Grauschleiers aus dem Cockpit am Desktop und in emuliertem WebXR.
- **Probeflug durch Daniel**: Kurven, Looping, Flug durch ein Gewitter und Landung. Danach wird das Gefühl bei Bedarf nachgestellt.

#### Übergabe Q · Codex

- **Stand** – Basis `f49b6d8`, Reservierung `e20e57e`, Tests `9d69ad0`, Umsetzung `2db3cb8`. Daniels Probeflug für Kurven, Looping, Gewitter und Landung steht aus.
- **Änderungen** – `public/jsbsim/{f16,F110-GE-129}.xml` und `src/simulation/model.ts` ändern Wellenwiderstand, Verbrauch und Höhenruderbefehl. Mit 6.972 lb erreichte der Jet bei 220 m/s nur 5,91 g und hielt bei z = 1.530 m außerhalb der bisherigen Landegrenze. Daher 3.800 lb Startfüllung und ein spezifischer Nachbrennerverbrauch von 1,10 lb/(lbf·h). Die Anzeige nutzt die Startmenge, N2 bleibt bei höchstens 100 %. Keine Änderung an Außenlasten oder bestehenden Testgrenzen.
- **Schnittstellen** – `src/contracts.ts`, `main.ts`, `game.ts` und `simulation/worker.ts` verbinden die Einstellungen mit `simulation/turbulence.ts` und `render/gVision.ts`. Die optionalen Eingabefelder heißen `turbulence` und `weather`. Das Aufzeichnungsformat bleibt gleich. Die Demo fliegt mit ihren bisherigen Steuereingaben ohne Böen.
- **Messflug** – `tests/envelope.test.ts` verwendet JSBSim-WASM bei 120 Hz auf einer ebenen Deutschlandkarte. Ein Testpilot hält die Höhe mit normalen Steuereingaben ohne Flughilfe. Nach 180 s ab 205 m/s bei Vollschub ergeben sich Mach 1,184 in 1.000 m und Mach 2,014 in 11.000 m. Der Tank ist nach 402 s leer. Voll ziehen ergibt 8,53 g bei 438 m/s in 3.000 m und 6,21 g bei 220 m/s in 3.100 m, Drücken −2,75 g beim schnellen Eintritt. Der schnelle Versuch beginnt ungetrimmt, weil der Schub bei dieser Geschwindigkeit keinen stationären Horizontalflug zulässt. Abriss und Erholung, Looping aus 400 kt, Start und Landung bestanden.
- **Kosten** – `model.step()` vor und nach Q im Median 37,2 und 35,9 µs auf derselben Cloud-CPU. Drei Vergleichsläufe pro Stand mit je 1.200 Schritten zum Warmlaufen und 12.000 Messschritten bei 42 % Schub über der ebenen Deutschlandkarte, nachher mit wechselhaftem Wetter und Böen. Die Bereiche überlappen, daraus folgt kein gesicherter Geschwindigkeitsgewinn.
- **Bildvergleich** – Freiflug aus dem Cockpit bei Tag, Performance, Chromium 800 × 540. Pro Paar derselbe eingefrorene Flugzustand mit ausgeschaltetem und für den Bildvergleich auf volle Stärke gesetztem Schleier. `tests/turbulence.test.ts` prüft den zeitlichen Verlauf einschließlich Rücksprung sowie das Böenfeld. Kein zusätzlicher Renderdurchgang. IWER emuliert die Quest 3, eine Messung am Gerät steht aus.

| Ansicht und Simulationszeit | Ohne | Mit | Zeichenaufrufe | Dreiecke | Texturen |
| --- | --- | --- | --- | --- | --- |
| Desktop, 0 s | [klar](images/q-desktop-0.jpg) | [Schleier](images/q-desktop-1.jpg) | 68 → 69 | 238.142 → 238.144 | 37 → 37 |
| WebXR stereo, 0 s | [klar](images/q-xr-0.jpg) | [Schleier](images/q-xr-1.jpg) | 140 → 141 | 473.296 → 473.298 | 36 → 36 |

**Prüfungen** – Gemeinsamer Stand `cfaefab` mit `main` bis `56b6f95`. `npm test` bestand mit 381 Tests in 57 Dateien, darunter Rollen, Landung und die Demo durch alle sechs Ringe. `npm run verify`, `npm run validate` (0 Fehler, 0 Warnungen), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check` bestanden. `VITE_BASE_PATH=/flightsim/ npm run e2e` bestand mit 49 Tests im installierten Chromium. Nach der reinen Planänderung für P bestätigte `diff -qr` den bytegleichen Neubau.

### Paket R · Waffen-Grundlage

**Ergebnis** – In der neuen Mission **Schießplatz** bekämpfst du Ziele am Boden und Zieldrohnen in der Luft mit Bordkanone und AIM‑9X. Leuchtspur, Raketenstart, Rauchspur und Explosionen sehen gut aus. Das Waffensystem ist so gebaut, dass Mk 82, AIM‑120 und AGM‑65 später als weitere Waffen dazukommen.

**Ausgangslage** – Es gibt weder Waffen noch Ziele. Am Flugzeugmodell sind nur die leeren Schienen an den Flügelspitzen vorhanden, erzeugt in `tools/aircraft.py`. **Leertaste** und **X** sind am Desktop nicht belegt. Auf der Quest bedienen die Trigger bisher nur Schalter, auf die der Zeigestrahl trifft. Die Wiederholung kennt nur `FlightState`.

- [x] **R1 System** – Ein reines Modul in `src/weapons/` rechnet Waffenzustand, Geschosse, Flugkörper, Ziele und Treffer mit festem Zeitschritt aus Flugzustand und Eingaben. Darstellung getrennt davon. Jede Waffe beschreibt Vorrat, Abschuss, Flug und Wirkung über dieselbe Schnittstelle.
- [x] Ein eigenes Ereignisprotokoll hält Auswahl, Schüsse, Treffer und Zerstörung mit Simulationszeit fest. Daraus entsteht in der Wiederholung dieselbe Szene, auch nach einem Sprung zurück. `FlightState` und das Speicherformat in `src/recording.ts` bleiben gleich.
- [x] **R2 Bedienung** – **Leertaste** feuert, **X** wechselt die Waffe. Dazu Knöpfe für Touchgeräte. Auf der Quest feuert der rechte Trigger und der linke wechselt die Waffe. Trifft der Strahl beim Drücken einen Schalter, bedient der Trigger wie bisher nur diesen Schalter. Gefeuert wird nur im Flug, nicht am Boden, in der Pause oder der Wiederholung. Waffen gibt es im Schießplatz und nach Einschalten in den Einstellungen im Freiflug des Trainingsgebiets.
- [x] **R3 Kanone** – Kurze Feuerstöße mit Leuchtspur aus der linken Rumpfseite, 510 Schuss Vorrat, Mündungsfeuer und Staub beim Einschlag am Boden. Das HUD zeigt einen Zielkreis mit Vorhalt. Trefferprüfung entlang der Strecke zwischen zwei Zeitschritten, damit schnelle Geschosse nichts überspringen.
- [x] **R4 AIM‑9X** – Zwei sichtbare Flugkörper an den Flügelspitzen. Ein Ziel im vorderen Sichtbereich wird nach kurzer Zeit automatisch erfasst, das HUD zeigt Markierung, Entfernung und Schussfreigabe. Nach dem Start fliegt die Rakete mit begrenzter Kurvenlast zum Ziel, zieht Rauch und verglüht, wenn sie es verfehlt. Spielbar vereinfacht, keine genauen Leistungsdaten nötig. Die Schiene ist danach leer.
- [x] **R5 Ziele und Wertung** – Bodenziele als alte Panzerfahrzeuge und Container auf einem abgegrenzten Platz im Trainingsgebiet, abseits von Flugplatz, Dorf und Brücke. Drei Zieldrohnen fliegen feste Bahnen als Funktion der Zeit. Die Mission endet nach allen Zielen oder nach fünf Minuten. Gewertet werden Treffer, Zeit und Munition mit 0 bis 100 Punkten.
- [x] **R6 Wirkung** – Explosion mit Blitz, Feuer, Trümmern und abziehendem Rauch. Getroffene Ziele bleiben zerstört. Nach einem Neustart steht alles wieder. Gebäude und ziviler Verkehr reagieren nicht auf Treffer.
- [x] **Anzeige** – Gewählte Waffe und Vorrat am HUD, am Desktop zusätzlich in der Hinweiszeile und in VR im Hinweisfeld. Die Mission kommt ans Ende der Liste, damit Nummern und Bestwerte erhalten bleiben. Eigenes Kartenbild, Menü im Quer- und Hochformat prüfen und die Anzahl in den Browsertests anpassen.

**Nicht ändern** – Keine Ziele in Deutschland, keine Gegner, die zurückschießen, keine Radaranzeige. Mk 82, AIM‑120, AGM‑65 und Täuschkörper folgen in eigenen Paketen. Flugphysik gehört Q, `src/audio/` gehört N. Für Schüsse, Start und Explosionen nur Ereignisse bereitstellen. Die Töne kommen nach N dazu.

**Kosten** – Geschosse, Partikel und Trümmer mit festen Obergrenzen einmal anlegen und instanziert zeichnen, keine neuen Objekte pro Bild. Höchstens acht zusätzliche Renderaufrufe im Gefecht und keine bei ausgeschalteten Waffen. Modelle im Code erzeugen oder nur unter CC0 übernehmen und die Quelle unter `public/licenses/` nennen. Performance und WebXR mit weniger Partikeln und ohne zusätzliche Lichtquellen.

**Abnahme**

- `tests/weapons.test.ts` prüft Flugbahn und Vorrat der Kanone, Treffer bei hoher Geschwindigkeit, Erfassung und Verlust des Ziels, Treffer und Fehlschuss der AIM‑9X, gleiche Ergebnisse bei 30, 72 und 120 Bildern pro Sekunde, Neustart, Wertung und denselben Ablauf beim Zurückspulen.
- Ein Browsertest startet den Schießplatz, wechselt die Waffe, feuert und prüft Vorrat, Hinweistext, Pause und Wiederholung. Ein Test mit IWER prüft, dass der Trigger am Schalter nicht feuert.
- Bilder von Kanone, Raketenstart und Explosion aus Cockpit und Außenansicht bei Tag und Nacht. Renderkosten für alle drei Profile.
- **Probeflug durch Daniel** am Desktop und auf der Quest 3.

**Abschluss R · Gemini** – Basis `981c70c`, reserviert mit `babb16a`, zusammengeführt mit aktuellem `main` (`5cb9253` inklusive Paket S). Status: **integriert, Probeflug offen**.

- **Kernmodul (`src/weapons/`)** – `types.ts`, `catalog.ts`, `ballistics.ts` und `index.ts` laufen komplett ohne Three.js im festen 120-Hz-Takt (`WEAPON_DT = 1/120 s`), sodass 30, 72 und 120 FPS identische Ergebnisse liefern. `WeaponSpec` beschreibt Vorrat, Aufhängungspunkte, Suchkopf, Ballistik, Flugdynamik und Wirkung über eine einheitliche Schnittstelle für spätere Erweiterungen (Mk 82, AIM‑120, AGM‑65). `WeaponSystem.snapshotAt(time)` rekonstruiert aus dem Ereignisprotokoll (`select`, `fire`, `hit`, `destroy`, `impact`) und den gespeicherten Raketenbahnen jeden Zustand zustandslos für die Anzeige-Uhr (`src/render/motion.ts`) und für das Zurückspulen in der Wiederholung. `FlightState` und `src/recording.ts` bleiben unverändert; `drainAudioEvents()` stellt Ereignisse für Schuss, Start, Einschlag und Explosion bereit.
- **Kanone und AIM‑9X** – Die 20-mm-Bordkanone feuert mit 510 Schuss und 60 Schuss/s aus der linken Rumpfseite `(-0.98, 0.24, -2.25)`, mit analytischer Ballistik (Schwerkraft + Luftwiderstand), Strecken-Kugel-Schnitt gegen Überspringen, Bodeneinschlag-Staub und LCOS/CCIP-Zielkreis mit Vorhalt im HUD (`src/cockpit/displays.ts`). Die beiden AIM‑9X sitzen sichtbar an den Flügelspitzen (`±4.95, -0.013, 1.85`), erfassen Ziele im 24°-Kegel nach 0,6 s automatisch (HUD zeigt Suchkreis, Zielraute, Entfernung und `SHOOT`), lenken per Proportionalnavigation mit 24 g Kurvenlast und 65°-Suchkopfgrenze, ziehen eine Rauchspur, verglühen bei Fehlschuss nach 11 s und leeren die jeweilige Schiene.
- **Schießplatz (`src/missions/range.ts`, `src/missions/index.ts`)** – Zehnte Mission am Ende der Liste (`rangeId = 9`, Bestwertschlüssel `viper.best.9`, alte Schlüssel `0..8` unverändert) ab `spawn: 'valley'`. Der abgegrenzte Schießplatz liegt auf dem ebenen, baumfreien Talboden bei `x = -215, z = -3320` (Höhe 20,0 m, mindestens 93 m zum nächsten Baum, abseits von Fluss, Straße, Flugplatz, Dorf und Brücke) mit 3 alten Panzerfahrzeugen, 3 Containern und 8 Randmarkierungen sowie 3 Zieldrohnen auf deterministischen Bahnen (`> 290 m` AGL über 5 Minuten). Wertung 0–100 aus Treffern (70), Restzeit (15) und Restmunition (15).
- **Bedienung, HUD, XR und Darstellung** – Desktop: **Leertaste** feuert (gepuffert über `fireQueued`, damit auch kurze Tipps zwischen Worker-Ticks nicht verloren gehen), **X** wechselt die Waffe; Touch: `#weapon` und `#fire` in `index.html`; WebXR (`src/xr/index.ts`): rechter Trigger feuert und linker wechselt die Waffe, beides gesperrt sobald der Strahl beim Drücken auf einen Cockpitschalter oder das Pausenmenü trifft. Einstellung **Waffen · Freiflug (Trainingsgebiet)** in `src/main.ts` schaltet Waffen im Freiflug zu. `src/weapons/visuals.ts` erzeugt alle Modelle und Texturen prozedural und zeichnet sie instanziert ohne Objektallokationen pro Bild und ohne zusätzliche Lichtquellen zur Zeit des angezeigten Flugzustands `s` aus `motion.ts`. `src/simulation/`, `public/jsbsim/` und `src/audio/` blieben unberührt.

**[Bildvergleich](images/waffen.webp)** (3 × 4 Raster: Zeilen Kanone, AIM‑9X-Start und Explosion; Spalten Tag Cockpit, Tag außen, Nacht Cockpit, Nacht außen; Ausgewogen, Chromium mit SwiftShader, 960 × 540 auf 480 × 270 verkleinert) sowie das **[Missionskartenbild](images/range-card.webp)** (Abendrot, Außenansicht beim AIM‑9X-Start).

**Renderkosten** in derselben Außenansicht bei Tag (Waffen aus → aktiv im Gefecht, gemessen im selben Renderdurchgang, 0 zusätzliche Renderdurchgänge, 0 zusätzliche Lichtquellen; `createWeaponVisuals` legt einmalig 2 prozedurale 64×64-Partikeltexturen an):

| Profil | Waffen aus (Aufrufe / Dreiecke) | Kanone (+Aufrufe / +Dreiecke) | AIM‑9X (+Aufrufe / +Dreiecke) | Explosion (+Aufrufe / +Dreiecke) |
| --- | ---: | ---: | ---: | ---: |
| Performance | 78 / 107.992 | +7 (85) / +4.266 | +7 (85) / +3.382 | +7 (85) / +1.768 |
| Ausgewogen | 78 / 230.736 | +7 (85) / +5.626 | +7 (85) / +4.814 | +7 (85) / +2.226 |
| Ultra | 78 / 278.060 | +7 (85) / +8.634 | +7 (85) / +7.834 | +7 (85) / +2.226 |

Maximal 8 instanzierte Zeichenaufrufe im Vollgefecht, 0 bei ausgeschalteten Waffen; reduzierte Partikelobergrenzen in Performance und WebXR (48 Feuer, 96 Rauch/Staub, 32 Trümmer statt 140 / 320 / 96).

**Grenzen und offene Punkte** – Keine Waffentöne (folgen im Anschluss an Paket N über `drainAudioEvents()`). Probeflug und Stereoeindruck am Desktop und auf einer echten Quest 3 durch Daniel stehen aus.

**Prüfungen** mit Node.js 22.23.5 und Google Chrome (SwiftShader):

- TDD-Vorlauf: `npx vitest run tests/weapons.test.ts` vor Implementierung fehlgeschlagen; danach 14/14 grün.
- `npm test` auf dem gemeinsamen Stand mit Paket S (`5cb9253`): bestanden (55 Testdateien, 366 Tests, davon 14 in `tests/weapons.test.ts`).
- `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build` (bekannte Vite-Warnung `aircraft` 862,96 kB > 850 kB), `npm run hangar`, `git diff --check`: alle bestanden.
- Vollständige Playwright-Browsersuite vor dem Merge mit Paket S: 46/46 bestanden in drei disjunkten Läufen (`24 + 12 + 10`). Nach dem Merge mit Paket S (`5cb9253`): alle 7 betroffenen und neuen Browser-/IWER-Fälle (`Missionen, Audio`, `Neuzentrierung`, `Cockpitgröße, Sitz und Zeigestrahl`, `Formation`, `Schießplatz`, `Waffen · Freiflug`, `Trigger am Schalter`) bestanden (7/7).


### Paket S · Cockpitgröße in VR

**Ergebnis** – Im Headset wirkt das Cockpit so groß wie ein echtes. Größe und Sitzposition lassen sich einstellen. Am Bildschirm bleibt alles wie es ist.

**Ausgangslage** – Die Tafel ist 1,07 m breit und 0,665 m vom Auge entfernt, ein MFD-Bild rund 0,25 m breit. Im Stereobild wirkt das viel zu groß, und man sitzt gefühlt zu weit hinten. Der Ursprung von `cockpit.root` ist der Augenpunkt.

- [x] `cockpit.root` in WebXR gleichmäßig um den Augenpunkt skalieren, Standard 75 %. Einstellung **Quest · Cockpitgröße** von 60 bis 100 %.
- [x] Einstellungen **Quest · Sitz vor/zurück** und **Quest · Sitzhöhe**, je ±15 cm.
- [x] HUD, Haube, Regentropfen, Lichtshader, Sonnenschatten, Hinweisfeld, Pausenmenü, Schnittebene und Zeigestrahl bei jedem Faktor richtig.
- [x] Am Ende der VR-Sitzung wieder Faktor 1.

**Abnahme** – `tests/xrFit.test.ts`, Browsertests mit IWER und Bildprobe, Bilder beider Augen vorher und nachher. Der Eindruck auf der Quest 3 bleibt bei Daniel.

**Abschluss S · Claude** – Basis `babb16a`, reserviert mit `f3411e6`, umgesetzt mit [`d4917a2`](https://github.com/CrazyViperPilot/flightsim/commit/d4917a2).

**[Bildvergleich](images/cockpit-vr.webp)** mit beiden Augen, oben volle Größe, unten 75 %. Freiflug im Trainingsgebiet, IWER mit Quest-3-Profil, Kopf 19° nach unten geneigt, 16 s nach dem Start, Chromium mit SwiftShader, 600 × 660 Pixel je Auge. Die Blickwinkel sind in jedem Auge gleich. Kleiner wirkt das Cockpit durch den Versatz zwischen den Augenbildern. Am MFD sind es 37 statt 27 Pixel, bei den Controllern unverändert 56, bei den Bergen 0.

- **Sitz** – Die Einstellungen verschieben das Cockpit gegen den Kopf. Rig, Landschaft, Horizont und die zentrierten Controller bleiben stehen, deshalb gilt die Einstellung auch nach dem Zentrieren mit Y. Der Schleudersitz wandert mit dem Piloten. Ohne das lag seine Lehne bei zurückgesetztem Sitz vor den Augen und verdeckte die ganze Tafel. Die Pedale bleiben stehen.
- **Griff am Sitz** – Bei 60 % mit dem Sitz ganz vorn und oben liegt der Auslösegriff zwischen den Knien vor den mittleren Instrumenten. Beide MFDs und das HUD bleiben frei.
- **Hinweisfeld** – Es war bisher ganz hinter dem Typenschild der Blende verborgen. Jetzt liegt es 22 mm weiter vorn und wird mit dem Cockpit skaliert.
- **Pausenmenü** – Es rückt um denselben Faktor näher und behält seine sichtbare Größe. Der Sitzversatz verschiebt es nicht.
- **Nachtrag Pausenmenü** – Wolken, Haube und HUD wurden über die Beschriftung gezeichnet, auch schon vor diesem Paket. Das Menümaterial läuft jetzt im transparenten Durchgang und liegt in beiden Augen obenauf. Ein Browsertest mit IWER prüft die Lücken zwischen den Schaltflächen.
- **Zeigestrahl und Greifen** – Die Treffer folgen der sichtbaren Lage der Schalter. Controller und Greifsteuerung sind unverändert.
- **Geprüft ohne Änderung** – HUD, Haube, Reflexionen und Regentropfen rechnen in Einheiten des Cockpits oder nur mit Richtungen. Sonnenschatten gibt es in WebXR nicht. Die nahe Schnittebene bleibt bei 5 cm, nach vorn kommt dem Auge auch bei 60 % nichts näher als rund 10 cm. Das Instrumentenglas rechnet die Himmelsrichtung mit dem Faktor mit, sichtbar ist das aus keiner Sitzposition.
- **Geändert** – Der Lack hat den Lichtvektor mit dem Faktor multipliziert. Bei tiefer Sonne wich bei 60 % rund ein Drittel der Pixel leicht ab.
- **Weitere Dateien** – Verdrahtung in `src/game.ts`, `src/main.ts` und `src/ui/style.css`, eine Gruppe für das Menü in `src/xr/index.ts`, `moveSeat` in `src/cockpit/index.ts`, Pedale als eigene Funktion in `src/cockpit/seat.ts`, eine Zeile in `src/cockpit/finish.ts`.

**Kosten** – In derselben VR-Szene vorher und nachher 160 Renderaufrufe in den Profilen Performance und Ausgewogen, Dreiecke 487.452 → 487.448 und 754.308 → 754.304. Keine neuen Texturen und keine neuen Objekte pro Bild. Beim Sitzungsstart und -ende werden die Puffer mit den Sitzteilen einmal neu übertragen, wenn der Sitz verstellt ist. Am Desktop und im Hangar ist das Bild gleich, vier Hangaransichten sind pixelgleich mit dem Basisstand.

**Offen** – Ob 75 % auf der echten Quest 3 richtig wirken. Die Bildrate auf dem Gerät wurde nicht gemessen.

**Prüfungen** bestanden mit `npm test` (352 Tests, davon 12 in `tests/xrFit.test.ts`), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `git diff --check` und dem vollständigen Browserlauf `VITE_BASE_PATH=/flightsim/ npm run e2e -- --trace off` (46 Tests).

### Paket P · Kino-Wiederholung

Deterministische Kameras und Schnitte, eigene Zeitachse mit Pause, Tempo und Spulen. Bedienleiste für Desktop und Touch, Rückkehr zum pausierten Flug oder Ergebnis. Speicherformat, VR, Simulation und Waffen bleiben unverändert.

#### Abnahme P · Kino-Wiederholung

**Basis** `a281bab`, Reservierung `56b6f95`, Tests `e6f3c94`, Umsetzung `d174afa`, gemeinsamer Stand mit Q (`ff32488`) in `595e59a` auf `feature/p-kino-wiederholung`.

**Verhalten** – `src/replayClock.ts` führt eine eigene Uhr mit absoluter Flugzeit. Null auf der Leiste entspricht dem ersten verbliebenen Messpunkt. `src/replayCamera.ts` sucht die Nachbarn binär und interpoliert die Fluglage per Quaternion. Der Schnitt folgt alle fünf Sekunden. Beim Vorbeiflug bleibt der Standort während der Einstellung fest, die Brennweite folgt der Entfernung. Mindestabstand zum Flugzeugbezugspunkt 9,5 m, Mindesthöhe 2 m über Gelände oder Meeresspiegel.

**Anbindung** – `src/replayPlayer.ts` und `src/replay.css` kapseln die Bedienung. `src/main.ts` trennt Flug- und Filmtasten. `src/game.ts` speist dieselbe Aufnahmezeit in Landschaft, Begleiter, Effekte und Schießplatz ein und stellt Ansicht und Zoom wieder her. Beim Spulen verwirft `src/audio/index.ts` kurze Geräusche und den letzten Ereigniszustand. Die Wiedergabe synthetisiert den Ton aus dem Flugzustand. Es gibt keine gespeicherte Tonspur. Keine Änderungen an Simulation, Waffen, VR oder Speicherformat.

**Bildvergleich** – Freiflug am Tag, Performance, bei 0 s, Chromium 158 mit SwiftShader. Für den Vergleich wurde die alte Wiedergabe im Messaufbau am ersten Bild angehalten. [Bisher](images/p-before.jpg) · [Verfolger](images/p-after.jpg) · [Vorbeiflug](images/p-pass.jpg), jeweils 1080 × 608. [Flügelspitze im Hochformat](images/p-portrait.jpg), 390 × 844.

**Kosten** – Erstes Cockpitbild desselben Freiflugs vor der Integration von Q bei 0 s, gemessen über die Renderstatistik der Durchgänge und `renderer.info.memory.textures`. Vorher und nachher jeweils 69 Renderaufrufe, 240.368 Dreiecke und 37 Texturen. Kein zusätzlicher Renderdurchgang. Die neuen Module verwenden dieselben Flugzustände, Vektoren und Quaternionen als Arbeitsspeicher für alle Bilder.

**Prüfungen auf dem gemeinsamen Stand** – `npm test` mit zwei CPU-Kernen (384 Tests in 58 Dateien einschließlich `tests/replay.test.ts`), `npm run verify`, `npm run validate` (0 Fehler, 0 Warnungen), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `VITE_BASE_PATH=/flightsim/ npm run e2e` (50 von 50 in 20,1 Minuten) und `git diff --check origin/main` bestanden. Für Playwright war `CHROMIUM_PATH=/tmp/chromium` gesetzt. Der neue Test in `tests/browser.spec.ts` kombiniert Touch und Tastatur im Hochformat, prüft die gesperrten Flugtasten und setzt den Flug fort. Auch die bestehenden Tests für Schießplatz, Ton und Desktop-Wiederholung bestanden. Vite weist weiterhin auf das Flugzeugmodul über 850 kB hin. Offen bleibt der Eindruck auf einem physischen Touchgerät.

### Paket T · Waffentöne

Erzeugte Waffentöne für Bordkanone, AIM-9X-Start, Suchton im Cockpit, Waffenwechsel, Einschläge und Explosionen, live und in der Kino-Wiederholung (inklusive Spulen und 0,25× bis 2×). Reine Auswahlfunktion in `src/audio/weapons.ts` aus Ereignisprotokoll, Simulationszeit `s.time` und Position des Jets mit 340 m/s Schallverzögerung für entfernte Ereignisse. Trefferlogik, Waffendaten und Optik bleiben unverändert; `src/game.ts` enthält nur die Verdrahtung.

#### Abnahme T · Waffentöne

**Stand** – Status **integriert, Hörtest offen** (Gemini). Basis `fca0658`, Reservierung `a569308`, Umsetzung `ab1f73c` auf `feature/t-waffentoene`, zusammengeführt mit aktuellem `main` (`8aaa3d4` inklusive Paket U). Kein Bildvergleich erforderlich (reines Audiopaket ohne visuelle Änderungen).

- **Auswahlfunktion (`src/audio/weapons.ts`, neu)** – `selectWeaponAudio(events, prevTime, time, listener, out)` wählt zustandslos und ohne Objektallokation pro Bild (vorgehaltener Pool in `createWeaponAudioFrame()`) aus dem unveränderten `WeaponEvent`-Protokoll zur angezeigten Simulationszeit `s.time`.
  - **Kanone**: Dauerton mit geregelter Lautstärke ab dem ersten `fire`-Ereignis (`gun`), volle Stärke während des Feuerstoßes (`GUN_HOLD = 0,045 s`) und weicher Auslauf bis `GUN_TAIL = 0,18 s`. Außen lauter und heller (`0,95`, `7.500 Hz`), im Cockpit gedämpft (`0,62`, `1.400 Hz`).
  - **AIM-9X-Start**: Ein Einmalton sofort pro Start (`station 0` links, `station 1` rechts gepannt), außen lauter und heller (`0,88`, `9.500 Hz`), im Cockpit gedämpft (`0,52`, `1.800 Hz`) mit Tiefpass-Abfall über `2,2 s` passend zur Entfernung.
  - **Explosionen und Einschläge**: `destroy` und AIM-9X-Boden-/Wasser-`impact` erzeugen genau eine Explosion; Kanonen-Einschläge (`impact` sowie nicht-tödliche `hit`) werden bildratenunabhängig über den Ereigniszeitstempel auf mindestens `0,14 s` Abstand (und maximal 2 pro Bild) begrenzt. Alle entfernten Ereignisse nutzen eine Wellenfront-Prüfung mit `340 m/s` Schallgeschwindigkeit über aktuelle und vorherige Jet-Position (`prevX/Y/Z`), entfernungsabhängige Lautstärke, Tiefpassdämpfung und Stereo-Verteilung nach Blickrichtung.
  - **Suchton der AIM-9X**: Nur im Cockpit (`!external && !crashed`); leises Knurren bei erfasstem Ziel (`tracking`), klarer höherer Dauerton bei fester Erfassung (`locked`, `1.240 Hz`, deutlich getrennt vom gepulsten `930 Hz`-Abrisswarnton).
  - **Waffenwechsel**: Kurzes zweistufiges Klicken sofort bei jedem `select`-Ereignis (live und in der Wiederholung ohne Doppelklick).
  - **Wiederholung und Sprünge**: Rückwärtssprünge, große Vorwärtssprünge (`> 0,5 s`) und `audio.seek()` spielen keine übersprungenen Einzeltöne nach und setzen Dauertöne sauber auf die Zielzeit. 0,25× bis 2× sowie 30, 72 und 120 FPS liefern identische Ereigniszahlen.
- **Synthese und Mischung (`src/audio/synth.ts`, `src/audio/levels.ts`, `src/audio/index.ts`)** – Alle neuen Klänge (`gun`, `seekerGrowl`, `seekerLock` als nahtlose Schleifen sowie `missile`, `explosion`, `impact`, `weaponClick` als Einzeltöne) entstehen deterministisch aus festen Seeds ohne Audiodateien oder neue Abhängigkeiten. In `FlightAudio` laufen nun 15 Dauerschleifen (12 bisher + 3 Waffen) bei weiterhin `maxSources = 24` inklusive 4 Tauschplätzen für Triebwerksaufnahmen und 1 reserviertem Funkplatz aus Paket U (verbleiben 4 gleichzeitige Einzeltöne; Verdrängung schützt `alerts`, sodass „Pull up“ nie abgebrochen wird und alle Waffentöne hinter Warnungen zurücktreten). Ohne aktive Waffen bleibt die Ausgabe identisch zum Stand davor, ohne Knoten- oder Objektallokation pro Bild.
- **Schnittstellen und Verdrahtung** – `WeaponSystem.drainAudioEvents()`, `audioQueue` und `WeaponAudioEvent` wurden aus `src/weapons/index.ts` und `src/weapons/types.ts` entfernt (keine Aufrufer mehr). `Surroundings` erhielt ein optionales Feld `weapons`, `Before` speichert zusätzlich `y`. `src/game.ts` übergibt bei aktiven Waffen einen wiederverwendeten Verweis auf `weapons.events` und den Sucherzustand, leitet `weapon`-Klicks über das Ereignisprotokoll und ruft bei `start()` und `stop()` `audio.seek()` auf. `src/replayPlayer.ts` ruft beim Neustart ab Filmende („Noch einmal“) `audio.seek()` auf. Trefferlogik, Waffendaten und Optik blieben unverändert.
- **Messwerte (`OfflineAudioContext` in Chromium 158, 48 kHz, volle Lautstärke `1.0`)**:
  - Lautester Fall außen (Vollschub + Nachbrenner + Kanone + 2 AIM-9X-Starts + 2 nahe Explosionen + Kanoneneinschläge + Donner 500 m + „Pull up“): Spitze `0,9608` (`−0,35 dBFS`), Mittel `−13,55 dBFS` — keine Übersteuerung.
  - Lautester Fall im Cockpit (wie oben zusätzlich AIM-9X-Lock-Ton): Spitze `0,9575` (`−0,38 dBFS`), Mittel `−13,64 dBFS`.
  - Kanone im Reiseflug: Cockpit Spitze `−2,31 dBFS` (Mittel `−13,72 dBFS`), außen Spitze `−1,80 dBFS` (Mittel `−12,62 dBFS`), Reiseflug ohne Waffen Spitze `−6,58 dBFS` (Mittel `−20,04 dBFS`).
  - Kosten: Keine neuen Renderaufrufe, Dreiecke, Texturen oder Downloads (`0 kB`). Synthese aller Schleifen in Chromium im Median `242,6 ms`, aller Einzeltöne `83,2 ms`; `selectWeaponAudio()` über 600 Gefechtsereignisse `4,22 µs` pro Bild.
- **Prüfungen** (Node.js 22.23.5, Google Chrome 158.0.8127.36 mit SwiftShader):
  - TDD-Vorlauf: `npx vitest run tests/weaponAudio.test.ts` vor Umsetzung wie erwartet fehlgeschlagen.
  - Vor Paket U (`e12a321`): `npm test` (59 Dateien, 399 Tests), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `git diff --check origin/main` und alle 51 Playwright-Browserfälle bestanden (aufgeteilt wegen der 10-Minuten-Befehlsgrenze in `27 + 12 + 12` Tests).
  - Nach Zusammenführung mit Paket U (`8aaa3d4`): `npm test` (60 Dateien, 407 Tests, davon 15 in `tests/weaponAudio.test.ts`, 33 in `tests/audio.test.ts`, 14 in `tests/weapons.test.ts`, 8 in `tests/radio.test.ts`), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build` (bekannte Vite-Warnung `aircraft` 862,96 kB > 850 kB), `npm run hangar`, `git diff --check origin/main` und alle 6 betroffenen Browsertests (`Funk|Waffentöne|Ton ·|Schießplatz|Kino ·`) bestanden. Der neue Fall `Waffentöne · Schießplatz feuern und Wiederholung ohne Fehler` feuert Kanone und AIM-9X, prüft Pegel `< 1`, Pause, Wiederholung mit 2×/0,25× und Rücksprung ohne Konsolenfehler.
- **Offen** – Persönlicher Hörtest von Kanone, Raketenstart, Suchton, Einschlägen, Explosionen und Mischung mit Warnungen und Funk am Desktop und auf der Quest 3 bleibt bei Daniel. P14 in [PROJECT_STATUS.md](../PROJECT_STATUS.md) bleibt daher „In Umsetzung“.

### Paket U · Funkverkehr

Tower, Flügelmann und Schießplatz mit vorab erzeugten Flite-Stimmen, deutschen Untertiteln, optionaler Antwort und zeitgenauer Kino-Wiederholung. Gemeinsame Dateien dienen nur der Anbindung.

#### Abnahme U · Funkverkehr

**Stand** – Basis `a569308`, Reservierung `7ff6c92`, Tests `1b3590e`, Umsetzung `4c6891a` und `074fe4c` auf `feature/u-funkverkehr`. Die erste Vitest-Ausführung scheiterte wie erwartet am fehlenden Funkmodul.

**Logik und Bedienung** – `src/radio/index.ts` entscheidet auf dem Zehntelsekundenraster der Simulation. Der Tower berücksichtigt Querabstand, Bahnende, Kurs, Höhe und Fahrwerk. Die parallelen Bahnen übernehmen ihre Kennung aus den Flughafendaten. Der horizontale Bodenwind ist im Flugmodell null. Die Formation nutzt Führung und Sollposition. Die Bodenstelle liest Treffer aus dem Ereignisprotokoll, ohne die Audioereignisse von T zu verbrauchen. Das letzte Ziel beendet die gewertete Mission sofort. „Platz leer“ steht daher im Ergebnis, im bewaffneten Freiflug ist es auch zu hören. Keine Änderung an Physik, Wertung oder Waffen.

**Wiedergabe** – `src/game.ts` übergibt die Flugzustände und fragt das fluglokale Protokoll per binärer Suche ab. Die Pilotenantwort mit U oder Roger ist darin enthalten. Das Telemetrieformat bleibt unverändert. `src/main.ts` verdrahtet Hilfe und zwei unabhängige Einstellungen. `src/radio/panel.ts` und `panel.css` zeigen den Text, in WebXR bleibt die erste Zeile der vorhandenen Textur für die Mission reserviert. `src/replayPlayer.ts` meldet Normaltempo und stoppt die Sprache beim Tempowechsel.

**Ton** – `node tools/radio.mjs` erzeugt mit FFmpeg und Flite die drei Stimmen slt, rms und awb. `public/audio/radio.mp3` belegt 191.024 Byte, die Samplepositionen stehen in `src/radio/clips.json`, die Lizenz in `public/licenses/flite.txt`. `src/audio/radio.ts` mischt gefilterte Sprache, Rauschen und Knacken in eine Quelle. `src/audio/index.ts` reserviert dafür einen der 24 Plätze. Der bestehende Signalweg regelt Warnvorrang, Begrenzer und Lautstärke. Chromium OfflineAudioContext mit 44,1 kHz ergab für die Startfreigabe Bahn 36 vor dem Mischer eine Spitze von 0,5603 und bei Sprüngen auf 1,25 und 2,40 s jeweils 0 Sampleabweichung gegenüber fortlaufendem Ton.

**Bildvergleich** – Starttraining am Tag, stehender Jet auf Bahn 36, Performance, Touch 390 × 844, Chromium 158 mit SwiftShader. [Ohne Funk bei 7,57 s](images/radio-off.jpg) und [mit Funk bei 5,89 s](images/radio-on.jpg). Jeweils 61 Aufrufe, 232.664 Dreiecke und 37 Texturen, gemessen über die Renderdurchgänge und `renderer.info.memory.textures`. Kein zusätzlicher Renderdurchgang. Persönlicher Hörtest, echte Touch-Bedienung und Lesbarkeit auf einer physischen Quest 3 bleiben offen.

**Prüfungen auf d86a5fb** – `npm test` (390 Tests), `npm run verify`, `npm run validate` (0 Fehler und Warnungen), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `VITE_BASE_PATH=/flightsim/ npm run e2e` (51/51 in 20,3 Minuten) und `git diff --check origin/main` bestanden. Für die Erweiterung im bewaffneten Freiflug liefen die vier betroffenen Browserfälle erneut (4/4), dazu verify, validate, Build und Hangar. Zwei bestehende Tests überschritten parallel zum Browserlauf fünf Sekunden, mit `npm test -- --maxWorkers=2` bestanden alle 392 Tests einschließlich acht Funkfällen. Chromium kam über `CHROMIUM_PATH=/tmp/chromium`. Die bekannte Vite-Warnung zum Flugzeugmodul über 850 kB bleibt bestehen.

### Paket O · Kunstflug

Elfte Karte im Trainingstal mit fünf einzeln gewerteten Figuren. Farbiger Rauch für Kunstflug und Freiflug mit Touch-, Tastatur- und VR-Bedienung sowie zeitgenauer Kino-Wiederholung. Die Flugphysik bleibt unverändert. Probeflug durch Daniel.

#### Abnahme O · Kunstflug

**Stand** – Basis `2ff3747`, Reservierung `3c23b7a`, Tests `bf0d6fa`, Umsetzung und Bilder `8cce511`, vollständiger JSBSim-Flug und Vorlauf für lange Aufzeichnungen `2820855` auf `feature/o-kunstflug`. Gemeinsame Basis mit der Reservierung von V ist `09f61e0`.

**Mission** – Die [elfte Karte](https://crazyviperpilot.github.io/flightsim/?mission=aerobatics) belegt `viper.best.10`. `src/missions/index.ts` bindet `aerobatics.ts` an. Die Auswertung interpoliert Quaternionen auf ein 24-Hz-Raster der Simulationszeit. Relative Drehungen um die Flugzeugachsen, Orientierung, Höhenverlauf und Strecke über der Bahn entscheiden über die Figuren. Ein misslungener Versuch lässt die aktuelle Figur offen. Nach 180 Sekunden zählt der Mittelwert der fünf Noten einschließlich der Nullen. Das Ergebnis zeigt alle Einzelnoten, auch in VR.

**Bedienung** – `src/main.ts`, `index.html`, `src/ui/style.css`, `src/game.ts` und `src/xr/index.ts` verbinden Auswahl, Hinweise, Ergebnis und Schalter. In der Mission ruht die Flughilfe nur am Eingang zur Simulation. Die gespeicherte Einstellung, das Flugmodell und die bisherigen Wertungen bleiben erhalten. Die automatischen Landehinweise des Towers pausieren beim Kunstflug. Rauch ist hier ab Start aktiv und in beiden Freiflügen zuschaltbar. O, die Touch-Taste „Rauch“ oder ein Druck auf den rechten Stick wechseln den Zustand.

**Wiedergabe** – `src/recording.ts` markiert Rauch optional am aufgezeichneten Flugzustand. Ältere Aufnahmen ohne Markierung bleiben rauchfrei. Beim Kürzen langer Flüge bleiben bei Bedarf 300 vorherige Messpunkte für den Rauch am Filmanfang erhalten. `src/render/displaySmoke.ts` baut die beiden Spuren für die angezeigte Zeit aus höchstens 304 Querschnitten auf. Sie driften mit einem Viertel des Wolkenwinds, weiten sich und verblassen nach 15 Sekunden. Performance und WebXR reduzieren die Abtastung. Kein zusätzlicher Renderdurchgang. Die Geometrie entsteht erst bei Bedarf und wird nach dem Verwehen nicht mehr gezeichnet.

**Messflug** – Der Test in `tests/aerobatics.test.ts` steuert JSBSim-WASM ab dem unveränderten Talstart bei 150 m/s mit Schub, Quer- und Höhenruder. Alle fünf Figuren gelangen in rund 99 s. Abtastung desselben Fluges bei 30, 72 und 120 Hz ergab jeweils 96, 92, 83, 97 und 62 Punkte, insgesamt 86/100. Der Test umfasst auch den Abfangbogen beim Looping. Vor dem Immelmann lässt der Testpilot etwa 22 Sekunden Platz für den späteren Sinkflug.

**Vergleichsbilder** – Trainingstal im Abschwung des JSBSim-Loopings bei 23,92 s, Ausgewogen, 1080 × 608, Chromium 158 mit SwiftShader. Je Paar derselbe Flugzustand, die Kamera blickt von vorn oder aus dem Cockpit über die Schulter. Für den Vergleich wurde das Rauchobjekt ausgeblendet. Das [Kartenbild](images/aerobatics-card.webp) zeigt die Rolle bei 4,20 s.

| Ansicht | Ohne Rauch | Mit Rauch |
|---|---|---|
| Tag außen | [Vorher](images/o-day-ext-off.webp) | [Nachher](images/o-day-ext.webp) |
| Tag im Cockpit | [Vorher](images/o-day-seat-off.webp) | [Nachher](images/o-day-seat.webp) |
| Nacht außen | [Vorher](images/o-night-ext-off.webp) | [Nachher](images/o-night-ext.webp) |
| Nacht im Cockpit | [Vorher](images/o-night-seat-off.webp) | [Nachher](images/o-night-seat.webp) |

**Kosten** – Gleicher Flugzustand wie oben, Außenansicht bei Tag, ohne → mit Rauch. Summen der Renderstatistik des Spiels und geladene Texturen aus `renderer.info.memory.textures` in derselben Sitzung nach dem Aufwärmen.

| Profil | Renderaufrufe | Dreiecke | Texturen |
|---|---:|---:|---:|
| Performance | 94 → 95 | 137.114 → 137.630 | 45 → 45 |
| Ausgewogen | 156 → 157 | 294.286 → 295.314 | 45 → 45 |
| Ultra | 156 → 157 | 365.174 → 366.202 | 45 → 45 |

**Prüfungen auf `44c8154`** – Vor der Implementierung schlug `npx vitest run tests/aerobatics.test.ts` am fehlenden Modul fehl. Danach bestanden alle elf neuen Fälle. Das gilt auch für den zusätzlichen Test, der vor der Korrektur den fehlenden Rauch nach dem Kürzen der Aufzeichnung reproduzierte. `npm test` bestand mit 418 Tests in 61 Dateien, `npm run verify`, `npm run validate` (0 Fehler, 0 Warnungen), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check origin/main` bestanden ebenfalls. Für `VITE_BASE_PATH=/flightsim/ npm run e2e` lief Chromium 158 über `CHROMIUM_PATH=/tmp/chromium`, weil der systemweite Starter auf eine fehlende Datei verwies. Nach den Korrekturen am Vorlauf und am Hochformat wurde die Suite neu gestartet. Der abschließende Lauf bestand mit 53/53 Fällen in 13,7 Minuten.

`tests/browser.spec.ts` prüft die Mission mit aktivierter Hilfe, Tastatur, Touch, gespeicherten Bestwerten, Ergebnis und Zeitsprüngen. Der Test setzt nach dem Aufzeichnen die Worker-Zeit auf 180 s, um die Wartezeit abzukürzen. IWER prüft den rechten Stick im Freiflug. Die elfte Karte passt auch bei 360 × 740 Pixeln ins Menü. `tests/weapons.test.ts` prüft weiterhin die bisherigen Indizes. Persönlicher Probeflug am Desktop und auf der Quest 3, Stereoeindruck und Bildrate am Gerät bleiben bei Daniel.

### Paket V · Funkverfahren

Aufbauend auf Paket U: Freiwillige, kontextabhängige Pilot-Anfragen (Rollen, Start, Landung, tiefer Überflug, Bahn verlassen) und Rücklesen mit einer einzigen Taste (**U**, Touch-Knopf mit Vorschau, VR-Controllertaste falls frei) ohne Menü. Deterministische Tower-Antworten nach 1–2 s inklusive gelegentlichem Warten / Anflug fortsetzen (Freigabe nach höchstens 15 s), verspätete automatische Freigaben ohne eigene Anfrage, freundliche Hinweise ohne Sperre oder Punktabzug, neue Freigaben nach Durchstarten und Landung, erweiterte Flite-Bausteine unter 1 MB sowie zeitgenaue Kino-Wiederholung. Physik und Wertung bleiben unverändert. Hörtest durch Daniel.

#### Abnahme V · Funkverfahren

**Stand** – Status **integriert, Hörtest offen** (Gemini). Basis `3c23b7a`, Reservierung `09f61e0`, Umsetzung `c877847` und `f5a46bc` auf `feature/v-funkverfahren`, zusammengeführt mit aktuellem `main` (`9738dd2` inklusive Paket O · Kunstflug) in `2f29a4f`.

- **Logik (`src/radio/index.ts`)** – Reine, bildratenunabhängige Zustandslogik auf dem 0,1-s-Raster der Simulationszeit mit festem Seed (`0x56495052`). `Radio.prompt()` ermittelt vorab genau eine sinnvolle Aktion (`reqTaxi`, `reqTakeoff`, `reqLand` bei ausgefahrenem Fahrwerk, `reqLowPass` bei eingefahrenem Fahrwerk, `reqVacate` nach Verlassen der Bahn oder spezifisches Rücklesen offener Freigaben `rbTaxi`/`rbTakeoff`/`rbLand`/`rbLowPass`/`rbHold`/`rbCont`/`rbAround` bzw. `roger`). `Radio.transmit()` (mit Kompatibilitäts-Alias `reply()`) sendet sie oder ignoriert unpassende Zeitpunkte sauber. Tower-Antworten erfolgen 1,0–2,0 s nach Ende der Pilotenmeldung; deterministisch aus Simulationszeit und Seed folgt gelegentlich „Warten“ (`hold`) oder „Anflug fortsetzen“ (`cont`) mit automatischer Freigabe innerhalb von höchstens 15 s (auch bei Rücklesen). Ohne eigene Anfrage kommen automatische Freigaben verzögert (15 s Rollen, 18 s Start, 10 s Anflug). Start oder Landung ohne Freigabe lösen nur einen freundlichen Hinweis (`noticeTakeoff` / `noticeLand`) ohne Sperre oder Punktabzug aus. Durchstarten setzt die Landefreigabe zurück; nach einer Landung ist ein weiterer Start auf der Bahn oder nach „Bahn verlassen“ möglich. Gilt im Trainingsgebiet und an allen 29 deutschen Flughäfen (einschließlich Vorfeld und Parallelbahnen); Formationsflug und Schießplatz bleiben unverändert. Fahrwerkswarnungen behalten jederzeit Vorrang.
- **Oberfläche, Verdrahtung und VR (`src/radio/panel.ts`, `src/radio/panel.css`, `src/game.ts`, `src/main.ts`)** – `#radio-action` zeigt die nächste Meldung vorab (Desktop mit `U`-Hinweis, Touch mit 44 px Mindesthöhe ohne `U`-Badge). Alle Meldungen liegen im fluglokalen Protokoll (`Radio.log`), sodass `Radio.at(s.time)` sie in der Kino-Wiederholung nach jedem Spulen zeitgenau liefert. `src/game.ts` und `src/main.ts` enthalten nur Verdrahtung und aktualisierte Hilfetexte (inklusive Absicherung gegen `mission.aerobatics` aus Paket O). **VR-Entscheidung**: Da Paket O mit dem rechten Stick-Druck (`pressed(3)`) die letzte freie Quest-Touch-Taste für den Kunstflugrauch belegt hat, blieb `src/xr/index.ts` unverändert; in VR bleiben automatische Freigaben und Untertitel unter dem Missionshinweis aktiv. Physik, Wertung, Audio-Mischer, Begrenzer, Warnvorrang und Quellengrenze (`maxSources = 24`) blieben unverändert.
- **Sprache (`tools/radio.mjs`, `public/audio/radio.mp3`, `src/radio/clips.json`)** – Mit FFmpeg und den vorhandenen Flite-Stimmen (`slt`, `rms`, `awb`) inklusive Pilot-Ziffern (`p0`–`p9`, `pleft`, `pright`, `pcenter`) erzeugt. `public/audio/radio.mp3` belegt **457.785 Byte** (91,44 s dekodiert, deutlich unter 1 MB), `src/radio/clips.json` 2.405 Byte. Messung im Chromium-`OfflineAudioContext` bei 44,1 kHz vor dem Mischer: Pilot-Anfrage Spitze `0,5743`, Tower-Startfreigabe `0,5589`, Pilot-Rücklesen `0,5748` — keine Übersteuerung; Spulen auf 1,25 s ergab `0` Samples Abweichung.
- **Bildvergleich und Kosten** – Starttraining am Tag, Bahn 36, Performance, Chromium 158 mit SwiftShader. [Desktop 960 × 540 (auf 640 × 360 verkleinert): Vorschau „Startfreigabe anfragen“ bei 6 s links, Tower-Antwort + „Startfreigabe bestätigen“ bei 15 s rechts](images/funkverfahren.webp) sowie [Touch 390 × 844 im Rolltraining mit „Rollfreigabe anfragen“ (44 px Höhe)](images/radio-v-touch.jpg). Renderstatistik in derselben Szene: `66` Draw Calls, `236.402` Dreiecke, `0` zusätzliche Renderdurchgänge und `0` zusätzliche Texturen (reines DOM-Overlay).
- **Prüfungen** (Node.js 22.23.5, Google Chrome 158.0.8127.36 mit SwiftShader):
  - TDD-Vorlauf: `npx vitest run tests/radio.test.ts` vor Umsetzung wie erwartet mit 12/15 rot fehlgeschlagen; nach Umsetzung 15/15 grün (inkl. Ablauf Vorfeld→Vorfeld, Warten/Anflug fortsetzen ≤ 15 s, Überflug, Durchstarten, zweiter Start, Flug ohne Anfrage, unfreigegebener Start/Landung, falsche Anfrage zur falschen Zeit, 30/72/120 FPS, Spulen, 29 deutsche Flughäfen, Formation und Schießplatz).
  - Vor Merge mit O (`f5a46bc`): `npm test` (60 Dateien, 414 Tests), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `git diff --check origin/main` und alle 53 Playwright-Browserfälle bestanden (wegen der 10-Minuten-Befehlsgrenze in drei disjunkten Läufen: `22 + 16 + 15`).
  - Nach Merge mit aktuellem `main` (`2f29a4f` inkl. Paket O): `npm test` (61 Dateien, 425 Tests, davon 15 in `tests/radio.test.ts` und 11 in `tests/aerobatics.test.ts`), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build` (0 Warnungen), `npm run hangar`, `git diff --check origin/main` und alle 6 betroffenen Browsertests (`Missionen, Audio`, `Neuzentrierung`, `Kino ·`, `Funkverkehr`, `Funkverfahren`, `Kunstflug`) bestanden (`6/6`).
- **Offen** – Persönlicher Hörtest der neuen englischen Flite-Bausteine, des Timings (1–2 s Antwort, Warten/Anflug fortsetzen) und der Mischung am Desktop und auf der Quest 3 bleibt bei Daniel. P14 in [PROJECT_STATUS.md](../PROJECT_STATUS.md) bleibt daher „In Umsetzung“.

### Paket W · Feinschliff Funk und Kunstflug

Aufbauend auf O, S und V: Bedienung der Funkanfrage in VR über den Cockpit-Knopf **COM 1** (inklusive Haptik und Treffergenauigkeit bei 60–100 % Cockpitgröße und verstelltem Sitz) mit Vorschau auf der zweiten Zeile des VR-Hinweisfelds, Begrenzung des Hinweises auf fehlende Freigabe auf höchstens einmal pro Flug auf allen Geräten, sowie automatisches Überspringen blockierender Kunstflugfiguren nach Zeitlimit (mit Schutz laufender Versuche, 0 Punkten und Rückmeldung, bei offenem Überflug bis Zeitende). Physik, Waffen, Landschaft, Ton und Renderaufrufe bleiben unverändert.

#### Abnahme W · Feinschliff Funk und Kunstflug

**Stand** – Status **integriert, Quest-Eindruck offen** (Gemini). Basis `3735e7f`, Reservierung `8eb28e6`, Tests `b386129`, Umsetzung `2b30a15`, VR-Aufnahme `64829a8` auf `feature/w-funk-kunstflug`.

- **Teil 1 · Funken in VR (`src/cockpit/index.ts`, `src/radio/index.ts`, `src/game.ts`, `src/main.ts`)**
  - **COM 1**: Unsichtbare Trefferfläche (`PlaneGeometry(0.047, 0.034)` mit `touch`, `visible: false`, 0 zusätzliche Renderaufrufe) exakt auf der bestehenden ICP-Taste `COM 1` bei `(px(765), py(56), -0.653)` als Kind von `cockpit.root` in `cockpit.buttons` eingehängt. Dadurch skaliert und verschiebt sie sich automatisch mit `fitCockpit` bei 60, 75 und 100 % Cockpitgröße sowie verstelltem Sitz (`±15 cm`). In WebXR löst der Controller-Strahl + Trigger (`src/xr/index.ts`) `act('com1')` inklusive kurzem Haptik-Impuls (`0.28`, `45 ms`) aus und sperrt wie bei allen Schaltern den Waffentrigger. Die bestehende Tastenbelegung (`U`, Funkknopf, Touch, Quest-Tasten) bleibt unverändert.
  - **VR-Hinweisfeld**: Solange kein Funkspruch läuft, zeigt die zweite Zeile des bestehenden VR-Hinweisfelds die nächste mögliche Meldung mit `COM 1 · <Label>` (z. B. `COM 1 · Startfreigabe anfragen`), bei laufendem Funkspruch den Untertitel. `guidance()` zeichnet sofort neu, sobald sich `caption` ändert. Die Quest-Hilfe in `src/main.ts` nennt `Cockpit · COM 1`.
  - **Freigabe-Hinweis**: `Radio` merkt sich über `noticed` fluglokal, ob bereits ein Hinweis auf fehlende Freigabe (`noticeTakeoff` oder `noticeLand`) gesprochen wurde. Danach folgen bei weiteren unfreigegebenen Starts/Landungen nur noch `depart` bzw. `welcome` — höchstens ein Freigabe-Hinweis pro Flug auf allen Geräten, deterministisch auf dem 0,1-s-Raster und identisch bei 30, 72 und 120 FPS.
- **Teil 2 · Kunstflug ohne Sackgasse (`src/missions/aerobatics.ts`)**
  - **35-Sekunden-Limit**: Für die ersten vier Figuren (`Rolle`, `Looping`, `Messerflug`, `Immelmann`) zählt `figureSince` auf dem 24-Hz-Simulationsraster ab Beginn bzw. Abschluss der Vorfigur. Nach `figureLimit = 35 s` ohne aktiven erkannten Versuch (`this.start < 0`) überspringt `skip(t)` die Figur mit `0` Punkten, zeigt 3 s lang die Rückmeldung `<Figur> ausgelassen` (Desktop und VR) und geht zur nächsten Figur weiter. Läuft bei 35 s bereits ein erkannter Versuch (`this.start >= 0`), wird dessen Abschluss oder Abbruch abgewartet; erst nach Abbruch wird sofort übersprungen.
  - **Überflug und Wertung**: Der abschließende `Überflug` (`index === 4`) bleibt bis zum Zeitende (`180 s`) offen. Ausgelassene Figuren stehen als `0` in `scores` und `breakdown` und fließen so in den Mittelwert ein. Ein guter Durchgang bleibt identisch bewertet; der JSBSim-Testflug in `tests/aerobatics.test.ts` behält seine exakten Einzelnoten `[96, 92, 83, 97, 62]` (86/100) bei 30, 72 und 120 Hz, da die ~22 s Vorbereitung vor dem Immelmann im 35-s-Fenster liegen und der eingeleitete Versuch anschließend geschützt bleibt — eine Anpassung der 35 s war daher nicht nötig.
- **VR-Aufnahme und Kosten** – [VR-Ansicht Starttraining Bahn 36](images/vr-com1.webp) (IWER Meta Quest 3, `cockpitScale = 0.75`, Performance, Tag, 2 s, 1200 × 660, Chromium mit SwiftShader): zweite Zeile des Hinweisfelds zeigt `COM 1 · Startfreigabe anfragen`, der rechte Zeigestrahl mit Zielpunkt trifft mittig die Taste `COM 1`. Renderstatistik in derselben VR-Szene: `168` Draw Calls, `439.572` Dreiecke, `0` zusätzliche Renderaufrufe, `0` zusätzliche Renderdurchgänge und `0` zusätzliche Texturen (Trefferfläche nutzt `visible: false`, zweite Zeile nutzt die bestehende Hinweisfeld-Textur). Physik, Waffen, Landschaft und Ton blieben unberührt.
- **Prüfungen** (Node.js 22.23.5, Google Chrome `/usr/bin/google-chrome` mit SwiftShader):
  - TDD-Vorlauf: `npx vitest run tests/radio.test.ts tests/aerobatics.test.ts tests/xrFit.test.ts` vor Umsetzung mit 4 erwarteten Fehlschlägen rot; danach 42/42 grün.
  - `npm test`: bestanden (61 Dateien, 429 Tests, davon 15 in `tests/radio.test.ts`, 14 in `tests/aerobatics.test.ts`, 13 in `tests/xrFit.test.ts`).
  - `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build` (0 Warnungen), `npm run hangar`, `git diff --check origin/main`: alle bestanden.
  - Vollständige Playwright-Browsersuite (`VITE_BASE_PATH=/flightsim/ npm run e2e`): **55/55** bestanden in drei disjunkten Läufen (`22 + 17 + 16`), inklusive neuem IWER-Test `Quest 3 mit IWER · COM 1 funkt in VR bei 60, 75 und 100 % mit Haptik`.
- **Offen** – Persönliche Abnahme der Handhabung von **COM 1** (Erreichbarkeit, Lesbarkeit der zweiten Zeile, Haptik) auf einer physischen Meta Quest 3 sowie Probeflug im Kunstflug bleiben bei Daniel.

### Paket X · Städte aus der Luft

Aus 150 bis 1.000 m Höhe und bis 10 km Entfernung sollen Straßennetz, Quartiere und Skyline erkennbar sein. Zuerst Berlin, danach die weiteren Städte mit und ohne Wahrzeichen. Tag und Nacht vergleichen, Verkehrswege und Anflüge freihalten. Höchstens 5 % mehr Renderaufrufe und Dreiecke in Performance und WebXR, sonst 15 %.

#### Abnahme X · Städte aus der Luft

**Stand** – Basis `8eb28e6`, Reservierung `528c00e`, erste Tests `566ba96`, Berliner Probelauf und Übertragung auf die anderen Städte auf `feature/x-staedte` mit `378081a`, `6229a7f`, `cd1bd2b` und `18d1ff3`. Nach Integration von M3 auf `82c078b` folgte der gemeinsame Shader-Anschluss in `cdc1081`.

- **Quartiere** – `urbanPlan.ts` steuert Größe, Höhe, Backstein und Ziegelanteil. Die 15 Städte mit Wahrzeichen bekommen eigene Werte, die 43 weiteren Stadtstarts regionale Vorgaben. Die Landnutzung bestimmt, wo Stadt entstehen darf. Straßen und Häuser sind stilisiert. Der feste Orts-Seed hält die Auswahl über Kachelwechsel und Wiederholungen stabil.
- **Stadtbild** – `regionalCover.ts`, `gardens.ts`, `settlements.ts` und `houses.glsl` nutzen die vorhandene Gebäudegruppe auch für Wohnzeilen, Gewerbedächer und die fern sichtbaren Bürotürme. `cityscape.ts`, `cityLighting.ts` und `districtBlocks.*` legen im Zentrum Innenhöfe, kleine Parks, gestufte Hochhäuser und beleuchtete Hauptstraßen mit einem Ring an. Die Gebäude der 15 Detailpläne wachsen im Dunst zwischen 16 und 12 km aus der Bodenansicht. Die Vorbereitung beginnt bei 19,5 km, verteilt auf mehrere Bilder.
- **Stadtboden** – `germanyTerrain.ts` übergibt bis zu vier Stadtzentren und ihre Radien an das Material. `countryside.glsl` und `urbanGround.glsl` zeichnen beide Bodenvarianten mit denselben gebogenen Straßen im Abstand von 125 m. Jede sechste ist eine Hauptstraße. Dieselbe Regel bestimmt die Lampen und die Freiräume zwischen den Häuserzeilen. WebXR spart Gehwegdetails und Mittelmarkierungen. Die Stadtflächen brauchen keine zusätzlichen Texturzugriffe. `countryside.ts` prüft die fernen Turmstandorte auf der vorhandenen 25-km-Kachel.
- **Freiflächen** – Äußere Grundstücke prüfen das gedrehte Dach gegen alle betroffenen 12,5-m-Rasterfelder sowie die Anflüge auf 41 Bahnen. In den Detailplänen gelten die bisherigen Flüsse, Hafenflächen, Plätze und Wahrzeichen. Das ganze Grundstück wird alle 3 m gegen den 5-m-Plan geprüft. Bestehende Modelle, Verkehrswege und Flugphysik bleiben unverändert. X führt weder Gebäudekollisionen noch zusätzliche Downloads oder Abhängigkeiten ein.
- **Vergleich** – Zuerst 24 Referenzbilder vor der Umsetzung, dann Berlin allein, anschließend Hamburg, Frankfurt und als Beispiel ohne Wahrzeichen Karlsruhe. Für die Vergleichspaare auf dem gemeinsamen Stand wurde die Referenz nach G1 und M3 mit gleicher Beleuchtung erneut aufgenommen. Links vorher, rechts mit X. Die Zeilen zeigen 10, 4 und 1 km südlich des Zentrums in 950, 650 und 360 m über Grund. Bei Wahrzeichen liegt die Kamera zusätzlich 440 m westlich. Trocken bei Tag und Nacht, Ausgewogen, 15 s Simulationszeit, Blick auf das Zentrum. Jede Aufnahme zeigt 960 × 540 Pixel mit Spielgelände und Himmel ohne Flugzeug und HUD.

| Stadt | Tag | Nacht |
| --- | --- | --- |
| Berlin | [Tag](images/x-berlin-day.webp) | [Nacht](images/x-berlin-night.webp) |
| Hamburg | [Tag](images/x-hamburg-day.webp) | [Nacht](images/x-hamburg-night.webp) |
| Frankfurt | [Tag](images/x-frankfurt-day.webp) | [Nacht](images/x-frankfurt-night.webp) |
| Karlsruhe | [Tag](images/x-karlsruhe-day.webp) | [Nacht](images/x-karlsruhe-night.webp) |

Der [Tiefflug am Tag](images/x-tiefflug-day.webp) und [bei Nacht](images/x-tiefflug-night.webp) folgt Kurs 024° in 150 m Höhe. Oben liegt die Kamera 2,45 km vor dem Start auf der verlängerten Kurslinie, rund 4 km vom Fernsehturm. Unten steht sie am tatsächlichen Startpunkt von `?mission=germany&start=berlin`.

**Kosten** – Referenz `82c078b` und X `cdc1081` mit identischer Spielbeleuchtung. Die Spalten für Aufrufe, Dreiecke und Texturen zeigen Berlin am Tag bei 4 km, einschließlich Spiegelung und Schatten, soweit aktiv. Die letzten beiden Spalten geben für jede Kennzahl die größte relative Änderung über die 24 Vergleiche des Profils an. Renderaufrufe und Dreiecke wurden pro Kamerapaar geprüft. In Performance und WebXR kommt kein Renderdurchgang hinzu.

| Profil | Renderaufrufe | Dreiecke | Texturen | Max. Aufrufe | Max. Dreiecke |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ausgewogen | 25 → 24 | 522.516 → 404.304 | 28 → 28 | 0 % | −0,55 % |
| Performance | 14 → 13 | 273.082 → 222.618 | 28 → 28 | 0 % | −1,69 % |
| Ultra | 25 → 24 | 522.516 → 404.304 | 28 → 28 | 0 % | −0,55 % |
| WebXR (IWER) | 28 → 26 | 546.164 → 445.236 | 21 → 21 | 0 % | −1,69 % |

Auch die 12 zusätzlichen Aufnahmen auf Kurs 024° liegen innerhalb der Grenzen. Bei 4 km, Ausgewogen und Tag sinkt die Zahl der Aufrufe von 27 auf 26 und die der Dreiecke von 570.080 auf 423.212 bei jeweils 25 Texturen.

**Nachladen** – Berlin mit denselben beiden Ständen, nacheinander ohne parallelen Browserlauf. Vier Abschnitte ab 19.680, 16.180, 5.940 und 4.530 m südlich des Fernsehturms, jeweils 64 Bilder bei 360 m/s und 150 m über Grund. Zeitschritt 1/60 s, 2 ms Arbeitsbudget je Ladeschritt, 320 × 180 Pixel, Chromium mit SwiftShader. Gemessen wurde die Zeit ab Geländeaktualisierung bis zur synchronen Pixelrückgabe. Die CPU-Spalte misst allein die Geländeaktualisierung. Die Maxima können aus verschiedenen Bildern stammen.

| Profil | 95. Perzentil in ms | Längstes Bild in ms | Längste CPU-Aktualisierung in ms |
| --- | ---: | ---: | ---: |
| Performance | 455,7 → 395,0 | 827,9 → 586,7 | 153,7 → 34,8 |
| Ausgewogen | 608,1 → 587,8 | 1.068,0 → 665,7 | 149,8 → 19,9 |

Bei 15.988 m sank die CPU-Zeit von 153,7 auf 0,5 ms in Performance und von 149,8 auf 0,3 ms in Ausgewogen. Die neuen Maxima traten bei 5.670 bzw. 19.488 m auf. Das 95. Perzentil der CPU-Zeit in Performance stieg von 3,3 auf 4,2 ms, in Ausgewogen sank es von 4,7 auf 3,9 ms. Alle 512 Bildpaare blieben innerhalb der Grenzen für Aufrufe und Dreiecke. Das Vorladen belegt zeitweise zwei zusätzliche Texturen. Bei den 108 festen Ansichten stieg die Texturzahl in keinem Vergleich. Software-Rendering und schwankende Systemlast erlauben keine Aussage zur tatsächlichen Bildrate auf einer Grafikkarte oder Quest 3. Einzelne lange Bilder sind weiterhin möglich.

**Nachstellen** – Beide Dateien `tools/city-check.*` auch im Referenzverzeichnis ablegen. In beiden Arbeitskopien `node tools/city-check.mjs shots`, `node tools/city-check.mjs pass`, `node tools/city-check.mjs xr` und `node tools/city-check.mjs fly` getrennt ausführen. Für X die Umgebungsvariable `CITY_BASELINE` auf das absolute Verzeichnis `.cache/city-check` der Referenz setzen. Das Werkzeug speichert Bilder und Messdaten in der jeweiligen Arbeitskopie. Es prüft die Grenzen je Kamera, Tageszeit und Profil. IWER emuliert die Quest 3 mit beiden Augen.

**Prüfungen** – `npm test` mit 548 Tests, darunter 11 Stadtplantests, `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check` erfolgreich. `VITE_BASE_PATH=/flightsim/ npm run e2e` bestand alle 57 Browserprüfungen in 25,1 Minuten. Zwei Zeitüberschreitungen bei paralleler Last in Vorläufen (VR-Pausenmenü und Dreiecksprüfung im Übungstal) traten bei getrennten Läufen mit unveränderten Zeitlimits nicht mehr auf. Persönliche Sichtprüfung und Bildzeitmessung auf einer physischen Quest 3 bleiben offen.

### Paket G1 · Licht, Himmel und Wolken

Aus den Punkten 1, 3, 7 und 9 im [Grafik-Review](GRAFIK_REVIEW.md). Der trockene Tag wird klar und sonnig, der Boden heller als bei Regen. Unter der Gewitterfront wird er dunkler und kühler, Blitze werden breiter mit weichem Schein. In großer Höhe steht ein klarer Horizont unter dunklerem Blau. Rundlichere Wolken in VR und Performance kommen nur, wenn die Renderaufrufe gleich bleiben und die überdeckte Bildfläche höchstens 10 % wächst. Abendrot, Nacht, Cockpit und HUD behalten ihre Wirkung, kein zusätzlicher Renderdurchgang.

#### Abnahme G1 · Licht, Himmel und Wolken

**Stand** – Status **integriert, Eindruck auf der Quest 3 offen** (Claude). Basis `4606cf6` (Reservierung), Umsetzung auf `claude/great-albattani-wzfeo4`, geprüft auf `7817a68` mit Paket Y.

- **Tag** – Mehr Sonnen- und Himmelslicht bei Trockenheit, weniger bei Dauerregen. Ein Wolkenschatten nimmt 65 % des Sonnenlichts und lässt das Himmelslicht stehen, dadurch ist er heller und etwas kühler. Der Himmel ist blauer, Schleierwolken liegen nur noch in einzelnen Feldern. Die Vignette nimmt den Ecken 8 statt 20 % Licht.
- **Gewitter** – Unter der Front sind Boden, Himmel und Regenwolken dunkler, das Licht ist kühler. Der Blitzkanal hat einen mehrere Pixel breiten Kern mit weichem, bläulichem Schein. Folge, Dauer und Mindestabstand der Blitze sind unverändert.
- **Große Höhe** – Zwischen 4.000 und 8.000 m geht der Himmel in dunkleres Blau über, mit schmalem hellem Horizont. Der Dunst über dem Boden wird dünner. Hinter dem geladenen Gelände zeichnet der Himmelsshader fernes Land im selben Farbton weiter. Die Geländekacheln sind bei 32,9 km weiterhin ganz ausgeblendet, ihr Rand bei 36 km bleibt verborgen.
- **Wolken in Performance und WebXR** – Umgesetzt, weil beide Grenzen eingehalten sind. Jede Wolke besteht aus vier kleineren, rundlichen Karten statt aus drei breiten. Steiler als etwa 51° über dem Horizont beginnen sie auszublenden, ab etwa 72° sind sie weg. Die Volumenwolken am Desktop behalten ihre Form.

**Vergleichsbilder** mit gleicher Kamera und gleichem Flugzustand: [Börde, Königssee, Schwarzwald und Übungstal](images/licht-tag.webp) · [Gewitterfront und 9.500 m](images/licht-front-hoehe.webp) · [WebXR](images/licht-vr.webp) · [WebXR mit Blick nach oben](images/licht-wolken-vr.webp) · [Blitze](images/licht-blitz.webp) · [Abendrot und Nacht](images/licht-abend-nacht.webp). Chromium mit SwiftShader, 960 × 540 Pixel, WebXR mit IWER als Quest 3.

**Bodenhelligkeit** (Mittelwert 0 bis 255, untere 45 % des Bildes links und rechts der F‑16, vorher → nachher):

| Ort | Performance | Ausgewogen |
| --- | --- | --- |
| Börde, trocken | 89 → 103 | 76 → 95 |
| Börde, Regen | 100 → 91 | 87 → 82 |
| Königssee, trocken | 95 → 103 | 89 → 101 |
| Königssee, Regen | 91 → 86 | 78 → 76 |
| Schwarzwald, trocken | 58 → 63 | 52 → 60 |
| Schwarzwald, Regen | 56 → 50 | 50 → 47 |
| Übungstal, trocken | 81 → 88 | 68 → 79 |
| Ab Berlin, trocken | 127 → 136 | 115 → 132 |
| Ab Berlin, Gewitterfront | 114 → 67 | 102 → 58 |

In WebXR, gemessen am sichtbaren Bodenstreifen über der Börde: trocken 110 → 121, Regen 121 → 114.

**Kosten** – Kein zusätzlicher Renderdurchgang. Die Renderaufrufe sind in allen Bildpaaren gleich:

| Szene | Performance | Ausgewogen | WebXR |
| --- | --- | --- | --- |
| Börde, Tag | 75 | 141 | 100 |
| Königssee, Tag | 73 | 141 | 96 |
| Schwarzwald, Tag | 72 | 138 | 94 |
| Übungstal, Tag | 76 | 138 | 92 |
| Gewitterfront | 75 | 79 | 98 |
| 9.500 m, Tag | 68 | 130 | 86 |

In Performance kommen 8 bis 26 Dreiecke hinzu, in WebXR bis zu 48 für beide Augen. Die von Wolkenkarten überdeckte Bildfläche ändert sich rechnerisch um −0,3 bis +7,6 %, gemittelt über viele Orte für Desktop, Headset und Blick nach oben bei trockenem und bedecktem Himmel. Die Laufzeit der Shader ist ohne Grafikkarte nicht gemessen.

- **Abendrot und Nacht** – In Ausgewogen sind alle verglichenen Bilder pixelgleich, auch im Cockpit. In Performance und WebXR unterscheiden sich nur die Wolken, der Boden ist gleich hell.
- **Blitzschutz** – Bei den drei geprüften Einschlägen sind höchstens 0,27 % der Pixel weiß (alle Kanäle ab 245), vorher 0,08 %.
- **Grenzen** – Das Land hinter 33 km ist stilisiert und zeigt keine echten Orte. Über dem Übungstal bleibt unter dem dunkleren Himmel das helle Dunstband, weil dort Meer statt Land anschließt. Abendrot und Regen behalten in großer Höhe ihr bisheriges Band. `src/world/index.ts` gehört nicht zu G1, deshalb erkennt `sky.ts` die Deutschlandkarte am Geländeattribut `terrainLight`.

**Prüfungen** (Node.js 22, Chromium mit SwiftShader)

- Neu sind `tests/daylight.test.ts`, `tests/horizon.test.ts` und `tests/cloudCards.test.ts`, vor der Umsetzung rot, danach grün. In `tests/weatherFront.test.ts` ist die Front am Tag jetzt dunkler als Dauerregen statt gleich hell, in `tests/scenery.test.ts` gilt die neue Kartenzahl.
- `npm test` (65 Dateien, 467 Tests), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar` und `git diff --check origin/main` bestanden.
- Browsertests mit `VITE_BASE_PATH=/flightsim/`: 55/55 bestanden, in drei gleichzeitigen Teilen (`19 + 18 + 18`) gegen einen gemeinsamen Vorschauserver statt über `npm run e2e`.
- **Offen** – Bildzeit und Eindruck auf einer echten Quest 3 und einer echten Grafikkarte.

### Paket G2 · Übungstal

Aus Punkt 2 und dem Talteil von Punkt 5 im [Grafik-Review](GRAFIK_REVIEW.md). Hänge mit Fels, Geröll, Gras und Schnee nach Steigung und Höhe im Shader, geschlossene Waldstücke mit lichten Rändern, unregelmäßige Felder mit Wegen und Hecken, ruhiger Fluss mit Kiesufer. Nachts werden die Pistenlampen mit der Entfernung kleiner und schwächer, Sterne stehen hinter den Wolken. Geländehöhen, Kollision, Missionen, Piste und Anflug bleiben unverändert. In Performance und WebXR höchstens 5 % mehr Renderaufrufe und Dreiecke, sonst höchstens 20 %, weiterhin 0 verspätete Bilder im Tiefflug auf Ultra. Keine Änderungen an Dateien der Pakete X, G1 und Z sowie an `foliage.ts` und `src/game.ts`.

#### Abnahme G2 · Übungstal

**Stand** – Status **integriert, Messung auf der RTX 4070 Ti Super und der Quest 3 offen** (Claude). Basis `6463b2c`, Reservierung `77e7752`, Umsetzung auf `claude/fervent-maxwell-t8w7dl`.

- **Hänge** – Der Bodenshader mischt Gras, Geröll, Fels und Schnee nach Steigung, Höhe und einer Struktur mit vier Größen von 19 bis 690 m. Fels wird von der Seite projiziert und verschmiert deshalb an Steilwänden nicht. Licht und Bewuchs folgen einer einmal berechneten Reliefkarte (640 × 768, 36 m je Texel) statt den Dreiecken, dadurch sind deren Kanten nicht mehr zu sehen.
- **Wald** – Geschlossene Waldstücke mit lichten Rändern an den Hängen, Hecken, Ufergehölz und einzelne Bäume in den Wiesen. Zwei Instanzgruppen mit 20 und 6 Dreiecken je Baum ersetzen die bisherige. Jeder Baum hat eine eigene Reichweite und schrumpft davor in die auf den Hang gemalten Kronen hinein. Die Zellen wachsen mit höchstens 0,5 ms je Bild voraus.
- **Felder** – Streifen wechselnder Breite, geteilt durch schräge Grenzen und Querwege, mit Hecken, Wegen und Grasrändern. Die Rechenfunktion in `valleyPlan.ts` und der Shader nutzen dieselbe Aufteilung, ein Browsertest vergleicht beide.
- **Fluss** – Ruhiges Wasser mit Tiefe, leichter Strömung und Himmelsspiegelung, Ufer aus Kies und hohem Gras. Das Wellenmuster ist weg.
- **Nacht** – Die Lichthöfe der Pistenlampen werden mit der Entfernung kleiner und schwächer, jede zweite Lampe zuerst. Die Schwellen bleiben immer sichtbar. Sterne blenden hinter Wolken aus.
- **Unverändert** – Geländehöhen (Prüfsumme über 10.000 Punkte), Kollision, Missionen, Ringe, Schießplatz, Flugplatz und Brücke. `foliage.ts`, `clouds.ts`, `height.ts`, `pavement.ts` und `src/game.ts` sind nicht geändert.

**Schnittstellen** – `createWorld` ist unverändert. `createForest` nimmt jetzt die Reliefkarte und liefert `update`, `setGround`, `thin` und `each`. `valleyPaint` ist weiterhin die Farbkarte für Staub und Gischt, wird aber nicht mehr gezeichnet.

**Vergleichsbilder** mit altem Stand links und neuem Stand rechts, gleicher Kamera und gleichem Flugzustand: [Tag](images/uebungstal-tag.webp) · [Abendrot](images/uebungstal-abendrot.webp) · [Nacht](images/uebungstal-nacht.webp). Von oben nach unten Tiefflug, Landetraining, Kunstflug und Schießplatz, jeweils Außenansicht und Cockpit. Ausgewogen, Chromium mit SwiftShader.

**Messwerte** (Renderaufrufe / Dreiecke, vorher → nachher, sechs Orte zwischen Flugplatz und Gipfel, trockener Tag):

| Ort | Performance Cockpit | Ausgewogen außen | Ultra Cockpit | WebXR, beide Augen |
| --- | --- | --- | --- | --- |
| Tal bei z = −7.000 | 45 / 187.097 → 46 / 156.191 | 139 / 262.876 → 140 / 180.848 | 45 / 355.448 → 46 / 273.420 | 98 / 331.872 → 100 / 306.248 |
| Brücke | 50 / 200.720 → 51 / 166.490 | 143 / 271.346 → 144 / 175.656 | 50 / 392.956 → 51 / 297.266 | 104 / 342.692 → 106 / 313.540 |
| Steilhang | 43 / 179.310 → 44 / 155.536 | 138 / 252.174 → 139 / 193.556 | 43 / 328.076 → 44 / 269.458 | 92 / 303.184 → 94 / 291.956 |

Über alle sechs Orte und vier Profile höchstens 2,3 % mehr Renderaufrufe und überall weniger Dreiecke. Die Obergrenzen des Waldes liegen an der dichtesten Stelle bei 180.960 Dreiecken in Ausgewogen und Ultra (vorher fest 152.000) und 52.038 in Performance und WebXR (vorher 50.660), ein Test hält sie fest.

- **Tiefflug mit 300 m/s bei 144 Bildern je Sekunde** – Die Auswahl der Bäume braucht im Mittel 0,09 ms, in 99 % der Bilder höchstens 1,0 ms, im längsten Bild 5,2 ms. Die längsten Skriptzeiten im Cockpit stammen vorher wie nachher vom Hochladen der Anzeigen (rund 23 und 20 ms). Kein Baum erscheint oder verschwindet in sichtbarer Größe.
- **Bodenshader** – Auf SwiftShader dauert ein Bild im Tal in Performance rund 17 % und in Ultra rund 16 bis 23 % länger als vorher. Damit liegt das Tal auf Ultra gleichauf mit den Tiefflügen über Königssee und Schwarzwald. SwiftShader rechnet Texturzugriffe auf dem Prozessor, die Werte sind keine Zeiten einer Grafikkarte.
- **Laden** – Reliefkarte und Strukturen entstehen beim Start und verlängern ihn hier um rund 0,5 s (2,9 → 3,4 s). Keine Downloads oder Abhängigkeiten.

**Ausgeführte Prüfungen** – `npx tsc --noEmit`, `npm test` (67 Dateien, 487 Tests), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, Browsertests mit `VITE_BASE_PATH=/flightsim/` in zwei getrennten Teilen (zusammen 56 Tests) und `git diff --check`, alle fehlerfrei auf dem Stand mit `393e38f` von `main`.

**Offen** – Verspätete Bilder im Tiefflug auf Ultra, außen und im Cockpit, auf der RTX 4070 Ti Super nachmessen. Bildrate und Eindruck auf einer echten Quest 3 prüfen.

### Paket Z · Messerflug und Lichterketten

Teil 1 (Messerflug): Tolerantere Wertung (60–120° Schräglage, Nase ±35°, bis 45° Kursänderung für 1,5 s mit 0,3-s-Ausreißertoleranz, höhere Punktzahl bei sauberer 90°-Lage), Live-Hinweis für Desktop und VR mit Schräglage, Korrekturhinweis oder Restzeit sowie JSBSim-Tastaturtests bei 30, 72 und 120 FPS ohne Verschlechterung des bestehenden Testflugs oder Änderungen an Physik und anderen Figuren. Teil 2 (Flughäfen und Leitungen in Deutschland, Punkte 5 und 10 aus `GRAFIK_REVIEW.md`): Pistenlampen mit Entfernungsabschwächung statt verschmelzender Balken bei gut erkennbarem Nachtanflug und weiches Ausblenden der Leitungsseile zwischen 1,5 und 3 km bei stehenden Masten — ohne zusätzliche Renderaufrufe, mit gleicher Wirkung in Performance und WebXR.

#### Abnahme Z · Messerflug und Lichterketten

**Stand** – Status **integriert, Probeflug offen** (Gemini). Basis `4606cf6`, Reservierung `1707e92`, TDD-Tests `a3f4fbd`, Umsetzung und Vergleichsbilder `64d46e3` auf `feature/z-messerflug-lichterketten`, zusammengeführt mit aktuellem `main` (`0e6b4e2` inklusive Paketen Y und G1). Keine Dateien aus Paket X oder G1 geändert.

- **Teil 1 · Messerflug (`src/missions/aerobatics.ts`, `tests/aerobatics.test.ts`)**
  - **Toleranzen und Ausreißerpuffer** – Auf dem unveränderten 24-Hz-Simulationsraster gelten nun `60°` bis `120°` Schräglage (aus `atan2(|wing.y|, up)`, unabhängig vom Nickwinkel), Nase `±35°` über/unter dem Horizont und bis `45°` horizontale Kursänderung über `1,5 s` gültige Haltezeit. Kurze Ausreißer bis `0,3 s` pausieren nur die Haltezeit statt abzubrechen; erst nach `> 0,3 s` wird der Versuch zurückgesetzt. Die übrigen vier Figuren, die 35-s-Überspringlogik aus Paket W und die Flugphysik blieben unverändert.
  - **Wertung** – Näher an `90°` Schräglage, geringere Kursänderung, weniger Höhenverlust, ruhigere Drehraten und weniger Ausreißer liefern mehr Punkte (`1..100`). Der bestehende JSBSim-Fünf-Figuren-Testflug in `tests/aerobatics.test.ts` verbesserte sich beim Messerflug von `83` auf `86` bei identischen übrigen vier Noten (`[96, 92, 86, 97, 62]`, gleich bei 30, 72 und 120 Hz).
  - **Live-Hinweis (Desktop & VR)** – `hint()` zeigt beim Messerflug live die gerundete Schräglage (`XX°`) und genau was fehlt: `weiter rollen` (`< 60°`), `zurück rollen` (`> 120°`), `Nase hoch` (`< −35°`), `Nase runter` (`> +35°`), `nicht ziehen` (`> 45°` Kursänderung) oder `halten X,X s` mit Restzeit. Die VR-Kurzfassung bleibt bei `24–29` Zeichen (ohne 3-s-Vormeldung) und passt ungestaucht ins `800×92`-VR-Hinweisfeld.
  - **Neue Tests** – Synthetische Grenz-, Ausreißer- (`0,2 s` vs. `0,45 s`) und Hinweisprüfungen (Desktop und VR) sowie echte JSBSim-Tastaturflüge (`assist: false`, voll rollen und bei `60°`, `70°`, `80°` und `90°` loslassen, links und rechts, mit und ohne Nachtippen sowie mit vollem Ziehen `pitch = 1`), jeweils identisch bei 30, 72 und 120 Hz.
- **Teil 2 · Flughäfen und Leitungen in Deutschland (`src/world/runwayLayer.ts`, `src/world/powerLines.ts`, `tests/lightsAndWires.test.ts`)**
  - **Pistenlampen (`runwayLayer.ts`)** – `PointsMaterial` mit `customProgramCacheKey` (`runway-lamps-attenuated-v1`) und `onBeforeCompile` skaliert Punktgröße (`1,0 → 0,36`) und additive Helligkeit (`1,0 → 0,28`) weich nach Kameradistanz `length(mvPosition.xyz)` und blendet sekundäre Zwischenlampen über das Vertex-Attribut `aTier` zwischen `1,5` und `4,2 km` aus. Die Piste bleibt im Nachtanflug klar mit Schwelle, Rand- und Rollweglichtern erkennbar, ohne zu weißen Balken zu verschmelzen. Exportierte Hilfsfunktion `lampAttenuation(distance, secondary)` für reine Unit-Tests.
  - **Leitungsseile (`powerLines.ts`)** – `LineBasicMaterial` der Seile erhält über `customProgramCacheKey` (`power-wires-fade-v1`) und `onBeforeCompile` eine weiche Ausblendung `1.0 - smoothstep(1500.0, 3000.0, length(mvPosition.xyz))`. Die Gittermasten (`InstancedMesh`) bleiben unverändert stehen. Exportierte Hilfsfunktion `wireFade(distance)` für reine Unit-Tests.
  - **Schnittstellen** – Bestehende Aufrufer (`src/world/germanyTerrain.ts`, `src/game.ts`, `src/missions/index.ts`) blieben vollständig unberührt.
- **Vergleichsbilder und Kosten** – Gleicher eingefrorener Flugzustand (`t = 0 s`, Chromium mit SwiftShader, Desktop `960 × 540`, WebXR IWER Quest 3 `1200 × 660`, im Vergleichsbild auf `640 × 360` je Feld, links Vorher `1707e92`, rechts Nachher):
  - **[Pistenlampen München Nachtanflug](images/z-pistenlampen.webp)** (`85700 / 315865`, 130 m über Grund, Kurs `083°`, Nacht, oben Ausgewogen Cockpit, unten WebXR Performance).
  - **[Freileitungen Deutschland](images/z-freileitung.webp)** (`75000 / 330000`, 900 m Höhe, Kurs `020°`, Tag, oben Ausgewogen Cockpit, unten WebXR Performance).

  | Szene und Profil | Draw Calls vorher → nachher | Dreiecke vorher → nachher | Texturen vorher → nachher |
  | --- | ---: | ---: | ---: |
  | München Nacht · Ausgewogen | 66 → 66 | 538.986 → 538.986 | 64 → 64 |
  | München Nacht · Performance | 61 → 61 | 258.856 → 258.856 | 55 → 55 |
  | München Nacht · WebXR Performance | 134 → 134 | 526.268 → 526.268 | 48 → 48 |
  | Freileitung Tag · Ausgewogen | 54 → 54 | 413.346 → 413.346 | 61 → 61 |
  | Freileitung Tag · Performance | 51 → 51 | 244.312 → 244.312 | 51 → 51 |
  | Freileitung Tag · WebXR Performance | 108 → 108 | 493.492 → 493.492 | 45 → 45 |

  Keine zusätzlichen Renderaufrufe, Dreiecke, Texturen oder Renderdurchgänge; identische Wirkung in Ausgewogen, Performance und WebXR (pro Auge über `mvPosition`).
- **Prüfungen** (Node.js 22.23.5, Google Chrome `/usr/bin/google-chrome` mit SwiftShader):
  - TDD-Vorlauf: `npx vitest run tests/aerobatics.test.ts tests/lightsAndWires.test.ts` vor Umsetzung wie erwartet mit 6 neuen Fehlschlägen rot; danach 20/20 grün.
  - Vollständige Suite auf `918d165` + Z: `npm test` (62 Dateien, 435 Tests), `npm run verify`, `npm run validate`, `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `prettier --check`, `git diff --check` und vollständige Playwright-Browsersuite **55/55** bestanden (`22 + 18 + 15` in drei disjunkten Läufen gegen das 10-Minuten-Befehlslimit).
  - Nach Zusammenführung mit aktuellem `main` (`0e6b4e2` inkl. Paketen Y und G1): `npm test` (66 Dateien, 473 Tests, davon 17 in `tests/aerobatics.test.ts` und 3 in `tests/lightsAndWires.test.ts`), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build` (0 Warnungen), `npm run hangar`, `git diff --check` sowie die 6 betroffenen Browsertests (`München|Frankfurt|Felder der Börde|Kunstflug|COM 1`, 6/6) bestanden.
- **Offen** – Persönlicher Probeflug im Messerflug (Tastatur und VR-Hinweisfeld auf echter Quest 3) sowie subjektive Sichtprüfung der Nachtanflüge und Freileitungen auf echter Grafikkarte und Quest 3 bleiben bei Daniel. Die Pistenlampen im Übungstal (`src/world/index.ts`) gehören wie im Grafik-Review getrennt zu G2.

### Paket WB1 · Freifallbomben Mk 82

Setzt R, T, Y, CP3 und CP4 fort. Vier selbst modellierte Übungsbomben Mk 82 an Flügelträgern (außen und im Hangar), wählbar über **X**, **A-G** am UFC und die SMS-Seite (inklusive Checkliste ARM). CCIP-Zielkreis und Falllinie auf dem HUD aus derselben Flugbahnrechnung (Schwerkraft, Luftwiderstand, Geländehöhe, höchstens 30 Hz), Mindesthöhe mit **LOW**-Warnung. Großer Bombenkreis mit Abstandsringen am Schießplatz, Abstands-Rückmeldung nach Einschlag und Zerstörung von Bodenzielen im Wirkungsradius ohne Änderung bestehender Wertungen/Bestwerte. Wirkung mit Blitz, Feuerball, Erdfontäne/Wasserfontäne, Druckwelle, Rauchsäule und bis zu 8 flachen Kratern sowie synthetisiertem Auslöse-, Pfeif- und Explosionsgeräusch mit Schallverzögerung, VR-Haptik und Wiederholung (einschließlich Bombenkamera). Fester 120-Hz-Takt ohne Three.js in der Waffenlogik, keine Änderungen an `src/world/` (G4/Übungstal), höchstens +4/+8 Renderaufrufe je Auge ohne/mit Explosion.

### Paket G4 · Wald, Hänge, Felder und Stadtrand

Zuerst den Berliner Stadtrand begrünen, dann Waldkronen, Hangbewuchs, Feldraine und einzelne Hoflichter in beiden Bodenvarianten prüfen. Vergleich an fünf Orten bei Tag und Nacht in Ausgewogen, Performance und WebXR.

### Paket CP4 · Bildschirme mit Seiten

Setzt CP1 bis CP3 fort. Beide Bildschirme lassen sich über ihre Randtasten bedienen wie in einer F-16C. Unten liegen je drei belegbare Seiten und SWAP, die aktive Seite öffnet das Menü. Seiten: HSD mit anklickbaren Zielen, SMS, FCR, ENG, ADI, SYS und CHKL. Beschriftet sind nur Tasten mit Wirkung. Start mit HSD links und ENG rechts, ohne Eingabe bleiben Missionen, Wertung und Hinweise gleich. Höchstens eine Anzeige pro Bild, gleiche oder kleinere Texturen, keine höhere Zeichenrate, höchstens 1 zusätzlicher Renderaufruf je Auge. Dateien von G4 in `src/world/` bleiben unberührt.

#### Seiten und Randtasten

Tasten im Uhrzeigersinn: 1–5 oben von links, 6–10 rechts von oben, 11–15 unten von rechts, 16–20 links von unten. Die Schrift steht neben der Taste. Eine Taste ist nur beschriftet, solange sie etwas ändert, zum Beispiel fehlt **RNG+** in der größten Reichweite.

| Seite | Taste | Beschriftung | Wirkung |
| --- | --- | --- | --- |
| alle | 15 | SWAP | tauscht linken und rechten Bildschirm mit allen Seiten |
| alle | 14, 13, 12 | Seitenname | öffnet die Seite auf diesem Platz. Auf der aktiven Seite öffnet und schließt die Taste das Menü |
| alle | Wippe oben links | – | Helligkeit dieses Bildschirms, oben heller |
| alle | Wippe oben rechts | – | Kontrast dieses Bildschirms, oben stärker |
| Menü | 19, 18, 17, 3, 7, 8, 9 | FCR, ENG, ADI, CHKL, SMS, HSD, SYS | legt die Seite auf den aktiven Platz. Liegt sie schon woanders, tauschen beide Plätze |
| HSD | 19, 18 | RNG+, RNG− | Reichweite 2, 5, 10, 20 oder 40 Seemeilen |
| HSD | 17 | CLR | hebt den gewählten Wegpunkt auf, nur mit Wegpunkt |
| HSD | 7 | CEN, DEP | Flugzeug in der Mitte oder weiter hinten mit mehr Sicht nach vorn |
| HSD | 8 | HDG, N UP | Flugrichtung oder Norden oben |
| HSD | 9 | MAP | Geländekarte an oder aus |
| HSD | Kartenfläche | – | Das nächste Ziel unter dem Zeiger wird Wegpunkt des UFC |
| SMS | 19, 18 | GUN, AAM | wählt Bordkanone oder AIM-9X, angeboten wird die jeweils andere Waffe |
| FCR | 19, 18 | RNG+, RNG− | Reichweite 2, 5, 10, 20 oder 40 Seemeilen |
| FCR | 17 | AZ60, AZ30, AZ10 | Suchbereich zu beiden Seiten in Grad |
| FCR | 7 | NEXT | wählt den nächsten Kontakt, nur mit Kontakten |
| FCR | 8 | DROP | hebt die Auswahl auf, nur mit Auswahl |
| FCR | Radarfläche | – | wählt den Kontakt unter dem Zeiger |
| CHKL | 19, 18, 17 | T/O, LDG, ARM | Liste für Start, Landung oder Waffeneinsatz, angeboten werden die beiden anderen |
| ENG, ADI, SYS | – | – | nur Anzeige |

Die Tasten 1, 2, 4, 5, 6, 10, 11, 16 und 20 sowie die beiden unteren Wippen bleiben ohne Beschriftung und ohne Trefferfläche. So passen in VR bei 75 % überall 4,5 cm große Tastfelder neben die übrigen.

#### Abnahme CP4 · Bildschirme mit Seiten

**Stand** – Status **integriert, Eindruck auf der Quest 3 offen** (Claude). Basis `23aaddb`, Reservierung `79f1fe8`, Umsetzung auf `claude/elegant-fermi-l3sdcb`. FCR und CHKL sind enthalten, ein Folgepaket ist nicht nötig.

- **Bedienung** – Alle Seiten aus der Tabelle sind fertig. Ein Test drückt auf jeder Seite und im Menü alle 20 Tasten und verlangt: Beschriftete Tasten ändern etwas, alle anderen reagieren nicht. Eine Seite liegt nie doppelt auf den sechs Plätzen.
- **HSD und UFC** – Beide lesen denselben Wegpunkt. Ein Klick auf die Karte wählt das nächste Ziel im Umkreis von 42 Pixeln der Anzeige. Zeigt der Strahl auf eine leere Stelle der Karte, feuert der Trigger in VR wie bisher.
- **FCR** – Zeigt Drohnen, Führungsflugzeug, Flügelmann und die Verkehrsflugzeuge der deutschen Flughäfen, solange das Spiel sie fliegen lässt. Suche 30 Grad nach oben und unten, höchstens zweimal pro Sekunde. Gelände zwischen beiden Flugzeugen verdeckt den Kontakt. Die Waffen kennen das Radar nicht.
- **CHKL** – Jeder Punkt kommt aus einem Zustand des Spiels und hakt sich selbst ab. Punkte zum Abhaken von Hand gibt es nicht.
- **SMS** – Das Flugzeugmodell trägt außer den zwei AIM-9X an den Flügelspitzen keine Außenlasten, deshalb zeigt die Seite nur diese und die Bordkanone.
- **Tastfelder** – 20 Felder zu 60 mm passen nicht um einen 35 cm breiten Rahmen. Die Tasten haben jetzt 60 statt 46 mm Abstand. Nutzbar sind die 13 Tasten neben den Beschriftungen und die beiden oberen Wippen mit je zwei Feldern. Jedes misst 60 mm, bei 75 % also 45 mm, ohne Überlappung untereinander. Auch die Schrift im Glas löst die Taste aus. Der Fahrwerkshebel steht vor dem linken Rand des linken Bildschirms. Von den Augen und vom Körper aus sind alle Tasten frei, nur ein Strahl genau geradeaus von links trifft dort den Hebel.
- **Nahansicht** – **I** und der Knopf oben rechts schalten Tastatur, linken Bildschirm, rechten Bildschirm und normale Sicht durch. Aus der normalen Sicht liegen bei waagerechtem Blick die unteren Tasten unter dem Bildrand, ihre Schrift ist sichtbar und anklickbar.
- **Abgleich mit der Anleitung** – Die nachgereichte PDF zu den Bildschirmen ließ sich öffnen und diente nur als Referenz. Danach änderten sich die Plätze im Menü und die Seiten der Wippen. Abweichungen: Die Wippen sitzen oben statt unten, weil unten die Tastfelder der Seiten liegen. **DEP** und **CEN** sitzen rechts statt oben. Abwurf, Zielbehälter, Datenlink und Testseiten fehlen, weil das Spiel diese Systeme nicht hat. Nichts aus der Anleitung liegt im Repository.
- **Grenzen** – `src/game.ts` reicht Mauszeiger, Nahansicht und die Liste der anderen Flugzeuge weiter. Dateien in `src/world/` blieben unverändert, keine neuen Abhängigkeiten. Aufnahmen und Physik sind unverändert.
- **Zeichenzeit und Uploads** (`tests/support/cockpitBench.ts`, je 2 Sekunden im gleichen Flug, SwiftShader, Startbelegung)

  | Anzeige | Uploads je Sekunde, Deutschland 144 Hz | Übungstal 72 Hz | Zeichnen je Bild in ms, Deutschland | Übungstal |
  | --- | --- | --- | --- | --- |
  | HUD | 29 → 29 | 24 → 24 | 2,0 → 2,0 | 2,0 → 1,9 |
  | Linker Bildschirm | 10 → 10 | 9,5 → 9,5 | 1,3 → 2,4 | 2,0 → 2,3 |
  | DED | 5 → 5 | 5 → 5 | 0,5 → 0,4 | 0,4 → 0,5 |
  | Rechter Bildschirm | 3 → 3 | 3 → 3 | 0,4 → 0,4 | 0,5 → 0,4 |

  Texturgrößen und übertragene Texturpixel sind gleich, weiterhin höchstens ein Upload pro Bild. Drehen und Kopieren der fertigen Karte mit ihren zusätzlichen Zielen kostet auf dem Prozessor etwas mehr als vorher, das Aufzeichnen der Zeichenbefehle dafür weniger (29,8 → 22,0 ms je Sekunde in Deutschland, 15,8 → 17,3 im Übungstal). Die langsamsten 1 % der Bilder brauchen für alle Anzeigen 12,3 → 13,5 ms in Deutschland und 14,1 → 13,0 ms im Übungstal.
- **Kosten** (Cockpit allein, gleicher Zustand, beide Stände direkt nacheinander, `tests/support/cockpitViews.html`)

  | Ansicht | Renderaufrufe vorher → nachher | Dreiecke vorher → nachher |
  | --- | --- | --- |
  | Blick im Flug | 28 → 28 | 101.447 → 102.927 |
  | Pilot im Hangar | 35 → 35 | 106.339 → 107.819 |
  | VR 75 %, geradeaus, beide Augen | 56 → 56 | 202.894 → 205.854 |
  | VR 75 %, Blick nach links, beide Augen | 61 → 61 | 207.308 → 209.860 |
  | VR 75 %, Blick nach rechts, beide Augen | 58 → 58 | 207.580 → 210.132 |
  | Texturen im Speicher | 12 → 12 | – |

  Solange eine Taste oder ein Ziel hervorgehoben ist, kommt ein Renderaufruf je Auge dazu. Bildzeiten auf einer Grafikkarte ließen sich hier nicht messen.
- **Bilder** – [Alle Seiten bei Tag und Nacht](images/mfd-seiten.webp) · [Nahansicht links und rechts](images/mfd-nah.webp) · [Pilotensicht bei Tag und Nacht](images/mfd-pilot.webp) · [VR bei 75 %, Tag und Nacht](images/mfd-vr.webp). Flugzustand, Waffen und Kontakte sind für die Bilder gestellt. Die VR-Bilder sind am Rechner gerendert, nicht im Headset aufgenommen.
- **Prüfungen** (Node.js 22, Chromium mit SwiftShader)
  - Neu: `tests/mfd.test.ts` (Seitenwahl, Belegung, Tauschen, Kartenauswahl, Waffen, Radarseite, Zurücksetzen), `tests/radar.test.ts`, `tests/checklists.test.ts`, `tests/mfdBezel.test.ts` (Tastfelder, Sicht, Hervorhebung, Nahansicht) und `tests/mfdScreens.test.ts` (Inhalt und Schriftgröße der Seiten, Zwischenspeicher der Karte). In `tests/browser.spec.ts` vier Tests mit echten Mausklicks: Seitenwechsel, Menü und Tauschen bei 1280 × 720 und 1920 × 1080, Zielwahl auf der Karte in der Nahansicht, Radar und Waffenwahl.
  - `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `node tools/export-cockpit.mjs` und `git diff --check` bestanden.
  - `npm test` in zwei gleichzeitigen Teilen: 681 von 682 Tests bestanden. In `tests/trainingValley.test.ts` überschritt ein Test unter dieser Last die Grenze von 5 Sekunden. Allein lief die Datei fehlerfrei durch (14 Tests).
  - Browsertests mit `VITE_BASE_PATH=/flightsim/` in zwei gleichzeitigen Teilen: 71 von 71 bestanden (36 + 35).
  - Der erste CI-Lauf auf `b873d71` scheiterte an zwei Zeitüberschreitungen (MFD bei 1920 × 1080, VR-Funk), Pages blieb beim alten Stand. Der CI-Rechner war in diesem Lauf bei vielen Tests 1,4- bis 1,9-mal langsamer als zuvor. Der VR-Funktest braucht hier auf altem und neuem Stand gleich lang (58,4 und 58,3 s, je zwei Läufe gleichzeitig). Danach fragt der MFD-Test je Klick nur einmal statt dreimal ab, die MFD-Tests stehen am Ende der Datei, und das Zeitlimit je Test beträgt 180 statt 110 Sekunden. Keine Prüfung entfiel.
- **Offen** – Lesbarkeit, Reichweite und Haptik auf der Quest 3 sowie Bildzeiten auf der RTX 4070 Ti Super. `Viper-Cockpit.blend` wurde ohne Blender nicht neu erzeugt.

### Paket CP3 · UFC mit ICP und DED

Setzt CP1 und CP2 fort. Tastatur und Datenanzeige lassen sich bedienen wie in einer F-16C: Seite wählen, Feld wählen, Wert eintippen, mit ENTR bestätigen. Jede Eingabe hat im Spiel eine sichtbare Wirkung, Systeme ohne Gegenstück im Spiel melden **NOT AVAIL**. Ohne Eingabe bleiben Wertung, Ziele, Ringe und Hinweise aller Missionen gleich. Alle Tasten sind mit Maus, Touch, Greifhand und Zeigestrahl bedienbar und messen in VR bei 75 % mindestens 4,5 cm. Dazu kommt am PC eine Nahansicht von Tastatur und DED. Das DED wird nur bei Änderung über die Verteilung aus Y gezeichnet, höchstens rund zehnmal pro Sekunde. Keine weitere im Flug hochgeladene Textur, höchstens 1 zusätzlicher Renderaufruf je Auge. Dateien von X in `src/world/` bleiben unberührt.

**Tasten und Seiten** – Ohne aktives Feld öffnen die Ziffern ihre Seite, im Feld geben sie Zahlen ein.

| Taste | Wirkung im Spiel |
| --- | --- |
| COM 1 | Funk anfragen oder bestätigen, wie bisher |
| LIST | Auswahl weiterer Seiten: 2 BNGO, 3 DATA, 5 CRUS, 6 TIME, 8 FIX |
| A-A · A-G | Wählt AIM-9X oder Bordkanone, sofern die Mission Waffen hat. Sonst NOT AVAIL |
| COM 2 · IFF · 3 · 9 A-CAL · 0 M-SEL | NOT AVAIL für zwei Sekunden. 0 macht nur auf MARK die gespeicherte Position zum Ziel |
| ENTR | Übernimmt die Eingabe, wenn sie gültig ist. Ungültige Werte blinken |
| RCL | Löscht die letzte Ziffer, beim zweiten Druck die ganze Eingabe. Ohne Eingabe zurück zu CNI |
| Vierwegeschalter | RTN zurück zu CNI · ▲ ▼ Feld wechseln, auf Seiten mit höchstens einem Feld wie die Wippe · SEQ je nach Seite |
| Wippe ◄ ► | Voriger und nächster Wegpunkt, auf anderen Seiten der Wert des Feldes |

| Seite | Inhalt und Wirkung |
| --- | --- |
| CNI (Start) | Funkkanal, Wegpunkt mit Kurs und Entfernung, Flugzeit, Kurs, gesetzte Grenzen. SEQ öffnet DATA |
| DATA | Geschwindigkeit, Höhe, Tank, Fahrwerk |
| 4 STPT | Nummer eingeben oder mit der Wippe blättern. SEQ springt zum nächstgelegenen Ziel der nächsten Gruppe, 0 wählt wieder automatisch. Ziel erscheint auf HUD, HSD und HSI |
| 2 ALOW | Mindesthöhe über Grund und über Meer in Fuß. Darunter blinkt ALOW auf dem HUD |
| LIST 2 BNGO | Kraftstoffgrenze in Pfund. Darunter blinkt BINGO auf dem HUD |
| 5 CRUS | Entfernung, Flugzeit und Resttreibstoff bis zum Wegpunkt |
| 6 TIME | Flugzeit und Stoppuhr. Wippe ► startet und stoppt, ◄ setzt zurück |
| 7 MARK | ENTR speichert die Position als Wegpunkt 91 bis 99, danach macht 0 M-SEL sie zum Ziel |
| 1 T-ILS | Bahn wählen. HUD zeigt Abweichung von Anfluglinie und Gleitweg. SEQ schaltet ab und wieder ein |
| 8 FIX | Position, Höhe und Kurs |

#### Abnahme CP3 · UFC mit ICP und DED

**Stand** – Status **integriert, Eindruck auf der Quest 3 offen** (Claude). Basis `62c06ad`, Reservierung `63d7bf9`, Umsetzung auf `claude/elegant-fermi-l3sdcb`. T-ILS ist enthalten, weil Schwellen, Richtung und Höhe aller Bahnen schon vorliegen.

- **Sichtbare Wirkung** – Alle 24 Tasten arbeiten. Ein gewählter Wegpunkt erscheint auf dem HUD als Raute mit Name, Kurs und Entfernung, am Kompassband als Winkel, auf dem HSD als Linie mit Kreis und auf dem HSI als Zeiger mit Entfernung. Liegt er außerhalb des Blickfelds, sitzt die Raute durchgestrichen am Rand. **ALOW** und **BINGO** blinken gelb auf dem HUD.
- **Ohne Eingabe** bleibt alles wie vorher, auch HUD, HSD und HSI. Ring, Wertung, Ziele und Hinweise kennen den Wegpunkt nicht. Ein Neustart löscht alle Eingaben, **RESET** links öffnet nur die Startseite.
- **Wegpunkte** – Übungstal: Bahn, Brücke, Schießplatz, sechs Ringe, fünf Streckenpunkte und die festen Bodenziele. Deutschland: 58 Städte, 29 Flughäfen, die Landschafts- und Bauwerksanflüge sowie 82 Bahnrichtungen für T-ILS. Nichts davon ist neu erfunden.
- **T-ILS** – Gleitweg 3 Grad auf einen Punkt 300 m hinter der Schwelle. Empfang bis 25 Seemeilen und 35 Grad neben der Anfluglinie. Vollausschlag bei 3 Grad seitlich und 1 Grad in der Höhe, darüber ist der Balken gestrichelt.
- **Am PC** – Die Taste unter dem Mauszeiger leuchtet dezent auf, der Zeiger wird zur Hand und zeigt den deutschen Namen. Ein Druck, der auf der Tastatur beginnt, dreht nie die Sicht, auch ein schneller Doppelklick nicht. **I** oder der neue Knopf oben rechts öffnet die Nahansicht. Sie ändert nur die Kamera und rückt Tastatur und DED zwischen Knopfleiste und Flugdaten. Im Hochformat am Handy wird der Bildwinkel größer, damit die Kamera nicht hinter dem Sitz landet.
- **Tastfelder** – Jedes misst 60,5 mm, bei 75 % also 45,4 mm, und überlappt kein anderes. Dafür sind die vier Drehknöpfe ohne Funktion (**SYM**, **BRT**, **CONT**, **DEPR**) entfallen. **Ausnahme** sind die vier Richtungen des Vierwegeschalters: Dreiecke von 9,1 × 4,5 cm bei 75 %, Spitze zur Mitte.
- **Umsetzung** – `ufc.ts` enthält die Logik ohne Three.js, `waypoints.ts` die Ziele je Mission, `keypad.ts` Tasten und Trefferflächen, `closeUp.ts` die Nahansicht. `src/game.ts` reicht nur Ziele, Geländehöhe, Mauszeiger und Waffenwahl weiter. Dateien in `src/world/` blieben unverändert, keine neuen Abhängigkeiten.
- **Wiederholung** – Sie zeigt nur die Außenansicht und liest die Tastatur nicht. Format der Aufnahmen und Physik sind unverändert, alte Aufnahmen laufen weiter.
- **Zeichnen** – Das DED behält 1024 × 320 Pixel und die Verteilung aus Y mit höchstens rund zehn Bildern pro Sekunde, ein Tastendruck erscheint im selben Bild. Keine weitere Textur.
- **Kosten** (Cockpit allein, gleicher Zustand, `tests/support/cockpitViews.html`)

  | Ansicht | Renderaufrufe vorher → nachher | Dreiecke vorher → nachher |
  | --- | --- | --- |
  | Blick im Flug | 28 → 28 | 101.355 → 101.447 |
  | Pilot im Hangar | 35 → 35 | 106.247 → 106.339 |
  | VR 75 %, geradeaus, beide Augen | 56 → 56 | 202.710 → 202.894 |
  | VR 75 %, Blick nach links, beide Augen | 49 → 49 | 208.330 → 208.490 |
  | Texturen im Speicher | 12 → 12 | – |

  Solange eine Taste hervorgehoben ist, kommt ein Renderaufruf je Auge dazu. Diese Zahlen sind gezählt. Bildzeiten auf einer Grafikkarte ließen sich hier nicht messen.
- **Bilder** – [Nahansicht](images/ufc-nah.webp) · [Seiten des DED](images/ufc-seiten.webp) · [Tastatur bei Tag und Nacht](images/ufc-tastatur.webp) · [HUD mit Wegpunkt, Warnungen und T-ILS](images/ufc-hud.webp) · [VR bei 75 %, Tag und Nacht](images/ufc-vr.webp). Die VR-Bilder sind am Rechner gerendert, nicht im Headset aufgenommen.
- **Prüfungen** (Node.js 22, Chromium mit SwiftShader)
  - Neu: `tests/ufc.test.ts` (48 Tests für Eingabe, Seiten, Warnungen, Navigation und Zurücksetzen), `tests/waypoints.test.ts` (9) und `tests/keypad.test.ts` (17 für Tastfelder, Hervorhebung, Nahansicht, Anzeigen und Neustart). In `tests/browser.spec.ts` zehn Tests: alle 24 Tasten mit echten Mausklicks bei 1280 × 720 und 1920 × 1080, Wegpunkt mit Mindesthöhe, Nahansicht und Neustart, Waffenwahl. Der bestehende COM-1-Test gibt zusätzlich in VR bei 75 % einen Wegpunkt mit dem Zeigestrahl ein und prüft die Vibration.
  - Auf dem gemeinsamen Stand mit `8c82caf`: `npm test` (74 Dateien, 622 Tests, in zwei gleichzeitigen Teilen), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `node tools/export-cockpit.mjs` und `git diff --check` bestanden.
  - Browsertests mit `VITE_BASE_PATH=/flightsim/` in zwei gleichzeitigen Teilen: 60 von 61 bestanden. Der Mausklick-Test bei 1920 × 1080 überschritt mit 24 Tasten am Stück das Zeitlimit von 110 Sekunden. Er ist jetzt je Auflösung in vier Gruppen zu sechs Tasten geteilt. Danach änderte sich nur eine Beschriftung auf der Seite TIME, alle zehn UFC-Tests liefen erneut und bestanden.
- **Anleitung** – Die angehängte PDF kam in der Arbeitsumgebung nicht an. Anordnung und Bedienung folgen der Beschreibung im Auftrag und allgemeinem Wissen über das Muster. Ein Abgleich mit der Anleitung steht aus.
- **Offen** – Lesbarkeit, Reichweite und Haptik auf der Quest 3 sowie Bildzeiten auf der RTX 4070 Ti Super. `Viper-Cockpit.blend` wurde ohne Blender nicht neu erzeugt.

### Paket CP2 · Seitenpulte nach Vorbild

Setzt CP1 fort. Beim Blick nach links und rechts soll man die dicht bestückten Pulte einer F-16C Block 50 sehen, im Stil der neuen Front. Alle bisherigen Schalter und Drehregler behalten ihre Funktion und ziehen in das thematisch passende Bedienfeld. Die übrigen Schalter sind Dekoration ohne Klickfläche, Geräusch oder Lampe, neue Flugzeugsysteme kommen nicht dazu. Nutzbare Schalter sind auch nachts auf einen Blick erkennbar und messen in VR bei 75 % mindestens 4,5 cm, ohne sich zu überlappen. Keine Durchdringung mit Sitz, Beinen, Schubhebel oder Stick. Front, Augenpunkt, HUD und Sicht nach draußen bleiben unverändert, nur die Beschriftung BRAKES wird in jeder Hebelstellung lesbar. Alles selbst modelliert, ohne fremde Bilder oder Texte. Beschriftungen in einer einmal hochgeladenen Textur. Höchstens 2 zusätzliche Renderaufrufe je Auge und 20 % mehr Cockpit-Dreiecke gegenüber CP1. Keine Änderungen an Dateien der Pakete M3 und X sowie an der CI-Aufteilung.

#### Abnahme CP2 · Seitenpulte nach Vorbild

**Stand** – Status **integriert, Eindruck auf der Quest 3 offen** (Claude). Basis `772a466`, Reservierung `5158b4a`, Umsetzung auf `claude/gifted-curie-8r4069`.

- **Sichtbare Wirkung** – Beide Pulte sind auf ganzer Länge mit schwarzen Bedienfeldern in hellgrauen Rahmen bestückt. Neben dem Schubhebel liegen Funk, Triebwerksstart, Elektrik und Notstrom, dahinter Kraftstoff, IFF, Flugsteuerung, Trimmung und Audio. Rechts folgen Sensoren, Enteisung, Klima, Antenne, Sauerstoff, Sprachausgabe, Daten und eine Kartenklappe. Alles ist selbst modelliert und gezeichnet.
- **Nutzbare Schalter** – Sie sitzen in hell umrandeten Feldern und haben cremefarbene Hebel. Dekoration hat graue Hebel und graue Schrift ohne Rand, keine Trefferfläche und keine Lampe. Bei Nacht leuchten Rand und Beschriftung der nutzbaren Felder deutlich heller.

  | Bedienfeld | Nutzbar |
  | --- | --- |
  | Links · EXT LIGHTING, TEST | NAV LIGHT, LDG LIGHT, LAMP TEST |
  | Links · DISPLAYS, SETTINGS | MFD BRT, RESET |
  | Links · HSD | RANGE, MAP UP, RUNWAY, MAP, GREEN |
  | Rechts vor dem Stick · HUD | HUD BRT, G LOAD, SCALES, PITCH, HEADING |
  | Rechts · AVIONICS POWER | HUD, LEFT MFD, RIGHT MFD |
  | Rechts · INT LIGHTING | FLOOD, CONSOLES, INSTR, KEYPAD |

  Alle 26 bisherigen Aktionen sind je einmal vorhanden. LAMP TEST, MFD BRT und GREEN sind dafür nach links gewandert, die Schalter für das HUD nach rechts.
- **Anordnung und Abstände** – Die Pulte reichen jetzt von 34 bis 52,5 cm neben der Mitte, also von der Sitzkante bis zur Seitenwand. Die Bedienfelder sind 18,2 statt 11,1 cm breit. Armauflage und Riffelmatte sind dafür entfallen. Nutzbare Felder beginnen vor dem Stick und direkt hinter Stick und Schubhebel. Sie enden 23 cm hinter dem Augenpunkt, vorher waren es 54 cm. Die Querwand hinter dem Sitz gehört nicht mehr zum beweglichen Sitz, weil sie sonst bei vorgezogenem Sitz durch die Pulte fuhr.
- **Tastfelder** – Jedes misst 60,2 mm, bei 75 % also 45,2 mm, und überlappt kein anderes. Sie sind flach und liegen am Fuß der Hebel. So treffen Hebelspitze und Beschriftung auch bei schrägem Blick dasselbe Feld.
- **BRAKES** – Radbremse und Luftbremse haben auf dem linken vorderen Pult die Plätze getauscht. **BRAKES** ist damit in jeder Stellung des Schubhebels lesbar. Dafür kann der Hebel jetzt in weit vorgeschobener Stellung **SPD BRK** verdecken. Der Zustand der Luftbremse steht zusätzlich in der Warnleuchte **SPEED BRAKE**.
- **Umsetzung in `src/cockpit/`** – `consoles.ts` ist neu aufgebaut und beschreibt alle Felder als Liste. `dials.ts` hat eine höhere Textur (2048 × 1536 statt 2048 × 1024) für alle Beschriftungen, dafür entfällt die eigene Textur der Pulte (512 × 2048). `front.ts` gibt die gemeinsame Textur frei, `index.ts` verbindet beide. Kleine Anpassungen in `layout.ts`, `seat.ts` und `enamel.glsl`. `src/game.ts` und `src/xr/` blieben unverändert.
- **Kosten** (Cockpit allein, gleicher Zustand, `tests/support/cockpitViews.html`)

  | Ansicht | Renderaufrufe vorher → nachher | Dreiecke vorher → nachher |
  | --- | --- | --- |
  | Blick im Flug | 29 → 28 | 109.494 → 101.355 |
  | Pilot im Hangar | 36 → 35 | 114.386 → 106.247 |
  | VR 75 %, geradeaus, beide Augen | 58 → 56 | 218.988 → 202.710 |
  | VR 75 %, Blick nach links, beide Augen | 51 → 49 | 224.608 → 208.330 |
  | VR 75 %, Blick nach rechts, beide Augen | 51 → 49 | 224.952 → 208.674 |
  | Texturen im Speicher | 13 → 12 | – |

  Je Auge also ein Renderaufruf und rund 7 % der Dreiecke weniger. Die Zahl der Texturpixel bleibt gleich, im Flug wird nichts hochgeladen. Diese Zahlen sind gezählt. Bildzeiten auf einer Grafikkarte ließen sich hier nicht messen.
- **Bilder** – [Linkes und rechtes Pult vorher und nachher, Tag und Nacht](images/seitenpulte-vergleich.webp) · [Pilotensicht geradeaus, links und rechts](images/seitenpulte-pilot.webp) · [VR bei 75 %, Tag und Nacht](images/seitenpulte-vr.webp) · [linke Konsole im Hangar](images/block50-left.jpg) · [rechte Konsole bei Nacht](images/block50-right-night.jpg). Die VR-Bilder sind am Rechner gerendert, nicht im Headset aufgenommen.
- **Prüfungen** (Node.js 22, Chromium mit SwiftShader)
  - Neu: `tests/cockpitConsoles.test.ts` mit 12 Tests für Bedienflächen, Sicht, freie Bewegung von Stick und Schubhebel, Abstand zu Sitz und Beinen in allen Sitzeinstellungen, unveränderte Funktionen, lesbares BRAKES und Kosten.
  - Auf dem gemeinsamen Stand mit `c1bf8a9`: `npm test` (69 Dateien, 529 Tests, in zwei gleichzeitigen Teilen), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `node tools/export-cockpit.mjs` und `git diff --check` bestanden. In einem ersten Lauf von `npm test` neben den Browsertests überschritt `tests/trainingValley.test.ts` die Grenze von 5 Sekunden. Ohne diese Last bestand der Test.
  - Browsertests mit `VITE_BASE_PATH=/flightsim/`: 56/56 bestanden, in zwei gleichzeitigen Teilen (`28 + 28`). In `tests/browser.spec.ts` änderten sich nur Klickpunkte und die Ansicht, in der ein Schalter jetzt sitzt. Danach wurde nur noch eine Beschriftung gekürzt (**RANGE**). Die sechs betroffenen Hangartests und `npm test` liefen dafür erneut und bestanden.
- **Offen** – Lesbarkeit, Reichweite und Eindruck auf der Quest 3 sowie Bildzeiten auf der RTX 4070 Ti Super. Gurte und Sauerstoffschlauch des Sitzes verdecken aus der Pilotensicht wie bisher einen Teil der Pulte, betroffen sind vor allem HSD, LEFT MFD, RIGHT MFD und INT LIGHTING. Diese Schalter reagieren trotzdem, im Headset hilft ein leichtes Vorbeugen. Reichweite und Nordausrichtung lassen sich auch über die Rahmentasten des linken Displays bedienen. `Viper-Cockpit.blend` wurde ohne Blender nicht neu erzeugt.

### Paket CP1 · Cockpitfront nach Vorbild

Aus dem Pilotensitz soll man sofort das Cockpit einer F-16C Block 50 erkennen. Mittelkonsole mit Fahrtmesser, Höhenmesser, Anstellwinkelskala, künstlichem Horizont, Variometer, HSI und Kraftstofffeld. Linkes vorderes Pult mit Fahrwerk, Luftbremse, Flughilfe, Radbremse und Landelicht, rechtes mit Triebwerksanzeigen, Warnleuchtenfeld und Borduhr. Anstellwinkel-Anzeige und Bugradlenkung neben dem HUD, Warnleuchten am oberen Rand, je 20 Tasten um die beiden Bildschirme. Alles selbst modelliert, ohne fremde Bilder oder Texte. Zeiger sind Meshes, Skalen liegen in einer einmal hochgeladenen Textur, keine zusätzlichen Uploads im Flug. Höchstens 6 zusätzliche Renderaufrufe je Auge und 25 % mehr Cockpit-Dreiecke. Augenpunkt, HUD, Sicht nach vorn, beide MFDs, alle Bedienwege und die Seitenpulte bleiben erhalten. Keine Änderungen an Dateien der Pakete G2, M3 und X.

#### Abnahme CP1 · Cockpitfront nach Vorbild

**Stand** – Status **integriert, Eindruck auf der Quest 3 offen** (Claude). Basis `4dea3d2`, Reservierung `393e38f`, Umsetzung auf `claude/gifted-curie-8r4069`.

- **Sichtbare Wirkung** – Mittelkonsole, zwei schräge Pulte, Warnleuchten über dem rechten Display, Bugradlenkung neben dem HUD und ein Radarwarngerät ohne Funktion. Hellgraue Rahmen, schwarze Bedienfelder, Schrauben, Gebrauchsspuren. Augenpunkt, HUD, beide MFDs und ICP sind unverändert. Alles ist selbst modelliert und gezeichnet.
- **Umsetzung in `src/cockpit/`**
  - `gauges.ts` (neu) enthält Skalen und abgeleitete Werte, `signals.ts` (neu) alle Zeigerstellungen und Lampenzustände, `layout.ts` (neu) Lage und Größe aller Teile.
  - `dials.ts` (neu) fasst Skalen, Zeiger, Zählwerke und Lampen zu **einem Mesh mit einem Renderaufruf** zusammen. Jeder Zeiger ist eigene Geometrie und dreht sich im Vertex-Shader. Die Textur (2048 × 1024) wird einmal hochgeladen, im Flug ändern sich nur Uniforms. `front.ts` (neu) baut damit die Front.
  - `landingPanel.ts` ist auf das linke Pult umgezogen. `standby.ts` entfällt, damit auch die Zahlenfenster von 640 × 64, die Y im Flug noch hochgeladen hat. Die Verteilung aus Y gilt unverändert für HUD, beide MFDs und DED.
  - `src/game.ts` blieb unverändert.
- **Abgeleitete Werte** – Das Flugmodell liefert Drehzahl N2 und Schub, aber weder Öldruck noch Temperatur oder Düse.

  | Anzeige | Herleitung |
  | --- | --- |
  | Öldruck | 0 psi im Stand, 15 psi im Leerlauf (53 % N2), 65 psi bei 100 %, dazwischen linear |
  | Turbinentemperatur | 15 °C, 450 °C und 850 °C bei denselben Drehzahlen, dazu bis 80 °C mit Nachbrenner |
  | Schubdüse | Öffnung der Düse am Außenmodell (`aperture` aus `src/aircraft/nozzle.ts`) |
  | Machzahl | Wahre Fluggeschwindigkeit und Höhe in der Normatmosphäre |
  | Tankuhr | Treibstoffanteil × 3.800 lb |
  | Kompass | Nächstes Tor, sonst die Bahn. Im Deutschlandflug ohne Ziel Striche statt Werten |
  | Borduhr | Flugzeit seit Missionsbeginn |

- **Warnleuchten**

  | Leuchte | Bedingung |
  | --- | --- |
  | ENGINE | N2 unter 50 % |
  | OIL PRESS | Abgeleiteter Öldruck unter 10 psi |
  | LDG CONFIG | In der Luft ohne verriegeltes Fahrwerk, unter 190 kt und 10.000 ft, mehr als 250 ft/min Sinken |
  | HIGH AOA · OVER G | Anstellwinkel über 0,35 rad in der Luft · ab 9 G |
  | FUEL LOW | Tank unter 15 % oder Tankanzeige auf TEST |
  | GEAR TRANSIT · SPEED BRAKE · WHEEL BRAKE | Fahrwerk fährt · Luftbremse offen · Radbremse betätigt |
  | HUD OFF · DISPLAY OFF · NAV LT OFF · ASSIST OFF | Der jeweilige Schalter steht auf Aus |
  | NWS | Am Boden |

  MASTER CAUTION folgt den roten Warnungen, dem Tankinhalt und einem Absturz. RDY und DISC bleiben immer dunkel, weil das Spiel diese Zustände nicht kennt.
- **Bedienung** – Alle bisherigen Aktionen sind vorhanden, neu ist nur der Prüfschalter der Tankuhr. Das Landelicht auf dem Pult und **LAND** auf der linken Konsole sind derselbe Schalter. Die Flächen antworten aus jeder Sitzeinstellung bei 75 und 100 % und messen bei 75 % mindestens 4,5 cm. Zwei Anpassungen an den Seitenwänden waren dafür nötig: Das unsichtbare Tastfeld von **RESET** ist kürzer, weil es die Radbremse überdeckte. Lichtleiste und Kabelhalter beginnen 6 cm weiter hinten, weil sie Schalter und Uhr verdeckten. Die Bedienfelder der Seitenkonsolen selbst sind unverändert.
- **Kosten** (Cockpit allein, gleicher Zustand, `tests/support/cockpitViews.html`)

  | Ansicht | Renderaufrufe vorher → nachher | Dreiecke vorher → nachher |
  | --- | --- | --- |
  | Blick im Flug | 33 → 29 | 108.008 → 109.494 |
  | Pilot im Hangar | 40 → 36 | 112.900 → 114.386 |
  | VR 75 %, geradeaus, beide Augen | 66 → 58 | 216.016 → 218.988 |
  | VR 75 %, Blick nach unten, beide Augen | 78 → 70 | 226.176 → 229.148 |
  | Texturen im Speicher | 17 → 13 | – |

  Je Auge also vier Renderaufrufe weniger und höchstens 1,4 % mehr Dreiecke. Diese Zahlen sind gezählt. Bildzeiten auf einer Grafikkarte ließen sich hier nicht messen.
- **Bilder** – [Pilotensicht vorher und nachher, Tag und Nacht](images/cockpitfront-vergleich.webp) · [Linkes und rechtes Pult, Tag und Nacht](images/cockpitfront-pulte.webp) · [VR bei 75 %: vorher, nachher, Nacht](images/cockpitfront-vr.webp) · [Panel bei Tag](images/block50-panel.jpg) · [Panel bei Nacht](images/block50-panel-night.jpg) · [Mittelkonsole](images/block50-analog.jpg) · [im Flug bei Abendrot](images/block50-dusk.jpg). Die VR-Bilder sind am Rechner gerendert, nicht im Headset aufgenommen.
- **Prüfungen** (Node.js 22, Chromium mit SwiftShader)
  - Neu: `tests/cockpitGauges.test.ts` (21 Tests für Skalen, Ableitungen und Leuchten) und `tests/cockpitFront.test.ts` (10 Tests für Bedienflächen, freie Sicht aus allen Sitzstellungen, geschlossene Front, Kosten). `tests/standby.test.ts` ist darin aufgegangen. `cockpitRefresh` prüft zusätzlich, dass die Instrumententextur nie erneut hochgeladen wird.
  - Auf dem gemeinsamen Stand mit G2 (`cbeb6f5`): `npm test` (68 Dateien, 517 Tests), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `node tools/export-cockpit.mjs` und `git diff --check` bestanden.
  - Browsertests mit `VITE_BASE_PATH=/flightsim/`: 56/56 bestanden, in zwei gleichzeitigen Teilen (`28 + 28`) mit eigener Portnummer je Teil statt über `npm run e2e`. Klickpunkte und Messflächen in `tests/browser.spec.ts` folgen der neuen Anordnung und Kamera, dazu kommen Landelicht und Tankprüfung.
- **Offen** – Lesbarkeit der kleinen Instrumente, Reichweite zum linken Pult und Eindruck auf der Quest 3. Bildzeiten auf der RTX 4070 Ti Super. Aus der Pilotensicht verdeckt der Schubhebel je nach Stellung einen Teil der Beschriftung **BRAKES**, der Schalter bleibt erreichbar. Geprüft ist die Exportdatei `Viper-Cockpit.glb`, `Viper-Cockpit.blend` wurde ohne Blender nicht neu erzeugt.

### Paket Y · Ruckelfreie Cockpit-Anzeigen

Gleichmäßige Bildzeiten im Cockpit bei gleichem Aussehen. Ausgangswert (Nutzermessung, RTX 4070 Ti Super, Tiefflug in Ultra): Cockpit 103 FPS mit 9 verspäteten Bildern pro Sekunde, Außenansicht 144 FPS mit 0. Zuerst Zeichnen, Hochladen und Mipmaps je Anzeige messen. Danach feste Teile von veränderlichen Anzeigen trennen, nur bei sichtbarer Änderung neu zeichnen und pro Bild höchstens eine Anzeige zusätzlich zum HUD aktualisieren. Schalter, Warnungen und Neustart wirken sofort. Höchstens drei zusätzliche Renderaufrufe, keine neuen Abhängigkeiten.

#### Abnahme Y · Ruckelfreie Cockpit-Anzeigen

**Stand** – Status **integriert, Nachmessung auf der RTX 4070 Ti Super offen** (Claude). Basis `1707e92`, Reservierung `918d165`, Umsetzung auf `feature/y-cockpit-anzeigen`.

- **Ergebnis der Messung** – Der Verdacht stimmt. Gemessen mit `tests/support/cockpitBench.html` (neu) in Chromium mit SwiftShader, 144 Bilder je simulierter Sekunde, Tiefflugkurve mit Deutschlandkarte. Nach jedem Schritt wartet die Messung auf die Grafikausgabe. Die Werte zeigen Verhältnisse, keine Zeiten einer Grafikkarte.

  | Fläche vorher | je Sekunde | Zeichnen | Hochladen | Mipmaps |
  | --- | --- | --- | --- | --- |
  | Instrumentenbrett 2048 × 768 | 9,5 | 2,4 ms | 9,7 ms | 9,7 ms |
  | HUD 1024 × 768 | 29 | 2,1 ms | 4,9 ms | 5,1 ms |
  | DED 1024 × 320 | 9,5 | 0,5 ms | 2,4 ms | 2,3 ms |
  | Künstlicher Horizont 384 × 384 | 29 | 1,8 ms | 1,1 ms | 1,3 ms |

  Teuer sind Hochladen und Mipmaps, nicht das Zeichnen. Zusätzlich fielen alle vier Flächen in dasselbe Bild. 9,5 solche Bilder je Sekunde passen zu den 9 verspäteten Bildern der Nutzermessung. Das HUD allein (29-mal je Sekunde) löst dort demnach keine Verspätung aus.
- **Umsetzung**
  - `src/cockpit/refresh.ts` (neu) vergibt je Bild einen Platz an die Anzeige, die im Verhältnis zu ihrem Takt am längsten wartet, und nur bei sichtbarer Änderung (Viertelpixel oder letzte Ziffer). Bilder mit neuem HUD bleiben frei, solange es dazwischen ruhige Bilder gibt. Schalter, Nachtlicht, Neustart und Zeitsprünge zeichnen die betroffenen Anzeigen sofort, Warnungen ebenfalls.
  - Die Fläche 2048 × 768 enthält nur noch Tasten, Rahmen und Beschriftung und wird nur bei Nachtlicht und Schaltern der Beleuchtung hochgeladen. Linkes und rechtes MFD haben je 512 × 512, die drei Zahlenfenster zusammen 640 × 64.
  - Der Shader des Instrumentenbretts setzt die Flächen zusammen, daher **kein zusätzlicher Renderaufruf**. Die Spiegelung in der Haube liest dieselben Flächen. Alle liegen auf dem 32er-Raster der alten Fläche, dadurch stimmen auch die Mipmaps überein.
  - `src/game.ts` ruft `cockpit.update` nun in jedem Bild auf, den Takt bestimmt das Cockpit. Nadeln, Hebel und Regentropfen laufen dadurch mit voller Bildrate.
- **Messwerte** (gleiche Strecke, Tag / Nacht)

  | | Vorher | Nachher |
  | --- | --- | --- |
  | Cockpit-Anzeigen je Bild, 99 % der Bilder unter | 48,9 / 50,7 ms | 13,1 / 14,2 ms |
  | Längstes Bild | 55,4 / 51,9 ms | 14,1 / 17,5 ms |
  | Hochgeladene Flächen in einem Bild, höchstens | 4 | 1 |
  | Pixel in einem Bild, höchstens | 2.834.432 | 786.432 (HUD) |
  | Pixel je Sekunde | 45,1 Mio. | 33,8 Mio. |
  | Renderaufrufe Cockpit | 36 | 36 |

- **Aussehen** – [Vorher und nachher bei Tag und Nacht](images/cockpit-refresh.webp) (960 × 600 je Bild, Pilotenblick und Panel, Seite ENG, gleiche Flugzeit). 18 Vergleichsbilder mit allen Seiten, ausgeschalteten Anzeigen, Filter, Trainingskarte, Schrägblick und Haube im Regen. Cockpit und Panel weichen höchstens um 1 von 255 Stufen ab, die Haubenspiegelung an einzelnen Pixeln um bis zu 12.
- **Verworfen** – Ein gemeinsamer Schatten für das ganze HUD statt einer je Strich war in der Messung langsamer (9,8 statt 1,9 ms) und veränderte das Bild. Das HUD blieb unverändert.
- **Prüfungen** (Node.js 22, Chromium mit SwiftShader)
  - Tests zuerst: `npx vitest run tests/cockpitRefresh.test.ts` vor der Umsetzung 13/13 rot, danach 13/13 grün. Geprüft werden Aktualisierung nur bei Änderung, höchstens eine Anzeige je Bild bei 30, 72 und 144 Hz, keine ausgehungerte Anzeige, sofortige Schalter, Warnungen, Nachtlicht, Neustart und Zeitsprünge. `tests/cockpitReadability.test.ts` ruft die Anzeigen nun einzeln auf, die Erwartungen blieben gleich.
  - `npm test` (62 Dateien, 442 Tests), `npm run verify`, `npm run validate` (`0 errors, 0 warnings`), `VITE_BASE_PATH=/flightsim/ npm run build`, `npm run hangar`, `node tools/export-cockpit.mjs` und `git diff --check origin/main` bestanden.
  - Browsertests mit `VITE_BASE_PATH=/flightsim/`: 55/55 bestanden, in zwei gleichzeitigen Teilen (`28 + 27`) mit eigener Portnummer je Teil statt über `npm run e2e`.
- **Offen** – Nachmessung auf der RTX 4070 Ti Super (Tiefflug, Ultra, Ziel 144 FPS ohne verspätete Bilder) und Eindruck auf der Quest 3. Ohne Grafikkarte ließ sich das hier nicht prüfen. Falls danach noch Bilder zu spät kommen, ist das HUD der nächste Kandidat. Der erste Blick auf das linke MFD über Deutschland dekodiert weiterhin einmalig `land.webp` (3200 × 4096, hier rund 320 ms), wie vorher.
