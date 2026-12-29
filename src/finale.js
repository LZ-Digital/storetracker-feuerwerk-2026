// Schlusstext aus Wunderkerzen: Zeilen erscheinen nacheinander, die letzte bleibt stehen.
// Wie das Feuerwerk eine reine Funktion der Zeit (Einzelbilder fürs Video sind identisch zur Webseite).
import { mulberry32, seedFromKey } from "./prng.js";

export const LINES = ["Die LZ", "wünscht", "alles Gute\nfür 2027"];
export const LINE = 5.4;   // s pro Zeile, inklusive Ein- und Ausblenden
export const FADE = 2.0;   // s
export const HOLD = 6.2;   // s, die die letzte Zeile bis zum Ende der Animation steht
export const FINALE = (LINES.length - 1) * LINE + HOLD;
export const BIG = 1.35;   // Größe der Jahreszahl gegenüber dem übrigen Text

const SPARK_LIFE = 0.45;   // s
const SPARKS_PER_POINT = 5;
const FONT = '"Noto Sans JP", system-ui, sans-serif';

const smooth = (x) => { const p = Math.min(1, Math.max(0, x)); return p * p * (3 - 2 * p); };

/** Sichtbare Zeile und Deckkraft; s: Sekunden seit Beginn des Schlusstexts. */
export function finaleAt(s) {
  if (s < 0) return null;
  const last = LINES.length - 1;
  const line = Math.min(last, Math.floor(s / LINE));
  const local = s - line * LINE;
  return { line, alpha: line === last ? smooth(local / FADE) : Math.min(smooth(local / FADE), smooth((LINE - local) / FADE)) };
}

/** Wählt Punkte mit Mindestabstand d (deterministisch gemischt, Suche über ein Raster). */
export function thinPoints(points, d, key) {
  const rng = mulberry32(seedFromKey(key));
  const pool = points.slice(), cells = new Map(), out = [];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const free = (cx, cy, [x, y]) => {
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) {
      for (const q of cells.get(`${a},${b}`) ?? []) if (Math.hypot(q[0] - x, q[1] - y) < d) return false;
    }
    return true;
  };
  for (const p of pool) {
    const cx = Math.floor(p[0] / d), cy = Math.floor(p[1] / d);
    if (!free(cx, cy, p)) continue;
    const id = `${cx},${cy}`;
    cells.has(id) ? cells.get(id).push(p) : cells.set(id, [p]);
    out.push(p);
  }
  return out;
}

/** Zerlegt eine Textzeile in Abschnitte; Jahreszahlen bekommen den Größenfaktor BIG. */
export function segments(row) {
  return row.split(/(\d{4})/).filter(Boolean).map((text) => ({ text, scale: /^\d{4}$/.test(text) ? BIG : 1 }));
}

/** Setzt die Texte mittig auf die Karte; "\n" trennt Zeilen, die gemeinsam erscheinen. */
export function buildFinale(box) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const font = (size) => `500 ${size}px ${FONT}`;
  const k = 3, leading = 1.12, cap = 0.73; // Überabtastung, damit die Punkte der Schriftform genau folgen; Zeilenabstand und Versalhöhe in em
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return LINES.map((text) => {
    ctx.font = font(100);
    let base = 0;
    const rows = text.split("\n").map((r, i) => {
      const segs = segments(r).map((seg) => ({ ...seg, w: (ctx.measureText(seg.text).width / 100) * seg.scale })); // in em
      const scale = Math.max(...segs.map((seg) => seg.scale));
      base += i === 0 ? cap * scale : leading + cap * (scale - 1); // Grundlinie; größere Ziffern brauchen mehr Abstand nach oben
      return { segs, base, w: segs.reduce((sum, seg) => sum + seg.w, 0) };
    });
    const width = Math.max(...rows.map((r) => r.w));
    const size = Math.min((box.w * 0.92) / width, box.h * 0.18);
    c.width = Math.ceil((width * size + 8) * k);
    c.height = Math.ceil(size * (base + 0.8) * k);
    for (const r of rows) {
      let x = c.width / 2 - (r.w / 2) * size * k;
      for (const seg of r.segs) {
        ctx.font = font(size * seg.scale * k);
        ctx.fillText(seg.text, x, c.height / 2 + (r.base - base / 2) * size * k);
        x += seg.w * size * k;
      }
    }
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const inside = [];
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) {
      if (px[(y * c.width + x) * 4 + 3] > 140) inside.push([cx + (x - c.width / 2) / k, cy + (y - c.height / 2) / k]);
    }
    return { size, points: thinPoints(inside, size * 0.052, text) };
  });
}

/** Schneller Hash → [0, 1) für Punkt i, Funke j, Durchgang n. */
function rand(i, j, n) {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(j + 1, 0x85ebca6b) ^ Math.imul(n + 7, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function drawFinale(ctx, lines, s) {
  const now = finaleAt(s);
  if (!now || now.alpha <= 0) return;
  const { size, points } = lines[now.line];
  const a = now.alpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";

  // Funken: kurze goldene Striche, nach Alter in vier Pfaden gebündelt (frisch = hell, alt = dunkelorange)
  const COLORS = ["255,236,170", "255,205,90", "255,165,45", "225,110,25"];
  const paths = COLORS.map(() => new Path2D());
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    for (let j = 0; j < SPARKS_PER_POINT; j++) {
      const c = s / SPARK_LIFE + rand(i, j, 0);
      const n = Math.floor(c), u = c - n;
      if (rand(i, j, n + 1) < 0.35) continue; // unregelmäßiges Sprühen
      const ang = rand(i, j, n + 2) * Math.PI * 2;
      const reach = size * (0.1 + 0.5 * rand(i, j, n + 3) ** 3);
      const r1 = reach * (1 - (1 - u) ** 2), r0 = Math.max(0, r1 - reach * 0.45 * (1 - u));
      const fall = size * 0.12 * u * u;
      const p = paths[Math.min(3, Math.floor(u * 4))];
      p.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0 + fall);
      p.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1 + fall);
    }
  }
  ctx.lineWidth = Math.max(0.6, size * 0.011);
  paths.forEach((p, i) => { ctx.strokeStyle = `rgba(${COLORS[i]},${(a * (0.9 - 0.18 * i)).toFixed(3)})`; ctx.stroke(p); });

  // Glühende Köpfe: weicher Schein, darüber der flackernde Kern
  const halo = new Path2D(), dim = new Path2D(), bright = new Path2D();
  const flick = Math.floor(s * 14);
  points.forEach(([x, y], i) => {
    const r = Math.max(0.55, size * 0.015);
    halo.moveTo(x + r * 2.4, y); halo.arc(x, y, r * 2.4, 0, Math.PI * 2);
    const p = rand(i, 9, flick) < 0.4 ? bright : dim;
    p.moveTo(x + r, y); p.arc(x, y, r, 0, Math.PI * 2);
  });
  ctx.fillStyle = `rgba(255,150,30,${(0.16 * a).toFixed(3)})`; ctx.fill(halo);
  ctx.fillStyle = `rgba(255,190,70,${(0.85 * a).toFixed(3)})`; ctx.fill(dim);
  ctx.fillStyle = `rgba(255,246,214,${a.toFixed(3)})`; ctx.fill(bright);
  ctx.globalCompositeOperation = "source-over";
}
