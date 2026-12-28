# Ausführungsprompts für die parallele Entwicklung

Die Prompts bilden die vereinbarte Reihenfolge P00–P25 ab. Jeder Auftrag soll den genannten Bereich umsetzen, seine öffentlichen Schnittstellen dokumentieren und passende Prüfungen ausführen. Workstreams können parallel starten, wenn ihre Abhängigkeiten und Dateibesitz geklärt sind.

## P00 – Recherche

Recherchiere WebXR auf Meta Quest 3, Browserbeschränkungen, F-16 Referenzproportionen und mobile Three.js-Leistungsziele. Liefere knappe, verlinkte Erkenntnisse mit offenen Risiken; ändere keinen Code. Erwartete Prüfung: Quellen und Stand der Angaben nachvollziehen.

## P01 – Foundation

Richte Projektstruktur, gemeinsame Verträge, Koordinaten und Einheiten ein. Vereinbare Flugzustand, Eingaben, Qualitätsstufen und Modul-Exporte. Erwartete Prüfung: `npm run build`.

## P02 – WebXR und Desktop

Implementiere XR-Session Start/Ende und einen nutzbaren Desktop-Modus. Behandle fehlende XR-Unterstützung verständlich und halte Headset-Pose getrennt vom Flugzeug. Erwartete Prüfung: `npm run build` und `npm run e2e` für Einstieg und Desktop-Steuerung.

## P03 – JSBSim WASM

Binde JSBSim-WASM an den Flugzustandsvertrag an. Konvertiere Einheiten explizit und behandle Lade- und Simulationsfehler. Erwartete Prüfung: `npm run verify` sowie `npm test`.

## P04 – Asset-Pipeline

Baue Import und Optimierung der 3D-Assets mit stabilen Pfaden, Einheiten und Ursprungsangaben. Erwartete Prüfung: Assets mit vorhandenen Validatoren prüfen und `npm run build` ausführen.

## P05 – Tests und Performance-Grundlage

Erstelle eine Teststruktur und eine reproduzierbare Messbasis für Render- und Simulationsleistung. Erwartete Prüfung: `npm test`; dokumentiere Gerät, Szene und Messmethode.

## P06 – Controls

Implementiere Desktop-Eingaben und Touch-Controller mit Achsen, Totzonen, Tasten und zuverlässigem Loslassen. Erwartete Prüfung: Unit-Tests für Eingabemapping und `npm run e2e` für den Desktop-Ablauf.

## P07 – Flight und Ground

Implementiere Flugzustandsintegration, Assistenz, Bodenkontakt, Aufsetzen und Absturzverhalten. Erwartete Prüfung: `npm test` und `npm run verify`.

## P08 – Terrain

Vergleiche in `src/world/` die gerenderte Geländehöhe aller drei Profile mit `terrainHeight` entlang der Talroute und beider Anflüge. Miss die größte Abweichung in Metern. Reduziere sichtbare Sprünge an Kachelgrenzen. Prüfe, dass Bäume außerhalb der Ufer, der Straße und der Brückenrampen stehen. Ergänze reproduzierbare Koordinatenfälle in `tests/world.test.ts` und führe `npm test` aus.

## P09 – Exterior

Erstelle das F-16-Außenmodell mit korrekter Achse, Maßstab, Pilotursprung, Fahrwerk und beweglichen Flächen. Erwartete Prüfung: GLB-Validator, Modell-Bounds und `npm run build`.

## P10 – First-flight-Integration

Verbinde Simulation, Eingaben, Außenmodell, Terrain und Kamera zu einem ersten fliegbaren Ablauf. Erwartete Prüfung: `npm run build`, `npm test` und ein dokumentierter Desktop-Flug vom Start bis zur Landung.

## P11 – Cockpit

Prüfe in `src/cockpit/` die Sicht aus beiden Augen auf die Konsolen. Simuliere die Extremstellungen des Schubhebels und des Sticks im Hangar. Korrigiere Überschneidungen an Griffen, Haubenrahmen und Sitz. Behalte den Ursprung am Augenpunkt bei. Erzeuge mit `npm run cockpit` einen GLB- und Blender-Export und vergleiche die fünf Innenansichten im Hoch- und Querformat.

## P12 – Airport

Prüfe in `src/world/obstacles.ts` die Grenzen der Kollisionskörper an Rampen, Pfeilern und seitlichem Fachwerk mit schrägen Anflügen. Miss die Abweichung zur sichtbaren Geometrie. Behalte den freien Rollweg und den vollständigen Demoflug als Regressionstests bei. Prüfe nach `npm run bridge` und `npm run airport` Maßstab und Ursprung in Blender sowie alle sieben Außenperspektiven im Offline-Hangar.

## P13 – Sky

Prüfe in `src/world/clouds.ts` den Überflug der Wolken, die Nahblende und die Sortierung der Wolkenbänke bei starkem Rollen. Nutze den Alpenrundflug für reproduzierbare Kamerastände bei 0, 33, 66 und 99 Sekunden. Miss sichtbare Kanten und Flimmern in beiden Augen. Vergleiche die Szene mit `world/lighting.ts` und stelle bei allen Lichtprofilen die Übereinstimmung von Himmelsrichtung und Schattierung sicher. Führe `npm run build` aus und dokumentiere die Kosten pro Auge auf der Quest 3.

## P14 – Audio

Erzeuge originale prozedurale Flugzeug- und Cockpitgeräusche. Binde Pegel an Flugzustand und Warnungen und starte Audio erst nach Nutzeraktion. Erwartete Prüfung: `npm run build` und Browserprüfung auf Start, Pause und Lautstärke.

## P15 – HUD und Instrumente

Vergleiche bei N UP und HDG UP die Geländekarte in `src/cockpit/movingMap.ts` mit der Position der Bahn und der sechs Ringe. Prüfe alle fünf Maßstäbe und den GRID-Schalter in beiden Augen. Miss den Kontrast der Beschriftung und der Kurslinie bei Tag und Nacht. Ergänze Projektionsfälle in `tests/scenery.test.ts` und führe `npm test` aus.

## P16 – Cockpit-Interaktion

Prüfe die 26 Trefferflächen der Seitenkonsolen bei Tag und Nacht mit beiden XR-Controllern. Protokolliere Fehlauslösungen und die Entfernung der Hand von der Neutralposition. Optimiere die Trefferflächen in `src/cockpit/consoles.ts` und den Zielpunkt in `src/xr/index.ts`. Prüfe, dass ausgeschaltete Displays keine Eingaben verarbeiten und dass RESET nur Anzeigen und Licht zurückstellt. Führe `npm test`, `npm run build` und `npm run e2e` aus.

## P17 – Animationen

Animier Fahrwerk, Stabilisatoren, Schubdüse und weitere bewegliche Flugzeugteile anhand von Zustand und Steuerung. Erwartete Prüfung: Zustandsübergangstests und `npm run build`.

## P18 – Licht und Materialien

Vergleiche bei Nacht im Endanflug und beim Rollen die Landescheinwerferdarstellung in `src/aircraft/landingLight.ts` mit der Stellung des Fahrwerks. Prüfe Übergänge bei Höhenänderung, Querneigung und beim Verlassen des Flugplatzes. Miss die zusätzlichen Draw Calls sowie die GPU-Zeit für jede Qualitätsstufe am Gerät. Dokumentiere die Messung mit Szene, Browserstand und Bildfrequenz.

## P19 – Menüs und VR-Einstellungen

Implementiere Startmenü, Spawnwahl, Pause, XR-Hinweise und VR-Einstellungen. Synchronisiere Pause mit Simulation und Audio. Erwartete Prüfung: `npm run e2e` für Menü- und Desktop-Abläufe.

## P20 – Missionen und Wertung

Füge klare Missionsziele, Fortschritt und Wertung hinzu, ohne Flugsteuerung oder Simulation zu umgehen. Erwartete Prüfung: Unit-Tests für Zielzustände und Wertungsregeln.

## P21 – Replay und Telemetrie

Zeichne relevante Flugzustände deterministisch auf und stelle Replay sowie kompakte Telemetrie bereit. Erwartete Prüfung: Round-trip-Tests für Aufzeichnung und Wiedergabe.

## P22 – Quest-Performance

Optimiere CPU, GPU, Draw Calls und Speicher für Quest 3. Prüfe Framerate und Framezeiten in einer echten Headset-Sitzung und dokumentiere die Messung. Erwartete Prüfung: gemessene Laufzeitdaten auf Gerät; Desktopwerte separat kennzeichnen.

## P23 – Visuelle QA

Prüfe Cockpit, Flugzeug, Landschaft, HUD und Menüs in relevanten Blickwinkeln und Qualitätsstufen. Sammle reproduzierbare Bildfehler mit Screenshots und behebe sie. Erwartete Prüfung: Sichtprüfung Desktop und Quest.

## P24 – Tests

Vervollständige Unit-, Integrations- und Browserabdeckung für kritische Abläufe. Erwartete Prüfung: `npm test`, `npm run e2e`, `npm run build` und `npm run verify`; Ergebnisse tatsächlich ausführen und festhalten.

## P25 – Release

Bereite einen reproduzierbaren Produktionsbuild und eine kurze Start-/Bedienungsanleitung vor. Prüfe Assetverfügbarkeit, XR-Einstieg und bekannte Einschränkungen. Erwartete Prüfung: `npm run build`, `npm run preview` und Smoke-Test auf Desktop sowie Quest.

## Abhängigkeiten und Parallelisierung

- P00 informiert P01 und alle visuellen sowie technischen Entscheidungen. P01 liefert Verträge für die übrigen Module.
- P02–P05 können nach Abstimmung mit P01 parallel beginnen. P06 und P07 hängen von den Eingabe- und Simulationsverträgen ab; P08 und P09 können parallel erstellt werden.
- P10 integriert P02, P03, P06, P07, P08 und P09. P11–P18 können danach beziehungsweise mit stabilen Verträgen parallel umgesetzt werden.
- P19–P21 bauen auf den integrierten Flugablauf und dessen Zustände auf. P22 und P23 prüfen die integrierte Laufzeit und Darstellung. P24 bündelt Prüfungen; P25 schließt nach deren Ergebnissen ab.
- Jede Übergabe nennt geänderte Dateien, öffentliche Exporte, tatsächlich ausgeführte Befehle und offene Einschränkungen.
