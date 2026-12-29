import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, monthAt, Clock, INTRO, MONTH, JITTER, OUTRO, monthProgress } from "../src/timeline.js";

function sampleData(months = 11) {
  const months_available = [];
  const events = [];
  for (let m = 1; m <= months; m++) {
    months_available.push(`2026-${String(m).padStart(2, "0")}`);
    for (let i = 0; i < 20; i++) {
      events.push({ m, type: "new", lat: 51, lon: 9, k: (m * 1000 + i).toString(16).padStart(12, "0") });
    }
  }
  return { year: 2026, months_available, events, stars: [] };
}

test("Konstanten laut Spec", () => {
  assert.deepEqual([INTRO, MONTH, JITTER, OUTRO], [3, 5, 0.85, 19.5]);
});

test("Dauer bei 11 Monaten", () => {
  assert.equal(buildTimeline(sampleData()).duration, 3 + 55 + 19.5);
});

test("t0 liegt im Jitter-Fenster des Monats", () => {
  const tl = buildTimeline(sampleData());
  for (const e of tl.events) {
    const mo = tl.months[e.m - 1];
    assert.ok(e.t0 >= mo.start && e.t0 < mo.start + JITTER * MONTH, `t0=${e.t0}`);
  }
});

test("deterministisch", () => {
  const a = buildTimeline(sampleData()).events.map((e) => e.t0);
  const b = buildTimeline(sampleData()).events.map((e) => e.t0);
  assert.deepEqual(a, b);
});

test("Jitter streut innerhalb eines Monats", () => {
  const tl = buildTimeline(sampleData());
  const jan = tl.events.filter((e) => e.m === 1).map((e) => e.t0);
  assert.ok(Math.max(...jan) - Math.min(...jan) > 1);
});

test("Dezember-Nachtrag verschiebt Jan–Nov nicht", () => {
  const before = buildTimeline(sampleData(11));
  const d = sampleData(11);
  d.months_available.push("2026-12");
  d.events.push({ m: 12, type: "closed", lat: 50, lon: 8, k: "ffffffffffff" });
  const after = buildTimeline(d);
  const t0s = (tl) => Object.fromEntries(tl.events.filter((e) => e.m <= 11).map((e) => [e.k, e.t0]));
  assert.deepEqual(t0s(after), t0s(before));
  assert.equal(after.duration, before.duration + MONTH);
});

test("fehlender Monat: nicht verfügbar, Outro ohne Monat", () => {
  const tl = buildTimeline(sampleData(11));
  assert.equal(tl.months.length, 12);
  assert.equal(tl.months[11].available, false);
  assert.equal(monthAt(tl, tl.duration - 1), null);
  assert.equal(monthAt(tl, 1), null); // Intro
  assert.equal(monthAt(tl, INTRO + 0.1), 1);
  assert.equal(monthAt(tl, INTRO + MONTH * 10 + 0.1), 11);
});

test("Clock zählt nur beim Abspielen", () => {
  const c = new Clock();
  c.play(0);
  c.pause(2000);
  assert.equal(c.time(9000), 2);
  c.play(10000);
  assert.equal(c.time(11000), 3);
  c.seek(20);
  assert.equal(c.time(11000), 20);
  assert.equal(c.time(12000), 21);
});

import { shouldAutoResume } from "../src/timeline.js";

test("Autoplay respektiert bewusstes Pausieren und das Ende", () => {
  assert.equal(shouldAutoResume({ userPaused: false, t: 10, duration: 63 }), true);
  assert.equal(shouldAutoResume({ userPaused: true, t: 10, duration: 63 }), false);
  assert.equal(shouldAutoResume({ userPaused: false, t: 63, duration: 63 }), false);
});

test("Mit Maus: kein Autoplay, bevor der Mauszeiger das Embed berührt hat", () => {
  assert.equal(shouldAutoResume({ userPaused: false, t: 0, duration: 63, waitingForPointer: true }), false);
  assert.equal(shouldAutoResume({ userPaused: false, t: 0, duration: 63, waitingForPointer: false }), true);
  // ohne Angabe (Touch-Geräte): wie bisher beim Sichtbarwerden
  assert.equal(shouldAutoResume({ userPaused: false, t: 0, duration: 63 }), true);
});

test("Zeitleiste füllt sich fortlaufend: vor dem Monat 0, mittendrin anteilig, danach 1", () => {
  const tl = buildTimeline({ year: 2026, months_available: ["2026-01", "2026-02"], events: [], stars: [] });
  const [jan, feb, mar] = tl.months;
  assert.equal(monthProgress(jan, 0), 0);
  assert.equal(monthProgress(jan, jan.start), 0);
  assert.equal(monthProgress(jan, (jan.start + jan.end) / 2), 0.5);
  assert.equal(monthProgress(jan, feb.start), 1);
  assert.equal(monthProgress(feb, feb.start), 0);
  assert.equal(monthProgress(feb, tl.duration), 1);
  assert.equal(monthProgress(mar, tl.duration), 0, "Monat ohne Daten bleibt leer");
});
