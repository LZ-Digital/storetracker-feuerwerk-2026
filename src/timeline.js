// Zeitplan: Intro, ein Slot pro verfügbarem Monat, Outro. Startzeiten der Raketen mit Jitter.
import { mulberry32, seedFromKey } from "./prng.js";
import { FINALE } from "./finale.js";

export const INTRO = 3;    // Sekunden
export const MONTH = 5;    // Sekunden pro Monat
export const JITTER = 0.85; // Anteil des Monatsslots, über den die Raketen verteilt werden
export const FINALE_DELAY = 2.5; // Sekunden: Die letzten Raketen verglühen, während der Schlusstext einblendet
export const OUTRO = FINALE_DELAY + FINALE; // Sekunden

export function buildTimeline(data) {
  const available = new Set(data.months_available.map((s) => parseInt(s.slice(5, 7), 10)));
  const months = [];
  let cursor = INTRO;
  for (let m = 1; m <= 12; m++) {
    if (available.has(m)) {
      months.push({ m, start: cursor, end: cursor + MONTH, available: true });
      cursor += MONTH;
    } else {
      months.push({ m, start: null, end: null, available: false });
    }
  }
  const events = [];
  for (const e of data.events) {
    const mo = months[e.m - 1];
    if (!mo || !mo.available) continue;
    // Jitter allein aus dem Ereignis-Schlüssel → stabil bei Nachträgen
    const t0 = mo.start + mulberry32(seedFromKey(e.k))() * JITTER * MONTH;
    events.push({ ...e, t0 });
  }
  events.sort((a, b) => a.t0 - b.t0);
  return { duration: cursor + OUTRO, finaleStart: cursor + FINALE_DELAY, months, events };
}

/** Monat (1–12) zur Zeit t, null in Intro und Outro. */
export function monthAt(timeline, t) {
  for (const mo of timeline.months) {
    if (mo.available && t >= mo.start && t < mo.end) return mo.m;
  }
  return null;
}

/** Füllstand (0–1) eines Monats aus timeline.months zur Zeit t; Monate ohne Daten bleiben leer. */
export function monthProgress(mo, t) {
  if (!mo.available) return 0;
  return Math.min(1, Math.max(0, (t - mo.start) / (mo.end - mo.start)));
}

/** Automatisch fortsetzen (Scrollen, Tab-Wechsel) nur, wenn nicht bewusst pausiert und nicht am Ende. */
export function shouldAutoResume({ userPaused, t, duration, waitingForPointer = false }) {
  return !userPaused && !waitingForPointer && t < duration;
}

/** Abspieluhr, die nur im Zustand „playing“ fortschreitet (Pause bei Tab-Wechsel / Scrollen). */
export class Clock {
  constructor() {
    this.playing = false;
    this._base = 0;     // Zeit in s zum Zeitpunkt _since
    this._since = 0;    // ms-Zeitstempel beim letzten play()
    this._seekPending = false;
  }
  play(nowMs) {
    if (this.playing) return;
    this._since = nowMs;
    this.playing = true;
  }
  pause(nowMs) {
    if (!this.playing) return;
    this._base = this.time(nowMs);
    this.playing = false;
  }
  seek(t) {
    this._base = t;
    this._seekPending = true;
  }
  time(nowMs) {
    if (this._seekPending && this.playing) {
      this._since = nowMs;
      this._seekPending = false;
    }
    return this.playing ? this._base + (nowMs - this._since) / 1000 : this._base;
  }
}
