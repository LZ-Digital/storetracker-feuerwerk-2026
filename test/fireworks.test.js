import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FLIGHT, BURST, AFTERGLOW, COLORS,
  eventPhase, rocketState, sparkCount, sparks, glowAlpha, activeStars, thinStars,
} from "../src/fireworks.js";

const ev = (type = "new", t0 = 10, k = "a3f9c0d1e2b4") => ({ m: 1, type, lat: 51, lon: 9, k, t0 });

test("Konstanten und Farben laut Spec", () => {
  assert.deepEqual([FLIGHT, BURST, AFTERGLOW], [0.8, 1.5, 3]);
  assert.deepEqual(COLORS, { new: "#4ADE80", closed: "#FF3030", replaced: "#F59E0B", reopened: "#F472B6" });
});

test("Phasen", () => {
  const e = ev();
  assert.equal(eventPhase(e, 9.9), "idle");
  assert.equal(eventPhase(e, 10.4), "flight");
  assert.equal(eventPhase(e, 11.0), "burst");
  assert.equal(eventPhase(e, 12.5), "glow");
  assert.equal(eventPhase(e, 15.2), "glow");
  assert.equal(eventPhase(e, 15.4), "done");
});

test("Rakete endet am Ziel und startet am Boden", () => {
  const e = ev();
  const end = rocketState(e, 10 + FLIGHT, [200, 150], 500);
  assert.ok(Math.abs(end.x - 200) <= 1 && Math.abs(end.y - 150) <= 1);
  const start = rocketState(e, 10, [200, 150], 500);
  assert.ok(Math.abs(start.y - 500) <= 1);
  assert.ok(Math.abs(start.x - 200) <= 60);
  assert.ok(Array.isArray(end.trail) && end.trail.length > 1);
});

test("Funkenzahl normal 20–30", () => {
  const n = sparkCount(ev(), 10);
  assert.ok(n >= 20 && n <= 30, `n=${n}`);
});

test("Funkenzahl im Gedränge reduziert, nie unter 8", () => {
  const e = ev();
  const crowded = sparkCount(e, 345);
  assert.ok(crowded >= 8);
  assert.ok(crowded < sparkCount(e, 10));
  assert.ok(sparkCount(e, 5000) >= 8);
});

test("Funken deterministisch und verblassend", () => {
  const a = sparks(ev(), 11, [100, 100], 25);
  const b = sparks(ev(), 11, [100, 100], 25);
  assert.deepEqual(a, b);
  assert.equal(a.length, 25);
  const late = sparks(ev(), 10 + FLIGHT + BURST - 0.01, [100, 100], 25);
  assert.ok(late.every((s) => s.alpha < 0.05));
});

test("Schließungen sinken stärker", () => {
  const t = 10 + FLIGHT + 1;
  const meanY = (s) => s.reduce((acc, p) => acc + p.y, 0) / s.length;
  const closed = sparks(ev("closed"), t, [100, 100], 25);
  const opened = sparks(ev("new"), t, [100, 100], 25);
  assert.ok(meanY(closed) > meanY(opened) + 5);
});

test("Nachglühen", () => {
  const e = ev();
  assert.equal(glowAlpha(e, 9), 0);
  assert.equal(glowAlpha(e, 11), 1);
  const mid = glowAlpha(e, 10 + FLIGHT + BURST + AFTERGLOW / 2);
  assert.ok(mid > 0.3 && mid < 0.7);
  assert.equal(glowAlpha(e, 20), 0);
});

test("Sterne: Obergrenze, nicht leer, nur leichtes Glimmen", () => {
  let sum = 0;
  for (let i = 0; i < 1000; i++) {
    const t = (i / 1000) * 70;
    const s = activeStars(t, 3000, 1080);
    assert.ok(s.length <= 70);
    assert.ok(activeStars(t, 3000, 540).length <= 35);
    for (const st of s) {
      assert.ok(st.i >= 0 && st.i < 3000);
      assert.ok(st.r >= 1 && st.r <= 1.5);
      assert.ok(st.alpha >= 0 && st.alpha <= 0.6);
    }
    sum += s.length;
  }
  assert.ok(sum / 1000 > 15);
});

test("Sterne glimmen langsam: höchstens ein Helligkeitswechsel pro Sekunde und Stern", () => {
  const tracks = new Map();
  for (let i = 0; i <= 100; i++) {
    for (const st of activeStars(10 + i / 100, 3000, 1080)) {
      if (!tracks.has(st.lane)) tracks.set(st.lane, []);
      tracks.get(st.lane).push(st.alpha);
    }
  }
  for (const track of tracks.values()) {
    let turns = 0;
    for (let i = 2; i < track.length; i++) {
      if ((track[i] - track[i - 1]) * (track[i - 1] - track[i - 2]) < 0) turns++;
    }
    assert.ok(turns <= 1, `${turns} Wechsel`);
  }
});

test("thinStars: höchstens ein Stern pro Rasterfeld, Fläche bleibt erhalten", () => {
  const cluster = Array.from({ length: 1000 }, (_, i) => [50.01 + (i % 30) * 0.001, 8.01 + Math.floor(i / 30) * 0.001]);
  const spread = Array.from({ length: 10 }, (_, i) => [48 + i * 0.6, 6 + i * 0.8]);
  const out = thinStars([...cluster, ...spread]);
  const fromCluster = out.filter(([lat, lon]) => lat < 50.1 && lat > 50 && lon > 8 && lon < 8.15);
  assert.equal(fromCluster.length, 1);
  for (const p of spread) assert.ok(out.some((q) => q[0] === p[0] && q[1] === p[1]));
  assert.deepEqual(thinStars([...cluster, ...spread]), out);
});

test("Sterne deterministisch", () => {
  assert.deepEqual(activeStars(12.34, 3000, 1080), activeStars(12.34, 3000, 1080));
});
