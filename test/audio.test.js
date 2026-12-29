import test from "node:test";
import assert from "node:assert/strict";
import { synthesize, SAMPLE_RATE, SEGMENTS } from "../video/audio.mjs";
import { buildTimeline } from "../src/timeline.js";
import { FLIGHT } from "../src/fireworks.js";

// Ersatz für die lizenzierte Aufnahme (liegt nicht im Repo): 3500-Hz-Pfeifen, Pause, 200-Hz-Knall
const sample = (() => {
  const sampleRate = 44100, data = new Float32Array(Math.ceil(SEGMENTS.burst.to * sampleRate));
  const put = ({ from, to }, hz, decay) => {
    for (let i = Math.floor(from * sampleRate); i < Math.floor(to * sampleRate); i++) {
      const t = i / sampleRate - from;
      data[i] = 0.4 * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay);
    }
  };
  put(SEGMENTS.whistle, 3500, 10);
  put(SEGMENTS.burst, 200, 0.2);
  return { data, sampleRate };
})();

function fixture() {
  const events = [];
  for (let i = 0; i < 300; i++) {
    events.push({ m: 10, type: i % 2 ? "closed" : "new", lat: 50, lon: 6 + (i % 9), k: `k${i}` });
  }
  events.push({ m: 1, type: "replaced", lat: 52, lon: 13, k: "solo" });
  return buildTimeline({ year: 2026, months_available: ["2026-01", "2026-10"], events, stars: [] });
}
const solo = (lon = 10.45) => buildTimeline({ year: 2026, months_available: ["2026-01"], stars: [],
  events: [{ m: 1, type: "new", lat: 51, lon, k: "solo" }] });
const win = (a, from, to) => a.subarray(Math.floor(from * SAMPLE_RATE), Math.floor(to * SAMPLE_RATE));
const rms = (s) => Math.sqrt(s.reduce((acc, v) => acc + v * v, 0) / s.length);
const peak = (s) => s.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
const pitch = (s) => {
  let z = 0;
  for (let i = 1; i < s.length; i++) if ((s[i - 1] < 0) !== (s[i] < 0)) z++;
  return z / 2 / (s.length / SAMPLE_RATE);
};

test("Ton: Länge = Videodauer, stereo, endlich", () => {
  const tl = fixture();
  const { left, right } = synthesize(tl, sample);
  assert.equal(left.length, Math.ceil(tl.duration * SAMPLE_RATE));
  assert.equal(right.length, left.length);
  assert.ok(left.every(Number.isFinite) && right.every(Number.isFinite));
});

test("Ton ist sehr dezent, auch im dichtesten Monat", () => {
  const tl = fixture();
  const { left } = synthesize(tl, sample);
  const okt = tl.months[9];
  const level = 20 * Math.log10(rms(win(left, okt.start, okt.end)));
  assert.ok(level < -26 && level > -45, `${level.toFixed(1)} dBFS`);
  assert.ok(peak(left) < 0.4, `Spitze ${peak(left).toFixed(2)}`);
});

test("Pfeifen während des Flugs, Knall genau zur Explosion, davor Stille", () => {
  const tl = solo();
  const { left } = synthesize(tl, sample);
  const t0 = tl.events[0].t0, tb = t0 + FLIGHT;
  assert.equal(rms(win(left, 0, t0 - 0.08)), 0);
  const fw = pitch(win(left, tb - 0.5, tb - 0.1));
  assert.ok(fw > 3000 && fw < 4000, `Pfeifen ${fw.toFixed(0)} Hz`);
  const fb = pitch(win(left, tb + 0.01, tb + 0.3));
  assert.ok(fb > 150 && fb < 260, `Knall ${fb.toFixed(0)} Hz`);
  assert.ok(rms(win(left, tb, tb + 0.1)) > rms(win(left, tb - 0.5, tb - 0.1)), "Knall lauter als Pfeifen");
});

test("Dichter Monat wird gedämpft, nicht 300-mal so laut", () => {
  const tl = fixture();
  const { left } = synthesize(tl, sample);
  const jan = tl.months[0], okt = tl.months[9];
  assert.ok(peak(win(left, okt.start, okt.end)) < 6 * peak(win(left, jan.start, jan.end + 1.5)));
});

test("Stereobild: Westen links, Osten rechts", () => {
  const west = synthesize(solo(6.5), sample), ost = synthesize(solo(14.5), sample);
  assert.ok(rms(west.left) > 1.5 * rms(west.right));
  assert.ok(rms(ost.right) > 1.5 * rms(ost.left));
});

test("Ton deterministisch", () => {
  assert.deepEqual(synthesize(fixture(), sample).left.slice(100000, 100500), synthesize(fixture(), sample).left.slice(100000, 100500));
});
