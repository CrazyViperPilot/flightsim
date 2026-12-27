# Arbeitsregeln für dieses Repository

## Projektkonventionen

- Das Projekt verwendet TypeScript, Three.js, Vite, Vitest und Playwright. Halte Änderungen an bestehenden Modulen und öffentlichen Schnittstellen nachvollziehbar.
- Koordinaten: X nach Osten, Y nach oben, -Z nach Norden. Längen in Metern, Winkel in Radiant, sofern ein bestehender Vertrag nichts anderes vorgibt.
- Lies vor Änderungen die relevanten Dateien und deren Aufrufer. Bei paralleler Arbeit koordiniere Dateibesitz und Schnittstellen, bevor dieselben Dateien geändert werden.
- Verwende deterministische Funktionen für Physik und Tests. Rendercode darf visuelle Zufälligkeit nur mit kontrolliertem Seed verwenden.
- Assets und ihre Einheiten, Ursprünge sowie Ausrichtungen sollen im erzeugenden oder ladenden Modul dokumentiert sein.

## Befehle

```bash
npm install
npm run dev
npm run build
npm test
npm run e2e
npm run preview
npm run verify
```

`npm test` führt Vitest unter `tests` aus und schließt `tests/browser.spec.ts` aus. `npm run e2e` startet Playwright. `npm run verify` führt `tools/verify-fdm.mjs` aus.

## Arbeitsablauf

1. Prüfe betroffene Dateien und angrenzende Schnittstellen.
2. Implementiere die angeforderte Änderung im passenden Modul.
3. Führe für die Änderung passende vorhandene Prüfungen aus; nenne im Ergebnis die tatsächlich ausgeführten Befehle und deren Resultat.
4. Fasse geänderte Dateien, Verhalten und offene Punkte knapp zusammen.
