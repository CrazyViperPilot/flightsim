# Grafik-Review

Stand 2. Januar 2027, geprüft auf `8eb28e6`. Maßstab: Sieht es beim Fliegen cool aus, und läuft es flüssig, am PC und auf der Quest 3? Am Spielcode wurde nichts geändert.

**So geprüft:** Produktionsbuild in Chromium mit 1280 × 720, Cockpit und Außenansicht, beide Karten, Tag, Abendrot, Nacht, Regen und Gewitter. Das Flugzeug wurde für die Aufnahmen von einem Skript geführt, nicht von JSBSim. WebXR lief emuliert als Quest 3. Nicht geprüft sind echte Grafikkarten, eine echte Brille, Waffeneffekte, Formationsflug und Gischt.

**Gesehen** heißt: im eigenen Bild oder durch Messung belegt. **Vermutet** heißt: aus dem Code geschlossen, nicht durch Umschalten bestätigt.

Startpunkte mit Kürzel öffnest du über `?mission=germany&start=<Kürzel>`. Andere Orte stehen als `x / z` in Metern. Ohne Angabe gilt Ausgewogen, Tag, trocken.

## Die zehn größten Schwächen

Sortiert nach sichtbarem Gewinn beim Fliegen.

### 1. Der trockene Tag ist dunkler als der Regentag

![Links trocken, rechts Regen am selben Ort](images/review/01-taglicht.webp)

- **Ort:** `fields`, Außenansicht, Kurs 003°, 125 m über Grund. Links trocken, rechts Regen.
- **Gesehen:** Unter Wolken ist der Boden bei Sonne dunkler als bei Regen (Mittelwert RGB 49/75/36 gegen 62/86/36). Ohne Wolkenschatten steigt er auf 74/98/39. Graue Schleierwolken überziehen fast den ganzen Himmel, am stärksten in VR. Dazu dunkelt die Vignette die Ecken ab. Nicht überall kippt es: Schwarzwald und Königssee sind bei Regen etwas dunkler.
- **Ursache:** Der Wolkenschatten dämpft auch das Himmelslicht (`src/world/clouds.ts:256`), Regen hellt es dagegen auf (`src/world/lighting.ts:39`). Schleier in `src/world/sky.glsl:65-67`, Vignette in `src/render/finish.ts:112`.
- **Lösung:** Schatten aufhellen und nur das Sonnenlicht dämpfen, Schleier auf einzelne Felder begrenzen, Himmel blauer, Vignette halbieren.
- **Aufwand:** klein. **Risiko für die Bildrate:** keines.

### 2. Das Übungstal fällt gegen die Deutschlandkarte ab

![Bergflanke und Fluss im Übungstal](images/review/02-uebungstal.webp)

- **Ort:** Übungstal. Links `0 / -9000`, 700 m hoch, Kurs 040°. Rechts `-60 / -7000`, 120 m hoch, Kurs 000°.
- **Gesehen:** Große, glatte Dreiecke mit sichtbaren Kanten, verwaschener Fels, einzelne blaugrüne Tannen statt Wald, schachbrettartige Felder und ein grell gemusterter Fluss.
- **Ursache:** Grobes Netz über 64 km mit Farbe je Eckpunkt (`src/world/trainingTerrain.ts:6`, `:36-45`), 7.600 Bäume in losen Gruppen (`src/world/forest.ts:28-56`), Feldraster von 155 × 172 m (`src/world/landscape.ts:26-30`), Flussmuster (`src/world/index.ts:75-77`).
- **Lösung:** Fels, Gras und Schnee im Shader nach Hang und Höhe mischen, Wald dichter und geschlossen setzen, Felder unregelmäßig schneiden, Fluss beruhigen.
- **Aufwand:** groß. **Risiko:** mittel, vor allem durch mehr Bäume auf der Quest.

### 3. Wolken in VR und Performance sind flache Karten

![Wolken über dem Cockpit in VR](images/review/03-vr-wolken.webp)

- **Ort:** WebXR emuliert, Performance. Links `koenigssee`, rechts `forest`, Blick nach vorn oben.
- **Gesehen:** Langgezogene, schräg stehende Wolkenwürste über dem Cockpit. Im Tiefflug bleiben in Performance nur wenige Wolken.
- **Ursache:** Volumenwolken sind in VR und Performance aus (`src/world/clouds.ts:177-180`), die Karten kippen zum Betrachter (`:197`), und es gibt 36 statt 90 Wolken (`:13`).
- **Lösung:** Jede Wolke aus drei bis fünf kleineren, rundlichen Karten bauen und Karten fast über dem Kopf ausblenden. Keine Volumenwolken in VR.
- **Vermutet:** In der Brille fällt die flache Form durch die Tiefenwirkung noch stärker auf.
- **Aufwand:** mittel. **Risiko:** mittel, weil sich durchsichtige Flächen überdecken.

### 4. Wald löst sich in der Ferne und in Performance auf

![Schwarzwald in Ausgewogen und Performance](images/review/04-ferner-wald.webp)

- **Ort:** `forest`, Außenansicht, Kurs 224°. Links Ausgewogen, rechts Performance.
- **Gesehen:** Nah ist der Wald in Ausgewogen dicht. Dahinter werden die Hügel glatt grün. In Performance stehen einzelne Bäume auf dunklem, verwaschenem Boden.
- **Ursache:** Die Baumzahl fällt in Stufen von 96 auf 5 je Feld und endet bei 3,6 km (`src/world/regionalCover.ts:360-361`). Performance setzt nur 35 % (`:446`), das Unterholz entfällt (`:384`).
- **Lösung:** Kronenmuster mit Licht- und Schattenseite im Boden ab etwa 2 km, weich eingeblendet. In Performance dasselbe Muster schon zwischen den Bäumen.
- **Aufwand:** mittel. **Risiko:** klein bis mittel, nur Shader und keine neuen Bäume.

### 5. Nachts verschmelzen Pistenlichter, und das Land bleibt leer

![Nachtanflug im Übungstal und in München](images/review/05-nacht.webp)

- **Ort:** Nacht, Außenansicht. Links Übungstal `0 / 5500`, 330 m hoch, Kurs 000°. Rechts München `85700 / 315865`, 130 m über Grund, Kurs 083°.
- **Gesehen:** Aus einigen Kilometern werden Lampenreihen zu dicken weißen Balken. Feldfarben bleiben gut erkennbar, zwischen den Orten leuchten fast nur Straßen. In VR und im Gewitter stehen Sterne vor den Wolken.
- **Ursache:** Jede Lampe ist immer 5 Pixel groß und addiert ihr Licht (`src/world/index.ts:157-168`, `src/world/runwayLayer.ts:125-136`). Sterne werden nach den Wolken gezeichnet (`src/world/index.ts:248`).
- **Lösung:** Lampen mit der Entfernung kleiner und schwächer zeichnen, in der Ferne jede zweite weglassen. Einzelne Hoflichter ergänzen, Boden etwas abdunkeln, Sterne hinter Wolken ausblenden.
- **Aufwand:** klein bis mittel. **Risiko:** klein.

### 6. Ackerstreifen laufen Steilhänge hinab

![Streifen am Hang über dem Königssee](images/review/06-hangstreifen.webp)

- **Ort:** `koenigssee`, Außenansicht, Kurs 008°. Auch bei Nacht und Regen sichtbar.
- **Gesehen:** Senkrechte, gleichmäßige Streifen auf dem rechten Hang. Sie wirken wie ein Texturfehler.
- **Ursache, vermutet:** Die Mäh- und Saatreihen hängen nur von der waagerechten Lage ab und werden am Hang gestreckt (`src/world/countryside.glsl:46-57`).
- **Lösung:** Reihen ab etwa 15 % Steigung ausblenden und durch Gras, Geröll und Fels ersetzen.
- **Aufwand:** klein. **Risiko:** keines.

### 7. Im Gewitter bleibt der Boden freundlich

![Links trocken, rechts Gewitter am selben Ort](images/review/07-gewitter.webp)

- **Ort:** etwa `54500 / -92900`, Außenansicht, 350 m über Grund, Kurs 150°, Flugzeit 63 s. Links trocken, rechts Wechselhaft.
- **Gesehen:** Himmel, Regen und Blitz passen. Der Boden bleibt aber gleich hell (105/120/55 gegen 106/118/55), 3 km vor dem Einschlag ist er sogar heller als trocken. Der Blitz ist ein dünner Strich.
- **Ursache:** Dieselbe Aufhellung wie in Punkt 1 (`src/world/lighting.ts:39-45`). Blitzbreite in `src/world/lightning.ts:230`.
- **Lösung:** Himmelslicht unter der Front deutlich senken und kühler färben, Blitz breiter mit weichem Schein. Die Begrenzung der Blitzfolge bleibt.
- **Aufwand:** klein. **Risiko:** keines.

### 8. Feldgrenzen haben Sägezähne

![Zacken an Feldgrenzen](images/review/08-feldkanten.webp)

- **Ort:** Links `fields`, 45 m über Grund. Rechts Landeanflug München bei Tag.
- **Gesehen:** Grobe Zacken zwischen zwei Feldern, im Tiefflug mehrere Meter groß.
- **Ursache, vermutet:** Die Feldkarte hat 10-m-Zellen und wird ohne Glättung gelesen (`src/world/fieldPlots.ts:26`, `src/world/countryside.glsl:39`). Die Farbkarte ist feiner, beide passen an der Grenze nicht zusammen.
- **Lösung:** Grenze im Shader leicht verwackeln und einen schmalen Grasrain darüberlegen.
- **Aufwand:** klein. **Risiko:** klein.

### 9. In großer Höhe fehlt der Horizont

![Blick aus 9.500 m](images/review/09-grosse-hoehe.webp)

- **Ort:** `20000 / 380000`, 9.500 m hoch, Kurs 180°, Außenansicht und Cockpit.
- **Gesehen:** Ein breites milchiges Band verdeckt Horizont und Alpen. Der Boden darunter ist blaugrün und unscharf.
- **Ursache, vermutet:** Der Dunst ist ab 33 km Entfernung voll deckend (`src/world/aerial.glsl:35`), auch von oben.
- **Lösung:** Diese Grenze mit der Flughöhe hinausschieben, Horizont als schmales helles Band und darüber dunkleres Blau.
- **Aufwand:** klein. **Risiko:** klein, solange die Sichtweite der Kacheln gleich bleibt.

### 10. Ferne Stromleitungen werden zum dunklen Balken

![Mit und ohne Leitungsseile](images/review/10-freileitung.webp)

- **Ort:** `75000 / 330000`, 900 m hoch, Kurs 020°, Außenansicht. Rechts sind die Seile zum Vergleich ausgeblendet.
- **Gesehen:** Eine dicke braune Linie schwebt quer über der Landschaft. Ohne die Seile ist sie weg.
- **Ursache:** Die Seile sind in jeder Entfernung mindestens einen Pixel breit und gleich deckend (`src/world/powerLines.ts:117-120`). Aus der Ferne fallen sechs davon fast auf eine Linie.
- **Lösung:** Seile zwischen etwa 1,5 und 3 km ausblenden, Masten stehen lassen.
- **Aufwand:** klein. **Risiko:** keines.

## Auf echter Hardware prüfen

![Verdeckter Pistenanfang, rechts mit angehobener Piste](images/review/11-pistenanfang.webp)

Im Übungstal verdeckt Gelände aus etwa 1,4 km den Pistenanfang und Teile des Rollwegs (`0 / 0`, 400 m hoch, Kurs 000°, alle drei Profile, auch mit `?depth=log`). Piste und Boden liegen nur 7 cm auseinander (`src/world/pavement.ts:10`). Liegt die Piste 50 cm höher, ist der Fehler weg. **Vermutet:** Rundung beim Software-Rendering. Bitte einmal am PC und auf der Quest ansehen. Falls er dort auftritt, kommt er auf Platz 1.

## Städte und Orte

Nur kurz, weil Paket X daran arbeitet. Aus der Ferne sind Orte graue Flächen mit regelmäßigem Punktraster. Häuser enden bei etwa 4,5 km und tauchen dann plötzlich auf. Nachts bilden die Fenster ein gleichmäßiges Gitter. In Berlin endet ein Häuserblock am Horizont mit harter Kante.

## Was gut ist und bleiben soll

![Abendrot über der Börde und den Alpen](images/review/12-bleibt.webp)

- Abendrot, Sonnenglanz auf dem Wasser und Küsten mit Brandung.
- Volumenwolken in Ausgewogen und Ultra, auch die dunkle Gewitterfront.
- Dichter Nahwald im Schwarzwald, Börde mit Hecken, Windrädern und Masten.
- Das Flugzeug samt Nachbrenner und Kondensation sowie Regen auf der Haube.
- Cockpit und HUD, bei Tag und Nacht gut lesbar.
- Ruhige Kachelwechsel. In den fünf geprüften Sprüngen änderte sich das Bild kaum stärker als zwischen normalen Folgebildern. In fünf Folgebildern je Szene fiel kein Flimmern in der Ferne auf.

## Messwerte

Renderaufrufe / Dreiecke in Tausend, Tag und trocken. WebXR zählt beide Augen zusammen.

| Szene                | Ausgewogen außen | Ausgewogen Cockpit | Performance außen | Ultra außen | WebXR Performance |
| -------------------- | ---------------- | ------------------ | ----------------- | ----------- | ----------------- |
| Königssee            | 147 / 415        | 55 / 477           | 74 / 236          | 147 / 415   | 96 / 647          |
| Schwarzwald          | 144 / 658        | 52 / 719           | 73 / 262          | 144 / 658   | 94 / 699          |
| Börde                | 147 / 268        | 55 / 330           | 76 / 104          | 147 / 268   | 102 / 385         |
| Küste Fehmarn        | 145 / 138        | 53 / 199           | 74 / 97           | 144 / 140   | 98 / 371          |
| Zugspitze            | 138 / 245        | 46 / 306           | 71 / 220          | 138 / 245   | –                 |
| Berlin               | 158 / 526        | 66 / 588           | 83 / 277          | 160 / 490   | 114 / 730         |
| Anflug München       | 164 / 480        | 70 / 540           | –                 | –           | –                 |
| Höhe 9.500 m         | 136 / 218        | 44 / 279           | –                 | –           | –                 |
| Übungstal, Start     | 159 / 298        | 67 / 360           | 92 / 141          | 159 / 371   | 128 / 397         |
| Übungstal, Talbrücke | 143 / 238        | 50 / 297           | 76 / 97           | 143 / 274   | 94 / 306          |

Die Blickrichtung in WebXR weicht bei Börde und Küste ab. Nacht und Regen brauchen außen meist 82 bis 109 Aufrufe, das Gewitter 83 bis 148.

**Ultra** zeigt auf der Deutschlandkarte fast dieselbe Geometrie wie Ausgewogen. Unterschiede liegen bei Auflösung und Wolken.

**Längste Bilder:** Das ist nur die JavaScript-Zeit pro Bild auf der Cloud-CPU, ohne Grafikkarte, in Ausgewogen, Außenansicht, 205 m/s. **Es sind keine echten Bildraten.** Die Werte taugen nur zum Vergleich der Strecken. Für WebXR gibt es keine brauchbare Zeitmessung.

| Strecke                  | Dauer | Median | 99 % unter | Längstes Bild |
| ------------------------ | ----- | ------ | ---------- | ------------- |
| Börde                    | 45 s  | 2,0 ms | 8,2 ms     | 23,1 ms       |
| Fehmarn                  | 45 s  | 1,8 ms | 7,3 ms     | 19,6 ms       |
| Rügen                    | 20 s  | 1,8 ms | 7,0 ms     | 14,8 ms       |
| Schwarzwald              | 45 s  | 2,3 ms | 8,2 ms     | 14,0 ms       |
| Königssee                | 20 s  | 1,7 ms | 6,6 ms     | 15,0 ms       |
| Alpen                    | 30 s  | 1,9 ms | 8,0 ms     | 33,5 ms       |
| Anflug München           | 30 s  | 2,7 ms | 8,9 ms     | 25,2 ms       |
| Berlin                   | 30 s  | 2,9 ms | 10,6 ms    | 44,5 ms       |
| Höhe, 6.000 m über Grund | 20 s  | 1,6 ms | 5,9 ms     | 37,3 ms       |
| Übungstal                | 30 s  | 2,2 ms | 5,4 ms     | 11,7 ms       |
| Übungstal, Berge         | 30 s  | 2,0 ms | 4,6 ms     | 13,0 ms       |

- **Gesehen:** Die längsten Bilder in Berlin, den Alpen und in großer Höhe fallen mit dem Übersetzen von je zwei neuen Shadern zusammen. In 6.000 m über Grund springt die Zahl der Dreiecke alle paar Sekunden um 150.000 bis 230.000.
- **Vermutet:** Das kann auch auf echten Geräten kurz ruckeln. Abhilfe wäre, alle Shader vor dem Start zu übersetzen und in großer Höhe keine Bäume und Häuser zu bauen.

## Vorschlag für vier Arbeitspakete

Jede Datei gehört nur zu einem Paket. G1 bis G3 können sofort parallel laufen. G4 überschneidet sich mit dem Geländeshader von Paket X und beginnt erst danach. `src/game.ts` gehört gerade zu Paket W und wird nirgends gebraucht.

| Paket                            | Punkte                              | Dateien                                                                                                                                       | Aufwand |
| -------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **G1 · Licht, Himmel, Wolken**   | 1, 3, 7, 9                          | `lighting.ts`, `sky.ts`, `sky.glsl`, `clouds.ts`, `cloudVolume.ts`, `cloudVolume.glsl`, `lightning.ts`, `aerial.glsl`, `src/render/finish.ts` | mittel  |
| **G2 · Übungstal**               | 2, 5 (Tal und Sterne), Pistenanfang | `trainingTerrain.ts`, `forest.ts`, `landscape.ts`, `pavement.ts`, `index.ts`                                                                  | groß    |
| **G3 · Flughäfen und Leitungen** | 5 (Deutschland), 10                 | `runwayLayer.ts`, `powerLines.ts`                                                                                                             | klein   |
| **G4 · Wald, Hänge, Felder**     | 4, 6, 8                             | `countryside.glsl`, `countryside.ts`, `fieldPlots.ts`, `regionalCover.ts`, `foliage.ts`                                                       | mittel  |

Dateien ohne Pfad liegen in `src/world/`. Hoflichter und dunklerer Nachtboden aus Punkt 5 gehören zu G4 und G1. Den größten Gewinn für wenig Arbeit bringt G1. Vor G2 und dem Wolkenumbau in G1 lohnt eine echte Messung auf der Quest 3, denn beide kosten dort am ehesten Bildrate.
