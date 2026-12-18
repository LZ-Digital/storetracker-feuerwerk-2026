import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleEvents } from "../src/render.js";

test("visibleEvents liefert genau die Ereignisse im Lebensfenster (5,3 s)", () => {
  const events = [1, 2, 5, 8, 9.5, 12].map((t0, i) => ({ t0, k: String(i) }));
  assert.deepEqual(visibleEvents(events, 9).map((e) => e.t0), [5, 8]);
  assert.deepEqual(visibleEvents(events, 0.5), []);
  assert.deepEqual(visibleEvents(events, 6).map((e) => e.t0), [1, 2, 5]);
  assert.deepEqual(visibleEvents(events, 100), []);
});

import { assignSparkCounts } from "../src/render.js";
import { sparkCount } from "../src/fireworks.js";

test("Funkenzahl wird pro Ereignis einmal festgelegt (kein Flackern im Gedränge)", () => {
  // 345 Raketen innerhalb von 3 s (~170 gleichzeitige Explosionen)
  const events = Array.from({ length: 345 }, (_, i) => ({ t0: 10 + (i / 345) * 3, k: `k${i}`, type: "closed" }));
  const out = assignSparkCounts(events);
  assert.equal(out.length, 345);
  for (const e of out) assert.ok(Number.isInteger(e.n) && e.n >= 8 && e.n <= 30);
  // In der Mitte des Schubs (>120 gleichzeitig) wird reduziert
  assert.ok(out[172].n < sparkCount(out[172], 0));
  // Ein einzelnes Ereignis ohne Gedränge bekommt die volle Zahl
  assert.ok(assignSparkCounts([{ t0: 1, k: "solo", type: "new" }])[0].n >= 20);
  // deterministisch
  assert.deepEqual(assignSparkCounts(events).map((e) => e.n), out.map((e) => e.n));
});
