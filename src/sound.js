// Ton für die Webseite: dieselbe Tonspur wie im Video (audio/feuerwerk-2026.m4a, erzeugt mit `npm run audio`).
// Standardmäßig aus; erst ein Klick auf den Lautsprecher lädt die Datei und schaltet den Ton ein
// (Browser erlauben Ton ohnehin erst nach einer Nutzeraktion).
// Web Audio statt <audio>: start(0, t) setzt sample-genau an der Animationszeit an.

export class Sound {
  constructor(url, { createContext = () => new AudioContext(), fetchFn = (u) => fetch(u) } = {}) {
    this.url = url;
    this.createContext = createContext;
    this.fetchFn = fetchFn;
    this.enabled = false;
    this.ctx = null;
    this.buffer = null;
    this.src = null;
    this._loading = null;
  }

  /** Muss aus einem Klick heraus aufgerufen werden (AudioContext darf nur dann starten). */
  async enable() {
    if (!this.ctx) {
      this.ctx = this.createContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.9;
      this.gain.connect(this.ctx.destination);
    }
    const resumed = this.ctx.resume();
    if (!this.buffer) {
      this._loading ??= (async () => {
        const res = await this.fetchFn(this.url);
        if (!res.ok) throw new Error(`${this.url}: HTTP ${res.status}`);
        this.buffer = await this.ctx.decodeAudioData(await res.arrayBuffer());
      })();
      try {
        await this._loading;
      } finally {
        this._loading = null;
      }
    }
    await resumed;
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
    this.stop();
  }

  /** Spielt ab Animationszeit t (s); ersetzt eine laufende Wiedergabe. */
  start(t) {
    this.stop();
    if (!this.enabled || !this.buffer || t >= this.buffer.duration) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.gain);
    src.start(0, Math.max(0, t));
    this.src = src;
  }

  stop() {
    if (!this.src) return;
    try { this.src.stop(); } catch { /* schon beendet */ }
    this.src.disconnect();
    this.src = null;
  }
}
