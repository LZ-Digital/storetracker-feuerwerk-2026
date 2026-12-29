import { test } from "node:test";
import assert from "node:assert/strict";
import { LINES, LINE, FADE, FINALE, finaleAt, thinPoints, segments, BIG } from "../src/finale.js";

test("Schlusstext: Zeilen nacheinander, erste und zweite blenden aus, die letzte bleibt", () => {
  assert.deepEqual(LINES, ["Die LZ", "wünscht", "alles Gute\nfür 2027"]);
  assert.equal(finaleAt(-0.1), null);
  assert.deepEqual(finaleAt(LINE / 2), { line: 0, alpha: 1 });
  assert.ok(finaleAt(FADE / 2).alpha > 0.3 && finaleAt(FADE / 2).alpha < 0.7);
  assert.ok(finaleAt(LINE - 0.01).alpha < 0.05, "Zeile 1 ist ausgeblendet");
  assert.deepEqual(finaleAt(1.5 * LINE), { line: 1, alpha: 1 });
  assert.equal(finaleAt(2 * LINE + 0.01).line, 2);
  assert.deepEqual(finaleAt(FINALE), { line: 2, alpha: 1 });
  assert.deepEqual(finaleAt(FINALE + 1000), { line: 2, alpha: 1 });
});

test("Schlusstext: nur die Jahreszahl ist größer gesetzt", () => {
  assert.ok(BIG > 1);
  assert.deepEqual(segments("für 2027"), [{ text: "für ", scale: 1 }, { text: "2027", scale: BIG }]);
  assert.deepEqual(segments("alles Gute"), [{ text: "alles Gute", scale: 1 }]);
});

test("Wunderkerzen: Mindestabstand eingehalten, gleichmäßig gefüllt, deterministisch", () => {
  const grid = [];
  for (let x = 0; x < 40; x++) for (let y = 0; y < 20; y++) grid.push([x, y]);
  const a = thinPoints(grid, 3, "x");
  for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(a[i][0] - a[j][0], a[i][1] - a[j][1]) >= 3);
  for (const g of grid) assert.ok(a.some((p) => Math.hypot(p[0] - g[0], p[1] - g[1]) < 3));
  assert.deepEqual(a, thinPoints(grid, 3, "x"));
});
