# VIPER · F-16C Block 50

**[Simulator starten](https://crazyviperpilot.github.io/flightsim/)** · [Alpenflug](https://crazyviperpilot.github.io/flightsim/hangar.html?view=alpine) · [Dorf](https://crazyviperpilot.github.io/flightsim/hangar.html?view=village) · [Tiefflug und Demo](https://crazyviperpilot.github.io/flightsim/?mission=valley) · [Talbrücke](https://crazyviperpilot.github.io/flightsim/hangar.html?view=bridge) · [Rolltraining auswählen](https://crazyviperpilot.github.io/flightsim/?mission=taxi) · [3D-Hangar öffnen](https://crazyviperpilot.github.io/flightsim/hangar.html)

Spielbarer Singleplayer-Prototyp für den Desktop und WebXR auf der Meta Quest 3. WebGL2 und JavaScript müssen aktiv sein. Die Menübilder sind Konzeptgrafiken. Im Flug rendert Three.js eine prozedurale Welt und ein eigenes 3D-Modell.

Im **Tiefflug** startet **Demo** einen rund 79 Sekunden langen automatischen Flug durch alle sechs Ringe. Mit **C** wechselst du zwischen Außenansicht und Cockpit. Die Demo läuft außerhalb von VR und lässt Bestwert und gespeicherte Flugspur unverändert. Mit **Flug starten** oder **VR-Modus** steuerst du selbst.

## F-16C Block 50

Die VP 016 orientiert sich an einer modernisierten, einsitzigen Block 50. Im [Hangar](https://crazyviperpilot.github.io/flightsim/hangar.html) kannst du den breiten Lufteinlauf und die vier IFF-Antennen vor der Haube heranzoomen. Wähle **Heck → Funktionstest**, um die zwölf beweglichen Düsenklappen zu sehen. Unter **Unten** zeigt der Fahrwerksregler die gewölbten Hauptfahrwerksklappen und die beiden Leuchten an der Bugfahrwerksklappe.

Das Flugmodell kombiniert die bisherige F-16A-Aerodynamik aus JSBSim mit einer Annäherung an das F110-GE-129. Schub und Nebenstromverhältnis sind angepasst. Hochlaufverhalten und die normierten Schubkurven stammen weiterhin aus der F100-Vorlage. Das Cockpit bietet ausgewählte Flug- und Navigationsfunktionen. Die Systeme sind für den Simulator vereinfacht.

Der zusätzliche Widerstand oberhalb von Mach 0,9 und die Steuerung für etwa +9 und −3 g sind Spielannahmen. Die F-16 startet mit 3.800 lb internem Kraftstoff. Mit reduziertem Nachbrennerverbrauch reicht das im Tiefflug für rund 6 Minuten 42 Sekunden bei Vollschub. Die Anzeige bezieht sich auf die Startfüllung.

Unter **Einstellungen** kannst du **Turbulenz** und den **Grauschleier bei hoher Last** einzeln ausschalten. Böen sind über Bergen und in Wetterfronten stärker, in VR abgeschwächt und im Landetraining aus. Wenn du länger als 1,2 Sekunden über 7 g ziehst, verdunkelt sich der Blickrand im Cockpit. Entlaste den Jet, um wieder freie Sicht zu bekommen.

![F-16C Block 50 im Alpenflug](docs/images/block50-alps.jpg)

*Die Flugaufnahmen in diesem Abschnitt zeigen die Spielszene aus frei gewählten Kamerapositionen.*

[Haube im Abendlicht](docs/images/block50-canopy.jpg) · [Bug und Lufteinlauf](docs/images/block50-front.jpg) · [Heckansicht](docs/images/block50-rear.jpg) · [Instrumente](docs/images/block50-panel.jpg) · [Cockpit bei Abendrot](docs/images/block50-dusk.jpg)

[Geländekarte im Cockpit](docs/images/hsd.png) · [Dorf am Flugplatz](docs/images/village.png) · [Talbrücke](docs/images/bridge.png)

[Vorfeld ansehen](docs/images/apron.png) · [Bild aus der Demo](docs/images/flyby.png)

[Rolltraining ansehen](docs/images/taxi.png) · [Anflug auf Bahn 36 ansehen](docs/images/runway.png) · [GitHub Actions](https://github.com/CrazyViperPilot/flightsim/actions/workflows/viper.yml) · [Projektstatus](PROJECT_STATUS.md)

## Deutschland im Freiflug

[Bodensee bei Abendrot](docs/images/obersee.jpg) · [Spiegelungen am Edersee](docs/images/edersee-reflection.jpg) · [Haube bei Regen](docs/images/block50-rain.jpg) · [Abendlicht in der Börde](docs/images/boerde-evening.jpg)

[Aus dem Cockpit bei Tag](docs/images/germany-cockpit-day.jpg) · [Abendrot über Ramsau](docs/images/germany-cockpit-sunset.jpg) · [Tiefflug im Schwarzwald](docs/images/germany-black-forest.jpg) · [Tal bei Ramsau](docs/images/germany-alpine-valley.jpg)

[Wohnstraßen auf Fehmarn](docs/images/germany-burg-street.jpg) · [Gärten bei Abendrot](docs/images/germany-burg-sunset.jpg) · [Straßenlaternen bei Nacht](docs/images/germany-burg-night.jpg)

[Fahrspuren und Hecken in der Börde](docs/images/germany-boerde-fields.jpg) · [Baumkronen bei Todtnau](docs/images/germany-forest-canopy.jpg) · [Über den Wolken](docs/images/germany-cloud-height.jpg) · [Abenddunst bei Ramsau](docs/images/germany-dusk-haze.jpg)

[Elbphilharmonie bei Abendrot](docs/images/germany-elbe-sunset.jpg) · [Elbe bei Nacht](docs/images/germany-elbe-night.jpg) · [Berliner Häuser im Tiefflug](docs/images/germany-berlin-facades.jpg)

[Startkarte](docs/images/germany-map.jpg) · [Terminal München](docs/images/germany-terminal.jpg) · [Flughafen bei Nacht](docs/images/germany-airport-night.jpg) · [Landschaft im Vergleich](docs/images/germany-nature.jpg) · [Rheinbrücke bei Speyer](docs/images/germany-speyer.jpg) · [Zugspitze](docs/images/germany-alps.jpg) · [Bahn 08L in München](docs/images/germany-munich.jpg) · [Anflug auf Berlin](docs/images/germany.jpg) · [Stadtblick](docs/images/berlin.jpg) · [Alle 15 Stadtmodelle](docs/images/cities.jpg)

Wähle **08 · Deutschland** oder öffne nach `npm run dev` den [lokalen Deutschlandflug](http://localhost:3000/?mission=germany). Wähle unter **Startort** ein Ziel oder klicke direkt in die Karte. Bestätige mit **Startort übernehmen** und wähle **Flug starten**. Standard ist der Anflug auf Berlin.

- [Tiefflug · Berlin](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=berlin) beginnt 150 m über Grund auf Kurs 024°. Der Fernsehturm liegt rechts. Schau schräg nach unten auf die [Fassaden und Dächer](docs/images/germany-berlin-facades.jpg) oder wähle **Abendrot** für die [beleuchteten Innenhöfe](docs/images/germany-berlin-courts.jpg). In den 15 Städten mit Wahrzeichen ergänzen **Ausgewogen** und **Ultra** am Desktop Balkone, Schornsteine, Lüftungsanlagen und parkende Autos. Die Häuser und Straßen sind schematisch angelegt.
- [Berliner Stadtverkehr bei Abendrot ansehen](docs/images/berlin-traffic.webp) · [Kreuzung bei Nacht](docs/images/berlin-traffic-night.jpg). Die Aufnahmen zeigen das Spiel mit fest gesetzter Kamera. Für den Überflug wähle am Desktop **Ausgewogen** oder **Ultra** und schau im Berliner Tiefflug schräg nach unten. Die Autos fahren rechts, bremsen vor Haltelinien und passieren Kreuzungen abwechselnd mit dem Querverkehr. Mit **Abendrot** werfen die Häuser längere Schatten. Bei Regen spiegelt der Asphalt den Himmel und die Straßenbeleuchtung. Der Stadtverkehr ist simuliert. WebXR und **Performance** lassen fahrende Stadtautos und die zusätzliche Schattenberechnung aus.
- [Tiefflug · Felder der Börde](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=fields) beginnt 125 m über Grund auf Kurs 003°. In der Außenansicht siehst du die [unterschiedlich reifen Feldstreifen und Fahrspuren](docs/images/germany-boerde-fields.jpg). Auf abgeernteten Äckern liegen [runde Strohballen](docs/images/germany-boerde-bales.jpg). Ihre Schatten sind bei **Abendrot** am längsten.
- [Tiefflug · Schwarzwald](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=forest) startet 135 m über Grund auf Kurs 224° östlich von Todtnau. Bleib zunächst auf Kurs und schau in der Außenansicht auf den [bewaldeten Höhenrücken](docs/images/germany-todtnau-ridge.jpg). Bei [Abendrot](docs/images/germany-canopy-sunset.jpg) heben sich die hellen Laubkronen von den dunklen Fichten ab.
- [Tiefflug · Königssee](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=koenigssee) beginnt 190 m über dem See auf Kurs 008°. Halte den Kurs, um vom Südufer zwischen den [bewaldeten Steilhängen](docs/images/germany-koenigssee.jpg) nach Norden zu fliegen. Bei **Einstellungen → Atmosphäre → Abendrot** siehst du, wie sich die [Bergrücken im Dunst](docs/images/germany-koenigssee-sunset.jpg) voneinander abheben. Alle vier Strecken findest du unter **Startort → Tiefflüge**.
- [Wolkendurchflug · Salzland](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=clouds) beginnt 3.250 m über Grund. Wähle am Desktop **Ausgewogen** oder **Ultra**, **Tag** und **Wetter · Deutschland → Trocken**. Bei unverändertem Schub und Kurs fliegst du nach etwa 20 Sekunden durch die [Wolkenbank](docs/images/germany-cloud-approach.jpg). Mit **C** wechselst du ins [Cockpit](docs/images/germany-cloud-cockpit.jpg). In dichter Bewölkung helfen der künstliche Horizont und das HUD bei der Orientierung.
- [Über den Wolken · Börde](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=above) startet auf 5.100 m über Grund mit Kurs 310°. Wähle **Einstellungen → Atmosphäre → Abendrot** für den [Blick in Richtung Sonne](docs/images/germany-cloud-evening.jpg). Die Direktlinks wählen den Startort und lassen deine Wetter- und Grafikeinstellungen unverändert.
- In **Performance** und WebXR besteht jede Wolke aus vier kleinen, zur Kamera ausgerichteten Bildern. Fast senkrecht über dir blenden sie aus. Einzelne Felder hoher Schleierwolken, der blaue Himmel und die größere Sichtweite bei klarem Wetter sind in allen Profilen zu sehen. [Wolken zwischen Berggipfeln](docs/images/germany-cloud-alps.jpg)
- Wähle **Freileitung · Börde** und wechsle mit **C** in die Außenansicht. Im Tiefflug siehst du bewachsene Feldränder und die Wendespuren an den Enden der Saatreihen. Im Anflug auf den **Todtnauer Wasserfall** siehst du die Wälder im Südschwarzwald. Am Desktop ergänzen **Ausgewogen** und **Ultra** in Bodennähe Hecken, Unterholz, Strohballen und bewegte Äste. WebXR und **Performance** verwenden vereinfachte Baumkronen und lassen diese zusätzlichen Details aus. Die Aufnahmen zeigen das Spiel mit frei platzierter Kamera. Die einzelnen Bäume und Feldgrenzen sind prozedural erzeugt.
- Für [lange Schatten in den Alpen](docs/images/germany-alpine-light.jpg) wähle **Ramsau bei Berchtesgaden** und **Einstellungen → Atmosphäre → Abendrot**. Die Landschaftsbilder oben zeigen die Spielszene zum Teil aus frei gesetzten Kamerapositionen.
- **Flughäfen** bieten einen Bodenstart an 29 Orten. In München (EDDM) stehst du auf Bahn 08L. Halte **W** für Schub, ziehe ab etwa 150 kt mit **↓** die Nase hoch und fahre nach dem Abheben mit **G** das Fahrwerk ein. Im [Nachtanflug](docs/images/z-pistenlampen.webp) werden die Pistenlampen mit der Entfernung kleiner und schwächer, sodass die Bahn erkennbar bleibt, ohne zu weißen Balken zu verschmelzen.
- Für den **[Start auf dem Vorfeld](docs/images/germany-taxi.jpg)** wählst du einen Flughafen und aktivierst **Auf dem Vorfeld starten**. Tippe **W** an, um die Parkbremse zu lösen. Reduziere mit **S** den Schub, lenke mit **Q/E** und bremse mit **B**. Folge der gelben Linie geradeaus an den Gates vorbei zum parallelen Rollweg. Am Ende des Rollwegs biegst du zur Startbahn ab.
- **[Flugverkehr beobachten](docs/images/germany-spotter.jpg)** kannst du am Startpunkt mit **Z** oder dem Fernglas, solange deine F-16C Block 50 steht. Drücke erneut **Z** oder gib Schub, um zurückzukehren. In München setzt der Jet kurz nach dem Start der Simulation auf Bahn 08R auf und hebt wieder ab. Die Werte am unteren Bildrand gehören weiter zu deiner F-16C Block 50.
- **Landschaften** bringen dich 6,5 km südlich von Zugspitze, Brocken, Feldberg, Loreley, Bodensee oder Rügen in die Luft.
- Unter **Berge, Wasserfälle und Stauseen** starten acht Anflüge jeweils 5 km vor dem Ziel. Drücke **Z** oder klicke auf das Fernglas, um den Blick auf das Ziel zu richten. Du steuerst weiter selbst. Mit **Z** kommst du zurück zur Flugansicht.
  - Der [Anflug auf die Zugspitze](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=zugspitze) beginnt beim Eibsee mit Kurs 175° und 2.450 m über Grund. Halte den Kurs, um mit 300 m seitlichem Abstand an [Gipfelstation und Gipfelkreuz](docs/images/germany-gipfelstation.jpg) vorbeizufliegen. Im [Abendlicht](docs/images/germany-zugspitze-ridge.jpg) heben sich die Schneefelder auf dem Grat vom dunklen Fels ab.
  - Fliege zum [Röthbachfall](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=roethbach) in den Berchtesgadener Alpen oder zum [Todtnauer Wasserfall](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=todtnau) im Schwarzwald. Mit **Z** siehst du, wie das Wasser über die [Felswand am Röthbach](docs/images/germany-roethbach.jpg) oder die [bewaldeten Stufen bei Todtnau](docs/images/germany-todtnau.jpg) fällt und auf den Absätzen Gischt aufsteigt.
  - In [Ramsau bei Berchtesgaden](docs/images/germany-ramsau.jpg) führt ein Holzsteg über den Bach zur Kirche. In [Mittenwald](docs/images/germany-mittenwald.jpg) erkennst du den Ortskern am grünen Zwiebelturm.
  - Fliege vom Tal auf die Staumauern am [Edersee](docs/images/germany-edersee.jpg), [Möhnesee](docs/images/germany-moehnesee.jpg) und [Schluchsee](docs/images/germany-schluchsee.jpg) zu. Die Wasserstände sind im Spiel fest eingestellt.
- Wähle **Häfen, Leuchttürme und Industrie** für acht Anflüge aus 5 km Entfernung. Drücke **Z** oder klicke auf das Fernglas, um das Ziel zu verfolgen. Die F-16C Block 50 steuerst du weiter selbst. Mit **Z** kehrst du zur Flugansicht zurück.
  - Am [Burchardkai in Hamburg](docs/images/germany-burchardkai.jpg) und am [Containerterminal in Bremerhaven](docs/images/germany-bremerhaven.jpg) fliegst du auf 440 m über Grund an den Containerbrücken vorbei.
  - Auf 310 m über Grund siehst du die Leuchttürme [Westerheversand](docs/images/germany-westerhever.jpg), [Roter Sand](docs/images/germany-roter-sand.jpg), [Warnemünde](docs/images/germany-warnemuende.jpg) und [Kap Arkona](docs/images/germany-arkona.jpg). Bei **Abendrot** und **Nacht** drehen sich die Lichtkegel.
  - Beim [Kraftwerk Niederaußem](docs/images/germany-niederaussem.jpg) und am [Stahlwerk Duisburg](docs/images/germany-stahlwerk.jpg) startest du auf 610 m über Grund. Achte auf den Dampf über den Kühltürmen und die Hochöfen zwischen den Werkhallen.
- Unter **Burgen und Schlösser** findest du [Schloss Neuschwanstein](docs/images/germany-neuschwanstein.jpg), [Burg Hohenzollern](docs/images/germany-hohenzollern.jpg), die [Wartburg](docs/images/germany-wartburg.jpg) und [Burg Eltz](docs/images/germany-eltz.jpg). Der Anflug beginnt rund 5 km vor dem Ziel. Innerhalb von 12 km schaltest du mit **Z** oder dem Fernglas den Burgblick ein und aus. Du steuerst weiter selbst.
- Unter **Landschaften** startet **[Fernzug · Bergstraße](docs/images/germany-rail.jpg)** auf 350 m über Grund. Drücke **Z**, um den entgegenkommenden Zug mit der Kamera zu verfolgen. Erneutes Drücken bringt dich zur normalen Ansicht zurück.
- Bei **[Freileitung · Börde](docs/images/germany-grid.jpg)** fliegst du auf 370 m über Grund. Die Gittermasten mit den durchhängenden Leitungen liegen rechts von deinem Kurs. [Ferne Leitungsseile](docs/images/z-freileitung.webp) blenden zwischen 1,5 und 3 km weich aus, während die Masten sichtbar bleiben.
- [Frachter · Rhein](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=rhine) führt bei Speyer an einem [Containerschiff](docs/images/germany-rhine.jpg) vorbei. [Fähre · Bodensee](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=ferry) startet 320 m über dem See. Halte den Kurs und schau nach rechts auf die [Bugwellen und die Schaumspur hinter der Fähre](docs/images/germany-ferry-wake.jpg).
- Bei **[Windpark · Fehmarn](docs/images/germany-wind.jpg)** und [Nordsee · Borkum Riffgrund](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=offshore) startest du 390 m über Grund. Wähle **Abendrot** für die [Spiegelungen im Windpark](docs/images/germany-offshore-sunset.jpg) oder stelle das Wetter auf **Regen**, um mehr Schaumkronen zu sehen. Bei **Kap Arkona** laufen die [Wellen auf den Strand zu](docs/images/germany-arkona-surf.jpg).
- Auf dem Desktop spiegeln sich in **Ausgewogen** und **Ultra** auch Fähren, Offshore-Windräder und Stadtgebäude. **Performance** und WebXR zeigen Wellen, Schaum und die Spiegelung von Himmel und Sonne. Die Wasserstände bleiben fest.
- **[Burg auf Fehmarn](docs/images/germany-burg.jpg)** zeigt Wohnviertel mit Ziegel- und Putzfassaden, Fensterläden, Dachfenstern und Solarmodulen. Die Lage der Siedlungsflächen folgt den Kartendaten. Die einzelnen Häuser, Grundstücke und Wohnstraßen sind prozedural erzeugt. In **Ausgewogen** und **Ultra** kommen in Bodennähe Gartenhecken, Zufahrten und feinere Schatten hinzu. Wähle **Nacht** für die beleuchteten Gehwege und Straßenlaternen.
- Bei **[A5 · Bensheim](docs/images/germany-motorway.jpg)** startest du 340 m über Grund. Folge der Autobahn nach Norden. Bei Abendrot und Nacht erkennst du die Fahrtrichtung der Autos an den weißen Scheinwerfern und roten Rücklichtern.
- Über Flüssen und Seen spiegeln sich bei **Ausgewogen** und **Ultra** auch Wolkenfelder, Uferbewuchs und umliegende Hänge. Die Silhouetten sind aus Höhen- und Landnutzungsdaten angenähert. Für einen flachen Blick über das Wasser wähle **Fähre · Bodensee** und **Abendrot**.
- Für die Spiegelung der Elbphilharmonie wähle **Startort → Hamburg** und **Einstellungen → Atmosphäre → Abendrot**. Drücke im Anflug **Z** für den Stadtblick. Besonders gut siehst du die Fenster und die Lichter der Promenade, wenn du flach über die Elbe fliegst. Die Nahaufnahmen oben zeigen die Spielszene aus einer frei gesetzten Kamera.
- Mit **Ausgewogen** oder **Ultra** spiegeln sich Gebäude auf städtischen Gewässern bis etwa 6 km vom Stadtzentrum. Im Profil **Performance** und in VR bleiben Wellen, Himmel und Sonnenreflexe aktiv. Die Spiegelung verwendet pro Stadt eine gemeinsame Wasserhöhe. An geneigten Ufern kann sie deshalb leicht versetzt erscheinen.
- Wähle **Einstellungen → Atmosphäre → Nacht** für beleuchtete Fenster, Straßen und Wahrzeichen. Starte zum Beispiel in **[Berlin](docs/images/germany-berlin-night.jpg)** und drücke **Z** für den Blick auf den Fernsehturm.
- **[Trockene Tage](docs/images/licht-tag.webp)** sind sonnig: Der Boden ist heller als bei Regen, Wolkenschatten nehmen vor allem das Sonnenlicht. Oberhalb von rund 4.000 m wird der Himmel dunkler, und der [Horizont](docs/images/licht-front-hoehe.webp) steht klar statt im Dunst.
- **[Wechselhaftes Wetter](docs/images/wetterfront.webp)** lässt Regenfronten über die Deutschlandkarte ziehen. Wähle in den Einstellungen **Wetter · Deutschland → Wechselhaft**. Ab Berlin liegt die erste Front voraus. Auf Nordkurs fliegst du nach gut einer Minute unter die Wolken, dann in den Regen und auf der anderen Seite wieder ins Licht. Die nächste Front folgt nach rund 80 km.
- Im Regen einer Front **[gewittert es](docs/images/gewitter.webp)**. Tagsüber wird es unter der Front [deutlich dunkler und kühler](docs/images/licht-front-hoehe.webp) als bei Dauerregen. Die Blitze erhellen Wolken, Landschaft und Cockpit, der Donner folgt je nach Entfernung bis zu knapp einer Minute später. Zwischen zwei Blitzen liegen mindestens 1,3 Sekunden. Unter **Einstellungen → Blitze bei Gewitter** schaltest du sie am Bildschirm ab, der Donner bleibt. Im Headset sind sie anfangs aus und haben mit **Quest · Blitze bei Gewitter** eine eigene Einstellung.
- **[Regen](docs/images/germany-rain.jpg)** unter **Wetter · Deutschland** gilt für die ganze Karte und lässt sich mit jeder Tageszeit kombinieren. Die Sichtweite sinkt, die Straßen glänzen und tagsüber zieht Bewölkung auf. Wechsle mit **C** ins Cockpit. Bei höherer Geschwindigkeit ziehen die Tropfen auf der Haube längere Spuren. Die Mitte des HUD bleibt frei. Oberhalb von 1.800 m über dem Meer lässt der Regen nach. Ab 2.750 m fliegst du über dem Regen. Die Flugphysik bleibt gleich.
- Bei **[Rheinbrücke · Speyer](docs/images/germany-speyer-flight.jpg)** startest du 3,5 km südlich und 460 m westlich der Brücke in 360 m Höhe über Grund. Halte Kurs Nord, dann siehst du die Brücke rechts neben der F-16C Block 50.
- **Städte aus der Luft** – Wähle auf der Deutschlandkarte den Stadtanflug **Berlin**. Rund 4 km vor dem Fernsehturm erkennst du, wie aus einzelnen Häusern erst Wohnzeilen und dann Blöcke mit Innenhöfen werden. Im [Berliner Tiefflug](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=berlin) startest du bereits über dem Zentrum. Bei Nacht führen hellere Hauptstraßen zum Ring. Vergleiche die gestaffelten Hochhäuser in Frankfurt mit den Backsteinfassaden in Hamburg und den roten Dächern in München. Die Quartiere sind stilisiert und haben keine Gebäudekollision. [Bildvergleich und Messwerte](docs/PARALLELPLAN.md#paket-x--städte-aus-der-luft)
- **Bei 15 Städten mit Wahrzeichen** startest du 6 km südlich und 440 m westlich des Motivs in 650 m Höhe über Grund. Mit Kurs Nord fliegst du daran vorbei. Die übrigen 43 Stadtanflüge beginnen 9 km südlich des Zentrums. Die Starthöhe beträgt dort wie bei freien Kartenpunkten und den sechs übrigen Landschaftsanflügen 1.450 m über Grund.
- In der Luft schaltet **Z** oder das Fernglas im Umkreis von 16 km den Stadtblick ein und aus. Die Kamera folgt vom Flugzeug aus dem nächstgelegenen Wahrzeichen. Du steuerst die Maschine währenddessen selbst. Im Headset bleibt die normale Kopfsteuerung aktiv.
- **M** blendet die Karte mit Position und Flugrichtung ein und aus. **C** wechselt zwischen Außenansicht und Cockpit. Das linke Display zeigt Gelände, Stadtpunkte und Bahnen. **R** startet erneut am gewählten Ort.

Das Fluggebiet misst 736 × 960 km und umfasst Deutschland sowie Teile der Nachbarländer. 12 km vor dem Kartenrand erscheint eine Warnung. Beim Überfliegen des Randes endet der Flug.

Die Höhen beruhen in Deutschland auf dem DGM200 des Bundesamts für Kartographie und Geodäsie, gemittelt auf 600 m. Das Spiel überträgt diese Werte auf ein 500-m-Gitter. In Teilen der Alpen, im Südschwarzwald und an Edersee und Möhnesee verfeinert der Generator das Raster durch Interpolation auf 125 m. Er ergänzt prozedurale Felsgrate und glättet zwölf Seen anhand ihrer Umrisse. Die Messauflösung der Quelldaten bleibt gleich. Die Bergdörfer, Wasserfälle, Staumauern und die Gipfelstation sind stilisierte Modelle ohne eigene Kollisionskörper. Kartendaten bestimmen die Lage von Wäldern, Siedlungen, Gewässern, Straßen und Bahnstrecken. Laub- und Nadelwälder, Grünland und Ufer folgen den verfügbaren Flächendaten. Einzelne Bäume, Gebäude, Feldgrenzen und Fahrspuren entstehen prozedural. Für schmale Flüsse und Bäche verwendet die Karte angenäherte Breiten. In WebXR und im Profil **Performance** erscheinen weniger einzelne Bäume. Die 15 Stadtzentren haben handmodellierte Wahrzeichen und stilisierte Viertel ohne Gebäudekollisionen. Die 41 befestigten Start- und Landebahnen folgen den Endpunkten aus OurAirports. An der jeweils längsten projizierten Bahn stehen ein Terminal, ein Tower und ein Hangar. Gebäude, abgestellte Flugzeuge, Rollwege und Beleuchtung sind frei gestaltet. Die Flughafenobjekte auf der Deutschlandkarte haben keine Kollisionskörper.

In Berlin, Düsseldorf, Frankfurt am Main, Hannover, Leipzig/Halle und München setzt ein Jet auf einer zweiten Bahn auf und startet durch. An den übrigen 23 Plätzen fliegt er seitlich versetzt über den Flughafen. Busse und Gepäckzüge fahren auf einer eigenen Straße am Terminal. Die Bewegungen sind simuliert und folgen festen Routen ohne Kollisionserkennung oder Flugsicherung. München, Frankfurt und Berlin haben unterschiedliche, vereinfachte Terminaldächer.

Auf den Autobahnen außerhalb der detaillierten Stadtzentren fahren simulierte Autos. Die Strecken folgen den Kartendaten. Spuren und Verkehr sind vereinfacht, an Streckenenden oder fehlenden Querungen können Fahrzeuge verschwinden.

An Nord- und Ostsee folgen Sand, Watt und Brandung den vereinfachten BKG-Flächen. Wasserstand und Leuchtfeuer sind für das Spiel gestaltet. Es gibt keine Gezeitensimulation. Auf den 773 erfassten Industrieflächen entstehen je nach Platz und Hanglage Werkhallen und Tanklager. Die Hafenbecken sind lokal an die Liegeplätze angepasst. Die acht neuen Anlagen sind stilisiert und haben keine Kollisionskörper.

Die BKG-Daten enthalten rund 10.950 km Fernbahnstrecken. Auf freien Abschnitten fahren simulierte Züge mit sechs Wagen. In Stadtzentren und an fehlenden Querungen können die Gleise unterbrochen sein. Die 284 Trassen für 220 und 380 kV aus PyPSA-Eur/GridKit zeigen einen vereinfachten Ausschnitt des Stromnetzes. Die Maststandorte sind frei gesetzt. Burgen, Züge und Freileitungen sind stilisiert und haben keine Kollisionskörper.

Frachter verkehren auf Abschnitten von Rhein und Elbe. Auf Bodensee, Chiemsee, Müritz, Ammersee und Starnberger See fahren Fähren auf erfundenen Rundkursen. Im Bereich von Brücken, Stadtmodellen und steilen Ufern können die Schiffe kurz verschwinden. Die 24 Windparkstandorte stammen aus der Global Power Plant Database des World Resources Institute. Zahl, Abmessungen und Verteilung der einzelnen Windräder sowie die Bebauung der Orte sind stilisiert. Schiffe und Windräder haben keine Kollisionskörper.

An geeigneten Querungen von Verkehrswegen und Gewässern stehen stilisierte Brücken. Ihre Lage ergibt sich aus der Karte, die Bauform und der Verkehr sind frei gestaltet. Die Brücken in Deutschland haben keine Kollisionskörper. Manche Querungen fehlen oder weichen vom tatsächlichen Verlauf ab.

Alle Daten liegen im Build. Die Karte eignet sich ausschließlich für das Spiel. [Quellen und Lizenzen](public/licenses/NOTICE.txt) · [Datenaufbereitung](docs/ARCHITECTURE.md#deutschlandkarte)

## Aktuellen Build ansehen

Unter **Actions → VIPER CI and Pages** den letzten erfolgreichen Lauf öffnen. Unter **Artifacts** enthält `Viper-Hangar` den eigenständigen 3D-Betrachter. Das ZIP entpacken und `Viper-Hangar.html` in einem WebGL2-Browser öffnen. `Viper-Models` enthält F-16C Block 50, Cockpit, Flugplatz und Talbrücke als GLB-Dateien. Der Web-Build `Viper-Web` ist für den Pfad `/flightsim/` auf einem HTTPS-Server vorbereitet.

Der Workflow prüft Pull Requests und Pushes auf `main` mit Node.js 24, Vitest, GLB-Validator, JSBSim und Chromium. Nach erfolgreicher Prüfung von `main` veröffentlicht GitHub Actions den Build auf GitHub Pages und vergleicht die ausgelieferten Dateien mit dem getesteten Build. Für eigene Forks unter **Settings → Pages → Source** einmalig **GitHub Actions** wählen und auf `main` **Run workflow** ausführen. Der Offline-Hangar funktioniert unabhängig von Pages.

## Start

Mit Node.js 24 und npm im Projektordner ausführen.

```sh
npm ci
npm run dev
```

Die lokale Adresse ist standardmäßig http://localhost:3000. Unter **Steuerung** findest du die Belegung. Wähle eine Mission und **Flug starten**. Für eine erste Runde eignet sich der Freiflug. Unten rechts im Hauptmenü stehen die Version und der Zeitpunkt der Veröffentlichung in deiner Ortszeit. Bei einem lokalen Server ohne diese Angabe erscheint dort die aktuelle Zeit. Die **Flughilfen** sind anfangs aus. Unter **Einstellungen**, im Cockpit mit dem Kippschalter **ASSIST** oder in VR im Pausenmenü lassen sie sich einschalten. Dann halten sie Flügel und Höhe, im Landeanflug auch den Gleitpfad.

Der fertige Build liegt nach `npm run build` im Ordner `dist`. Mit `npm run preview` läuft er lokal. Der lokale Build verwendet den Stamm einer HTTPS-Domain. Für einen Unterpfad beim Bauen und bei der Vorschau dieselbe Variable setzen, z. B. `VITE_BASE_PATH=/flightsim/ npm run build` und `VITE_BASE_PATH=/flightsim/ npm run preview`. Die Dateien unter `runtime/` benötigen die richtigen MIME-Typen für JavaScript und WebAssembly. Ein Doppelklick auf die HTML-Datei oder eine unverschlüsselte LAN-Adresse reicht für WebXR nicht aus.

**Quest 3** – Im Sitzen im Quest Browser über HTTPS öffnen. Mission und Grafikprofil auswählen, dann **VR-Modus** antippen, die Sitzung zulassen und geradeaus blicken. Mit Y den Sitz neu zentrieren. Im Headset ist das Cockpit auf 75 % verkleinert, damit es so groß wirkt wie ein echtes. Vor dem Start lassen sich unter **Einstellungen** die **Quest · Cockpitgröße** (60 bis 100 %) sowie **Quest · Sitz vor/zurück** und **Quest · Sitzhöhe** (je ±15 cm) anpassen. Der Sitz bleibt beim Neuzentrieren so eingestellt. Am Bildschirm ändert sich nichts. Die VR-Pause erlaubt den Neustart, den Wechsel der Steuerung und die Rückkehr zur Missionsauswahl im Browser. Bei Unwohlsein die Sitzung beenden. Über Deutschland verwendet WebXR standardmäßig eine beim Übersetzen umgeschaltete, schlanke Geländeshader-Variante (`lite`) mit deutlich weniger Texturzugriffen pro Bodenpixel, während der Desktop in allen Profilen pixelgleich bleibt. Zum Vergleich der Leistung lassen sich mit [`?ground=full`](https://crazyviperpilot.github.io/flightsim/?mission=germany&start=berlin&ground=full) in VR der bisherige Geländeshader und mit [`?depth=log`](https://crazyviperpilot.github.io/flightsim/?depth=log) der bisherige Tiefenpuffer einschalten. Nach dem Flug enthält die exportierte Telemetrie die Bildraten sowie unter `depth` und `ground` die verwendeten Varianten.

## Hangar und 3D-Dateien

Im Hauptmenü **Hangar** öffnen. Ziehen dreht das Modell, Mausrad oder zwei Finger ändern den Abstand. Die fünf Ansichten zeigen Bug, Seite, Heck, Ober- und Unterseite. **Fahrwerk** fährt das Fahrwerk ein oder aus. Unter **Unten** lässt sich der Ablauf mit dem Regler **Ausgefahren** bei jeder ganzen Prozentstufe anhalten. **Funktionstest** bewegt die Ruder und die Schubdüse. Bei ausgefahrenem Fahrwerk demonstriert er zusätzlich Federung, Lenkung und Raddrehung. Die Luftbremse ist separat schaltbar. Der Hangar läuft als normale Browseransicht. Im Desktopflug wechselt **C** zur Außenansicht. Das Mausrad zoomt, ein Doppelklick stellt den Standardabstand wieder her.

Das ZIP enthält unter `Modelle/` die eigenständige HTML-Modellansicht, die editierbare Blender-Datei, ein GLB ohne Meshopt und drei PNGs für Lackierung, Oberflächennormalen und Materialeigenschaften. Zum Betrachten ohne Server die Datei `Viper-Hangar.html` in einem WebGL2-Browser öffnen. Das Außenmodell orientiert sich an einer F-16C Block 50 nach der CCIP-Modernisierung. Die Kennung VP 016 ist frei gestaltet. Die Klappen haben Drehpunkte, die Düse einen Formschlüssel namens `Aperture`. Die Gelenkwege sind visuell angenähert. Für Bewegung und das interaktive Cockpit ist die Anwendung zuständig.

Mit `npm run clouds` erzeugst du die Wolken in `src/world/` neu. `cumulus.webp` enthält die vier Ansichten für das sparsame Profil, `cloud-volume.bin` die vier räumlichen Wolkenformen und `cirrus.webp` die Struktur der hohen Eiswolken.

Für die Entwicklung genügt das fertige `public/f16.glb`. Mit Blender 4.3.2 im Suchpfad und der Schrift DejaVu Sans erzeugt `npm run assets` die Lackierung, den Blender-Master, das GLB sowie das optimierte Spielmodell. `npm run hangar` erzeugt anschließend eine eigenständige `.cache/Viper-Hangar.html` mit eingebetteten Daten. Die Dateien `.cache/Viper-F16C-Block50.blend`, `.cache/f16-raw.glb`, `.cache/livery.png`, `.cache/panels-normal.png` und `.cache/panels-orm.png` dienen dem Austausch. Die Skripte ersetzen die generierten Dateien. Eigene Blender-Änderungen unter einem separaten Namen speichern.

## Alpenflug im Modellbetrachter

Öffne **Hangar → Flugplatz → Alpenflug** und drücke **Rundflug**. Die F-16C Block 50 fliegt in 3.690 m Höhe eine vorgegebene Linkskurve. Ein Umlauf dauert 2 Minuten und 12 Sekunden. **Pause** hält die Szene an. Mit dem Regler springst du zu einer beliebigen Stelle. Du kannst während des Flugs den Blick drehen, zoomen und die Beleuchtung wechseln. Der Rundflug ist eine Modellanimation. Für einen selbst gesteuerten Flug wähle im Hauptmenü eine Mission.

## Flugplatz und Tal erkunden

Das Übungstal hat Felswände mit Geröll und Schnee, geschlossene Bergwälder, unregelmäßige Felder mit Hecken und Wegen und einen ruhigen Fluss mit Kiesufer. Am schönsten ist es im **Tiefflug**. Vergleich mit dem früheren Stand bei [Tag](docs/images/uebungstal-tag.webp), [Abendrot](docs/images/uebungstal-abendrot.webp) und [Nacht](docs/images/uebungstal-nacht.webp).

Im **Hangar** auf **Flugplatz** klicken. Die F-16C Block 50 steht mit ausgefahrenem Fahrwerk vor Halle 04. **Vorfeld**, **Tower**, **Bahn 36**, **Dorf**, **Tal** und **Brücke** wählen die Kameraposition. Ziehen dreht den Blick um das gewählte Motiv, das Mausrad oder zwei Finger ändern die Entfernung. **Bewölkt**, **Abendrot** und **Nacht** schalten die Beleuchtung um. Bei Abendrot und Nacht sind einzelne Fenster im Dorf beleuchtet. Die aktive Tageszeit erneut anklicken, um zum Tageslicht zurückzukehren.

**Cockpit** öffnet die Instrumentenansicht mit Beispieldaten. Über **Flugplatz** gelangst du danach wieder zur letzten Außenansicht. **Studio** bringt das Modell zurück auf die Drehscheibe. Dort sind Fahrwerk, Luftbremse und Funktionstest wieder verfügbar. Die Flugplatzansicht läuft auch im eigenständigen Offline-Hangar.

### Flugplatzmodell bearbeiten

Im ZIP liegen `Modelle/Viper-Airport.blend` und `Modelle/Viper-Airport.glb`. Die acht nummerierten Hangars, der Tower und die befestigten Flächen sind getrennt bearbeitbar. Der Ursprung liegt unter der Bahnmitte bei Höhe null. Die Piste verläuft entlang der Z-Achse des GLB, die 36 liegt am südlichen Ende. Die Gebäude stehen auf 20 m Höhe. Blender verwendet Z als Hochachse und zeigt nach Norden entlang +Y. Die geparkte F-16C Block 50 hat in Three.js den Bezugspunkt (191, 21.75, 765) und ist um 90° um die Hochachse nach Westen gedreht.

`npm run airport` baut die beiden Dateien aus den Quellen unter `src/world/` neu. Sie enthalten die statischen Flugplatzmodelle. Flugzeug, dynamische Lichter, Berge, Fluss und Ortsbebauung sind im Export ausgespart. Der Hangar und die Simulation kombinieren die Modelle zur vollständigen Szene.

`npm run bridge` exportiert die Fachwerkbrücke mit beiden Rampen als `.cache/Viper-Bridge.glb` und `.cache/Viper-Bridge.blend`. Der Ursprung liegt am Talboden unter der Brückenmitte. Die Gesamtlänge beträgt 356 m. Das Modellpaket enthält beide Dateien unter `Modelle/`. Verkehr, Lichtpunkte und Schatten ergänzt die Simulation.

## Cockpit erkunden

![Cockpit der F-16C Block 50 über dem Übungstal bei Abendrot](docs/images/block50-dusk.jpg)

Im Hangar oben **Cockpit** wählen. **Pilot** zeigt den Blick aus Augenhöhe, **Panel** zeigt die ganze Front mit beiden Pulten. **Analog** öffnet die Mittelkonsole. **Links**, **Rechts** und **Sitz** öffnen weitere Detailansichten. Ziehen schwenkt die Kamera, das Mausrad zoomt. Ein erneuter Klick auf die Ansicht stellt die Kamera zurück. Der Funktionstest bewegt die Instrumente und Steuergriffe mit Beispieldaten.

[Instrumentenbrett im Hangar](https://crazyviperpilot.github.io/flightsim/hangar.html?view=panel) · [Mittelkonsole im Hangar](https://crazyviperpilot.github.io/flightsim/hangar.html?view=analog) · [Schubhebel](https://crazyviperpilot.github.io/flightsim/hangar.html?view=left) · [Sidestick](https://crazyviperpilot.github.io/flightsim/hangar.html?view=right) · [Sitz](https://crazyviperpilot.github.io/flightsim/hangar.html?view=seat)

![Mittelkonsole mit Fahrtmesser, Höhenmesser, künstlichem Horizont und Kompass bei Tag](docs/images/block50-analog.jpg)

Die Front ist der F-16C Block 50 nachempfunden ([vorher und nachher](docs/images/cockpitfront-vergleich.webp) · [beide Pulte bei Tag und Nacht](docs/images/cockpitfront-pulte.webp) · [Ansicht in VR](docs/images/cockpitfront-vr.webp)). Alle Instrumente bleiben auch bei ausgeschalteten Multifunktionsdisplays ablesbar.

| Bereich | Anzeigen und Bedienung |
|---|---|
| Mittelkonsole oben | Links die wahre Fluggeschwindigkeit in Hunderten Knoten mit der Machzahl im Fenster. Rechts der Höhenmesser, eine Umdrehung entspricht 1.000 Fuß, die Höhe steht im Fenster. |
| Mittelkonsole Mitte | Anstellwinkel in Grad, künstlicher Horizont und Steigrate in Tausend Fuß pro Minute |
| Mittelkonsole unten | Kompass: Der Pfeil zeigt zum nächsten Tor, zur Bahn oder zu deinem Wegpunkt, die Fenster Entfernung in Seemeilen und Kurs. Im Deutschlandflug stehen dort Striche, bis du einen Wegpunkt wählst. **FUEL QTY** auf **TEST** stellt die Tankuhr zur Probe auf 2.000 Pfund und schaltet **FUEL LOW** ein. |
| Linkes Pult | Fahrwerkshebel mit drei Lampen, Luftbremse, Flughilfe, Radbremse und Landelicht |
| Rechtes Pult | Öldruck, Schubdüse, Drehzahl, Turbinentemperatur, Tankuhr und Flugzeit, darunter acht gelbe Leuchten |
| Neben dem HUD | Links der Anstellwinkel, rechts **NWS** für die Bugradlenkung am Boden. Das kleine runde Radarwarngerät ganz links ist Dekoration. |

Rot über dem rechten Display leuchten **ENGINE** (Drehzahl unter 50 %), **OIL PRESS**, **LDG CONFIG** (tief, langsam und sinkend ohne Fahrwerk), **HIGH AOA** und **OVER G** (ab 9 G). Jede dieser Warnungen und ein Tankinhalt unter 15 % schalten auch **MASTER CAUTION** ein. Öldruck, Turbinentemperatur und Düsenstellung berechnet das Spiel aus Drehzahl und Schub. Mit **Nacht** und dem Schalter **INST** auf der rechten Konsole lässt sich die Instrumentenbeleuchtung prüfen.

Die Zeiger werfen Schatten auf die Skalen. Beim Schwenken wandert der Lichtreflex über die gewölbten Gläser. Für die [Nachtansicht der Mittelkonsole](docs/images/block50-analog-night.jpg) wähle **Analog → Nacht → Funktionstest**. Beim Blick nach rechts siehst du im Flug die [Spiegelung der Datenanzeige in der Haube](docs/images/block50-canopy-inside.jpg).

**Beleuchtung ausprobieren** – Im Hangar unter **Rechts** regelt **FLOOD** das warme Innenlicht, unter **Links** dimmt **MFD BRT** die beiden Displays samt ihrem Licht auf den Rahmen. Schalte rechts **LEFT MFD** oder **RIGHT MFD** aus und prüfe den Unterschied unter **Panel**. Die helle Taste **LAMP TEST** links lässt auch **MASTER CAUTION** aufleuchten. Erneut drücken, um den Lampentest zu beenden.

Der [Sitz im Stil des ACES II](docs/images/block50-seat.jpg) ist um 30 Grad nach hinten geneigt. Der Sidestick bewegt sich nur wenig, auch wenn du voll ausschlägst. Die Bewegungen der Griffe zeigen die Steuereingaben. Die kleinen Tasten an den Griffen sind dekorativ.

Beide Bildschirme haben Seiten, die du über die Tasten am Rahmen bedienst. Eine Taste reagiert nur, wenn auf dem Bildschirm daneben etwas steht. Du kannst die Taste oder die Schrift anklicken, antippen oder in VR mit dem Zeiger und dem Trigger auslösen. Am Start zeigt links das HSD die Karte und rechts ENG das Triebwerk. Ein Neustart stellt das wieder her.

![Nahansicht beider Bildschirme mit Karte und Radar](docs/images/mfd-nah.webp)

**Seite wechseln** – Unten liegen drei Seiten je Bildschirm. Ein Druck auf die leuchtende Seite öffnet das Menü, dort legst du eine andere Seite auf diesen Platz. **SWAP** tauscht links und rechts. Die Wippe oben links am Rahmen regelt die Helligkeit, die oben rechts den Kontrast.

| Seite | Inhalt und Tasten |
|---|---|
| HSD | Karte mit Bahnen, Flughäfen, Städten, Route und Reichweitenringen. **Klicke ein Ziel auf der Karte an**, dann wird es zum Wegpunkt, auch auf HUD und DED. **CLR** hebt die Wahl auf. **RNG+** und **RNG−** wählen 2, 5, 10, 20 oder 40 Seemeilen. **HDG** oder **N UP** zeigt, was oben liegt. **CEN** oder **DEP** zeigt, ob das Flugzeug in der Mitte oder weiter hinten steht. **MAP** schaltet das Gelände. Im Tiefflug markiert Orange den nächsten Ring |
| SMS | Flugzeug von oben mit den geladenen AIM-9X, Munition und aktiver Waffe. **GUN** und **AAM** wechseln die Waffe. Ohne Waffen in der Mission steht dort **NO WEAPONS** |
| FCR | Radar nach vorn. Es zeigt Drohnen, Führungsflugzeug, Flügelmann und in Deutschland die Verkehrsflugzeuge. Berge verdecken sie. Ein Klick auf einen Kontakt oder **NEXT** zeigt Entfernung, Höhe und Geschwindigkeit. **DROP** wählt ihn ab, **AZ** ändert den Suchbereich. Auf die Waffen hat das Radar keinen Einfluss |
| ENG | Drehzahl, Treibstoffanteil bezogen auf die Startmenge, Schubhebelstellung und Flugwerte |
| ADI | Künstlicher Horizont mit Kurs, wahrer Fluggeschwindigkeit und Höhe |
| SYS | Fahrwerk, Luftbremse, Radbremsen, Flughilfe, Bugradlenkung und Lastvielfaches |
| CHKL | Kurze Checklisten für Start (**T/O**), Landung (**LDG**) und Waffeneinsatz (**ARM**). Alle Punkte haken sich selbst ab |

[Alle Seiten bei Tag und Nacht](docs/images/mfd-seiten.webp) · [Pilotensicht](docs/images/mfd-pilot.webp) · [Ansicht in VR](docs/images/mfd-vr.webp)

Der Fahrwerkshebel und die vier Kippschalter sitzen auf dem linken Pult neben dem Kartendisplay. **LDG LIGHT** schaltet dasselbe Licht wie **LDG LIGHT** auf der linken Konsole. Der Sitzgriff ist dekorativ.

**Fahrwerk im Hangar prüfen** – Öffne [Panel](https://crazyviperpilot.github.io/flightsim/hangar.html?view=panel) und klicke auf den weißen Radgriff. Der Hebel bewegt sich sofort. Die drei Lampen zeigen gemeinsam den Fahrwerkszustand an. Beim Ein- oder Ausfahren leuchten sie rot, ab 95 % Ausfahrweg grün. Bei eingefahrenem Fahrwerk sind sie aus. Die Kontrolllampe neben **SPD BRK** bleibt an, bis die Luftbremse wieder eingefahren ist.

[Linke Konsole](docs/images/block50-left.jpg) · [Rechte Konsole bei Nacht](docs/images/block50-right-night.jpg) · [Instrumentenbrett bei Nacht](docs/images/block50-panel-night.jpg)

Die Anzeigen zeichnen sich nur neu, wenn sich ihr Bild sichtbar ändert, und verteilen sich auf mehrere Bilder. Schalter und Warnungen wirken sofort. Das Aussehen ist [vorher und nachher](docs/images/cockpit-refresh.webp) gleich. Zum Nachmessen `npm run dev` starten, `tests/support/cockpitBench.html` öffnen und in der Browserkonsole `await cockpitBench.run()` aufrufen. Der Bericht trennt Zeichnen, Hochladen und Mipmaps je Anzeige.

### Tastatur und Datenanzeige (ICP und DED)

![Nahansicht der Tastatur und der Datenanzeige, Ziel ist Ring 2](docs/images/ufc-nah.webp)

Über die Tastatur in der Mitte wählst du Ziele, Grenzen und Landehilfe. Die fünfzeilige Datenanzeige rechts neben dem HUD zeigt dazu die passende Seite. Tasten anklicken, antippen oder in VR mit dem Zeiger und dem Trigger auslösen. Am PC holt **I** oder der Tastaturknopf oben rechts beides nah heran, der nächste Druck den linken, dann den rechten Bildschirm und danach wieder die normale Sicht. Der Flug läuft weiter und alle Steuertasten bleiben gleich.

**So gibst du etwas ein**

1. Seite öffnen, zum Beispiel **4 STPT**. Das aktive Feld ist hell hinterlegt.
2. Zahl eintippen und mit **ENTR** übernehmen. Ungültige Werte blinken und ändern nichts.
3. **RCL** löscht die letzte Ziffer, beim zweiten Druck die ganze Eingabe. Ohne Eingabe geht es zurück zur Startseite, ebenso mit **RTN**. Von dort öffnet die nächste Ziffer wieder ihre Seite.

**Beispiele**

- Zur Brücke im Übungstal: **4**, **2**, **ENTR**. Kurs und Entfernung stehen auf HUD, Karte und Kompass.
- Warnung unter 1.500 Fuß über Grund: **2**, **1 5 0 0**, **ENTR**. Darunter blinkt **ALOW** auf dem HUD.
- Landehilfe für Bahn 36: **1**, **1**, **ENTR**. Zu den beiden Balken hinfliegen, bis sie sich im Flugwegzeichen kreuzen.

| Taste | Seite und Wirkung |
|---|---|
| **1 T-ILS** | Bahn wählen. Der senkrechte Balken zeigt die Anfluglinie, der waagerechte den Gleitweg. Gestrichelt heißt: Abweichung größer als die Skala. **SEQ** schaltet aus und ein. |
| **2 ALOW** | Mindesthöhe über Grund, mit **▼** auch über Meer, in Fuß. 0 schaltet ab. |
| **4 STPT** | Wegpunkt nach Nummer. Im Tal: 1 Bahn, 2 Brücke, 3 Schießplatz, 11–16 Ringe, 21–25 Strecke, 31–36 Bodenziele. In Deutschland: 1–58 Städte, ab 101 Flughäfen, ab 201 Landschaften und Bauwerke. **SEQ** springt zum nächstgelegenen Ziel der nächsten Gruppe, **PREV** und **NEXT** blättern, 0 schaltet zurück auf Automatik. |
| **5 CRUS** | Entfernung, Flugzeit und Resttreibstoff bis zum Wegpunkt |
| **6 TIME** | Flugzeit und Stoppuhr. **NEXT** startet und stoppt, **PREV** setzt zurück. |
| **7 MARK** | **ENTR** speichert die Position als Wegpunkt 91 bis 99, danach macht **0** sie zum Ziel. |
| **8 FIX** | Position, Höhe und Kurs |
| **LIST** | Weitere Seiten: **2** Kraftstoffgrenze in Pfund (**BINGO** auf dem HUD), **3** Geschwindigkeit, Höhe, Tank und Fahrwerk |
| **A-A** · **A-G** | AIM-9X oder Bordkanone, wenn die Mission Waffen hat |
| **COM 1** | Funk anfragen oder bestätigen |

**COM 2**, **IFF**, **3**, **9** und **0** haben im Spiel keine Aufgabe und melden kurz **NOT AVAIL**. Ein eigener Wegpunkt ändert nur die Navigation, nicht die Aufgabe der Mission. Ein Neustart löscht alle Eingaben. [Alle Seiten](docs/images/ufc-seiten.webp) · [Tastatur bei Tag und Nacht](docs/images/ufc-tastatur.webp) · [HUD mit Wegpunkt, Warnungen und Landehilfe](docs/images/ufc-hud.webp) · [Ansicht in VR](docs/images/ufc-vr.webp)

Bei ausgefahrenem Fahrwerk zeigt die Leiste links am HUD den Anstellwinkel an. Der grüne Kreis steht im Spiel für 11 bis 14 Grad. Darunter erscheint ein gelber Pfeil nach oben, darüber ein roter Pfeil nach unten. **LAMP TEST** prüft auch diese drei Leuchten und die Zeichen des DED.

### Nachtflug und Seitenkonsolen

Für einen Nachtstart unter **Einstellungen → Atmosphäre → Nacht** wählen und das **Starttraining** starten. Bei der Präzisionslandung bleibt Abendrot vorgegeben. Im Hangar schaltet **Nacht** zwischen den beiden Beleuchtungen um. Unter **Cockpit → Links** oder **Rechts** zeigt der Mauszeiger zu jedem Bedienelement eine deutsche Erklärung.

Beide Konsolen sind der F-16C Block 50 nachempfunden ([links und rechts, vorher und nachher](docs/images/seitenpulte-vergleich.webp) · [Pilotensicht](docs/images/seitenpulte-pilot.webp) · [Ansicht in VR](docs/images/seitenpulte-vr.webp)). Was du bedienen kannst, sitzt in einem **hell umrandeten Feld mit cremefarbenem Hebel**. Bei Nacht leuchten Rand und Beschriftung. Alle Schalter mit grauer Schrift sind Dekoration und reagieren nicht.

Auf beiden Konsolen zusammen lassen sich 16 Kippschalter, vier Drehregler und zwei Tasten bedienen. Auf die linke oder rechte Hälfte eines Reglers klicken oder mit dem Quest-Trigger zeigen und auslösen. Jeder Regler hat fünf Stufen. Die Belegung ist für das Spiel vereinfacht.

| Bedienfeld | Funktion |
|---|---|
| Links · EXT LIGHTING | Positionslichter (**NAV LIGHT**) und Landescheinwerfer (**LDG LIGHT**) |
| Links · TEST | **LAMP TEST** schaltet den Test der Warn- und Statuslampen sowie der vier unteren Schalter auf dem vorderen Pult ein oder aus. |
| Links · DISPLAYS | Helligkeit beider Bildschirme (**MFD BRT**) |
| Links · SETTINGS | **RESET** setzt Anzeigen und Lichter passend zur Tageszeit zurück. Der Flug läuft weiter. |
| Links · HSD | Reichweite der Karte, Norden oder Kurs oben, Bahnsymbol, Geländekarte (**MAP**) und Grünfilter (**GREEN**) |
| Rechts vorn · HUD | Helligkeit des Visiers, Lastvielfaches, Geschwindigkeits- und Höhenskalen, Nickleiter und Kurs |
| Rechts · AVIONICS POWER | Visier und beide Bildschirme einzeln schalten |
| Rechts · INT LIGHTING | Innenlicht (**FLOOD**), Beleuchtung der Konsolen, der Instrumente und der Tasten |

Bei Nacht sind die Anzeigen anfangs gedimmt und der Landescheinwerfer eingeschaltet. Sein Lichtfleck erscheint mit ausgefahrenem Fahrwerk in Bodennähe am Flugplatz. Weiße Lichter markieren die Pistenränder, blaue die Rollwege. Beim Anflug erscheint die nahe Schwelle grün und das Bahnende rot.

### Cockpitmodell bearbeiten

Das ZIP enthält unter `Modelle/` zusätzlich **Viper-Cockpit.glb** und **Viper-Cockpit.blend**. Beide zeigen einen statischen Beispielzustand mit künstlichem Horizont. Visierglas, Instrumente, Sitz, Seitenkonsolen und Griffe sind enthalten. Das blickabhängige HUD und die Bedienlogik laufen in Three.js. Der Ursprung liegt am Augenpunkt. Für die Kombination mit dem Außenmodell die Cockpitgruppe in GLB-Achsen um (0, 0.94, −3.65) m verschieben, in Blender um (0, 3.65, 0.94) m. Das Außenmodell enthält einen eigenen Piloten und einen vereinfachten Innenraum.

`npm run cockpit` erzeugt die statischen Dateien unter `.cache/` mit Chromium und Blender 4.3.2. Chromium wird über `CHROMIUM_PATH`, unter Linux auch unter `/usr/bin/chromium`, oder über Playwright gefunden. Der Export validiert Abmessungen, Baugruppen und Texturen. Das Spiel erzeugt das Cockpit direkt aus `src/cockpit/`. Änderungen an der Blender-Datei übernimmt es daher nicht automatisch.

## Steuerung

| Funktion | Desktop | Quest Touch |
|---|---|---|
| Nase hoch / runter | ↓ / ↑ | Rechter Stick zurück / vor |
| Rollen | A / D oder ← / → | Rechter Stick seitwärts |
| Seitenruder | Q / E | Linker Stick seitwärts |
| Schub | W / S | Linker Stick vor / zurück |
| Fahrwerk / Luftbremse | G / F | A / B |
| Landelicht / Positionslichter | L / J | LDG LIGHT / NAV LIGHT links |
| Anzeigen und Licht zurücksetzen | V | RESET links |
| Radbremse | B halten | X halten |
| Umschauen / Zentrieren | Ziehen / Doppelklick | Kopfbewegung / Y |
| Pause | Esc oder P | Linken Stick drücken |
| Schalter | Anklicken | Trigger mit Zeiger |
| Nahansicht: Tastatur, linker, rechter Bildschirm | I | – |
| Außenansicht / Neustart | C / R | Neustart im VR-Pausenmenü |
| Kunstflugrauch | O oder **Rauch** auf Touch | Rechten Stick drücken |
| Funk anfragen / bestätigen | U oder Funkknopf | Cockpit-Taste **COM 1** |
| Hilfe / Leistungsdaten | H / T | Optionen vor dem Einstieg |

Schiebe den Schub am Desktop ganz nach vorn und wechsle mit **C** in die Außenansicht. Dann siehst du den **Nachbrenner**. In engen Kurven bei hohem Tempo und geringer Höhe bildet sich Kondensation über den Flügelwurzeln. Lichthöfe, Hitzeflimmern und Schatten im Cockpit zeigen **Ausgewogen** und **Ultra**.

Für eine **Rolle** im Freiflug bei der Standardempfindlichkeit **A** oder **D** gedrückt halten oder den rechten Stick ganz zur Seite bewegen. Für einen **Looping** mit viel Schub **↓** halten, bis der Jet ganz herum ist, und dafür mindestens 1.000 m über Grund beginnen. Ohne Flughilfe behält der Jet nach dem Loslassen Schräglage und Steigwinkel weitgehend bei. Die eingeschaltete Flughilfe gibt bei starkem Ausschlag nach und richtet den Jet nach dem Loslassen wieder waagerecht aus. Der Jet kann während der Rolle Höhe verlieren. Bei der Empfindlichkeit unter 1 erreicht die Steuerung nur einen Teil des maximalen Ausschlags.

Bei **Greifsteuerung** die rechte Grifftaste halten und die Hand seitlich oder vor und zurück bewegen. Links den Schub mit der Grifftaste verschieben. Die Handposition beim Greifen ist der jeweilige Bezugspunkt. Loslassen zentriert den Stick und behält die Schubstellung bei.

## Missionen

- **Rolltraining** beginnt an Halle 08. Am Desktop startet die Außenansicht, mit **C** wechselst du ins Cockpit. Gib mit **W** kurz Schub und nimm ihn mit **S** wieder zurück. Die Parkbremse löst beim ersten Schub. Lenke mit **Q / E** oder den Pfeiltasten seitlich. Auf der Quest steuert der linke Stick Schub und Lenkung. Folge den türkisen Pfeilen nach links auf Kurs 180° und dann nach rechts auf 270°. Ziele auf 10 kt und bleibe unter 20 kt. Halte mit **B** oder **X** auf dem linken Controller im gelben Feld. Für die Wertung zählen Position und Ausrichtung. Die Flugzeugnase muss vor der Haltelinie bleiben.

- **Freiflug** beginnt in der Luft südlich des Flugplatzes. Die Region reicht 32 km in jede Richtung vom Platz. Beim Verlassen des Gebiets endet der Flug.
- **Starttraining** beginnt mit laufendem Triebwerk. Schub erhöhen, ab 150 kt sanft ziehen, nach dem Abheben das Fahrwerk einfahren und über 1.500 ft steigen.
- **Landetraining und Präzisionslandung** beginnen im Endanflug auf Bahn 36. Mit aktiver Hilfe hält die Simulation bei unverändertem Startschub den Gleitpfad und leitet das Abfangen ein. Nach dem Aufsetzen Schub reduzieren und mit der Radbremse auf der Bahn anhalten. Die Wertung berücksichtigt Sinkrate, Aufsetzpunkt, seitliche Abweichung und Richtung.
- **Tiefflug** führt durch sechs Ringe. Fliege durch den orangefarbenen Ring und plane die Kurve zum türkisen Folgering. Ring 3 liegt über der Brücke. Die Raute im HUD markiert das Ziel. Je näher du der Ringmitte kommst, desto mehr Punkte erhältst du. Ein verfehlter Ring oder mehr als 500 m Höhe über Grund beenden den Lauf.
- **Navigation** führt durch fünf Kontrollpunkte. Steige früh über die Berge.
- **Schießplatz** (und optional im Freiflug des Trainingsgebiets unter **Einstellungen → Waffen**) bietet die 20-mm-Bordkanone (**Leertaste**) und zwei AIM-9X (**X** wechselt die Waffe) gegen Bodenziele und Zieldrohnen. Alle Waffentöne werden im Browser erzeugt: durchgehendes Kanonenrattern mit kurzem Auslauf, Raketenstart mit Entfernungsabfall, Cockpit-Suchton der AIM-9X (Knurren bei Zielerfassung, höherer Ton bei festem Lock), Waffenwechsel-Klick sowie entfernte Explosionen und begrenzte Kanoneneinschläge mit 340 m/s Schallverzögerung, Dämpfung und Stereo-Verteilung — live und in der Kino-Wiederholung bei 0,25× bis 2× sowie nach dem Spulen.

Im Trainingsgebiet beendet eine Kollision mit einer Halle, dem Tower, der Talbrücke oder einem der beiden Servicefahrzeuge den Flug. Die Kollisionserkennung verwendet vereinfachte Körper für Rumpf, Flügel und Leitwerk. Die Autos auf der Brücke, Bäume und Wohnhäuser haben keine Kollisionskörper.

## [Kunstflug](https://crazyviperpilot.github.io/flightsim/?mission=aerobatics)

Du hast drei Minuten für fünf Figuren im Trainingstal. Die Flughilfe setzt für diesen Flug aus. Deine Einstellung bleibt gespeichert. Die Hinweise zeigen die nächste Figur und nach jedem Erfolg kurz die Punkte. Misslingt ein Versuch, richte den Jet wieder aus und versuche dieselbe Figur erneut. Gelingt eine der ersten vier Figuren innerhalb von 35 Sekunden nicht, geht es automatisch mit der nächsten weiter (mit 0 Punkten und kurzer Rückmeldung wie „Looping ausgelassen“); ein bereits laufender Versuch wird zuerst abgewartet. Der abschließende Überflug bleibt bis zum Zeitende offen.

| Figur | Tipp für den ersten Versuch |
|---|---|
| Rolle | Gib mit **W** Vollschub. Halte **A** oder **D** bei normaler Empfindlichkeit etwa vier Sekunden. Richte die Flügel waagerecht aus. |
| Looping | Ziehe mit **↓** bei vollem Schub durch. Halte die Taste auch im Abschwung, bis der Jet wieder waagerecht fliegt. |
| Messerflug | Steige etwas und rolle auf die Seite (60 bis 120° Schräglage, Nase innerhalb ±35°, bis 45° Kursänderung für 1,5 s; kurze Ausreißer bis 0,3 s brechen nicht ab). Der Hinweis zeigt live Schräglage, Korrektur oder Restzeit. Näher an 90° und ruhiger bringt mehr Punkte. |
| Immelmann | Fliege zunächst etwa 20 Sekunden weiter ins Tal, damit du Platz zum Sinken hast. Ziehe einen halben Looping und rolle oben aus der Rückenlage um 180°. |
| Überflug | Nimm Schub zurück und folge dem angezeigten Kurs zur Bahn. Bleibe mindestens 300 m entlang der Bahn unter 180 m über Grund. Ziele auf 60 m Höhe über der Mittellinie. |

Jede Figur bringt bis zu 100 Punkte. Das Ergebnis ist der gerundete Mittelwert aller fünf Noten. Ausgelassene oder bei Zeitablauf offene Figuren zählen als null. Bei einer Kollision endet der Lauf wie in den anderen Missionen mit null Gesamtpunkten.

Der [rot-blaue Rauch](docs/images/o-day-ext.webp) ist beim Kunstflug schon an. Du kannst ihn auch im Freiflug im Trainingsgebiet und über Deutschland einschalten. **O**, die Touch-Taste **Rauch** oder ein Druck auf den rechten Quest-Stick schalten ihn um. Wechsle mit **C** nach außen und ziehe die Kamera vor die F-16, um beide Spuren zu sehen. Nach dem Ausschalten verweht der letzte Rauch innerhalb von 15 Sekunden. Die Kino-Wiederholung zeigt die Spur auch beim Zurückspulen.

## Funkverkehr

Mit **U**, dem [Funkknopf](docs/images/funkverfahren.webp) (Desktop und [Touch](docs/images/radio-v-touch.jpg)) oder dem Cockpit-Knopf **[COM 1 in VR](docs/images/vr-com1.webp)** sendest du ohne Menü immer die gerade passende Meldung: **Rollfreigabe anfragen**, **Startfreigabe anfragen**, **Landefreigabe anfragen** (Fahrwerk ausgefahren), **Tiefen Überflug anfragen** (Fahrwerk eingefahren) oder **Bahn verlassen melden** nach dem Verlassen der Piste. Der Knopf bzw. die zweite Zeile des VR-Hinweisfelds zeigt die nächste Meldung vorab an. Liegt eine offene Freigabe oder Anweisung vor, liest der Pilot sie mit derselben Taste zurück.

Der Tower antwortet im Trainingsgebiet und an allen 29 deutschen Flughäfen nach ein bis zwei Sekunden mit Bahnkennung und Anweisung. Manchmal heißt es zunächst **Warten** oder **Anflug fortsetzen**; die eigentliche Freigabe folgt spätestens nach 15 Sekunden von selbst. Wer nicht funkt, erhält die Freigaben weiterhin automatisch, aber erst nach einer kurzen Wartezeit, damit Raum für die eigene Anfrage bleibt. Start oder Landung ohne Freigabe lösen höchstens einmal pro Flug einen freundlichen Hinweis aus — ohne Sperre und ohne Punktabzug. Nach einem Durchstarten ist eine neue Landefreigabe möglich, nach der Landung auch ein weiterer Start. Das Flugmodell simuliert am Boden keinen horizontalen Wind.

Achte im Anflug ohne Überflugfreigabe auf die Fahrwerkswarnung. Der Flügelmann meldet Position, zu geringen Abstand und den Abschluss des Formationsflugs. Am Schießplatz bestätigt die Bodenstelle Treffer; beim letzten Ziel erscheint „Platz leer“ im Ergebnisfenster (im bewaffneten Freiflug auch hörbar). Im Kunstflug ruht der Tower-Funk.

**Funkverkehr** schaltet die englischen Stimmen, **Funk-Untertitel** die deutschen Texte. Beide sind anfangs aktiv. In VR steht der Funkspruch — und solange keiner läuft, die mögliche Meldung mit **COM 1** — als zweite Zeile auf dem Hinweisfeld; **COM 1** wird mit dem Controller-Strahl und Trigger samt kurzem Vibrieren ausgelöst. Bei fehlender Audiodatei bleiben die Untertitel verfügbar. Die Wiederholung folgt der aufgezeichneten Funkfolge einschließlich deiner Anfragen und Rückmeldungen. Bei verändertem Tempo bleibt der Funk stumm.

Die [Flite-Stimmen](public/licenses/flite.txt) entstehen offline mit `node tools/radio.mjs` und FFmpeg mit aktiviertem Flite-Filter. Der Befehl erzeugt die MP3 und den zugehörigen Index gemeinsam.

## Kino-Wiederholung

Öffne **Wiederholung** in der Pause oder nach dem Flug. Auf Desktop und Touch siehst du die letzten rund drei Minuten. Die Automatik schneidet alle fünf Sekunden zwischen Verfolger, Vorbeiflug, Flügelspitze und Blick von vorn. Du kannst jede Kamera selbst wählen. In der freien Außenkamera drehst du die Ansicht durch Ziehen und zoomst mit dem Mausrad.

- **Leertaste** oder **Pause** hält das Bild an. Mit **Start** geht es weiter.
- Ziehe die Zeitleiste vor oder zurück. Mit Fokus auf der Leiste springen die Pfeiltasten eine Sekunde, Pos1 und Ende an die Grenzen. Das Tempo lässt sich auf 0,25×, 0,5×, 1× oder 2× stellen.
- Am letzten Bild startet **Noch einmal** den Film neu. **Esc** oder **Beenden** führt zurück zur Pause oder zum Ergebnis. Mit **Weiterfliegen** setzt du einen pausierten Flug fort.

Die Flugsteuerung ruht während der Wiedergabe. In VR steht der Film nicht zur Verfügung.

## Lokale Speicherung

Einstellungen und Bestwerte bleiben im Browser. Beim Beenden oder Neustarten wird eine begrenzte Flugspur mit Leistungsmesswerten lokal in IndexedDB abgelegt. Unter **Einstellungen** lässt sich der letzte gespeicherte Flug als JSON exportieren. Keine Übertragung an einen Telemetriedienst.

## Qualitätssicherung

```sh
npm test
npm run verify
npm run validate
npm run build
npm run e2e
```

Playwright verwendet Chromium unter `/usr/bin/chromium`, alternativ `CHROMIUM_PATH` oder das mit `npx playwright install chromium` installierte Chromium. Der Produktionstest startet einen eigenen lokalen Server auf Port 4189. Die Emulation wird nur im Test injiziert. GitHub Actions verteilt die Browsertests auf drei parallele Jobs, lokal etwa mit `npm run e2e -- --shard 1/3`.

Für die optionale native Gegenprobe in einer Python-Umgebung mit `jsbsim==1.2.4` den Befehl `python3 tools/reference.py` ausführen. Für einen erneuten Modellexport mit Blender 4.3.2 und Meshopt dient `npm run assets`. Das fertige GLB liegt im Repository.

[Architektur und Referenzen](docs/ARCHITECTURE.md) · [Paketstatus und Abnahme](PROJECT_STATUS.md) · [Agentenprompts](docs/PROMPTS.md)

Die Anwendung ist ein Unterhaltungsprodukt. Das frei verfügbare Flugmodell und das vereinfachte Cockpit sind keine zertifizierte Ausbildungssimulation. Für die App ist GPL-3.0-or-later vorgesehen. Fremdkomponenten behalten ihre eigenen Lizenzen. Vor externer Verteilung des WASM-Builds die entsprechenden Quellen und Weitergabepflichten anhand der [Lizenzhinweise](public/licenses/NOTICE.txt) prüfen.
