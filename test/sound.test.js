import { test } from "node:test";
import assert from "node:assert/strict";
import { Sound } from "../src/sound.js";

/** Attrappe für AudioContext + fetch: protokolliert, was die Tonsteuerung tut. */
function fakes() {
  const log = [];
  let fetches = 0;
  const ctx = {
    state: "suspended",
    destination: {},
    resume: async () => { ctx.state = "running"; log.push("resume"); },
    decodeAudioData: async () => ({ duration: 63 }),
    createGain: () => ({ gain: { value: 1 }, connect() {} }),
    createBufferSource: () => {
      const src = {
        buffer: null,
        connect() {}, disconnect() {},
        start: (when, offset) => log.push(`start@${offset.toFixed(2)}`),
        stop: () => log.push("stop"),
      };
      return src;
    },
  };
  const sound = new Sound("audio/x.m4a", {
    createContext: () => ctx,
    fetchFn: async () => { fetches++; return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; },
  });
  return { sound, log, fetchCount: () => fetches };
}

test("Ton ist anfangs aus: start() spielt nichts", () => {
  const { sound, log } = fakes();
  sound.start(5);
  assert.deepEqual(log, []);
  assert.equal(sound.enabled, false);
});

test("enable() lädt einmal, danach startet der Ton an der Animationszeit", async () => {
  const { sound, log, fetchCount } = fakes();
  await sound.enable();
  sound.start(12.5);
  assert.deepEqual(log, ["resume", "start@12.50"]);
  sound.disable();
  await sound.enable();
  assert.equal(fetchCount(), 1);
});

test("Springen startet den Ton neu, Pause stoppt ihn", async () => {
  const { sound, log } = fakes();
  await sound.enable();
  sound.start(3);
  sound.start(45);       // Monatsklick während des Abspielens
  sound.stop();
  assert.deepEqual(log.slice(1), ["start@3.00", "stop", "start@45.00", "stop"]);
});

test("disable() stoppt sofort; nach dem Ende wird nichts gestartet", async () => {
  const { sound, log } = fakes();
  await sound.enable();
  sound.start(10);
  sound.disable();
  sound.start(70);
  assert.deepEqual(log.slice(1), ["start@10.00", "stop"]);
});
