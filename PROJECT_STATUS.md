# VIPER 0.9.0 · Projektstatus

Spielbare Alpha für Desktop und WebXR. „Fertig“ bedeutet im beschriebenen Alpha-Umfang implementiert und geprüft. „In Umsetzung“ bezeichnet offene Detailarbeit oder eine ausstehende Geräteabnahme. „Geplant“ kennzeichnet noch ausstehende Arbeit. Die vollständige AAA- und Quest-Abnahme ist offen.

| ID | Paket | Voraussetzung | Status | Nachweis oder nächster Schritt |
|---|---|---|---|---|
| P00 | Recherche und Architektur | – | Fertig | Architektur und verlinkte Quellen |
| P01 | Grundlage und Schnittstellen | P00 | Fertig | TypeScript, Vite, reproduzierbarer Build |
| P02 | Desktop und WebXR | P01 | In Umsetzung | Desktop und emulierte Sitzung geprüft, echtes Tracking offen |
| P03 | JSBSim und WASM | P01 | Fertig | XML, Triebwerk, Worker, nativer Geradeausflug als Gegenprobe |
| P04 | Asset-Pipeline | P01 | Fertig | Blender-Master, GLB und Meshopt. Flugplatz als GLB und Blender-Datei mit acht getrennten Hallen. Validator prüft Abmessungen, Dreiecke, Gelenke, Morph-Targets, Tangenten und drei Texturen |
| P05 | Tests und Leistungsmonitor | P01 | Fertig | Vitest, Playwright, IWER, Frame- und Draw-Call-Zähler |
| P06 | Steuerung | P02 | In Umsetzung | Tastatur, Maus, Touch und emulierte Controller, Komforttest offen |
| P07 | Flugphysik und Bodenkontakt | P03 | Fertig | Abheben und Landung mit Bremsweg laufen im automatisierten Flugtest |
| P08 | Landschaft | P01 | In Umsetzung | Deutschland mit DGM200-Relief (auf 600 m gemittelt), Landnutzung, Gewässern und Verkehrswegen. Stilisierte Flussbrücken mit Verkehr, 58 Stadtstarts, vier Tiefflüge über Berlin, die Börde, den Schwarzwald und den Königssee, 17 Landschaftsanflüge, vier Burgen- und Schlossanflüge, acht Anflüge auf Häfen, Leuchttürme und Industrieanlagen und acht auf Berge, Wasserfälle, Dörfer und Stauseen, freie Punktwahl und 41 Bahnen an 29 Flughäfen. In 15 Städten gibt es modellierte Wahrzeichen, stilisierte Viertel mit Innenhöfen, simulierten Rechtsverkehr und einen zuschaltbaren Stadtblick. Terminals mit Rollwegen und Flugverkehr, Autobahnverkehr, Fernzüge mit Zugblick, Hochspannungsleitungen, Schiffe mit animierter Kielwelle auf Rhein, Elbe und fünf Seen, 24 Windparkstandorte, wetterabhängige Wellen, Watt und Brandung an den Küsten, Spiegelungen von Fähren und Offshore-Windrädern am Desktop in Ausgewogen und Ultra, Werkhallen, Tanklager und kleinere Ortschaften mit Gärten, Zufahrten, Solardächern, Straßenlaternen und Kirchtürmen. Wohnstraßen und Häuser innerhalb der Siedlungsflächen sind prozedural erzeugt. Am Desktop ergänzen Ausgewogen und Ultra im Tiefflug bewegte Äste und Strohballen auf abgeernteten Parzellen. Vier Regionen mit interpoliertem 125-m-Raster und zwölf Seen mit festem Wasserspiegel. Höhenabhängiger Dunst, Schatten über Rastergrenzen hinweg, hangabhängige Wald- und Schneegrenze, modellierter Zugspitzgrat und animierte Kaskaden mit Gischt am Röthbachfall und in Todtnau. Gebäudekollisionen auf der Deutschlandkarte offen. Trainingsgebiet mit 64 km × 64 km, 16 Kacheln mit LOD. Felder, Straßen, Dorf mit Giebeldächern, Gärten und beleuchteten Fenstern, Uferwald, Wasseroberfläche und Fachwerkbrücke mit animiertem Verkehr. Übergänge an Steilhängen weiter prüfen |
| P09 | Außenmodell | P04 | Fertig | F-16C Block 50 mit 32.540 Dreiecken, 1,36 MB im Spiel. Wartungshinweise, Lackvariationen und Gebrauchsspuren. GLB und Blender-Master neu erzeugt |
| P10 | Erster Flug | P02, P05–P08 | Fertig | Integrierter Browserflug mit Kameras und Pause |
| P11 | Cockpit | P04, P10 | In Umsetzung | Geneigter Sitz mit Gurten, Pedalen und beweglichen Steuergriffen. Rundinstrumente mit gewölbten Gläsern und Zeigerschatten, dimmbare Displayreflexe, lokale Cockpitbeleuchtung, Gebrauchsspuren am Lack und Spiegelung des DED in der Haube. Sonnenschatten im Flug am Desktop. Sechs Innenansichten im Hangar. Statischer GLB- und Blender-Export geprüft. Ergonomie auf Quest offen |
| P12 | Flugplatz | P08 | In Umsetzung | Bahn 18/36 mit Aufsetzspuren, Rollwege, acht Hallen, Tower und Fahrzeuge. Kollisionen an Hallen, Tower sowie an Servicefahrzeugen und Talbrücke geprüft. Bewegte Autos ohne Kollision |
| P13 | Atmosphäre | P02, P08 | In Umsetzung | Vier Lichtstimmungen, höhenabhängiger Dunst, Cirrus, Sterne und Flugplatzbefeuerung. Volumetrische Wolkendurchflüge am Desktop in Ausgewogen und Ultra. Performance und WebXR nutzen weiterhin Wolkenflächen. Deutschland mit Stadtbeleuchtung und zuschaltbarem Regen. Veränderliche Wetterfronten und Prüfung auf echter Quest offen |
| P14 | Audio | P01 | In Umsetzung | Synthetische Triebwerks-, Fahrt- und Warngeräusche. Hörtest im Headset offen |
| P15 | HUD und Instrumente | P07, P11 | In Umsetzung | HUD mit Ringmarkierung und Höhe über Grund, HSD mit Geländekarte, Tiefflugroute, fünf Maßstäben und zwei Ausrichtungen, Triebwerksseite, künstlicher Horizont und Systemseite. Anzeigen einzeln schaltbar und dimmbar. Stereolesbarkeit offen |
| P16 | Cockpitinteraktion | P06, P11 | In Umsetzung | Fünf ICP-Tasten für das DED, sechs markierte Displaytasten, Fahrwerkshebel mit drei gemeinsam angesteuerten Lampen, drei Kippschalter an der Front, 22 Bedienelemente auf den Konsolen, Zielpunkt am XR-Strahl und relative Greifgesten. Reichweite und Haptik auf Quest offen |
| P17 | Animationen | P07, P09 | Fertig | Fahrwerk mit fünf Klappen, Federung, Lenkung und Raddrehung. Flaperons, Leitwerk, Luftbremsen und angenäherte Düsenöffnung. Tests für Zwischenstellungen und Richtungswechsel |
| P18 | Licht und Materialien | P11–P13 | In Umsetzung | 2K-Farbatlas, 1K-Normalen und 1K-ORM für Blechstöße und Nieten. Haubenreflexion, Regentropfen, Geländespiegelung auf Seen und Flüssen, sonnenabhängige Gebäudeschatten in den Städten, Studio- und Vorfeldschatten, Innenlicht, Positionslichter und vereinfachter Landescheinwerfer. Projizierter Flugzeugumriss auf dem Flugplatz. Am Desktop Eigenschatten und Himmelsreflexion der F-16, Nachbrenner mit Stoßzellen, Kondensation und Nachbearbeitung mit Lichthöfen und Tonkurve. Vollständige Szenenspiegelungen und Flugzeugschatten außerhalb des Platzes offen |
| P19 | Menü und Optionen | P02 | Fertig | Acht Missionskarten, Hilfen, Profile, VR-Pause und sieben Außenperspektiven mit Lichtwechsel und steuerbarem Alpenrundflug |
| P20 | Missionen und Bewertung | P10, P12 | Fertig | Acht Modi, darunter Deutschland-Freiflug mit Boden- oder Luftstart, Rolltraining ab Halle 08 und Tiefflug mit sechs Präzisionsringen, Höhenlimit und Demo |
| P21 | Replay und Telemetrie | P07 | Fertig | Begrenzter Zustandsverlauf, Desktop-Replay, IndexedDB und JSON-Export |
| P22 | Quest-Performance | P15–P21 | In Umsetzung | Profile, LOD, Dichteanpassung und gemeinsame Geometrie für bewegliche Konsolenteile. Verteilter Aufbau von Vegetation und Geländekacheln, am Desktop zusätzlich angepasste Auflösung und Aussparen verdeckter Bildzeilen. Messung am Gerät und auf einer Grafikkarte offen |
| P23 | Visuelle Prüfung | P22 | In Umsetzung | Desktopflug, Nachtstart, Hangar, sieben Außenperspektiven und sechs Cockpitperspektiven geprüft, zusätzlich Hochformat. Stereo- und Lichtabnahme offen |
| P24 | Integration und Regression | P23 | In Umsetzung | JSBSim-Demoflug durch alle Ringe, Schalter-, Gelände-, Karten- und Browserprüfungen, 30-Minuten-Lauf auf Quest offen |
| P25 | Release | P24 | In Umsetzung | GitHub Actions prüft und veröffentlicht erfolgreiche Builds von main auf GitHub Pages. Lizenzprüfung und Gerätefreigabe offen |

## Parallel weiterarbeiten

1. **Flugzeug und Cockpit** können parallel zu **Terrain und Flugplatz** sowie **Audio** verfeinert werden. Die Verträge in `src/contracts.ts` und der Augenpunkt bleiben gemeinsam abgestimmt.
2. **Headset-Tests** können währenddessen auf der aktuellen Alpha laufen. Messwerte jeweils mit Build, Browserstand, Profil und Szene dokumentieren.
3. **Integration** prüft jede Änderung mit dem in der README beschriebenen Ablauf. Bei Fehlern das betroffene Paket erneut öffnen, den Fehler reproduzieren, beheben und den Test wiederholen.

## Geräteabnahme

- In der Quest 3 über HTTPS starten. Für beide Augen Sitzposition, HUD, Instrumente, Kopfbewegung und Neuzentrierung prüfen. Beide Hände gleichzeitig verwenden. Einmal Controller ablegen und wieder aufnehmen.
- Rolltraining auf der Quest ab Halle 08 durchführen. Steuerung mit dem linken Stick und Radbremse mit X, Abbiegehinweise und Sicht auf den Rollhalt prüfen.
- Freiflug, Tiefflug und Anflug in allen drei Profilen prüfen. Für den Langzeittest 30 Minuten innerhalb der Region bleiben und dabei Kurven, Starts, Landungen, Pausen und Neustarts abdecken.
- Mit dem Browserprofiling Bildzeiten, CPU-, GPU- und Speicherverlauf ermitteln. Ziel sind 72 Hz und mindestens 95 % der Frames innerhalb 13,89 ms, ohne thermisch bedingte längere Einbrüche. Das JSON-Protokoll erfasst Intervalle der App. Die tatsächliche Präsentation im Headset separat messen.
- Bei Nacht die Schalter beider Konsolen mit beiden Controllern testen. HUD und Displays einzeln ausschalten, über RESET wiederherstellen und die Lesbarkeit im Anflug mit verschiedenen Helligkeiten prüfen.
- Controllerbelegung, Erreichbarkeit, Haptik und Sitzkomfort bestätigen. Bei Unwohlsein abbrechen. Probleme mit Profil, Mission, Flugzeit und Eingaben festhalten.
