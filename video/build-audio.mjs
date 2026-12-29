// Erzeugt die Tonspur für die Webseite: audio/feuerwerk-2026.m4a (AAC, läuft in allen Browsern).
//   npm run audio      (nach jedem neuen data/data.json, z. B. beim Dezember-Nachtrag)
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpegPath from "ffmpeg-static";
import { buildTimeline } from "../src/timeline.js";
import { readSample, synthesize, writeWav } from "./audio.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = join(root, "audio", "feuerwerk-2026.m4a");
const wav = join(tmpdir(), `feuerwerk-2026-${process.pid}.wav`);
mkdirSync(dirname(outFile), { recursive: true });

const tl = buildTimeline(JSON.parse(readFileSync(join(root, "data", "data.json"), "utf8")));
writeWav(wav, synthesize(tl, readSample()));
const r = spawnSync(ffmpegPath, ["-y", "-loglevel", "error", "-i", wav, "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outFile], { stdio: "inherit" });
rmSync(wav, { force: true });
if (r.status !== 0) throw new Error(`ffmpeg exit ${r.status}`);
console.log(`Fertig: ${outFile} (${tl.duration} s)`);
