// Einstieg: Daten laden, Format setzen, Bedienung, Autoplay, Video-Schnittstelle (window.__renderFrame).
import { buildTimeline, monthAt, Clock, INTRO, shouldAutoResume } from "./timeline.js";
import { buildState, drawFrame, drawStatic } from "./render.js";
import { Sound } from "./sound.js";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MONTHS_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const FIXED = { "16x9": [1920, 1080], "1x1": [1080, 1080], "9x16": [1080, 1920] };

const params = new URLSearchParams(location.search);
const format = FIXED[params.get("format")] ? params.get("format") : "embed";
const renderMode = params.get("render") === "1";
const reducedMotion = !renderMode && matchMedia("(prefers-reduced-motion: reduce)").matches;

const stage = document.getElementById("stage");
const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const monthEl = document.getElementById("month");
const timelineEl = document.getElementById("timeline");
const playBtn = document.getElementById("playBtn");
const restartBtn = document.getElementById("restartBtn");
const soundBtn = document.getElementById("soundBtn");
const sound = new Sound("audio/feuerwerk-2026.m4a");

stage.classList.add(`f-${format}`);
if (renderMode) document.body.classList.add("render");
if (FIXED[format]) stage.style.width = `${FIXED[format][0]}px`;

let timeline, data, geo, state;
const clock = new Clock();
let lastMonth = undefined;
let chips = [];

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

// Embed-Layout nebeneinander (muss zur Media Query in style.css passen)
const sideBySide = matchMedia("(min-aspect-ratio: 16/10) and (min-width: 720px)");

/** 1 Einheit (--u) in px. Feste Formate: kurze Seite / 1080. Embed: nach Layout, damit Text in jede Viewport-Höhe passt. */
function unitFor(width, height) {
  if (format !== "embed") return Math.min(width, height) / 1080;
  return sideBySide.matches ? Math.min(width / 1920, height / 1080) : Math.min(width / 1080, height / 1350);
}

function layout() {
  const rect = stage.getBoundingClientRect();
  const width = rect.width, height = rect.height;
  stage.style.setProperty("--u", `${unitFor(width, height)}px`);
  // Nach dem Setzen von --u neu messen (Schriftgrößen verändern das Grid)
  const mr = document.getElementById("mapArea").getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  const mapBox = { x: mr.left - sr.left, y: mr.top - sr.top, w: mr.width, h: mr.height };
  const dpr = renderMode ? 1 : Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(sr.width * dpr);
  canvas.height = Math.round(sr.height * dpr);
  state = buildState({ timeline, data, geo, width: sr.width, height: sr.height, mapBox, dpr });
}

function buildTimelineUI() {
  timelineEl.innerHTML = "";
  chips = timeline.months.map((mo) => {
    const li = document.createElement("li");
    const label = `<span class="long">${MONTHS_SHORT[mo.m - 1]}</span><span class="short">${MONTHS_SHORT[mo.m - 1][0]}</span>`;
    li.classList.add(mo.available ? "available" : "missing");
    // Springen nur im interaktiven Modus (nicht im Video, nicht bei reduzierter Bewegung)
    if (mo.available && !renderMode && !reducedMotion) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = label;
      btn.setAttribute("aria-label", MONTHS[mo.m - 1]);
      btn.addEventListener("click", () => { clock.seek(mo.start); userPaused = false; play(); });
      li.appendChild(btn);
    } else {
      li.innerHTML = label;
      li.classList.add("static");
    }
    timelineEl.appendChild(li);
    return li;
  });
  const firstMissing = timeline.months.find((mo) => !mo.available);
  if (firstMissing) {
    document.getElementById("pending").textContent = `${MONTHS[firstMissing.m - 1]} folgt`;
  }
}

function updateLabels(t) {
  const m = monthAt(timeline, t);
  if (m === lastMonth) return;
  lastMonth = m;
  monthEl.textContent = m ? MONTHS[m - 1] : "\u00a0";
  chips.forEach((li, i) => {
    const mo = timeline.months[i];
    li.classList.toggle("current", m === mo.m);
    const btn = li.querySelector("button");
    if (btn) m === mo.m ? btn.setAttribute("aria-current", "true") : btn.removeAttribute("aria-current");
    li.classList.toggle("past", mo.available && (m ? mo.m < m : t > INTRO));
  });
}

// „Cracker“: Die Buchstaben leuchten nacheinander auf (Lichtwelle, aus t berechnet, also auch im Video deterministisch)
const crackerLetters = [...document.querySelectorAll("#cracker .glow")];
function updateTitleGlow(t) {
  crackerLetters.forEach((el, i) => {
    const g = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * (0.5 * t - i / crackerLetters.length)), 2);
    const q = (Math.round(g * 20) / 20).toFixed(2); // in 5-%-Stufen: spart Neuzeichnen des Titels
    if (el.dataset.g !== q) { el.dataset.g = q; el.style.setProperty("--g", q); }
  });
}

function renderFrame(t) {
  drawFrame(ctx, state, t);
  updateLabels(t);
  updateTitleGlow(t);
}

// --- Abspielen im Browser ---
let raf = 0;
function tick(now) {
  let t = clock.time(now);
  if (t >= timeline.duration) {
    t = timeline.duration;
    clock.pause(now);
    clock.seek(t);
    sound.stop();
    setPlayIcon();
  }
  renderFrame(t);
  raf = clock.playing ? requestAnimationFrame(tick) : 0;
}
function play() {
  waitingForPointer = false;
  document.getElementById("hint").hidden = true;
  if (clock.time(performance.now()) >= timeline.duration) clock.seek(0);
  clock.play(performance.now());
  sound.start(clock.time(performance.now())); // auch nach Sprung/Neustart: Ton setzt an der neuen Stelle an
  setPlayIcon();
  if (!raf) raf = requestAnimationFrame(tick);
}
/** Automatisches Fortsetzen (Scrollen, Tab-Wechsel): nicht nach bewusstem Pausieren, nicht nach dem Ende. */
let userPaused = false;
// Desktop mit Maus: erst starten, wenn der Mauszeiger das Embed berührt (oder es den Tastaturfokus bekommt).
// Touch-Geräte haben keinen Mauszeiger: dort startet die Animation wie bisher beim Sichtbarwerden.
let waitingForPointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
function resume() {
  if (shouldAutoResume({ userPaused, waitingForPointer, t: clock.time(performance.now()), duration: timeline.duration })) play();
}
function pause() {
  clock.pause(performance.now());
  sound.stop();
  setPlayIcon();
}
function setPlayIcon() {
  playBtn.textContent = clock.playing ? "❚❚" : "▶";
  playBtn.setAttribute("aria-label", clock.playing ? "Pausieren" : "Abspielen");
}

async function init() {
  [data, geo] = await Promise.all([loadJSON("data/data.json"), loadJSON("data/germany.json")]);
  await document.fonts.ready;
  timeline = buildTimeline(data);
  document.getElementById("source").textContent =
    "Quelle: LZ StoreTracker, eigene Erhebung. " +
    "Karte: © GeoBasis-DE / BKG (2025), dl-de/by-2-0";
  buildTimelineUI();
  layout();

  if (renderMode) return { duration: timeline.duration, width: state.width, height: state.height };

  if (reducedMotion) {
    document.getElementById("controls").hidden = true;
    monthEl.textContent = "Januar bis " + MONTHS[Math.max(...data.months_available.map((s) => +s.slice(5, 7))) - 1];
    drawStatic(ctx, state);
    new ResizeObserver(() => { layout(); drawStatic(ctx, state); }).observe(stage);
    return { duration: timeline.duration, width: state.width, height: state.height };
  }

  renderFrame(0);
  playBtn.addEventListener("click", () => {
    userPaused = clock.playing;
    clock.playing ? pause() : play();
  });
  restartBtn.addEventListener("click", () => { clock.seek(0); userPaused = false; play(); });
  soundBtn.addEventListener("click", async () => {
    if (sound.enabled) {
      sound.disable();
    } else {
      soundBtn.setAttribute("aria-busy", "true");
      try {
        await sound.enable();
        if (clock.playing) sound.start(clock.time(performance.now()));
      } catch (err) {
        console.error(err);
      } finally {
        soundBtn.removeAttribute("aria-busy");
      }
    }
    soundBtn.setAttribute("aria-pressed", String(sound.enabled));
    soundBtn.setAttribute("aria-label", sound.enabled ? "Ton ausschalten" : "Ton einschalten");
  });

  let visible = false;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !document.hidden) resume(); else pause();
  }, { threshold: 0.5 }).observe(stage);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause(); else if (visible) resume();
  });
  if (waitingForPointer) {
    document.getElementById("hint").hidden = false;
    const start = () => {
      if (!waitingForPointer) return;
      waitingForPointer = false;
      if (visible && !document.hidden) resume();
    };
    for (const type of ["pointerenter", "pointermove", "focusin"]) stage.addEventListener(type, start);
  }
  new ResizeObserver(() => {
    layout();
    if (!clock.playing) renderFrame(clock.time(performance.now()));
  }).observe(stage);

  return { duration: timeline.duration, width: state.width, height: state.height };
}

window.__ready = init();
window.__renderFrame = (t) => renderFrame(t);
window.__ready.catch((err) => {
  console.error(err);
  monthEl.textContent = "Daten konnten nicht geladen werden.";
});
