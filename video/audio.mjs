// Tonspur aus einer Aufnahme (Mixkit, „Sound Effects Free License“): Pfeifen während des Flugs, Knall zur Explosion.
// Die Einzeldatei darf laut Lizenz nicht weitergegeben werden. Sie liegt deshalb nur lokal unter video/samples/
// (per .gitignore ausgeschlossen); veröffentlicht wird nur die fertige Mischung.
// Deterministisch über den Ereignis-Schlüssel. In dichten Monaten wird jede Rakete leiser und nur ein Teil pfeift.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mulberry32, seedFromKey } from "../src/prng.js";
import { FLIGHT } from "../src/fireworks.js";

export const SAMPLE_RATE = 48000;
export const SAMPLE_FILE = join(dirname(fileURLToPath(import.meta.url)), "samples", "storecracker.wav");
/** Abschnitte der Aufnahme in s; die Pause zwischen Pfeifen und Knall entfällt. */
export const SEGMENTS = { whistle: { from: 0.26, to: 1.0 }, burst: { from: 1.45, to: 2.6 } };
const TARGET_RMS_DB = -32; // bewusst sehr dezent
const LIMIT = 0.3;         // Spitzen werden weich darunter begrenzt
const DENSITY_EXP = 0.3;
const WHISTLE_GAIN = 0.12, BURST_GAIN = 1; // das Pfeifen ist in der Aufnahme viel lauter als der Knall
const CENTER_LON = 10.45, HALF_SPAN_LON = 4.7, PAN_WIDTH = 0.7;

/** Anzahl Explosionen im Fenster ±0,5 s um jede Explosion (Ereignisse sind nach t0 sortiert). */
function burstDensity(times) {
  const d = new Array(times.length);
  let lo = 0, hi = 0;
  for (let i = 0; i < times.length; i++) {
    while (times[lo] < times[i] - 0.5) lo++;
    while (hi < times.length && times[hi] <= times[i] + 0.5) hi++;
    d[i] = hi - lo;
  }
  return d;
}

/**
 * @param timeline Ergebnis von buildTimeline (events mit t0, lon, k)
 * @param {{data: Float32Array, sampleRate: number}} sample Aufnahme, mono
 * @returns {{left: Float32Array, right: Float32Array, sampleRate: number}}
 */
export function synthesize(timeline, sample, sampleRate = SAMPLE_RATE) {
  const n = Math.ceil(timeline.duration * sampleRate);
  const L = new Float32Array(n), R = new Float32Array(n);
  const density = burstDensity(timeline.events.map((e) => e.t0 + FLIGHT));

  /** Mischt einen Abschnitt ab Zeit at ein; speed ändert Tonhöhe und Länge, kurze Blenden vermeiden Knackser. */
  const place = ({ from, to }, at, speed, gl, gr) => {
    const len = Math.floor(((to - from) / speed) * sampleRate);
    const start = Math.round(at * sampleRate), step = (speed * sample.sampleRate) / sampleRate;
    const fadeIn = 0.002 * sampleRate, fadeOut = 0.03 * sampleRate;
    for (let j = 0; j < len && start + j < n; j++) {
      const pos = from * sample.sampleRate + j * step, i = Math.floor(pos), f = pos - i;
      const v = (sample.data[i] ?? 0) * (1 - f) + (sample.data[i + 1] ?? 0) * f;
      const env = Math.min(1, j / fadeIn, (len - j) / fadeOut);
      L[start + j] += v * env * gl;
      R[start + j] += v * env * gr;
    }
  };

  timeline.events.forEach((e, idx) => {
    const rng = mulberry32(seedFromKey(`${e.k}:audio`));
    const d = density[idx];
    const g = Math.pow(Math.max(1, d / 2), -DENSITY_EXP) * (0.45 + 0.55 * rng()); // nah = laut, fern = leise
    const speed = 0.94 + 0.16 * rng(); // leichte Unterschiede, damit nicht jede Rakete gleich klingt
    const pan = Math.max(-1, Math.min(1, (e.lon - CENTER_LON) / HALF_SPAN_LON)) * PAN_WIDTH;
    const gl = g * Math.cos(((pan + 1) * Math.PI) / 4), gr = g * Math.sin(((pan + 1) * Math.PI) / 4);
    const tb = e.t0 + FLIGHT;
    if (rng() < Math.min(1, 3 / d)) {
      const { from, to } = SEGMENTS.whistle;
      place(SEGMENTS.whistle, tb - (to - from) / speed, speed, gl * WHISTLE_GAIN, gr * WHISTLE_GAIN);
    }
    place(SEGMENTS.burst, tb, speed, gl * BURST_GAIN, gr * BURST_GAIN);
  });

  // Pegel: RMS über die hörbaren Abschnitte auf TARGET_RMS_DB, Spitzen weich begrenzen
  let sum = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const v = L[i] * L[i] + R[i] * R[i];
    if (v > 1e-8) { sum += v / 2; cnt++; }
  }
  const gain = cnt ? Math.pow(10, TARGET_RMS_DB / 20) / Math.sqrt(sum / cnt) : 1;
  for (let i = 0; i < n; i++) {
    L[i] = Math.tanh((L[i] * gain) / LIMIT) * LIMIT;
    R[i] = Math.tanh((R[i] * gain) / LIMIT) * LIMIT;
  }
  return { left: L, right: R, sampleRate };
}

/** Liest die Aufnahme (16-Bit-PCM-WAV) und mischt sie auf mono. */
export function readSample(path = SAMPLE_FILE) {
  if (!existsSync(path)) {
    throw new Error(`Aufnahme fehlt: ${path}\nSie liegt aus Lizenzgründen nicht im Repo, siehe README, Abschnitt „Ton“.`);
  }
  const buf = readFileSync(path);
  let fmt, data;
  for (let p = 12; p + 8 <= buf.length; ) {
    const id = buf.toString("latin1", p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === "fmt ") fmt = { format: buf.readUInt16LE(p + 8), channels: buf.readUInt16LE(p + 10), sampleRate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === "data") data = buf.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data || fmt.bits !== 16) throw new Error(`${path}: erwartet wird eine 16-Bit-PCM-WAV`);
  const out = new Float32Array(Math.floor(data.length / 2 / fmt.channels));
  for (let i = 0; i < out.length; i++) {
    for (let c = 0; c < fmt.channels; c++) out[i] += data.readInt16LE((i * fmt.channels + c) * 2) / 32768 / fmt.channels;
  }
  return { data: out, sampleRate: fmt.sampleRate };
}

/** 16-Bit-PCM-WAV, stereo. */
export function writeWav(path, { left, right, sampleRate }) {
  const n = left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24); buf.writeUInt32LE(sampleRate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  writeFileSync(path, buf);
}
