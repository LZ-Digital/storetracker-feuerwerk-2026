// Markup der Grafik: eine Quelle für die eigenständige Seite (index.html) und das Script-Embed (embed.js).
export const MARKUP = `
<div class="stage" data-el="stage">
  <canvas data-el="sky" aria-hidden="true"></canvas>

  <header class="head">
    <h1 class="title"><span class="sr-only">StoreCracker 2026</span><span aria-hidden="true">Store<span class="cracker" data-el="cracker"><span class="glow" style="--c:#4ADE80">C</span><span class="glow" style="--c:#FF3030">r</span><span class="glow" style="--c:#F59E0B">a</span><span class="glow" style="--c:#F472B6">c</span><span class="glow" style="--c:#4ADE80">k</span><span class="glow" style="--c:#FF3030">e</span><span class="glow" style="--c:#F59E0B">r</span></span> 2026</span></h1>
    <div class="month" data-el="month" aria-live="off"></div>
  </header>

  <button type="button" class="replay" data-el="replayBtn" hidden>
    <span class="replay-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span>
    <span>Noch einmal abspielen?</span>
  </button>

  <button type="button" class="big-play" data-el="bigPlayBtn" aria-label="Weiter abspielen" hidden>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
  </button>

  <div class="map-area" data-el="mapArea" role="img"
       aria-label="Animierte Deutschlandkarte: Filialveränderungen im Handel 2026 als Feuerwerk, Monat für Monat. Zum Schluss: Die LZ wünscht alles Gute für 2027.">
    <p class="hint" data-el="hint" hidden>Zum Starten mit der Maus auf die Karte</p>
  </div>

  <footer class="foot">
    <ul class="legend">
      <li><span class="dot" style="--c:#4ADE80"></span>Neueröffnung</li>
      <li><span class="dot" style="--c:#FF3030"></span>Schließung</li>
      <li><span class="dot" style="--c:#F59E0B"></span>Betreiberwechsel</li>
      <li><span class="dot" style="--c:#F472B6"></span>Wiedereröffnung</li>
    </ul>
    <div class="bar">
      <div class="controls" data-el="controls">
        <button type="button" data-el="playBtn" aria-label="Abspielen">▶</button>
        <button type="button" data-el="restartBtn" aria-label="Neu starten">↺</button>
        <button type="button" data-el="soundBtn" aria-label="Ton einschalten" aria-pressed="false">
          <span class="snd-off"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><span class="snd-on"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg></span>
        </button>
      </div>
      <ol class="timeline" data-el="timeline"></ol>
    </div>
    <p class="pending" data-el="pending"></p>
    <p class="source" data-el="source"></p>
  </footer>
</div>
`;
