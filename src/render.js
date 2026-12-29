// Canvas-Zeichnen. drawFrame(ctx, state, t) hängt nur von t ab (kein Frame-Zustand).
import { makeProjection, GERMANY_BOUNDS } from "./projection.js";
import {
  COLORS, FLIGHT, BURST, AFTERGLOW,
  eventPhase, rocketState, sparkCount, sparks, glowAlpha, activeStars, thinStars,
} from "./fireworks.js";
import { buildFinale, drawFinale } from "./finale.js";

const LIFETIME = FLIGHT + BURST + AFTERGLOW;
const STAR_COLOR = "207,224,255";
const LAUNCH_HEIGHT = 150; // px Steighöhe der Rakete (bei ~760 px Kartenbreite)

/** Farbe als "r,g,b" für rgba() */
const RGB = Object.fromEntries(
  Object.entries(COLORS).map(([k, hex]) => [k, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")])
);

/**
 * Baut den Zeichenzustand für eine Bühnengröße.
 * mapBox: Kartenbereich in CSS-Pixeln relativ zur Bühne.
 */
export function buildState({ timeline, data, geo, width, height, mapBox, dpr }) {
  const projection = makeProjection(GERMANY_BOUNDS, mapBox);
  const [x0] = projection.project(GERMANY_BOUNDS.minLon, 51);
  const [x1] = projection.project(GERMANY_BOUNDS.maxLon, 51);
  const mapWidth = x1 - x0;
  const scale = mapWidth / 760; // Effektgröße relativ zu einer ~760 px breiten Karte
  const events = assignSparkCounts(timeline.events).map((e) => ({ ...e, xy: projection.project(e.lon, e.lat) }));
  const stars = thinStars(data.stars).map(([lat, lon]) => projection.project(lon, lat));
  const base = renderBase({ geo, projection, width, height, dpr });
  return { timeline, events, stars, width, height, dpr, scale, mapWidth, base, finale: buildFinale(mapBox) };
}

/** Hintergrund und Karte einmal vorrendern. */
function renderBase({ geo, projection, width, height, dpr }) {
  const c = typeof OffscreenCanvas !== "undefined"
    ? new OffscreenCanvas(Math.round(width * dpr), Math.round(height * dpr))
    : Object.assign(document.createElement("canvas"), { width: Math.round(width * dpr), height: Math.round(height * dpr) });
  const ctx = c.getContext("2d");
  ctx.scale(dpr, dpr);
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#02040a");
  grad.addColorStop(1, "#0b1630");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Bundesländer als ein Pfad
  const path = new Path2D();
  for (const f of geo.features) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) {
      for (const ring of poly) {
        ring.forEach(([lon, lat], i) => {
          const [x, y] = projection.project(lon, lat);
          i ? path.lineTo(x, y) : path.moveTo(x, y);
        });
        path.closePath();
      }
    }
  }
  // Außengrenze: breite helle Linie zuerst, die Füllung deckt danach die innere Hälfte
  // und alle Landesgrenzen ab. Mindestbreite, damit sie auf kleinen Handys sichtbar bleibt.
  const mapW = projection.project(GERMANY_BOUNDS.maxLon, 51)[0] - projection.project(GERMANY_BOUNDS.minLon, 51)[0];
  const k = mapW / 760;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(110,140,215,0.16)";
  ctx.lineWidth = Math.max(6, 9 * k);
  ctx.stroke(path); // weicher Schein
  ctx.strokeStyle = "#4a62a3";
  ctx.lineWidth = Math.max(2.4, 3 * k);
  ctx.stroke(path);
  ctx.fillStyle = "#070d1f";
  ctx.fill(path, "evenodd");
  // Landesgrenzen dezent
  ctx.strokeStyle = "#1f2c52";
  ctx.lineWidth = Math.max(0.6, 0.75 * k);
  ctx.stroke(path);
  return c;
}

/**
 * Legt die Funkenzahl pro Ereignis einmal fest: nach der Zahl gleichzeitiger Explosionen
 * zum Zeitpunkt der eigenen Explosion. Sonst würden sich die Funken bei schwankender Last
 * von Frame zu Frame neu anordnen (Flackern). Erwartet nach t0 sortierte Ereignisse.
 */
export function assignSparkCounts(events) {
  let lo = 0;
  return events.map((e, i) => {
    // aktiv bei t0+FLIGHT sind alle mit t0' in (t0 - BURST, t0]
    while (events[lo].t0 <= e.t0 - BURST) lo++;
    let hi = i;
    while (hi + 1 < events.length && events[hi + 1].t0 <= e.t0) hi++;
    return { ...e, n: sparkCount(e, hi - lo + 1) };
  });
}

/** Index des ersten Ereignisses mit t0 >= x (Ereignisse sind nach t0 sortiert). */
function lowerBound(events, x) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].t0 < x) lo = mid + 1; else hi = mid;
  }
  return lo;
}

/** Ereignisse, die zur Zeit t sichtbar sind. */
export function visibleEvents(events, t) {
  const from = lowerBound(events, t - LIFETIME);
  const to = lowerBound(events, t + 1e-9);
  return events.slice(from, to);
}

export function drawFrame(ctx, state, t) {
  const { width, height, dpr, scale } = state;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.drawImage(state.base, 0, 0, width, height);

  ctx.globalCompositeOperation = "lighter";

  // Sterne (Bestandsfilialen)
  for (const s of activeStars(t, state.stars.length, state.mapWidth)) {
    const [x, y] = state.stars[s.i];
    const r = s.r * Math.max(0.8, scale);
    // weicher Lichthof, dann der helle Kern
    ctx.fillStyle = `rgba(${STAR_COLOR},${(s.alpha * 0.12).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${STAR_COLOR},${s.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const vis = visibleEvents(state.events, t);

  for (const e of vis) {
    const phase = eventPhase(e, t);
    const rgb = RGB[e.type];
    const [tx, ty] = e.xy;

    // Nachglühen am Standort
    const g = glowAlpha(e, t);
    if (g > 0) {
      ctx.fillStyle = `rgba(${rgb},${(0.85 * g).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(tx, ty, 2.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    if (phase === "flight") {
      const r = rocketState(e, t, e.xy, ty + LAUNCH_HEIGHT * scale, scale);
      ctx.lineCap = "round";
      for (let j = 1; j < r.trail.length; j++) {
        const [ax, ay] = r.trail[j - 1], [bx, by] = r.trail[j];
        ctx.strokeStyle = `rgba(${rgb},${(0.55 * (1 - j / r.trail.length)).toFixed(3)})`;
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,244,220,0.95)";
      ctx.beginPath(); ctx.arc(r.x, r.y, 1.6 * scale, 0, Math.PI * 2); ctx.fill();
    } else if (phase === "burst") {
      const dt = t - e.t0 - FLIGHT;
      // Blitz zu Beginn der Explosion
      if (dt < 0.18) {
        const a = 1 - dt / 0.18;
        const rad = (5 + 14 * dt / 0.18) * scale;
        // Blitz in der Ereignisfarbe (weiß würde über Rot rosa wirken), kleiner weißer Kern
        ctx.fillStyle = `rgba(${rgb},${(0.6 * a).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(tx, ty, rad, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${(0.8 * a).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(tx, ty, rad * 0.3, 0, Math.PI * 2); ctx.fill();
      }
      const ps = sparks(e, t, e.xy, e.n, scale);
      ctx.lineCap = "round";
      // Glow: breite, schwache Linie; darüber dünne, helle Linie (statt teurem shadowBlur)
      // Alle Funken einer Explosion haben dieselbe Helligkeit → ein Pfad pro Durchgang
      if (ps.length) {
        ctx.beginPath();
        for (const p of ps) { ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); }
        for (const [w, a] of [[4.5, 0.25], [1.6, 1]]) {
          ctx.lineWidth = w * scale;
          ctx.strokeStyle = `rgba(${rgb},${(ps[0].alpha * a).toFixed(3)})`;
          ctx.stroke();
        }
      }
    }
  }
  ctx.globalCompositeOperation = "source-over";
  drawFinale(ctx, state.finale, t - state.timeline.finaleStart);
}

/** Standbild für prefers-reduced-motion: alle Ereignisse als Punkte. */
export function drawStatic(ctx, state) {
  const { width, height, dpr, scale } = state;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(state.base, 0, 0, width, height);
  for (const e of state.events) {
    ctx.fillStyle = `rgba(${RGB[e.type]},0.85)`;
    ctx.beginPath(); ctx.arc(e.xy[0], e.xy[1], 2 * Math.max(0.7, scale), 0, Math.PI * 2); ctx.fill();
  }
}
