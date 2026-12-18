// Tonspur fürs Video: synthetisches Feuerwerk, passend zu jeder Rakete (keine Samples, keine Lizenzfragen).
// Pro Rakete: kurzes hohes Pfeifen (Whistle), dumpfer Knall (Burst), dann Knistern (Crackle); dazu Hall wie im Freien. Deterministisch über den Ereignis-Schlüssel.
// In dichten Monaten wird jede einzelne Rakete leiser (Dichte^-0,3) und nur ein Teil pfeift:
// Oktober/November bleiben hörbar der Höhepunkt, klingen aber nicht nach Dauerbeschuss.
import { writeFileSync } from "node:fs";
import { mulberry32, seedFromKey } from "../src/prng.js";
import { FLIGHT } from "../src/fireworks.js";

export const SAMPLE_RATE = 48000;
const TARGET_RMS_DB = -20; // Pegel der lauten Passagen vor dem Begrenzer
const DENSITY_EXP = 0.3;
const WHISTLE = 0.3, WHISTLE_GAIN = 0.18; // s, Pegel
const BURST_GAIN = 0.5, CRACKLE_GAIN = 0.13;
const REVERB = { room: 0.5, damp: 0.5, wet: 6, whistleSend: 0.2 };
const CENTER_LON = 10.45, HALF_SPAN_LON = 4.7, PAN_WIDTH = 0.7;

const lpCoef = (fc, sr) => 1 - Math.exp((-2 * Math.PI * fc) / sr);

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
 * Kleiner Freeverb (Schroeder/Moorer): 8 gedämpfte Kammfilter + 4 Allpässe je Kanal.
 * Mono hinein, Stereo heraus; Nachhall ca. 1 s.
 */
function reverb(input, sampleRate, { room, damp }) {
  const k = sampleRate / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const alls = [556, 441, 341, 225];
  const feedback = room * 0.28 + 0.7;
  const channel = (spread) => {
    const out = new Float32Array(input.length);
    const cb = combs.map((c) => ({ buf: new Float32Array(Math.round((c + spread) * k)), i: 0, store: 0 }));
    const ab = alls.map((a) => ({ buf: new Float32Array(Math.round((a + spread) * k)), i: 0 }));
    for (let n = 0; n < input.length; n++) {
      const x = input[n] * 0.015;
      let y = 0;
      for (const c of cb) {
        const o = c.buf[c.i];
        c.store = o * (1 - damp) + c.store * damp;
        c.buf[c.i] = x + c.store * feedback;
        if (++c.i >= c.buf.length) c.i = 0;
        y += o;
      }
      for (const a of ab) {
        const o = a.buf[a.i];
        a.buf[a.i] = y + o * 0.5;
        y = o - y;
        if (++a.i >= a.buf.length) a.i = 0;
      }
      out[n] = y;
    }
    return out;
  };
  return [channel(0), channel(23)];
}

/**
 * @param timeline Ergebnis von buildTimeline (events mit t0, type, lon, k)
 * @returns {{left: Float32Array, right: Float32Array, sampleRate: number}}
 */
export function synthesize(timeline, sampleRate = SAMPLE_RATE) {
  const n = Math.ceil(timeline.duration * sampleRate);
  const L = new Float32Array(n), R = new Float32Array(n);
  const events = timeline.events;
  const density = burstDensity(events.map((e) => e.t0 + FLIGHT));

  const S = new Float32Array(n); // Hall-Bus (mono)
  const add = (i, v, gl, gr, send = 1) => {
    if (i >= 0 && i < n) { L[i] += v * gl; R[i] += v * gr; S[i] += v * send; }
  };

  events.forEach((e, idx) => {
    const rng = mulberry32(seedFromKey(`${e.k}:audio`));
    const noise = () => rng() * 2 - 1;
    const d = density[idx];
    const g = Math.pow(Math.max(1, d / 2), -DENSITY_EXP);
    const dist = 0.45 + 0.55 * rng();                       // nah = laut und hell, fern = leise und dumpf
    const pan = Math.max(-1, Math.min(1, (e.lon - CENTER_LON) / HALF_SPAN_LON)) * PAN_WIDTH;
    const gl = Math.cos(((pan + 1) * Math.PI) / 4), gr = Math.sin(((pan + 1) * Math.PI) / 4);
    const s0 = Math.round(e.t0 * sampleRate);
    const sb = Math.round((e.t0 + FLIGHT) * sampleRate);

    // 1) Pfeifen: kurzer hoher Ton (3–4,6 kHz), der in den letzten 0,3 s des Aufstiegs nach oben gleitet,
    //    mit etwas Zischen darunter (nur ein Teil der Raketen, wenn es dicht wird)
    if (rng() < Math.min(1, 3 / d)) {
      const len = Math.round(WHISTLE * sampleRate);
      const sw = sb - len;
      const fLow = 3000 + 300 * rng(), fHigh = fLow + 1000 + 300 * rng();
      let ph = 0, lp1 = 0, lp2 = 0;
      for (let j = 0; j < len; j++) {
        const p = j / len;
        const vib = 1 + 0.004 * Math.sin((2 * Math.PI * 28 * j) / sampleRate); // leichtes Vibrato
        ph += (2 * Math.PI * (fLow + (fHigh - fLow) * p) * vib) / sampleRate;
        const x = noise();
        lp1 += lpCoef(8000, sampleRate) * (x - lp1);
        lp2 += lpCoef(3500, sampleRate) * (lp1 - lp2);
        const env = p * p * Math.min(1, (len - j) / (0.012 * sampleRate)); // schwillt von leise zu laut an
        add(sw + j, (Math.sin(ph) + 0.6 * (lp1 - lp2)) * env * WHISTLE_GAIN * g * dist, gl, gr, REVERB.whistleSend);
      }
    }

    // 2) Knall: gedämpfter Anschlag (kein Hochton-Riss) + Körper + tiefer Wumms
    const bl = Math.round(0.5 * sampleRate);
    const boomHi = (e.type === "closed" ? 70 : 85) + 10 * rng(), boomLo = 45;
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0, ph = 0;
    const ca = lpCoef(1800 + 1200 * dist, sampleRate), cb = lpCoef(600, sampleRate);
    for (let j = 0; j < bl; j++) {
      const tau = j / sampleRate;
      const x = noise();
      a1 += ca * (x - a1); a2 += ca * (a1 - a2);
      b1 += cb * (x - b1); b2 += cb * (b1 - b2);
      ph += (2 * Math.PI * (boomLo + (boomHi - boomLo) * Math.exp(-tau / 0.05))) / sampleRate;
      const v =
        a2 * Math.exp(-tau / 0.012) * 2.0 +
        b2 * Math.exp(-tau / 0.07) * 3.0 +
        Math.sin(ph) * Math.exp(-tau / 0.14) * 0.5;
      add(sb + j, v * Math.min(1, tau / 0.0015) * BURST_GAIN * g * dist, gl, gr);
    }

    // 3) Knistern: viele kurze Knackser (1,5–4 ms, Mittenband), die nach ~0,3 s einsetzen und ausdünnen
    const pops = 25 + Math.floor(rng() * 30);
    const cl = lpCoef(4500, sampleRate), ch = lpCoef(1200, sampleRate);
    for (let c = 0; c < pops; c++) {
      const dt = 0.3 + 1.0 * Math.pow(rng(), 1.4);
      const plen = Math.round((0.0015 + 0.0025 * rng()) * sampleRate);
      const amp = CRACKLE_GAIN * g * dist * (0.3 + 0.7 * rng()) * Math.exp(-(dt - 0.3) / 0.7);
      const sc = sb + Math.round(dt * sampleRate);
      let l1 = 0, h1 = 0;
      for (let j = 0; j < plen; j++) {
        const x = noise();
        l1 += cl * (x - l1); h1 += ch * (x - h1);
        const env = (1 - j / plen) ** 2;
        add(sc + j, (l1 - h1) * env * amp * 4, gl, gr);
      }
    }
  });

  // Hall dazumischen
  const [wl, wr] = reverb(S, sampleRate, REVERB);
  for (let i = 0; i < n; i++) { L[i] += wl[i] * REVERB.wet; R[i] += wr[i] * REVERB.wet; }

  // Pegel: RMS über die hörbaren Abschnitte auf TARGET_RMS_DB, dann sanfter Begrenzer statt hartem Clipping
  let sum = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const v = L[i] * L[i] + R[i] * R[i];
    if (v > 1e-8) { sum += v / 2; cnt++; }
  }
  const gain = cnt ? Math.pow(10, TARGET_RMS_DB / 20) / Math.sqrt(sum / cnt) : 1;
  for (let i = 0; i < n; i++) {
    L[i] = Math.tanh(L[i] * gain) * 0.9;
    R[i] = Math.tanh(R[i] * gain) * 0.9;
  }
  return { left: L, right: R, sampleRate };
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
