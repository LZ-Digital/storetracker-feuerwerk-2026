import { test } from "node:test";
import assert from "node:assert/strict";
import { isSideBySide, unitFor, headerOffset } from "../src/layout.js";

test("nebeneinander nur in flachen, breiten Embeds (ab 16:10 und 720 px)", () => {
  assert.equal(isSideBySide(1600, 900), true);
  assert.equal(isSideBySide(720, 450), true);
  assert.equal(isSideBySide(719, 400), false);
  assert.equal(isSideBySide(940, 825), false); // LZ-Artikelspalte am Desktop
  assert.equal(isSideBySide(350, 664), false);
});

test("--u: feste Formate nach kurzer Seite, Embed nach Layout", () => {
  assert.equal(unitFor("16x9", 1920, 1080), 1);
  assert.equal(unitFor("9x16", 1080, 1920), 1);
  assert.equal(unitFor("embed", 1920, 1080), 1);          // nebeneinander
  assert.equal(unitFor("embed", 540, 1350), 0.5);         // gestapelt, Breite begrenzt
  assert.equal(unitFor("embed", 1080, 675), 0.5625);      // nebeneinander, Höhe begrenzt
});

test("Kopfleiste: Höhe nur auf breiten Bildschirmen abziehen, begrenzt", () => {
  assert.equal(headerOffset(75, 1400), 75);
  assert.equal(headerOffset(75, 768), 0);     // Handy/Tablet hoch: Leiste blendet sich aus
  assert.equal(headerOffset(0, 1400), 0);
  assert.equal(headerOffset(400, 1400), 120); // Ausreißer begrenzen
  assert.equal(headerOffset(NaN, 1400), 0);
});
