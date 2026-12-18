# StoreCracker 2026 – Jahresfeuerwerk

Jahresrückblick der LZ: Die Veränderungen in den Filialnetzen von 19 Handelsketten im Jahr 2026
laufen auf einer nächtlichen Deutschlandkarte als Feuerwerk ab. Die Daten stammen aus dem LZ StoreTracker.

| Farbe | Ereignis |
|---|---|
| grün `#4ADE80` | Neueröffnung |
| rot `#FF3030` | Schließung |
| gold-orange `#F59E0B` | Betreiberwechsel |
| pink `#F472B6` | Wiedereröffnung |

Bestandsfilialen funkeln als Sterne, höchstens 80 gleichzeitig (bei 1080 px Kartenbreite). Depot ist ausgeschlossen
(Ersterfassung im Januar), temporäre Schließungen und reine Datenänderungen auch.

- Live (GitHub Pages): https://lz-digital.github.io/storetracker-feuerwerk-2026/
- Embed-Code: [`embed/snippet.html`](embed/snippet.html)
- Konzept: `lz-storetracker_v2/docs/superpowers/specs/2026-12-18-jahresfeuerwerk-design.md`

## Lokal starten

```bash
npm install
npm run serve          # http://localhost:3000
npm test               # Logik-Tests (node:test)
```

Formate über den Parameter `?format=`: `embed` (Standard: volle Viewport-Höhe; ab Seitenverhältnis 16:10 und 720 px Breite Text links/Karte rechts, sonst gestapelt), `16x9`, `1x1`, `9x16` (Videos).

Start der Animation: Auf Geräten mit Maus, sobald der Mauszeiger das Embed berührt (oder es den Tastaturfokus
bekommt), danach läuft sie weiter. Auf Touch-Geräten, sobald das Embed zur Hälfte sichtbar ist.

## Videos rendern

Während der Server läuft (Port 3000; mit `npm run serve` ggf. `--url http://localhost:3000/` angeben):

```bash
node video/render.mjs --format 16x9   # LinkedIn
node video/render.mjs --format 1x1    # LinkedIn, Instagram-Feed
node video/render.mjs --format 9x16   # Reels, Stories
```

Die Ausgabe liegt unter `video/out/` (nicht im Repo), als H.264 mit 30 fps und AAC-Ton. Der Ton wird
synthetisch erzeugt (`video/audio.mjs`, keine Samples): Zischen beim Aufstieg, Knall und Knistern bei der
Explosion, im Stereobild nach West/Ost verteilt. In dichten Monaten wird jede Rakete leiser, damit es nicht
nach Dauerbeschuss klingt. `--no-audio` rendert ohne Ton.

Auf der Webseite ist der Ton standardmäßig aus; der Lautsprecher-Knopf lädt `audio/feuerwerk-2026.m4a`
(dieselbe Tonspur, ca. 1 MB) und spielt sie synchron zur Animation. Neu erzeugen mit `npm run audio`. Die Animation ist
deterministisch, jedes Video sieht also genau so aus wie die Webseite. Standardmäßig wird der installierte
Microsoft Edge verwendet, alternativ `--browser chromium` nach `npx playwright install chromium`.

## Dezember nachtragen

1. Das Dezember-Scraping im StoreTracker läuft am 31.12.
2. Im Repo `lz-storetracker_v2` den Export neu erzeugen. Er öffnet die Datenbank nur lesend:
   ```bash
   python scripts/export_fireworks_data.py --year 2026 --out ../storetracker-feuerwerk-2026/data/data.json
   ```
3. Hier `npm run audio` ausführen (Tonspur der Webseite), dann `data/data.json` und
   `audio/feuerwerk-2026.m4a` committen und pushen. Die Animation verlängert sich automatisch um 5 s,
   der Hinweis „Dezember folgt“ verschwindet, und die Monate Januar bis November bleiben unverändert.
4. Die Videos neu rendern (siehe oben).

## Aufbau

```
index.html, style.css   Seite und Layouts je Format
src/prng.js             deterministischer Zufall
src/timeline.js         Zeitplan (3 s Intro, 5 s/Monat, 5 s Outro), Jitter, Abspieluhr
src/projection.js       lat/lon → Pixel
src/fireworks.js        Rakete, Funken, Nachglühen, Sterne (reine Funktionen der Zeit)
src/render.js           Canvas-Zeichnen
src/main.js             Laden, Bedienung, Autoplay, window.__renderFrame für das Video
src/sound.js            Ton-Knopf der Webseite (Web Audio, synchron zur Animation)
audio/feuerwerk-2026.m4a  Tonspur der Webseite (npm run audio)
data/data.json          Export aus dem StoreTracker
data/germany.json       Bundesländer, vereinfacht
video/render.mjs        Playwright + ffmpeg
video/audio.mjs         synthetischer Feuerwerkston
video/build-audio.mjs   erzeugt audio/feuerwerk-2026.m4a
```

## Lizenzen

- Karte: © GeoBasis-DE / BKG (2025), VG2500, [Datenlizenz Deutschland – Namensnennung – Version 2.0](https://www.govdata.de/dl-de/by-2-0), vereinfacht.
- Schrift: Noto Sans JP, SIL Open Font License 1.1 (`fonts/OFL.txt`).
