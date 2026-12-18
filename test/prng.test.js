import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32, seedFromKey } from "../src/prng.js";

test("gleicher Seed liefert gleiche Folge", () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

test("Werte liegen in [0, 1)", () => {
  const r = mulberry32(7);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});

test("seedFromKey ist deterministisch und uint32", () => {
  const s = seedFromKey("a3f9c0d1e2b4");
  assert.equal(s, seedFromKey("a3f9c0d1e2b4"));
  assert.ok(Number.isInteger(s) && s >= 0 && s <= 0xffffffff);
  assert.notEqual(seedFromKey("star:1"), seedFromKey("star:2"));
});
