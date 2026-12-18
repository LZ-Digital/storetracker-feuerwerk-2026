// Rakete, Explosion, Nachglühen und Sterne – alles reine Funktionen der Zeit t.
// Kein Zustand zwischen Frames: Jeder Frame lässt sich einzeln berechnen (Video-Rendering).
import { mulberry32, seedFromKey } from "./prng.js";

export const FLIGHT = 0.8;     // s Flugzeit
export const BURST = 1.5;      // s Funkenflug
export const AFTERGLOW = 3;    // s Nachglühen am Standort
export const SPARKS_MAX = 30;
export const SPARKS_MIN_BASE = 20;
export const SPARKS_FLOOR = 8;
export const CROWD_LIMIT = 120;

export const COLORS = { new: "#4ADE80", closed: "#FF3030", replaced: "#F59E0B", reopened: "#F472B6" };

const rngFor = (e, salt) => mulberry32(seedFromKey(`${e.k}:${salt}`));

export function eventPhase(e, t) {
  const d = t - e.t0;
  if (d < 0) return "idle";
  if (d < FLIGHT) return "flight";
  if (d < FLIGHT + BURST) return "burst";
  if (d < FLIGHT + BURST + AFTERGLOW) return "glow";
  return "done";
}

/** Position der Rakete und ihre Leuchtspur. scale: Pixel-Skalierung relativ zu 1080 px Kartenbreite. */
export function rocketState(e, t, target, groundY, scale = 1) {
  const rng = rngFor(e, "rocket");
  const sx = target[0] + (rng() * 2 - 1) * 25 * scale;
  const bow = (rng() * 2 - 1) * 15 * scale;
  const at = (p) => {
    p = Math.min(1, Math.max(0, p));
    const ease = 1 - (1 - p) * (1 - p); // bremst zum Ziel hin ab
    return [sx + (target[0] - sx) * p + Math.sin(Math.PI * p) * bow, groundY + (target[1] - groundY) * ease];
  };
  const p = (t - e.t0) / FLIGHT;
  const [x, y] = at(p);
  const trail = [];
  for (let j = 0; j < 7; j++) trail.push(at(p - j * 0.035));
  return { x, y, trail };
}

/** Funkenzahl pro Explosion; bei Gedränge reduziert, damit keine Rakete wegfallen muss. */
export function sparkCount(e, activeBursts) {
  const base = SPARKS_MIN_BASE + Math.floor(rngFor(e, "n")() * (SPARKS_MAX - SPARKS_MIN_BASE + 1));
  if (activeBursts <= CROWD_LIMIT) return base;
  return Math.max(SPARKS_FLOOR, Math.round((base * CROWD_LIMIT) / activeBursts));
}

/** Funken analytisch: Luftwiderstand (k) + Schwerkraft; Schließungen sinken stärker. */
export function sparks(e, t, target, n, scale = 1) {
  const dt = t - e.t0 - FLIGHT;
  if (dt < 0 || dt >= BURST) return [];
  const rng = rngFor(e, "sparks");
  const k = 2.5;
  const g = (e.type === "closed" ? 70 : -6) * scale;
  const alpha = Math.pow(Math.max(0, 1 - dt / BURST), 1.15);
  const pos = (vx, vy, d) => {
    const f = (1 - Math.exp(-k * d)) / k;
    return [target[0] + vx * f, target[1] + vy * f + 0.5 * g * d * d];
  };
  const out = [];
  for (let i = 0; i < n; i++) {
    const ang = (2 * Math.PI * i) / n + (rng() - 0.5) * 0.35;
    const speed = (70 + rng() * 70) * scale;
    const vx = Math.cos(ang) * speed, vy = Math.sin(ang) * speed;
    const [x, y] = pos(vx, vy, dt);
    const [px, py] = pos(vx, vy, Math.max(0, dt - 0.07));
    out.push({ x, y, px, py, alpha });
  }
  return out;
}

/** Nachglühen am Standort: voll während der Explosion, danach linear aus. */
export function glowAlpha(e, t) {
  const d = t - e.t0 - FLIGHT;
  if (d < 0) return 0;
  if (d < BURST) return 1;
  const g = 1 - (d - BURST) / AFTERGLOW;
  return g > 0 ? g : 0;
}

/**
 * Dünnt die Bestandsfilialen auf höchstens einen Stern pro Rasterfeld (ca. 10 × 11 km) aus,
 * damit die Sterne über die ganze Karte verteilt glimmen statt sich in Ballungsräumen zu häufen.
 * Welche Filiale ein Feld vertritt, entscheidet ein fester Hash (deterministisch).
 */
export const STAR_CELL = { lat: 0.1, lon: 0.15 };
export function thinStars(stars, cell = STAR_CELL) {
  const best = new Map();
  for (const p of stars) {
    const key = `${Math.floor(p[0] / cell.lat)}:${Math.floor(p[1] / cell.lon)}`;
    const h = seedFromKey(`${p[0]},${p[1]}`);
    const cur = best.get(key);
    if (!cur || h < cur.h) best.set(key, { p, h });
  }
  return [...best.values()].map((v) => v.p);
}

/**
 * Glimmende Sterne. N „Bahnen“ (N = 70 bei 1080 px Kartenbreite) zeigen nacheinander je einen Stern,
 * der langsam auf- und wieder abglimmt (2–3,5 s) – so sind nie mehr als N gleichzeitig sichtbar.
 */
const STAR_CYCLE = 5; // s pro Bahn-Zyklus
export const STAR_LANES = 70;
export function activeStars(t, starCount, width) {
  const lanes = Math.round((STAR_LANES * width) / 1080);
  const out = [];
  if (!starCount) return out;
  for (let j = 0; j < lanes; j++) {
    const phase = mulberry32(seedFromKey(`lane:${j}`))() * STAR_CYCLE;
    const c = Math.floor((t + phase) / STAR_CYCLE);
    const local = t + phase - c * STAR_CYCLE;
    const rng = mulberry32(seedFromKey(`star:${j}:${c}`));
    const dur = 2 + rng() * 1.5;
    const offset = rng() * (STAR_CYCLE - dur);
    const i = Math.floor(rng() * starCount);
    const r = 1 + rng() * 0.5;
    const peak = 0.25 + rng() * 0.3;
    const u = (local - offset) / dur;
    if (u > 0 && u < 1) {
      const env = Math.sin(Math.PI * u);
      out.push({ i, lane: j, r, alpha: env * env * peak }); // weich an, weich aus
    }
  }
  return out;
}
