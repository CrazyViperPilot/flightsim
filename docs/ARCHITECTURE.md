# Architektur der spielbaren Alpha

## Ablauf

```mermaid
flowchart LR
  A[Menü und Optionen] --> B[Spiel und Eingaben]
  X[WebXR und Touch] --> B
  B -->|ControlInput| W[Worker mit 120 Hz]
  W --> F[JSBSim WASM]
  F -->|FlightState| B
  H[terrainHeight] --> W
  H --> L[Geländekacheln]
  B --> V[WebGL2 und Three.js]
  L --> V
  B --> C[HUD und Cockpit]
  C --> V
  B --> M[Mission und Bewertung]
  B --> D[Web Audio]
  B --> R[Replay und IndexedDB]
```

Der Hauptthread lädt die Spielmodule erst beim Flugstart. Das Menü bleibt so auf Geräten ohne laufenden WebGL-Kontext bedienbar. `src/contracts.ts` definiert den gemeinsamen Vertrag. Änderungen daran sollten vor paralleler Modulentwicklung abgestimmt werden.

- `ControlInput` enthält normierte Steuerachsen, Schub, Schalter und Hilfen. Positive Werte bedeuten Nase hoch, rechte Tragfläche nach unten und Kursänderung nach rechts.
- `createSimulation` kapselt den Worker mit `reset`, `pause`, `input` und `dispose`. Jeder Start initialisiert das Modell neu. Die grafische Ausgabe mischt zwei zeitgestempelte Zustände und behandelt den Winkelsprung bei 360 Grad.
- `FlightState` enthält Meter, Sekunden, Radiant, Lastvielfaches, normierte Triebwerkswerte und Bodenkontakt. Für die Animation und Wiederholung liefert der Worker Fahrwerksposition und Luftbremsenstellung zwischen 0 und 1 sowie die Winkel von Höhen-, Seiten- und linkem Querruder. Die Gegenseite und die gemischte Leitwerksbewegung sind visuell angenähert. Für die Anzeige erfolgt die Umrechnung auf Fuß und Knoten. Die Geschwindigkeit ist die wahre Fluggeschwindigkeit des Simulationsmodells.
- Der Worker integriert die lokalen JSBSim-Geschwindigkeiten in Nord- und Ostrichtung. Die Szene verwendet X nach Osten, Y nach oben und −Z nach Norden. Die Umgebung verschiebt sich um den negativen Flugzeugstandort. Dadurch bleiben Pilot und Cockpit nahe dem Ursprung.
- Terrain und Simulation verwenden die gleiche Höhenfunktion. Der Renderer tastet sie mit unterschiedlichen Gitterabständen ab. Höhenabweichungen an steilen Hängen bleiben möglich. Der Flugplatz ist abgeflacht. Wohnhäuser, Bäume und der fließende Verkehr besitzen keine eigene Kollision.
- WebXR liefert die Kopfpose im lokalen Sitzraum. Die Sitzkalibrierung kompensiert Translation und Gierwinkel. Das HUD berechnet die Blickrichtung pro Auge an einer räumlichen Scheibe. Instrumente, Schubhebel und Sidestick hängen am Flugzeug.
- Der Startbildschirm und die Missionswahl nutzen HTML. Im Headset gibt es ein separates Pausenmenü mit Controller-Zeiger. Für einen Missionswechsel endet die immersive Sitzung.
- Die Missionslogik bewertet die empfangenen Zustände. Die Flugspur zeichnet Zustände auf. Beim Replay werden die Werte interpoliert. Die Flugdynamik läuft dabei nicht erneut.

## Deutschlandkarte

Die Dateien in `public/germany/` sowie `src/world/cities.json`, `src/world/airfields.json` und `src/world/windFarms.json` sind im Repository enthalten. Zum Neubau im Projektordner `python3 tools/germany.py` mit NumPy, Pillow, SciPy und pyproj ausführen. Der erste Lauf lädt die Quellen nach `.cache/germany/`. `tools/germany-sources.json` fixiert Revisionen und SHA-256-Prüfsummen für die BKG-Ableitungen, OurAirports, PyPSA-Eur und die Global Power Plant Database. Die Revisionen von Natural Earth stehen im Skript. [Datenquellen und Lizenzen](../public/licenses/NOTICE.txt)

Die Zylinderprojektion verwendet näherungsweise 70.000 m pro Längengrad und 111.200 m pro Breitengrad mit dem Ursprung bei 51,2° N und 10,5° E. Dadurch verzerren sich Ost-West-Distanzen zum Rand. Das äußere Band von 32 km dient der Fernsicht.

- `height.bin` enthält zuerst 1.601 × 2.049 Höhen in ganzen Metern als vorzeichenlose 16-Bit-Werte in Little-Endian-Reihenfolge, beginnend im Nordwesten. Die Quelle ist ein auf 600 m gemitteltes Raster in ETRS89 / UTM 32N aus DGM200 und im Ausland Copernicus GLO-90. Der Generator interpoliert auf 500 m, ergänzt Gipfelhöhen aus GN250 und setzt den Bodensee auf 395 m. Jenseits des Quellrasters schätzt er die Höhen der äußeren Nachbarregionen aus den Farben von Natural Earth.
- `land.webp` und `cover.bin` verwenden 3.200 × 4.096 Zellen zu 250 m. Die Farbkarte enthält Landnutzung, Gewässer, Straßen und Bahnlinien. Die zweite Datei kodiert vier Zellen je Byte, beginnend mit den beiden niederwertigsten Bits. Die Werte 0 bis 3 stehen für offene Fläche, Wald, Siedlung und den Bereich außerhalb der deutschen Landnutzung. Für die Übersicht kombiniert `overview.webp` die Farbkarte mit einer Reliefschattierung.
- `airfields.json` enthält 29 deutsche Flughäfen mit Linienverkehr und 41 ausgewählte befestigte Bahnen ab 1.200 m mit bekannten Endpunkten. Der Generator ebnet die Gitterpunkte bis 1.120 m Abstand auf Flugplatzhöhe ein. Damit liegen auch die Dreiecke unter dem Vorfeld auf derselben Höhe. Bis zum Abstand von 1.750 m geht das Gelände in das Höhenmodell über.
- `airports.ts` legt für die längste projizierte Bahn ein lokales Koordinatensystem in Metern fest. Die erste Achse zeigt vom Bahnanfang zum Ende, die zweite zum Terminal. Die Maschine startet wahlweise 70 m hinter dem Bahnanfang auf der Mittellinie oder mit Gegenkurs auf dem Vorfeld. Bei beiden Bodenstarts hält die Bremse bis zur ersten Schubeingabe.
- `runwayLayer.ts` lädt Bahnen und Lichter im Umkreis von 22 km um die lokale Rastermitte. `apron.ts` erzeugt pro Flughafen einen schematischen Rollweg und ein Vorfeld mit drei bis neun Standplätzen. Die Gebäude und statischen Flugzeuge verwenden instanzierte Geometrie. Bei Abendrot und Nacht leuchten Fenster, Vorfeld und Bahnmarkierungen. Vom Anflug aus ist die nahe Schwelle grün, die andere rot. Die Flughafengeometrie und ihre Texturen werden beim Verlassen der Region freigegeben.
- `airportRoutes.ts` berechnet die Positionen aus der Simulationszeit und den Bahnkoordinaten. Busse und Gepäckzüge fahren mit 5 m/s auf derselben abgerundeten Schleife, die auch als Straßenmarkierung dient. Jeder Anhänger folgt der Kurve mit festem Abstand zum Zugfahrzeug. Der Jet fliegt mit 72 m/s horizontaler Geschwindigkeit und 1.400 m Kurvenradius. An sechs Plätzen rollt er nach dem Aufsetzen auf einer zweiten Bahn bis zum erneuten Abheben. Sonst passiert er die Hauptbahn mit 340 m seitlichem Versatz.
- `airportTraffic.ts` erzeugt die Verkehrsmodelle und positioniert die Kamera der Flugverkehrsansicht. `game.ts` bietet sie am gewählten Flughafen im Stand über das Fernglas an. Bei Schub, Bewegung, Wiedergabe oder im Headset bleibt die normale Flugsicht erhalten. Die Verkehrsteilnehmer bewegen sich unabhängig vom JSBSim-Flugmodell der F-16C Block 50 und haben keine Kollisionskörper.

Beim ersten Deutschlandstart lädt `germanyTerrain.ts` die Farbtextur, die Landnutzung und das Höhenraster. Der Worker erhält beim Reset eine Kopie des Höhenrasters und den Startpunkt. `germany.ts` interpoliert die Bodenhöhe entlang derselben Dreiecke wie das 72 × 72 km große Gitter. Der Renderer verschiebt es in 4-km-Schritten. Die Textur bleibt ortsfest. Die Trainingslandschaft und die dortigen Kollisionsobjekte sind in diesem Modus inaktiv.

### Landschaft im Nahbereich

`tools/countryside.py` erzeugt beim Kartenbau die lokalen Texturen und `paths.bin`. Letztere enthält die Flächen und Linien der BKG-Karten. Jeder Eintrag beginnt mit Typ und Punktzahl, gefolgt von Koordinatenpaaren. Alle Werte sind vorzeichenlose 16-Bit-Zahlen in Little-Endian-Reihenfolge. Eine Einheit entspricht 16 m in Richtung Osten oder Süden ab der Nordwestecke der Karte. Das Paar (65535, 65535) trennt Innenringe ab, etwa für Inseln. Verkehrsflächen (Typ 14) liegen über den Siedlungen (Typ 4) und unter der Bahn (Typ 15) sowie den Straßen (Typen 5 bis 7). Damit bleiben Fahrbahnen und Flughafenflächen frei von Wohnhäusern und Siedlungslichtern.

`countryside.ts` indiziert die Geometrien in 16-km-Zellen. Bei jedem Versatz des Höhengitters zeichnet es einen 25 km breiten Ausschnitt mit 12,5 m pro Pixel. Die Ufer breiter Flüsse und Seen folgen den Flächengeometrien. Für Gewässer ohne Flächendaten bestimmt die Gewässerklasse die gezeichnete Breite. Die Details blenden abhängig von der horizontalen Entfernung zur Kamera in die Landeskarte über.

`fields.webp` enthält eine wiederholbare, 5,12 km breite Ackertextur. Die Wendebögen am Feldende und die Grünstreifen an den Rändern folgen dem lokalen Koordinatensystem der Saatreihen. Ein eigener Zufallsgenerator für die Oberflächen hält die Parzellendaten reproduzierbar. `tools/countryside.py` schreibt aus demselben Feldmuster die Datei `plots.bin`. Pro 10-m-Zelle speichert sie den Winkel der Saatreihen in einem Byte und die Farbvariation der Parzelle in sieben Bits. Das höchste Bit im zweiten Byte markiert Hecken. Die 512 × 512 Zellen beginnen im Nordwesten. `fieldPlots.ts` kehrt die beiden Scherungen und die Drehung aus dem Bodenshader um, damit die Pflanzen beim Wechsel des Kartenausschnitts an den Feldrändern bleiben. Feldgrenzen und Fahrgassen sind prozedural. Parzellenwert und Reihenrichtung bestimmen auch die Verteilung von Ackerboden und Stoppelfeldern.

Für die Parzellenwerte 114 bis 127 erzeugt `tools/countryside.py` einen Stoppelgrund. `fieldPlots.ts` setzt die Ballen auf jeden zweiten Schwad und prüft die acht Nachbarzellen auf dieselbe Parzellenkennung und Ausrichtung. Die lokale Landnutzungsmaske schließt Straßen, Gewässer und andere Nutzungen aus. `bales.ts` richtet die Zylinder und ihre Schatten an der örtlichen Geländeneigung aus. Zwischen 410 und 730 m Abstand schrumpfen beide gemeinsam. Die Positionen bleiben beim Wechsel der Vegetationskachel erhalten.

`countryside.glsl` richtet die feine Bodenstruktur an der Bearbeitungsrichtung der Parzelle aus. Für die Texturfilterung kommen die Ableitungen aus dem durchgehenden Feldkoordinatensystem. So erzeugt ein Wechsel der Parzelle keine großen Sprünge bei der Wahl der Texturauflösung.

`waves.ts` erzeugt beim Laden eine wiederholbare Textur mit 256 × 256 Pixeln aus 56 gerichteten Sinuswellen. Die ersten beiden Kanäle speichern die Neigung nach Osten und Norden, Blau die Höhe und Alpha die feine Schaumstruktur. `water.glsl` liest sie in ortsfesten Kartenkoordinaten mit verschiedenen Ausrichtungen, Geschwindigkeiten und Wiederholungsstrecken von 293, 73 und 19 Metern. Die feinste Schicht entfällt bei **Performance** und in WebXR. Die Simulationszeit steuert die Bewegung auch in der Wiederholung.

Im offenen Meer prägt der lange Wellengang die Oberfläche stärker als im Binnenland. Regen verstärkt die Wellen. Aus den Neigungen ergeben sich die Spiegelrichtung und Lichtreflexe. Himmel und Wasser verwenden die gleichen Horizont- und Zenitfarben aus `lighting.ts`. Die Farbe am Ufer folgt dem Blaukanal der Gewässermaske und dem mittleren Wasseranteil im Umkreis. Die optische Tiefe ist geschätzt. Die Wasseroberfläche folgt dem vorhandenen Höhengitter. Die Flugphysik bleibt unverändert.

Für Flüsse und Seen speichert `terrainLight.ts` beim Verschieben der Geländekachel die mittleren 24 × 24 km als Höhentextur. Zwei Farbkanäle enthalten die Meterwerte in zwei Bytes. `water.glsl` prüft entlang des Spiegelstrahls sieben Abstände und berücksichtigt bei den ersten vier auch den Wald am Ufer. Für Wolken wird dieselbe Projektion wie für die Bodenschatten genutzt. Diese Annäherung braucht keinen zweiten Szenendurchgang und entfällt bei Performance und WebXR. Die Spiegelung städtischer Gebäude bleibt getrennt.

Am Obersee endet der BKG-Umriss des Bodensees im offenen Wasser. `tools/countryside.py` ersetzt diese Abschlusslinie in `paths.bin` durch den Schweizer und österreichischen Uferabschnitt aus Natural Earth. Dadurch bleibt das deutsche Nordufer erhalten und die Vegetationsmaske erzeugt keine Bäume mehr entlang der früheren Abschlusslinie.

`regionalCover.ts` platziert Gebäude und Bäume anhand der Flächen und ihrer Weltkoordinaten. Je nach Entfernung nimmt die Zahl der dargestellten Baumkronen ab. Die Profile für WebXR und Performance verwenden eine kleinere Auswahl aus derselben Folge. Eine lokale Textur für die Schatten von Bäumen und Gebäuden folgt dem Flugzeug. Höhe und Lichtrichtung bestimmen die Länge der Schatten. Beim Wechsel der Tageszeit wird die Textur auch im Stand erneuert. `foliage.ts` erzeugt die Texturen für Laub und Nadeln mit festem Seed. Drei senkrechte Flächen und zwei geneigte Kronenlagen ergeben 20 Dreiecke pro Baum im Trainingsgebiet und in Deutschland. In Deutschland ergänzt `regionalCover.ts` bei Ausgewogen und Ultra kleinere Bäume mit sechs Dreiecken pro Instanz. Sie teilen sich die Texturen der großen Bäume. Zwischen 680 und 1.260 m Abstand zum Flugzeug versinken sie im Gelände. Für jede 1.000 × 500 × 1.000 m große Zelle werden nur Standorte erzeugt, die von mindestens einem Teil der Zelle aus sichtbar sein könnten.

`branches.ts` ergänzt in **Ausgewogen** und **Ultra** auf der Deutschlandkarte Stämme, Astquirle und versetzte Laubkronen. Sie übernehmen Position, Ausrichtung, Größe und Farbe der vorhandenen Bäume. Zwischen 145 und 285 m Abstand zum Flugzeug gehen sie in die Grundform über. Beim Wechsel der 100-m-Zelle werden höchstens 3.000 Bäume je Typ für diese Schicht ausgewählt. Die Bewegung folgt der Simulationszeit. An den Burgen, Wasserfällen und in den Bergdörfern teilen sich die Fichten ein Modell mit eigener Instanzgruppe pro Ort. In **Performance** und WebXR entfallen die zusätzlichen Astgruppen und die Strohballen.

`foliage.ts` berechnet die Schattierung der Zweige in zwei Größenstufen beim Erzeugen der Kronentextur. `localHaze.glsl` bleibt für die Zweige im Nahbereich und Bäume ohne regionale Höhenangabe aktiv. `settlements.ts` bildet die beiden Dachflächen mit getrennten Normalen ab. Die Fassaden und Dächer in `houses.glsl` verwenden einen pro Haus konstanten Startwert. Die Sonnenseite eines Dachs ergibt sich aus der Orientierung der Instanz.

`gardens.ts` zeichnet Schatten und Zufahrten in zwei getrennte Kanäle einer 3 km breiten Textur mit 2 m pro Texel. Die Haustür und der nächste Straßenabschnitt bestimmen den Weg. Die Schattenfläche entsteht aus dem Grundriss und der Projektion des Gebäudes in Lichtrichtung. `countryside.glsl` blendet diese Details zwischen 530 und 900 m Entfernung aus. Der Übergang endet vor dem Rand der Textur, selbst wenn der Ursprung der Vegetation um einen Kilometer versetzt wird. Straßenlaternen und Lichtkegel verwenden dieselbe Straßenkrümmung und wechseln alle 50 m die Seite. In WebXR und im Profil Performance entfallen die lokale Gartentextur, die Gartenhecken und die Laternen. Die gröberen Gebäudeschatten und die Fenstermuster bleiben sichtbar.

`terrainLight.ts` liest beim Versetzen des Höhengitters die Steigung zum nordwestlichen Horizont und die Wölbung des umliegenden Geländes aus. Der Bodenshader vergleicht den Horizont mit dem Lichtwinkel, um im Schatten von Bergrücken das direkte Licht abzuschwächen. Die Suchrichtung bleibt auf beiden Seiten des Rasterwechsels gleich. Der Shader erhält die höchste Steigung aus 14 Stichproben im verfeinerten Gitter oder neun im groben Gitter. Die Abstände sind in Metern vorgegeben. Die Wölbung ergibt sich aus den Steigungen in entgegengesetzte Richtungen. Dadurch bleibt eine geneigte Ebene auch am Wechsel zwischen 125 und 500 m frei von künstlichen Schatten. `aerial.glsl` berechnet den Dunst über dem Gelände aus Entfernung, Höhe, Wetter und Blickrichtung zur Sonne. Die Ferne geht vor dem Rand des Geländes in die Himmelsfarbe über. `strata.ts` erzeugt eine wiederholbare Relieftextur für die Felsbeleuchtung im Deutschlandflug. Die interpolierten Geländenormalen liefern Hangneigung und Ausrichtung. In `countryside.glsl` beeinflussen sie zusammen mit Höhe und Geländeform die Schneedecke. Die Textur hat keinen Einfluss auf die Bodenhöhe.

### Gebirge und Stauseen

`tools/germany.py` ruft `tools/highlands.py` auf. Der Generator hängt vier Rasterblöcke an `height.bin` an. Reihenfolge, Grenzen in Metern und Schrittweite stehen in `src/world/highlands.json`. Jeder Block enthält beide Randpunkte jeder Achse. Ausgangspunkt sind die Dreiecke des nationalen 500-m-Gitters. Zwischen ihren Eckpunkten ergänzt der Generator auf steilen Hängen mit festem Seed Felsstrukturen. Am Außenrand jedes Blocks geht das Relief über 1 km ins nationale Raster über. Für neun Alpenseen und drei Talsperren nutzt er die vorhandenen Seeumrisse und angenäherte Wasserstände. Unterhalb jeder Mauer senkt er das Flussbett ab.

`germany.ts` liest die 125-m-Blöcke für die Flugphysik und die Darstellung aus demselben Datenformat. Nähert sich die Rastermitte einem Block auf 16 km, erhält das Gelände in den mittleren 24 × 24 km einen Punktabstand von 125 m. Bis zum Rand geht das zusammenhängende Gitter mit 500 m Abstand weiter. Die Flächen teilen sich an den Übergängen die Eckpunkte.

`regionalCover.ts` dünnt die beiden Waldschichten zwischen 1.360 und 1.760 m sowie an Hängen mit 53 bis 108 Prozent Steigung aus. Die Auswahl hängt von den Weltkoordinaten ab. `countryside.glsl` mischt Wald, Bergwiesen und Geröll anhand der Geländeneigung und einer geglätteten Waldmaske. In **Ausgewogen** und **Ultra** kommen an steilen Flächen zwei feiner aufgelöste Projektionen für Felsspalten hinzu. Das Höhengitter für den Bodenkontakt bleibt unverändert.

`mountainSites.ts` definiert die Anflüge und zeichnet die Ufer und Dorfstraßen in die lokale Landkarte. `mountainModels.ts` baut die Modelle im lokalen Koordinatensystem in Metern mit +Z talwärts. `alpineRock.glsl` projiziert die gemeinsame Relieftextur entlang dreier Achsen auf Gipfelgrat und Felswände. Am Grat bestimmt die Neigung der Felsen die Schneedecke. An den Wasserfällen enthält die erste UV-Komponente die Nässe des Felsens.

`waterfall.ts` erzeugt die Felswand, fünf Wasserstränge und die Aufschlagpunkte aus einem gemeinsamen Profil. Die Fallzeit je Stufe ergibt sich aus der Fallhöhe mit 2 m/s vertikaler Anfangsgeschwindigkeit und 9,81 m/s² Beschleunigung. `fallingWater.ts` verschiebt die Schaumstruktur entlang der aufsummierten Fallzeit. Wasser und Gischt folgen der Simulationszeit, auch bei Pause und Wiedergabe. Die dekorativen Modelle haben keine eigene Kollisionsgeometrie.

### Küsten, Häfen und Industrie

`paths.bin` trennt Meer (16), Watt (17), Küstenland im Norden (18) und Industrie (19). `countryside.ts` zeichnet die drei Küstenklassen additiv in die RGB-Kanäle einer lokalen Textur mit 25 m pro Pixel. `coast.glsl` nutzt zwei gröbere Auflösungen der Meeresmaske für nassen Sand, Flachwasser und die Bewegung der Brandung. Die Kämme brechen im Wellenfeld auf. Der 4-km-Versatz der Geländekachel entspricht 160 Pixeln und bleibt bis zur fünften Mipmap-Stufe am Raster ausgerichtet. Industriestandorte liegen über dem Siedlungsgrund und unter den Verkehrsflächen. `regionalCover.ts` prüft Platz und Höhenunterschiede an neun Punkten je Hallen- oder Tankstandort.

`scenicSites.ts` enthält die geschätzten Standorte, Anflugrichtungen, Liegeplätze und Kameraausschnitte. `scenicModels.ts` baut die Modelle in lokalen Metern, bei den Häfen zeigt +Z vom Kai zum Schiff. `scenicLayer.ts` hält das ausgewählte Ziel bis 10,5 km im Fernglas, auch wenn ein Stadtzentrum näher liegt. Bei einem freien Überflug beträgt die Reichweite für diese Ziele 5,4 km. Lichtkegel und die 78 Partikel in `coolingSteam.ts` folgen der Simulationszeit.

### Bahnstrecken und Freileitungen

`routeSections.ts` unterteilt Bahn- und Autobahnkurven in Abschnitte von höchstens 24 m. Die Entfernung ab Linienanfang bleibt beim Wechsel des Kartenausschnitts erhalten. `railway.ts` zeichnet zwei Gleise mit Schwellen, unterbricht das Gleisbett an fehlenden Querungen und übernimmt das Höhenprofil der 12 m breiten Bahnbrücken. Jeder Wagen folgt über zwei Abtastpunkte dem Gleis. Die Fahrtrichtung bestimmt das Gleis, die Simulationszeit den Ort. Beim Start an der Bergstraße folgt die Kamera auf Wunsch dem dritten Wagen des südwärts fahrenden Zugs.

`tools/germany.py` filtert die Freileitungen mit Länderkennung DE und 220 oder 380 kV aus dem GridKit-Datensatz von PyPSA-Eur. `grid.json` enthält die projizierten Linien in Metern relativ zum Kartenursprung. `powerLines.ts` verteilt die Masten in Abständen bis 345 m, prüft die Zwischenhöhen an drei Punkten und erzeugt sechs durchhängende Leiterseile je Abschnitt. Die schematischen Leitungen enden unter anderem an gesperrten Flächen, dicht bebauten Gebieten und Flugplätzen.

### Burgen und Schlösser

`castleSites.ts` enthält vier angenäherte Standorte sowie Blickhöhen und Bildbreiten für das Fernglas. `castles.ts` baut jedes Modell einmalig aus farbigen Einzelteilen in lokalen Metern mit dem Ursprung im Hof. Der Felsfuß folgt dem Gelände und die Bäume stehen auf den sichtbaren Dreiecken des Hangs. Die Kamera kann innerhalb von 12 km das nächste Bauwerk verfolgen. Die Flugphysik bleibt auch bei eingeschaltetem Fernglas aktiv.

### Schiffe, Windparks und Ortschaften

`tools/countryside.py` leitet aus vier Uferpolygonen von Rhein und Elbe die Fahrspuren in `waterways.json` ab. Der Generator verbindet die nächstgelegenen Punkte beider Ufer, glättet die Mittellinie und speichert alle 120 m ein Koordinatenpaar in Metern relativ zum Kartenursprung. `shipping.ts` ergänzt fünf geschlossene Seerouten. Aus der Bogenlänge und der Simulationszeit folgen Position und Kurs. Die Wassermaske und die Brückenprüfung begrenzen die Darstellung an Bug, Mitte und Heck. Die Kielwelle folgt der Neigung der Geländeoberfläche. `wake.glsl` bewegt Schaum und Schraubenwasser entsprechend der Fahrtgeschwindigkeit von 4,1 bis 8 m/s zum Heck. Die Gewässermaske schneidet die Ausläufer am Ufer ab. Im Performance-Profil und in WebXR sinkt der Sichtradius von 3.600 auf 2.200 m.

`windFarms.json` enthält je Standort Ost- und Südversatz in Metern sowie die gerundete Leistung in MW. `wind.ts` leitet daraus ein vereinfachtes Parklayout mit mindestens 340 m Abstand zwischen den Türmen ab. Rotoren und Türme sind getrennte Instanzgruppen. Der Drehwinkel hängt von Anlagengröße, Standort und Simulationszeit ab.

`regionalCover.ts` und `countryside.glsl` verwenden dieselbe geschwungene Straßenführung innerhalb der Siedlungsmaske. `settlements.ts` erzeugt Häuser und Kirchen mit farbigen Dächern und beleuchteten Fenstern. Die Standorte sind generiert. In größerer Entfernung und bei reduzierter Grafikqualität bleibt nur eine Teilmenge der Gebäude sichtbar.

### Flussquerungen

`crossings.ts` tastet die Kurven der gezeichneten Verkehrswege in Schritten bis 6 m auf der lokalen Gewässermaske ab. Eine Querung muss zwei Ufer haben. Die Prüfung verwirft unter anderem enge Kurven, Strecken am Maskenrand, Startbahnen, die lokalen Stadtmodelle und den Hamburger Elbtunnel. Die Karte enthält kein vollständiges Brücken- oder Tunnelverzeichnis.

`riverBridges.ts` passt Fahrbahnhöhe und Rampen an das Höhengitter an. Das Modul fasst Träger, Geländer, Stützen und Markierungen in einer Instanzgruppe zusammen. Die Schatten teilen sich die Bodentextur mit den Baumkronen. Auf Bundesstraßen und Autobahnen bestimmt die Simulationszeit die Fahrzeugposition. Die lokale Geometrie verschiebt sich mit dem Boden. Der Verkehr bleibt bei Wiederholungen reproduzierbar. Die Kollisionslogik der Talbrücke gilt weiterhin nur für das Trainingsgebiet.

### Autobahnen und Regen

`motorways.ts` verwendet dieselben Kurven wie die Brückensuche. Eine laufende Distanz ab dem ersten Punkt jedes Autobahnzugs bestimmt Markierungen und Fahrzeugpositionen. Die Reihenfolge in `paths.bin` dient als stabiler Schlüssel. Auf Brücken übernimmt das Modul Höhe und Ausrichtung vom Fahrbahnprofil. Die lokale Brückenanimation entfällt dort für Autobahnen. Im Performance-Profil und in WebXR sinkt der Verkehrsradius von 3.650 auf 2.100 m.

`rain.ts` verschiebt ein periodisches Volumen von 48 m Kantenlänge anhand der Simulationszeit und der Kameraposition. Die Tropfen fallen mit 14 m/s und treiben mit der Wolkenschicht. Zwischen 1.800 und 2.750 m über dem Meer gehen Tropfen und zusätzliche Nebeldichte stufenlos zurück. Der Effekt ändert keine Eingaben für JSBSim.

### Wetterfronten

`weatherFront.ts` berechnet aus Position und Simulationszeit Bewölkung und Regen, jeweils von 0 bis 1. Die Bänder sind rund 19 km breit, liegen quer zu den üblichen Abflugkursen und treiben mit den Wolken. `frontShader` enthält denselben Umriss in GLSL, `tests/weatherFront.test.ts` vergleicht beide. Das Modul kommt ohne Three.js aus, weil auch das Menü die gespeicherten Optionen darüber liest.

Bei **Wechselhaft** ruft `game.ts` in jedem Bild `passFront()` auf und verteilt geänderte Werte an Himmel, Licht, Gelände, Haube, Regen und Flugzeugschatten. `gloom` steht dabei für den Anteil des direkten Lichts, der unter den Wolken verloren geht. Zwischen 2.050 und 3.900 m Höhe geht er auf null zurück. Trocken, Bewölkt und Dauerregen übergeben `gloom = 0` und behalten ihr bisheriges Aussehen.

Jede Wolkenbank fragt das Wetter an ihrer eigenen Position ab. Weil Bank und Front mit demselben Wind ziehen, bleibt ihr Aussehen unterwegs gleich. `sky.glsl` tastet die Front in sechs Abständen von 7 bis 32 km ab und zeichnet daraus eine dunkle Wand, die zum Horizont hin in den Dunst übergeht. `shadeFront` verdunkelt den Boden unter der Front im Verhältnis zum Licht am Flugzeug. Von der Himmelsreflexion der F-16 entstehen vier Stufen beim Start, im Flug wird nur umgeschaltet.

### Gewitter

`lightning.ts` leitet alle Einschläge aus einem festen Seed und der Simulationszeit ab. Die Zeit ist in Abschnitte von 2,4 s geteilt. Jeder Abschnitt hat für die ganze Karte einen gemeinsamen Zeitpunkt, zwei Blitze beginnen deshalb immer mindestens 1,3 s nacheinander. Ein Blitz steigt einmal an und klingt einmal ab, zusammen in 0,62 s. Die Front ist entlang ihres Verlaufs in Stücke von 12 km geteilt. `frontCore()` aus `weatherFront.ts` legt jeden Einschlag in den Bereich mit über 90 % Regen.

`update()` schreibt Position relativ zum Flugzeug und Helligkeit in `world.flash`. Wolken und Himmel lesen diesen Vektor direkt im Shader, `w = 0` bedeutet kein Blitz. `strike()` in `game.ts` hebt dazu Himmelslicht und Dunst an und gibt Richtung und Stärke an die Haube weiter. Der Blitzkanal besteht aus höchstens 150 Instanzen eines Bands und wird beim Einschlag aus seinem Startwert neu gefüllt.

`thunderclaps()` hält die Einschläge fest, deren Schall noch unterwegs ist, und meldet sie, sobald er das Flugzeug mit 343 m/s erreicht. Nach einem Zeitsprung, etwa beim Start einer Wiederholung, sucht die Funktion die noch ausstehenden neu heraus. `FlightAudio.thunder()` spielt ein einmal erzeugtes Rauschen durch einen Tiefpass ab. Es hängt am gemeinsamen Lautstärkeregler und hält mit dem Audiokontext an.

### Ton

`src/audio/levels.ts` berechnet aus `FlightState` und `Surroundings` alle Pegel, Klangfarben und Warnungen ohne Web Audio. `flightEvents()` vergleicht zwei Bilder und meldet Aufsetzen, Verriegeln, Zünden und Zeitsprünge. `index.ts` legt die Dauergeräusche einmal an und ändert pro Bild nur Werte, die sich hörbar unterscheiden. `synth.ts` erzeugt Schleifen aus ganzen Perioden mit festem Seed. Nach dem Start des Tons lösen Aufnahmen aus `public/audio` die erzeugten Schleifen des Triebwerks ab.

Warnungen umgehen den Kompressor und senken die übrigen Geräusche ab. Lautstärke, Pause und eine Kennlinie gegen Übersteuern liegen dahinter und gelten für beide. Das Audiomodul darf Three.js nicht importieren, weil es zum Startpaket gehört.

### Stadtmodelle

`src/world/citySites.ts` definiert die ungefähren Koordinaten der Wahrzeichen, die Blickhöhe und den Bildausschnitt. `landmarks.ts` fasst die handmodellierten Formen je Standort in einem farbigen Mesh zusammen. `cityscape.ts` legt eine 5,12 km breite lokale Textur auf das bestehende Höhengitter. Die Straßen, Parks und Wasserläufe sind schematisch gezeichnet. Häuser und Bäume entstehen mithilfe von Instanzen mit reproduzierbarer Verteilung.

`districtBlocks.ts` erzeugt pro Haus acht Wand- und sechs Dachdreiecke. Die Instanzfarbe bestimmt die Dachdeckung und die Wahl zwischen Walm- und Flachdach. Die Fassaden gliedern sich in Abschnitte von etwa 19 m mit Putz, Mauerwerk oder Glas. `cityLighting.ts` berechnet die Fensterbeleuchtung aus Fassadenkoordinaten und Simulationszeit. Ein Teil der Zimmer wechselt zeitlich versetzt das Licht. Gehwege, Fahrbahnmarkierungen und Lichtkegel folgen dem um den Stadtwinkel gedrehten Straßenraster. Die ursprüngliche Gewässermaske bleibt auch unter den projizierten Gebäudeschatten erhalten. Die Fenster und Wahrzeichen teilen sich mit den Siedlungen im Umland einen Helligkeitswert für Tag, Abendrot und Nacht. Das linke Cockpitdisplay behält die generalisierte Landeskarte bei.

`districtBlocks.glsl` verwendet pro Wand einen konstanten Startwert für die Fassadenfarbe. Die Straßenflächen bekommen Fugen, Fahrspuren und Zebrastreifen. `cityscape.ts` mischt geschlossene Höfe mit offenen Häuserzeilen und kleinen Parks. Auf der Bodenkarte verbleibt ein schmaler Kontaktschatten am Gebäudefuß.

`cityShadows.ts` rendert die Silhouetten der nächsten Stadt aus Richtung der Sonne in eine Tiefentextur. Sie ist bei **Ausgewogen** 2.048 Pixel breit, bei **Ultra** 3.072. Eine andere Stadt, Sonnenhöhe oder Auflösung löst eine neue Aufnahme aus. Beim Verschieben des Kartenursprungs ändert sich nur die Transformationsmatrix. Den Schatten empfangen Gebäude, Dachaufbauten, Straßen und fahrende Autos. Wasserflächen und die Eigenbeleuchtung von Fenstern und Leuchten bleiben ausgenommen. Regen schwächt den Schatten ab. In der Nacht, in WebXR und bei **Performance** entfällt dieser Durchgang.

`cityTraffic.ts` prüft die Straßenmitte und beide Ränder im Abstand von vier Metern gegen die Stadtkarte und die Grundrisse der Wahrzeichen. Die Fahrzeuge fahren zwei Meter rechts der Mittellinie. Sie beschleunigen drei Sekunden, rollen sieben Sekunden, bremsen drei Sekunden und warten fünf Sekunden an der Haltelinie. Der Querverkehr ist um neun Sekunden versetzt. Der Ort folgt der Simulationszeit, damit Pause und Wiederholung dieselben Positionen ergeben. Am Ende eines Streckenabschnitts blenden die Autos aus. Abbiegen und Kollisionen sind nicht simuliert.

Für bis zu 640 fahrende Autos nutzt die nächste Stadt zwei Instanzgruppen mit denselben Transformationen. Eine enthält die Autos, die andere projiziert Kontaktschatten und Lichtkegel auf den Asphalt. Sie werden bei 510 bis 710 m horizontaler Entfernung und bei 430 bis 810 m Höhe über der Straße ausgeblendet. In WebXR und bei **Performance** entfallen beide Gruppen. `cityLighting.ts` zeichnet bei Regen die Reflexionen von Himmel und Straßenlicht auf den Asphalt.

`districtDetails.ts` zeichnet Balkone, Schornsteine, Lüftungen und geparkte Autos als höchstens 6.000 Quader in einer Instanzgruppe für die nächste Stadt. Die Platzierung erfolgt in Metern relativ zum Wahrzeichen. Beim Wechsel der 100-m-Zelle oder der Stadt wird die Gruppe neu befüllt. Von 305 bis 440 m ziehen sich die Teile in die jeweilige Wand, Dachfläche oder Fahrbahn zurück. Die Spiegelkamera, WebXR und **Performance** lassen diese Gruppe aus. Die Aufbauten sind rein visuell.

`reflection.ts` spiegelt die aktive Kamera an der Geländehöhe des Wahrzeichens. Ebene 4 enthält Häuser, Wahrzeichen und die beiden Lichtquellen. Die Spiegelkamera zeichnet nur diese Ebene oberhalb des angenommenen Wasserstands auf transparenten Grund. `water.glsl` projiziert das Bild auf die Gewässer der Stadt und verschiebt die Abtastung mit den Wellen. Außerhalb der Stadtgebiete nutzt die gleiche Kamera Ebene 5 für Seefähren und Offshore-Windräder. Dabei liegt der Spiegel auf der Höhe des Sees oder bei null Metern im Meer. Die Positionen der Schiffe und Windräder begrenzen den Bereich für die Sichtprüfung. Die Flussfrachter auf geneigten Flussabschnitten bleiben aus diesem Durchgang heraus. Die Näherung durch einen ebenen Wasserspiegel kann an Hängen vom tatsächlichen Geländeraster abweichen.

Der zusätzliche Durchgang läuft mit 448 Pixeln Breite bei **Ausgewogen** und 768 bei **Ultra**. Zwischen 4,3 und 6,1 km Entfernung zum Wahrzeichen oder zum Begrenzungsrahmen der Objekte auf dem Wasser blendet die Spiegelung aus. Liegt der Begrenzungsrahmen der Wasserflächen außerhalb des Sichtfelds, entfällt der Durchgang. Auch in WebXR und bei **Performance** bleibt es bei der Reflexion von Himmel und Sonne. `game.ts` zählt die Zeichenaufrufe und Dreiecke der Szene, der Spiegelung und der Schattenaufnahme für die Leistungsanzeige zusammen.

Die Modelle werden innerhalb von 16 km aufgebaut und ab 17,5 km wieder freigegeben. Damit bleiben beim Flug durch das Ruhrgebiet mehrere Standorte gleichzeitig sichtbar. Die Stadtansicht verwendet eine eigene Perspektivkamera am verschobenen Weltursprung. Ihr Bildwinkel passt sich an die Entfernung zum Motiv an. Die Flugphysik und die Blickrichtung in WebXR bleiben unabhängig davon.

## Modell und Koordinaten

Der Ursprung des exportierten Jets dient als Bezugsort der Simulation. Der Augenpunkt liegt 0,94 m darüber und 3,65 m davor. Das Spiel dreht diesen Versatz mit dem Flugzeug. Cockpit und XR-Referenzraum hängen am Augenpunkt. Das Außenmodell trägt den entgegengesetzten Versatz, damit sich der Jet beim Rollen um den Bezugspunkt dreht. Die Abmessungen von 15,038 × 10,035 × 4,907 m einschließlich Messsonde, Positionslichtern und ausgefahrenem Fahrwerk sind Modellmaße.

`tools/aircraft.py` modelliert die Block-50-Variante mit breitem MCID-Einlauf, vier IFF-Antennen, GPS-Verkleidung, breitem Seitenleitwerksfuß und zwölf beweglichen Außenklappen am Triebwerksauslass. Das Modell hat breitere Hauptfahrwerksreifen und gewölbte Schachtklappen. Die Scheinwerfer sitzen an der Bugradklappe. Der Leuchtschein in `src/aircraft/index.ts` ist entsprechend relativ zu `Door_N` positioniert. Die Maße der Anbauteile sind visuelle Annäherungen.

Der Blender-Master ist Z-oben und enthält die einzelnen Bauteile mit drei gepackten Texturen. Der Export bündelt feste Bauteile pro Material und Sichtbarkeit. Im GLB ist Y oben. Die Gelenke bleiben eigene Elternobjekte. Der Animator setzt sie im Spiel aus dem interpolierten Flugzustand und im Hangar aus Testwerten. Die Blender-Datei und das GLB enthalten die Geometrie und Drehpunkte. Die Animation läuft in Three.js. Das interaktive Innenmodell mit HUD und Multifunktionsanzeigen entsteht getrennt im Cockpitmodul.

`tools/livery.mjs` erzeugt einen Farbatlas mit 2048 × 2048 Pixeln und zwei lineare Texturen mit jeweils 1024 × 1024 Pixeln. Die Normalenkarte zeigt Blechstöße und Nieten. Die ORM-Kanäle speichern lokale Verschattung in Rot, Rauheit in Grün und Metallanteil in Blau. Die Schrift bleibt flach. Der Export enthält Tangenten. Die Materialprüfung in `tools/optimize.mjs` kontrolliert beide GLB-Versionen.

`src/aircraft/gear.ts` setzt die Stellung aus jedem einzelnen Flugzustand. Die fünf Schachtklappen bewegen sich im Bereich von 0 bis 24 Prozent, die drei Fahrwerksbeine zwischen 18 und 100 Prozent. JSBSim meldet den Federweg je Kontaktpunkt und den Lenkwinkel des Bugrads. Der Worker integriert die Radgeschwindigkeiten in Winkeln ohne Rücksprung bei 2π. Bei der Wiedergabe interpoliert `mix` diese Winkel linear. Die Kinematik ist für die Darstellung vereinfacht und prüft keine Bauteilkollisionen.

Für die Düse steuert `src/aircraft/nozzle.ts` den Formschlüssel `Aperture` aus N2 und Schubhebelstellung. Die Basis der Lamellen bleibt dabei fixiert. Der verwendete Triebwerksdatensatz liefert keinen eigenen Düsenwinkel. Im Cockpit blendet das Spiel Fahrwerk und Düse aus und spart die Aktualisierung dieser Bauteile.

Der Hangar nutzt dasselbe GLB mit eigener Studiobeleuchtung und eigener Schattenberechnung. Die Haube in `aircraft/glazing.ts` verwendet dieselben Himmelsfarben, dieselbe Lichtrichtung und dieselbe Wolkenprojektion wie die Landschaft. Die Reflexion nähert die Wolken als Schicht an. Im Studio spiegeln sich zwei Lichtflächen. Das äußere Modell enthält einen vereinfachten Piloten mit Helm, Visier, Maske und Gurten. Die fiktive Kennung VP 016 und die zweifarbige Lackierung entstehen im Skript `tools/livery.mjs`. Die Instrumentenbeschriftung im Cockpit ist teilweise dekorativ. Die Warnlampe berücksichtigt niedrigen Tankinhalt, hohen Anstellwinkel im Flug sowie Abstürze. Sie bildet eine vereinfachte Warnlogik ab.

### Licht und Triebwerk im Flug

`src/aircraft/sunShadow.ts` rendert am Desktop eine Tiefenkarte mit 1536 × 1536 Pixeln aus Richtung der Sonne für jeweils ein Objekt. In der Außenansicht ist das der Rumpf (Ebene 6), im Cockpit die Innenausstattung (Ebene 7). Nur die übergebenen Materialien lesen die Karte. Landschaft und Städte behalten ihre eigenen Schattenverfahren. Im Cockpit verstärkt der Shader zusätzlich das direkte Sonnenlicht auf den dunklen Oberflächen. `skyReflection.ts` filtert pro Lichtstimmung ein vereinfachtes Bild von Himmel und Boden vor. Lack und Düse verwenden davon nur den Glanzanteil.

`exhaust.ts` zeichnet den Nachbrenner aus einer Hülle für den Blick von der Seite und mehreren Querschnitten für den Blick von hinten. Die Leistung folgt Schubhebel und N2. Über den Flügelwurzeln entsteht bei hoher Last in dichter Luft Kondensation, an den Flügelspitzen ein Wirbelkern. Das Flackern hängt von der Simulationszeit ab und wiederholt sich in Replays. Diese Effekte sind visuell angenähert und beeinflussen die Physik nicht.

### Bildaufbau und Nachbearbeitung

Die Szenenshader schreiben Displayfarben und mischen den Dunst in diesem Farbraum. `src/render/finish.ts` arbeitet deshalb auf dem fertigen, geglätteten Bild. Die Stufe ergänzt Lichthöfe, Hitzeflimmern hinter der Düse, leichte Schärfung, eine gemeinsame Tonkurve, Vignette und Dithering. **Performance** und WebXR überspringen sie, ebenso Eigenschatten und Cockpitschatten.

`src/render/depth.ts` wählt beim Start den Tiefenpuffer. Im Normalfall läuft er umgekehrt, mit 1 an der nahen und 0 an der fernen Grenze, als 32-Bit-Gleitkommawert. Die GPU verwirft verdeckte Pixel dann vor der Farbberechnung. Voraussetzung ist `EXT_clip_control`, im Headset zusätzlich die Layers-Schnittstelle von WebXR. Fehlt etwas davon, bleibt es beim logarithmischen Puffer. Der Parameter `?depth=log` erzwingt ihn zum Vergleich. Die Leistungsdaten und die exportierte Telemetrie nennen den aktiven Modus.

Weder Leinwand noch Headset-Schicht bieten Gleitkomma-Tiefe. Das Bild entsteht deshalb in einem eigenen Ziel mit vierfacher Kantenglättung. Im Headset zeichnet Three.js direkt in die Farbtextur der Schicht und verwendet einen eigenen Tiefenpuffer. Three.js r188 stellt die Kameras des Headsets nicht um, das übernimmt `reverseHeadsetCamera`. Shader müssen beide Modi unterstützen (`USE_REVERSED_DEPTH_BUFFER` und `USE_LOGARITHMIC_DEPTH_BUFFER`) und sollten `gl_FragDepth` meiden, weil es das frühe Verwerfen abschaltet. Eigene Schattenkarten rechnen mit `plainProjection`. Gelände und Himmel werden nach allen anderen undurchsichtigen Objekten gezeichnet. `tests/support/projectionLayers.js` ergänzt den Emulator für den Browsertest um eine Projektionsschicht.

Der logarithmische Tiefenpuffer schreibt die Tiefe im Fragmentshader. Dort kann die GPU verdeckte Pixel nicht vorab verwerfen. `src/cockpit/occlusion.ts` bestimmt aus der Oberkante der Cockpitwanne die Bildzeilen, die vollständig vom Cockpit bedeckt sind. Für diese Zeilen entfällt der Landschaftsdurchgang. Ändert sich die Oberkante in `cockpit/index.ts`, müssen die Maße in `occlusion.ts` folgen.

`src/render/resolution.ts` senkt am Desktop die Auflösung in Stufen bis auf 66 Prozent, wenn die mittlere Bildzeit über 20 ms liegt. Bringt eine Stufe weniger als 6 Prozent, liegt der Engpass nicht an der Pixelzahl. Die Stufe wird dann zurückgenommen.

`regionalCover.ts` bereitet die nächste 1-km-Kachel mit Bäumen, Häusern und Gärten ab 350 m Abstand vom Kachelmittelpunkt in einem zweiten Puffer vor. `coverBudget.ms` begrenzt die Rechenzeit pro Bild. Der Austausch erfolgt in einem einzigen Bild. Ohne gesetztes Budget, etwa in Tests, läuft der Aufbau vollständig synchron. Dasselbe Budget gilt für die 4-km-Geländekachel.

`tileAhead.ts` wählt ab 1 km Abstand vom Kachelmittelpunkt die nächste Geländekachel in Flugrichtung, an Ecken direkt die diagonale. `germanyTerrain.ts` bereitet sie als Generator in Teilschritten vor: neue Landebahnen, Burgen und Bergmodelle, die Landschaftskarte aus `countryside.ts` und das Höhengitter aus `tileGrid.ts` mit Licht und Normalen. Der Austausch erfolgt 2 km vom Mittelpunkt entfernt in einem einzigen Bild. Ist die Kachel bei 2,6 km noch nicht fertig, wird sie sofort vollendet. Beim Start und nach Sprüngen entsteht sie wie bisher in einem Zug.

`tileRaster.ts` hält für die 2.000 × 2.000 Pixel große Landschaftskarte und die Küstenkarte je zwei Puffer. Der zweite Puffer belegt zusätzlich rund 16 MB Arbeitsspeicher und 21 MB Grafikspeicher. `stripTexture.ts` übernimmt den Upload auch für Landebahnen und Vorfelder: Pro Textur gehen höchstens 200.000 Pixel je Bild an die Grafikkarte, die Mipmaps entstehen nach dem letzten Streifen. Die Daten liegen von Süd nach Nord beziehungsweise von unten nach oben.

`runwayLayer.ts` baut Flughäfen ab 27,5 km Abstand verborgen auf, solange keine Geländekachel in Arbeit ist. Sichtbar werden sie mit der ersten Kachel, deren Mittelpunkt höchstens 22 km entfernt liegt. Ab 30 km werden Geometrie und Texturen freigegeben. Die Materialien bleiben bestehen, damit ihre Shader für den nächsten Flughafen erhalten bleiben. `germanyTerrain.send` läuft vor jedem Bild. Die Funktion verschickt fertige Streifen und übersetzt die Shader neuer, noch verborgener Modelle, eines pro Bild.

## Flugplatz und Landschaft

`world/pavement.ts` erzeugt die Bahn 18/36 mit 60 × 3.000 Metern, die drei Verbindungen zum parallelen Rollweg und das Vorfeld. Die Textur ist 384 × 4.096 Pixel groß. Am südlichen Ende steht 36 lesbar für den Anflug aus +Z. Die Markierungen am anderen Ende sind um 180° gedreht. Die Betonplatten verwenden eine wiederholte Textur mit 512 × 512 Pixeln. Ein gemeinsames Mesh fasst die gelben Markierungen zusammen.

`world/buildings.ts` bündelt die festen Gebäudeteile nach Material. Die Hallen teilen sich eine Textur für Nummern und eine für die Toroberfläche. Nur im Export zerlegt `tools/airport-export.ts` die Baugruppen wieder nach Standort. Die exportierten Gebäude haben lokale Drehpunkte auf dem Boden und behalten ihre Weltposition. Der Export prüft Namen, Bahnlänge, Texturen und glTF-Konformität.

`world/landscape.ts` zeichnet Äcker, Ortsstraßen, Ufer und Wasser auf eine gemeinsame Karte mit 512 × 4.096 Pixeln. Die Geländeoberfläche liest diese anhand der Weltposition. Damit folgen die Straßen dem Gelände auch bei einem Wechsel der Detailstufe. Die Brücke und die Häuser verwenden jeweils eine zusammengefasste Geometrie. Die Uferbäume halten Wasser, Brücke und Talstraße frei. Die bewaldeten Hänge und Wolken verwenden Instanzen. Für die Flugdynamik bleibt die analytische Höhenfunktion maßgeblich.

`world/tour.ts` erstellt die Umgebung im Modellbetrachter erst beim ersten Aufruf des Flugplatzes. Der Bezugspunkt bleibt an der Parkposition der F-16C Block 50. Die Farbe der Schwellenlichter folgt der Kameraposition. Die Flugplatzansicht und der Simulator verwenden dieselbe Beleuchtungsfunktion in `world/lighting.ts`. Die Vorfeldkamera verwendet zusätzlich eine lokale Schattenkarte für das Flugzeug. Die freie Flugansicht benötigt diese Schattenkarte nicht.

## Cockpit und Instrumente

Die Geometrie in `src/cockpit/` verwendet Meter relativ zum Pilotensitz mit dem Ursprung auf Augenhöhe. `seat.ts` und `consoles.ts` übergeben statische Teile an denselben Geometriesammler. Das Spiel fasst diese Geometrie pro Material zusammen. Stick und Schubhebel haben eigene Drehpunkte. Die Frontschalter und die Schalter der Seitenkonsolen bilden zwei bewegliche Baugruppen. Ein kleiner, deterministisch erzeugter Gewebetextur-Ausschnitt und eine gemeinsame Beschriftungstextur versorgen Sitz und Konsolen.

`seat.ts` baut die Rückenlehne mit Schienen und Gurten in einem gemeinsamen, um 30° geneigten Koordinatensystem auf. `hotas.ts` bündelt die Geometrie pro Material und beweglicher Baugruppe. Die begrenzte Auslenkung des Sidesticks betrifft nur seine Darstellung.

`bezels.ts` erzeugt die Metallrahmen aus gerundeten, abgestuften Rechteckprofilen. `bezelPads()` legt für 13 Tasten und zwei Wippen je Bildschirm unsichtbare Trefferflächen an, eine auf der Taste und eine auf ihrer Schrift im Glas. Sie reagieren nur, solange `pages.ts` die Taste beschriftet. Die Kartenfläche wird getrennt abgefragt, damit ein Strahl auf eine leere Stelle als freies Sichtfeld gilt. Die Markierungen folgen der Stromversorgung des jeweiligen Displays und bei Nacht der Tastenbeleuchtung.

`landingPanel.ts` trennt Schaltbefehl und Rückmeldung. Fahrwerkshebel und Luftbremsenschalter folgen der Eingabe. Die Kontrolllampen nutzen den aktuellen Ausfahrweg aus dem Flugmodell oder der Hangaranimation. Alle drei Fahrwerkslampen teilen sich ein Signal und verwenden dieselben Schwellen wie `gearLabel`. Der Lampentest beeinflusst ausschließlich die Anzeige. Eine eigene kleine Textur hält die Lampen unabhängig von der Helligkeit der Beschriftung.

`standby.ts` berechnet die Position der beiden Zeiger bei jedem Cockpitupdate. Die Skalen teilen sich eine statische Textur. Der künstliche Horizont verwendet eine eigene Textur mit 384 × 384 Pixeln. Bei veränderter Fluglage wird sie im normalen Flugbetrieb mit maximal 30 Hz aktualisiert. Die Instrumente nutzen die Flugwerte direkt und bleiben unabhängig von der MFD-Auswahl ablesbar.

`dialGlass.ts` fasst die drei gewölbten Instrumentengläser in einem Zeichenaufruf zusammen. Die Wölbung beträgt 4 mm bei 44 mm Radius. Die Glasreflexe hängen von der jeweiligen Augenposition ab. Die Schatten auf der gemeinsamen Skalentextur folgen den beiden Zeigerwinkeln. Der statische Modell-Export lässt die Shader für Glas und Schatten aus.

`lighting.ts` erzeugt eine reproduzierbare Textur für 128 mm Lackfläche. Die drei Farbkanäle enthalten Kratzer, Abplatzer und Körnung. `enamel.glsl` gewichtet die Spuren an gerundeten Kanten stärker. Der Shader nähert das Licht der Displays, der Tastatur, der seitlichen Lampen und der Hauptwarnung lokal an. Die Regler und Schalter wirken über gemeinsame Shaderparameter. `annunciators.ts` erneuert die Textur der Warnfenster nur bei einer Änderung der Anzeige oder des Nachtmodus.

`finish.ts` ergänzt Displayglas und Projektorlinse. `cockpit/canopy.glsl` berechnet je Auge einen Reflexionsstrahl zur Instrumententextur, zum DED und zum Blendschutz. Die Spiegelung verwendet die aktuellen Displaytexturen und blendet die Rückseiten der Anzeigen aus. Zwei Gruppen von Tropfen folgen der Haubenwölbung. Simulationszeit, Geschwindigkeit und Höhe bestimmen den Effekt auch beim Zurückspulen. Blickwinkel, Sonnenrichtung und Helligkeit beeinflussen die Reflexion. Aus der Sonnenhöhe leitet der Shader Tageslicht und Abendrot ab. Unter einer Wetterfront wird der Vektor kürzer, ein Nullvektor steht für Bewölkung und Regen. `hudClearance()` hält die Fläche der HUD-Scheibe frei. Bei geänderten Maßen in `hudGlass()` muss diese Funktion folgen, `tests/canopyReflection.test.ts` vergleicht beide. Für die Haube ist kein zweiter Szenendurchgang nötig. Die Desktopkamera sitzt im Flug 56 mm höher als der nominale Augenpunkt. In WebXR bestimmt die kalibrierte Kopfpose die Höhe. Die vergrößerte HUD-Fläche in `displays.ts` projiziert die Symbole weiterhin über den Blickstrahl je Auge.

`avionics.ts` verwaltet Kartenausrichtung, Reichweite, UFC und Bildschirme unabhängig von der Flugphysik. Das HSD skaliert auf 1.852 Meter pro Seemeile. Der Ursprung der Welt ist die Bahnmitte. Der künstliche Horizont verwendet Roll- und Nickwinkel in Radiant. Die Strahlen von Maus und XR-Controller treffen dieselben Objekte. Das Spiel aktualisiert das Instrumentenbild mit ungefähr 10 Hz. Ein Seitenwechsel fordert die Aktualisierung beim nächsten Cockpitbild an.

`pages.ts` enthält Seiten, Plätze, Menü und Randtasten beider Bildschirme ohne Three.js. `keys()` liefert je Seite nur Tasten, die gerade etwas ändern, mit Schrift, deutschem Namen und Wirkung. Dieselbe Liste speist Beschriftung, Trefferflächen und Aktionen wie `mfdL14`, `mfdRbrt+` oder `mfdL:31` für ein Ziel. `signature()` fasst alles zusammen, was nur Tasten und Schalter ändern. `scope.ts` rechnet zwischen Welt, Karte und Glas um, `radar.ts` sucht höchstens zweimal pro Sekunde Flugzeugzeit in der Liste aus `airTraffic()` und prüft die Sichtlinie gegen das Gelände. `checklists.ts` leitet jeden Haken aus dem Zustand ab. Keines dieser Module schreibt in Flugphysik, Waffen oder Wertung.

`screens.ts` zeichnet die Seiten. Der feste Teil mit Rahmen und Schrift liegt auf einer eigenen Zeichenfläche und wird nur nach einem Tastendruck erneuert. Betrifft ein Schalter beide Bildschirme, folgt der zweite im nächsten Bild. `cockpit.aim(ray)` liefert für Maus, Touch und XR-Strahl dieselbe Antwort: Bedienelement oder Ziel mit Aktion, Name und Ort der Hervorhebung.

`ufc.ts` enthält die ganze Logik von Tastatur und DED ohne Three.js. Sie hängt nur von den gedrückten Tasten, dem Flugzustand und der Simulationszeit ab. `press()` nimmt eine Taste entgegen, `update()` den Flugzustand, `nav()` liefert Wegpunkt, Landehilfe und Warnungen für HUD, HSD und HSI, `screen()` die fünf Zeilen zu 24 Zeichen mit dem aktiven Feld. `waypoints.ts` stellt je Mission die Wegpunkte und Bahnen aus vorhandenen Daten zusammen. `cockpit.reset(plan)` löscht beim Start alle Eingaben. Die Logik ändert weder Physik noch Wertung und gehört nicht zur Aufzeichnung. Die Wiederholung zeigt nur die Außenansicht und braucht sie nicht.

`keypad.ts` baut die Tasten und ihre 24 Trefferflächen zu 60,5 mm. Die vier Felder des Vierwegeschalters sind Viertel eines Quadrats. Die Beschriftung liegt im einmal hochgeladenen Atlas des Panels. `highlight.ts` blendet über der angezeigten Taste oder dem Ziel ein einzelnes Mesh ein, das ist der einzige zusätzliche Renderaufruf. `closeUp.ts` rückt am Bildschirm die Kamera an Tastatur und DED oder an einen der beiden Bildschirme heran und lässt dabei oben und unten Platz für die Knöpfe der Seite. Im Hochformat vergrößert es den Bildwinkel, statt hinter den Sitz zu fahren.

`dataEntry.ts` zeichnet die Zeilen des DED in ein Zeichenraster und die drei Anstellwinkellampen auf dieselbe Textur. Neu gezeichnet wird nur bei Änderung über `refresh.ts`, ein Tastendruck erscheint im selben Bild. Die Seiten sind unabhängig von der MFD-Auswahl. `inspection.ts` nutzt dieselben Tasten und Anzeigen mit lokalen Testwerten.

`inspection.ts` erzeugt den Innenraum im Hangar erst beim Öffnen. Sechs Kamerapositionen und ein lokaler Testzustand nutzen dieselbe Darstellung wie der Flug. Die Testwerte beeinflussen keine Mission. `npm run cockpit` baut eine statische Kopie mit getrennten Baugruppen, prüft das GLB und importiert es mit eingebetteten Texturen nach Blender. Der statische Export lässt das blickabhängige HUD-Bild, die Haubenreflexion und die unsichtbaren Trefferflächen aus.

## Seitenkonsolen und Nachtflug

Das Modul `avionics.ts` hält die Schaltzustände und vier fünfstufige Regler pro Cockpit. Displaytasten und Kartenregler greifen auf denselben Reichweitenindex zu. Ausgeschaltete Displays deaktivieren ihre Trefferflächen. Zwei Tasten schalten den Lampentest oder setzen die Instrumente und Lichtquellen auf das aktuelle Tageszeitprofil zurück. Diese Einstellungen werden bei Missionsbeginn neu initialisiert und sind kein Bestandteil der physikalischen Wiederholung.

Die 22 Bedienelemente der Seitenkonsolen nutzen 26 Trefferflächen, je zwei pro Drehregler. `consoles.ts` beschreibt alle Bedienfelder als Liste. Nutzbare liegen in einem Raster aus drei Spalten zu 60,6 mm, Dekoration wird Teil der festen Geometrie und bekommt keine Trefferfläche. Alle Beschriftungen liegen in der Textur der Instrumente aus `dials.ts`. Die Trefferflächen sind flach und liegen am Fuß der Hebel, damit auch bei schrägem Blick Hebelspitze und Beschriftung dasselbe Feld treffen. `hardware.ts` bündelt die beweglichen Teile pro Baugruppe in einem Mesh mit Vertexfarben. Bei einer Änderung berechnet es Positionen und Normalen aus der ursprünglichen Geometrie, damit sich Rundungsfehler bei vielen Schaltvorgängen nicht aufsummieren. Die Anzeige im Hangar, die Desktopmaus und beide XR-Zeiger verwenden dieselben Aktionsnamen.

`world/index.ts` schaltet bei Nacht Sterne, Mond und Lichtpunkte für die Bahn zu. Die Richtung der Schwellenbeleuchtung folgt der Position zur Bahn. Das Flugzeug verwendet leuchtende Materialien und transparente Sprites. `aircraft/landingLight.ts` legt bei ausgefahrenem Fahrwerk einen weich auslaufenden Lichtfleck auf das ebene Flugplatzgelände. Höhe und Querneigung schwächen ihn ab. Diese Annäherung berechnet keine Schatten durch Gegenstände. Die Innenbeleuchtung verändert nur die Cockpitmaterialien. Damit entfallen zusätzliche Lichtberechnungen für Gelände und Wolken.

## Flugmodell und Referenz

`src/render/motion.ts` bestimmt, welchen Flugzustand ein Bild zeigt. Die Zustände aus dem Worker treffen ungleichmäßig ein. Die Anzeige läuft deshalb auf einer eigenen Uhr etwa 20 ms hinter dem mittleren Eintreffen und überblendet zwischen den benachbarten Zuständen. Missionswertung, Kollision und Aufzeichnung verwenden weiterhin den neuesten Zustand.

Die Flugphysik nutzt die F-16A-Aerodynamik aus JSBSim v1.2.4. Für die Block 50 verwendet `f16.xml` eine eigene Triebwerksvariante. `F110-GE-129.xml` übernimmt die normierten Schubtabellen, den Trockenverbrauch und das Hochlaufverhalten aus der F100-PW-229-Vorlage. Als Annäherung setzen wir 17.155 lbf Trockenschub, 29.588 lbf mit Nachbrenner und ein Nebenstromverhältnis von 0,76 an. Diese Werte sind Modellannahmen. Der verwendete WASM-Wrapper ist eine Betaversion. Bei unveränderten Hilfssystemen und einigen benannten Schalterwerten löste der Build eine numerische Ausnahme aus. `src/simulation/compat.mjs` lässt den Schlepper sowie die Fanghaken-Systemdatei weg und verwendet die Standardsignale für Nick- und Rollsteuerung sowie die Haubensteuerung. Die Quelldatei bleibt im Paket erhalten. Bei einem Fehler bricht die Anwendung den Start mit einer Meldung ab.

Die Flaperons in `public/jsbsim/f16.xml` haben spiegelbildliche Vorzeichen. Der gemeinsame Ausschlag für Auftrieb und Widerstand ergibt sich aus der rechten minus der linken begrenzten Stellung, geteilt durch zwei und zurückgerechnet in Radiant. Der Faktor ist daher `0,5 / 2,864789`. Bei eingefahrenen Klappen hebt sich der reine Rollanteil auf. Im langsamen Anflug mit ausgefahrenen Klappen begrenzt der Anschlag einer Seite die Mischung. `tests/simulation.test.ts` prüft diesen Fall in beiden Richtungen.

In `simulation/model.ts` wirken bis 35 Prozent Rollausschlag die bisherige Verstärkung von 0,62 und die gewählte Querneigungshilfe. Danach steigt die Verstärkung stufenlos auf 1. Bei Vollausschlag entfällt das automatische Gegensteuern. Zwischen 60° und 90° Querneigung sinkt die Vertikalgeschwindigkeitshilfe auf null. Die Nickdämpfung bleibt bei eingeschalteter Hilfe aktiv. `tests/roll.test.ts` integriert die Rollrate um die Flugzeuglängsachse ab 205 m/s für beide Richtungen mit und ohne Hilfe. Die Messung erfasst eine volle Drehung ohne zusätzliche Nickeingabe. Die Zeit einer geflogenen Fassrolle hängt vom Manöver ab.

Für Paket Q steigt der Wellenwiderstand in der Mach-Tabelle ab Mach 0,9 stärker an. Die Steuerung erweitert den Höhenruderweg bei mittlerem Tempo und kräftigem Ziehen. Sie nimmt den Befehl mit zunehmender Geschwindigkeit und über +8 bzw. unter −2,4 g zurück. Die Last selbst kommt unverändert aus JSBSim. Bei Leerlauf bleibt die ursprüngliche Verstärkung erhalten.

Die beiden internen Tanks starten mit je 1.900 von 3.486 lb. Die volle Masse verschlechterte den Landeweg und die Last im Manöver bei 220 m/s. Für die Spielzeit beträgt der spezifische Nachbrennerverbrauch 1,10 statt 2,05 lb/(lbf·h). Anzeige und 15-Prozent-Warnung verwenden den Anteil an der tatsächlichen Startfüllung. Die N2-Anzeige ist auf die Nenndrehzahl begrenzt.

Bei 120 Hz setzt der Worker den vertikalen Wind in ft/s aus einem orts- und zeitabhängigen Feld mit festen Phasen. Über Bergland und im Starkregenkern von `weatherAt` nimmt die Amplitude zu. Ab 5.000 m MSL, am Boden und im Anflugtraining bleibt es ruhig. WebXR verwendet 40 Prozent. `render/gVision.ts` wertet drei Sekunden der vorhandenen Flugaufzeichnung aus. Über 7 g folgt auf 1,2 s Verzögerung eine Blende von 0,9 s. Nach dem Entlasten klingt der Effekt in 0,9 s ab. Im gemeinsamen XR-Framebuffer zeichnet die rechte Kamera beide Augenbereiche am Ende des normalen Cockpitdurchgangs.

Der historische Vergleich vor Paket Q verwendet einen längs getrimmten Flug aus 10.000 ft bei 250 kt, 1.200 Schritten und laufendem Triebwerk. Der native Python-Lauf verwendet die angepasste Triebwerkskonfiguration mit den ursprünglichen Hilfssystemen. Die WebAssembly-Gegenprobe nutzt dieselben Anfangswerte mit den beschriebenen Anpassungen.

| Messwert nach 10 s | JSBSim Python 1.2.4 | WebAssembly |
|---|---:|---:|
| Höhe in ft | 10005,5785 | 10005,5785 |
| Geschwindigkeit in ft/s | 422,8900 | 422,8900 |
| Nickwinkel in Grad | 3,4203 | 3,4203 |

Mit der Startfüllung von Q liefert die WASM-Gegenprobe 10.005,4526 ft, 422,8490 ft/s und 3,6886° Nickwinkel. Die bisherigen Toleranzen für Höhe und Geschwindigkeit bleiben erhalten. Für eine realitätsnahe Validierung über den gesamten Flugbereich fehlen Referenzflüge und Messdaten.

## Rolltraining und Hindernisse

Die Startposition auf dem Vorfeld und der Streckenverlauf liegen in `src/missions/taxi.ts`. Die Simulation startet mit Kurs 270° und angelegten Radbremsen. Die Physik bleibt im JSBSim-Worker. Das Rolltraining begrenzt das Lenksignal auf ein Viertel des normalen Werts. `src/world/taxiRoute.ts` zeichnet die Richtungspfeile und das Zielfeld in einer Geometrie. Die Mission prüft den südlichen Rollweg, Geschwindigkeit, Position und die Ausrichtung beim Halt.

`src/world/obstacles.ts` prüft die Strecke zwischen aufeinanderfolgenden Zuständen vor der Missionswertung. Fünf orientierte Quader bilden die F-16 angenähert ab. Gebäude und Servicefahrzeuge verwenden achsenparallele Quader. Für die Prüfung werden Zwischenlagen entlang des Flugwegs abgetastet. Der erste erkannte Treffer beendet die Mission und geht in die Aufzeichnung ein. Nur im Bereich von Flugplatz oder Brücke findet eine Detailprüfung statt.

`src/aircraft/groundShadow.ts` projiziert den Grundriss entlang der Lichtrichtung auf das Gelände. Ein Gitter aus 8 × 8 Feldern legt sich auf die Höhen, die `game.ts` als Funktion übergibt. Die vier Kanäle der Textur enthalten zunehmend weiche Umrisse, zwischen denen der Shader nach der Entfernung zum Boden überblendet. Acht Höhenabfragen in Richtung Sonne prüfen, ob ein Berg das Flugzeug abschattet. Die Eckpunkte rücken bis zu 1,2 % zur Kamera, damit Geländekanten den Schatten nicht durchstoßen. Bei Nacht entfällt er, bei Bewölkung und Regen ab 42 Metern über Grund. An Hängen des Trainingsgebiets blendet er aus, weil `terrainHeight` dort vom gezeichneten Gelände abweicht.

## Quellen

- [Three.js WebXRManager](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webxr/WebXRManager.js) und [WebXR-Spezifikation](https://github.com/immersive-web/webxr) für Sitzungsverwaltung, Controller und optionale Bildwiederholraten.
- [Three.js Skills](https://github.com/CloudAI-X/threejs-skills) und [WebXR Development Skill](https://github.com/danielcanton/webxr-dev-skill) als Community-Referenzen für Assets, Kamerahierarchie und mobile Grafikbudgets.
- [Meta IWER](https://github.com/meta-quest/immersive-web-emulation-runtime) für die automatisierte XR-Prüfung in Chromium.
- [F-16A-Quelldaten](https://github.com/JSBSim-Team/jsbsim/tree/v1.2.4/aircraft/f16), [Triebwerk](https://github.com/JSBSim-Team/jsbsim/blob/v1.2.4/engine/F100-PW-229.xml) und [JSBSim WASM](https://github.com/0x62/jsbsim-wasm) für die Flugphysik.
- [glTF Transform](https://github.com/donmccurdy/glTF-Transform) und [Khronos Validator](https://github.com/KhronosGroup/glTF-Validator) für die Modellpipeline.

## Talbrücke und Tiefflug

`world/bridgeLayout.ts` definiert Fahrbahnhöhe, Rampen und Spannweite in Weltmetern. Modell, Kollisionskörper und dritter Ring beziehen sich auf dieselbe Brückenposition. Die Kollision approximiert die Seiten des Fachwerks durch geschlossene Quader. `world/traffic.ts` berechnet die Positionen von acht instanzierten Fahrzeugen aus der Simulationszeit. Bei Nacht und ab 2.300 m Abstand entlang der Z-Achse entfällt der Verkehr.

`missions/valley.ts` interpoliert den Schnitt der Flugbahn mit jeder Ringebene in Richtung Norden. Der quadratische Punktabzug wächst von null in der Mitte auf 60 am Rand bei 160 m. Das Ergebnis ist der gerundete Mittelwert der sechs Wertungen. Die Wiederholung rekonstruiert den Zielindex aus der Z-Position.

`simulation/demo.ts` berechnet die Steuereingaben der Demo in jedem Physikschritt aus dem Flugzustand. JSBSim integriert mit 120 Hz. Derselbe Kurs und dieselbe Wertung gelten beim manuellen Flug. Der vollständige Flug ist in `tests/valley-flight.test.ts` reproduzierbar.

## Alpenflug und Wolken

Der Modellbetrachter berechnet in `world/tour.ts` eine horizontale Kreisbahn mit 158 m/s und einer Umlaufzeit von 132 s. Die Querneigung folgt der Kurvenbeschleunigung. `alpinePose` verschiebt den Weltursprung unter dem Modell. Die Kamera kann dabei unabhängig um das Flugzeug kreisen. Die Zeitsteuerung hat keinen Zugriff auf den JSBSim-Worker oder die Bestwerte.

`npm run clouds` erzeugt reproduzierbar vier räumliche Wolkenfelder mit je 160 × 60 × 100 Zellen. `cloud-volume.bin` enthält die Dichte und die damit gewichtete Lichtdurchlässigkeit für Tag, Abendrot und senkrechten Lichteinfall. Die vier Felder liegen in einer 160 × 120 × 200 großen RGBA8-Textur. Leere Randzellen trennen die Felder beim Filtern. Der Download umfasst rund 2,6 MB, die entpackte Textur 15,36 MB.

Am Desktop lädt `cloudVolume.ts` die Daten für **Ausgewogen** und **Ultra** bei Bedarf. `cloudVolume.glsl` berechnet den Eintritt in jede Wolkenbank entlang des Sichtstrahls. Bei einem Flug durch die Bank beginnt die Integration am Auge. Pro Strahl und Bank werden höchstens 28 oder 46 Dichteproben ausgewertet. Für die Tiefenprüfung dient die nach Opazität gewichtete Entfernung. Die Volumen werden einzeln nach Abstand sortiert. Bei sich überschneidenden Bänken ist die Überlagerung daher angenähert.

In **Performance**, in WebXR und bis zum erfolgreichen Laden der Volumendaten verwendet `clouds.ts` das 896 × 448 Pixel große Bild `cumulus.webp`. Pro Bank liegen drei Flächen räumlich versetzt. Die Profile erlauben 36, 90 oder 132 Flächen. Beide Augen sehen dieselbe Ausrichtung. Die Flächen blenden nahe der Kamera aus.

Beide Verfahren nutzen dasselbe 32 km breite wiederholte Feld. Die Volumen reichen mit benachbarten Wiederholungen bis 26 km. Bei Bewölkung liegt die untere Schicht 820 m tiefer. Wind und Simulationszeit bestimmen die Position der Wolken, auch bei einer Wiederholung. Die Schattenkarte verwendet die Positionen von **Ausgewogen** und eine mittlere Projektionshöhe von 2.650 m. Die neue Darstellung ändert die Flugphysik nicht.

`sky.glsl` projiziert die Eiswolken aus `cirrus.webp` auf eine Schicht bei 11 km Höhe. Beim Aufstieg verblassen sie. Bei Abendrot geht der Himmel gegenüber der Sonne von Rosa in kühleres Blau über. `aerial.glsl` integriert entlang der Sichtlinie ein exponentielles Dichteprofil mit einer Skalenhöhe von 1.350 m. Bei waagerechtem Blick verwendet der Shader den Grenzwert. Geländematerial, Bergmodelle, Burgen, Wasserfälle, Wohnhäuser und regionale Bäume nutzen über `aerial.ts` dieselbe Ursprungshöhe und dieselben Wetterwerte. Bei Nacht, Regen und geschlossener Wolkendecke bestimmt die Sichtweite des Wetters den Dunst. Der Übergang zur Horizontfarbe ist vor dem nächsten Rand der beweglichen Deutschlandkachel abgeschlossen.

## Dorf und HSD

`world/village.ts` verwendet dieselben Parzellen für das Dorfmesh und die Bodenzeichnung. Alle Häuser teilen sich eine Geometrie mit Fassaden und einer Leuchtmaske. Die lokale Straßenkarte aus `world/landscape.ts` deckt 256 × 2.304 m mit einem Meter pro Texel ab. Sie liegt direkt auf den Geländedreiecken. Die Nachtfenster sind selbstleuchtend und werfen kein Licht auf Nachbargebäude.

`cockpit/movingMap.ts` erzeugt pro Cockpit eine Karte aus 640 × 640 Höhenproben der 64-km-Region. Die linke obere Ecke liegt bei X = −32 km und Z = −32 km. Die X-Achse zeigt nach rechts, die Z-Achse nach unten. Ein Seemeilenwert entspricht 1.852 Metern. Für das HSD fasst `mapLayer()` Gelände, Bahnen, Städte, Wegpunkte und Route in einem nach Norden ausgerichteten Bild mit 768 × 768 Pixeln zusammen. Im Flug wird es nur verschoben und gedreht und erst nach längerer Strecke oder einer Änderung neu gezeichnet. Außerhalb der Region bleibt der Hintergrund dunkel.
