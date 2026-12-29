// Video-Rendering: ruft window.__renderFrame(t) Bild für Bild auf und schreibt per ffmpeg eine MP4.
//
//   npm run serve            (in einem zweiten Terminal; oder eigener Server auf --url)
//   node video/render.mjs --format 9x16 [--fps 30] [--url http://127.0.0.1:3000/] [--no-audio]
//
// Ausgabe: video/out/feuerwerk-2026-<format>.mp4 mit Feuerwerks-Tonspur (video/audio.mjs)
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import ffmpegPath from "ffmpeg-static";
import { buildTimeline } from "../src/timeline.js";
import { readSample, synthesize, writeWav } from "./audio.mjs";

const SIZES = { "16x9": [1920, 1080], "1x1": [1080, 1080], "9x16": [1080, 1920] };

const { values } = parseArgs({
  options: {
    format: { type: "string", default: "1x1" },
    fps: { type: "string", default: "30" },
    url: { type: "string", default: "http://127.0.0.1:3000/" },
    "no-audio": { type: "boolean", default: false },
    browser: { type: "string", default: "msedge" }, // installierter Edge; "chromium" nach `npx playwright install chromium`
  },
});
const format = values.format;
const fps = Number(values.fps);
if (!SIZES[format]) throw new Error(`Unbekanntes Format ${format}, erlaubt: ${Object.keys(SIZES).join(", ")}`);
const [width, height] = SIZES[format];

const outDir = join(dirname(fileURLToPath(import.meta.url)), "out");
mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, `feuerwerk-2026-${format}.mp4`);
const withAudio = !values["no-audio"];
const wavFile = join(outDir, `feuerwerk-2026-${format}.wav`);
if (withAudio) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const tl = buildTimeline(JSON.parse(readFileSync(join(root, "data", "data.json"), "utf8")));
  writeWav(wavFile, synthesize(tl, readSample()));
  console.log(`Ton: ${wavFile}`);
}

const browser = await chromium.launch(values.browser === "chromium" ? {} : { channel: values.browser });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("Seitenfehler:", e.message));
await page.goto(`${values.url}?format=${format}&render=1`);
const info = await page.evaluate(() => window.__ready);
const frames = Math.ceil(info.duration * fps);
console.log(`${format}: ${width}×${height}, ${info.duration} s, ${frames} Frames → ${outFile}`);

const ff = spawn(ffmpegPath, [
  "-y", "-loglevel", "error",
  "-f", "image2pipe", "-framerate", String(fps), "-i", "-",
  ...(withAudio ? ["-i", wavFile, "-c:a", "aac", "-b:a", "192k", "-shortest"] : []),
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow",
  "-movflags", "+faststart",
  outFile,
], { stdio: ["pipe", "inherit", "inherit"] });
const ffDone = new Promise((resolve, reject) =>
  ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}`))))
);

const started = Date.now();
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => window.__renderFrame(t), i / fps);
  const png = await page.screenshot({ type: "png" });
  if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once("drain", r));
  if (i % (fps * 5) === 0) {
    const pct = ((i / frames) * 100).toFixed(0);
    console.log(`  ${pct} % (${((Date.now() - started) / 1000).toFixed(0)} s)`);
  }
}
ff.stdin.end();
await ffDone;
await browser.close();
console.log(`Fertig: ${outFile}`);
