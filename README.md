# StoreCracker 2026 – Jahresfeuerwerk

Jahresrückblick der LZ: Die Veränderungen in den Filialnetzen von 15 Handelsketten im Jahr 2026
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

## Einbetten im Artikel

```html
<div id="storecracker-2026"></div>
<script src="https://lz-digital.github.io/storetracker-feuerwerk-2026/embed.js"></script>
```

`embed.js` baut die Grafik direkt in den Artikel, ohne iframe, in einem Shadow Root (Stile der Website wirken
nicht hinein und umgekehrt). Daten, Schrift und Ton lädt es relativ zu seiner eigenen URL, deshalb die absolute
GitHub-Pages-Adresse verwenden. Breite: Textspalte, höchstens 940 px. Höhe: Browserfenster abzüglich der festen
Kopfleiste der LZ-Website (`.SiteHeaderSticky`, nur über 768 px Fensterbreite; mobil blendet sie sich aus).
Fehlt der `div`, legt das Script ihn selbst hinter sich an. Lässt das CMS kein `<script>` zu: iframe aus
`embed/snippet.html`.
- Konzept: `lz-storetracker_v2/docs/superpowers/specs/2026-12-18-jahresfeuerwerk-design.md`

## Lokal starten

```bash
npm install
npm run serve          # http://localhost:3000
npm test               # Logik-Tests (node:test)
```

Formate über den Parameter `?format=`: `embed` (Standard: volle Fensterhöhe; ist die Grafik flacher als 16:10 und mind. 720 px breit, Text links/Karte rechts, sonst gestapelt; maßgeblich ist die Größe der Grafik, nicht des Fensters), `16x9`, `1x1`, `9x16` (Videos).

Start der Animation: Auf Geräten mit Maus, sobald der Mauszeiger das Embed berührt (oder es den Tastaturfokus
bekommt), danach läuft sie weiter. Auf Touch-Geräten, sobald das Embed zur Hälfte sichtbar ist.

## Videos rendern

Während der Server läuft (Port 3000; mit `npm run serve` ggf. `--url http://localhost:3000/` angeben):

```bash
node video/render.mjs --format 16x9   # LinkedIn
node video/render.mjs --format 1x1    # LinkedIn, Instagram-Feed
node video/render.mjs --format 9x16   # Reels, Stories
```

Die Ausgabe liegt unter `video/out/` (nicht im Repo), als H.264 mit 30 fps und AAC-Ton. `--no-audio` rendert ohne Ton.

### Ton

`video/audio.mjs` mischt für jede Rakete eine Aufnahme ein: Pfeifen beim Aufstieg, Knall bei der Explosion, im
Stereobild nach West/Ost verteilt und bewusst sehr leise (`TARGET_RMS_DB`). In dichten Monaten wird jede Rakete leiser.

Die Aufnahme stammt von Mixkit („Sound Effects Free License“, https://mixkit.co/license/#sfxFree). Die Lizenz erlaubt
die Nutzung in der fertigen Grafik, **verbietet aber, die Einzeldatei weiterzugeben**, auch als Quelldatei. Sie liegt
deshalb nur lokal unter `video/samples/storecracker.wav` (per `.gitignore` ausgeschlossen) und darf nicht committet
werden. Für `npm run audio` und das Video-Rendering muss sie dort liegen, die Tests laufen ohne sie.

Auf der Webseite ist der Ton standardmäßig an. Browser erlauben ihn aber erst nach einem Klick, Tippen oder Tastendruck
auf der Seite; bis dahin läuft die Animation stumm. Dann lädt sie `audio/feuerwerk-2026.m4a` (dieselbe Tonspur, ca. 1 MB)
und spielt sie synchron ab. Der Lautsprecher-Knopf schaltet den Ton aus und wieder ein. Neu erzeugen mit `npm run audio`. Die Animation ist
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
index.html, style.css   eigenständige Seite (auch für iframe und Video), Layouts je Format
embed.js                Script-Embed für Artikel (Shadow Root)
src/prng.js             deterministischer Zufall
src/timeline.js         Zeitplan (3 s Intro, 5 s/Monat, Outro mit Schlusstext), Jitter, Abspieluhr
src/projection.js       lat/lon → Pixel
src/fireworks.js        Rakete, Funken, Nachglühen, Sterne (reine Funktionen der Zeit)
src/finale.js           Schlusstext aus Wunderkerzen
src/render.js           Canvas-Zeichnen
src/markup.js           Markup der Grafik (eine Quelle für Seite und Embed)
src/app.js              mount(): Laden, Bedienung, Autoplay
src/layout.js           Layoutregeln nach Größe der Grafik, Abzug für die Kopfleiste
src/main.js             eigenständige Seite: Format aus der URL, window.__renderFrame für das Video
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
