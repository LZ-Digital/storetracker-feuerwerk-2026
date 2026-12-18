import { test } from "node:test";
import assert from "node:assert/strict";
import { makeProjection, GERMANY_BOUNDS } from "../src/projection.js";

const box = { x: 0, y: 0, w: 400, h: 500 };

test("Deutschland-Ecken liegen in der Box", () => {
  const p = makeProjection(GERMANY_BOUNDS, box);
  const b = GERMANY_BOUNDS;
  for (const [lon, lat] of [[b.minLon, b.minLat], [b.maxLon, b.maxLat], [b.minLon, b.maxLat], [b.maxLon, b.minLat]]) {
    const [x, y] = p.project(lon, lat);
    assert.ok(x >= -0.001 && x <= 400.001, `x=${x}`);
    assert.ok(y >= -0.001 && y <= 500.001, `y=${y}`);
  }
});

test("Norden liegt oben", () => {
  const p = makeProjection(GERMANY_BOUNDS, box);
  assert.ok(p.project(10, 55.5)[1] < p.project(10, 47)[1]);
});

test("Seitenverhältnis bleibt erhalten (Mitte zentriert)", () => {
  const p = makeProjection(GERMANY_BOUNDS, { x: 0, y: 0, w: 1000, h: 500 });
  const [x0] = p.project(GERMANY_BOUNDS.minLon, 51);
  const [x1] = p.project(GERMANY_BOUNDS.maxLon, 51);
  // In einer breiten Box ist Deutschland höher als breit → horizontal zentriert mit Rand
  assert.ok(x0 > 0 && x1 < 1000);
  assert.ok(Math.abs((x0 + x1) / 2 - 500) < 1);
});
