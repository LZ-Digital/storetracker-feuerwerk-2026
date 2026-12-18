import test from "node:test";
import assert from "node:assert/strict";
import { synthesize, SAMPLE_RATE } from "../video/audio.mjs";
import { buildTimeline } from "../src/timeline.js";

function fixture() {
  const events = [];
  for (let i = 0; i < 300; i++) {
    events.push({ m: 10, type: i % 2 ? "closed" : "new", lat: 50, lon: 6 + (i % 9), k: `k${i}` });
  }
  events.push({ m: 1, type: "replaced", lat: 52, lon: 13, k: "solo" });
  return { year: 2026, months_available: ["2026-01", "2026-10"], events, stars: [] };
}

test("Ton: Länge = Videodauer, stereo, endlich, ohne Übersteuerung", () => {
  const tl = buildTimeline(fixture());
  const { left, right } = synthesize(tl);
  assert.equal(left.length, Math.ceil(tl.duration * SAMPLE_RATE));
  assert.equal(right.length, left.length);
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    assert.ok(Number.isFinite(left[i]) && Number.isFinite(right[i]));
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  assert.ok(peak <= 1 && peak > 0.05, `peak=${peak}`);
});

test("Ton: Stille vor der ersten Rakete, Knall nach dem Aufstieg", () => {
  const tl = buildTimeline(fixture());
  const { left } = synthesize(tl);
  const first = tl.events[0].t0;
  const rms = (a, b) => {
    let s = 0;
    for (let i = Math.floor(a * SAMPLE_RATE); i < Math.floor(b * SAMPLE_RATE); i++) s += left[i] * left[i];
    return Math.sqrt(s / ((b - a) * SAMPLE_RATE));
  };
  assert.equal(rms(0, first - 0.01), 0);
  assert.ok(rms(first + 0.8, first + 1.0) > rms(first, first + 0.2));
});

test("Ton: dichter Monat wird gedämpft, nicht 300-mal so laut", () => {
  const tl = buildTimeline(fixture());
  const { left } = synthesize(tl);
  const peakIn = (a, b) => {
    let p = 0;
    for (let i = Math.floor(a * SAMPLE_RATE); i < Math.floor(b * SAMPLE_RATE); i++) p = Math.max(p, Math.abs(left[i]));
    return p;
  };
  const jan = tl.months[0], okt = tl.months[9];
  assert.ok(peakIn(okt.start, okt.end) < 4 * peakIn(jan.start, jan.end + 1.5));
});

test("Ton deterministisch", () => {
  const a = synthesize(buildTimeline(fixture())).left;
  const b = synthesize(buildTimeline(fixture())).left;
  assert.deepEqual(a.slice(100000, 100500), b.slice(100000, 100500));
});

/** Eine einzelne Rakete, damit Knall und Zischen getrennt messbar sind. */
function solo() {
  return buildTimeline({ year: 2026, months_available: ["2026-01"], stars: [],
    events: [{ m: 1, type: "new", lat: 51, lon: 10.45, k: "solo" }] });
}
const win = (a, from, to) => a.slice(Math.floor(from * SAMPLE_RATE), Math.floor(to * SAMPLE_RATE));
const energy = (s) => s.reduce((acc, v) => acc + v * v, 0) / s.length;
/** Grobe Tonhöhe über Nulldurchgänge (reicht für einen dominanten Ton). */
const pitch = (s) => {
  let z = 0;
  for (let i = 1; i < s.length; i++) if ((s[i - 1] < 0) !== (s[i] < 0)) z++;
  return z / 2 / (s.length / SAMPLE_RATE);
};
const rmsOf = (s) => Math.sqrt(energy(s));

test("Abfolge: Stille, Pfeifen, Knall, Knistern, Ausklang", () => {
  const tl = solo();
  const { left } = synthesize(tl);
  const t0 = tl.events[0].t0, tb = t0 + 0.8;
  assert.equal(rmsOf(win(left, t0, tb - 0.31)), 0, "Pfeifen dauert höchstens 0,3 s");
  const fw = pitch(win(left, tb - 0.2, tb - 0.02));
  assert.ok(fw > 3000 && fw < 5500, `Pfeifen ${fw.toFixed(0)} Hz`);
  const whistle = rmsOf(win(left, tb - 0.1, tb - 0.02));
  const burst = rmsOf(win(left, tb, tb + 0.1));
  const crackle = rmsOf(win(left, tb + 0.35, tb + 1.1));
  assert.ok(burst > 1.5 * whistle, `Knall ${burst.toFixed(3)} vs. Pfeifen ${whistle.toFixed(3)}`);
  assert.ok(crackle > 0.03 * burst && crackle < 0.5 * burst, `Knistern ${crackle.toFixed(4)} vs. Knall ${burst.toFixed(3)}`);
  assert.ok(rmsOf(win(left, tb + 3, tb + 4)) < 0.01 * burst, "klingt aus");
});

test("Knistern besteht aus vielen einzelnen Knacksern (nicht gleichmäßiges Rauschen)", () => {
  const tl = solo();
  const { left } = synthesize(tl);
  const tb = tl.events[0].t0 + 0.8;
  // In 10-ms-Blöcken: deutliche Spitzen gegenüber dem Median = einzelne Knackser
  const blocks = [];
  for (let t = tb + 0.3; t < tb + 1.3; t += 0.01) blocks.push(rmsOf(win(left, t, t + 0.01)));
  const sorted = [...blocks].sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)];
  const peaks = blocks.filter((v) => v > 3 * median).length;
  assert.ok(peaks >= 8, `${peaks} Knackser`);
});

test("Pfeifen schwillt an: Ende deutlich lauter als Anfang", () => {
  const tl = solo();
  const { left } = synthesize(tl);
  const tb = tl.events[0].t0 + 0.8;
  const first = rmsOf(win(left, tb - 0.3, tb - 0.22)), last = rmsOf(win(left, tb - 0.1, tb - 0.02));
  assert.ok(last > 4 * first, `Anfang ${first.toFixed(4)}, Ende ${last.toFixed(4)}`);
});
