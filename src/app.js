// Die Grafik: mount(root, options) baut sie in root (Element oder Shadow Root) auf.
// Genutzt von der eigenständigen Seite (src/main.js, auch fürs Video) und vom Script-Embed (embed.js).
import { buildTimeline, monthAt, Clock, INTRO, shouldAutoResume } from "./timeline.js";
import { buildState, drawFrame, drawStatic } from "./render.js";
import { Sound } from "./sound.js";
import { isSideBySide, unitFor } from "./layout.js";
import { MARKUP } from "./markup.js";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MONTHS_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const FIXED = { "16x9": [1920, 1080], "1x1": [1080, 1080], "9x16": [1080, 1920] };

/**
 * @param {Element|ShadowRoot} root  Ziel; das Markup wird hineingeschrieben
 * @param {{ base?: string, format?: string, renderMode?: boolean }} options  base: URL des Projektordners (mit /)
 * @returns {{ ready: Promise<{duration:number,width:number,height:number}>, renderFrame: (t:number) => void }}
 */
export function mount(root, { base = "", format = "embed", renderMode = false } = {}) {
  if (!FIXED[format]) format = "embed";
  root.innerHTML = MARKUP;
  const $ = (name) => root.querySelector(`[data-el="${name}"]`);
  const reducedMotion = !renderMode && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const stage = $("stage");
  const canvas = $("sky");
  const ctx = canvas.getContext("2d");
  const monthEl = $("month");
  const timelineEl = $("timeline");
  const playBtn = $("playBtn");
  const restartBtn = $("restartBtn");
  const soundBtn = $("soundBtn");
  const sound = new Sound(base + "audio/feuerwerk-2026.m4a");

  stage.classList.add(`f-${format}`);
  if (renderMode) stage.classList.add("render");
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

  function layout() {
    const rect = stage.getBoundingClientRect();
    const width = rect.width, height = rect.height;
    // Layout nach der Größe der Grafik (nicht des Fensters): passt im iframe und direkt im Artikel
    stage.classList.toggle("side", format === "embed" && isSideBySide(width, height));
    stage.style.setProperty("--u", `${unitFor(format, width, height)}px`);
    // Nach dem Setzen von --u neu messen (Schriftgrößen verändern das Grid)
    const mr = $("mapArea").getBoundingClientRect();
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
      $("pending").textContent = `${MONTHS[firstMissing.m - 1]} folgt`;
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
  const crackerLetters = [...root.querySelectorAll('[data-el="cracker"] .glow')];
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
    $("hint").hidden = true;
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
    [data, geo] = await Promise.all([loadJSON(base + "data/data.json"), loadJSON(base + "data/germany.json")]);
    await Promise.all([document.fonts.load('400 1em "Noto Sans JP"'), document.fonts.load('700 1em "Noto Sans JP"')]).catch(() => {});
    await document.fonts.ready;
    timeline = buildTimeline(data);
    $("source").textContent =
      "Quelle: LZ StoreTracker, eigene Erhebung. " +
      "Karte: © GeoBasis-DE / BKG (2025), dl-de/by-2-0";
    buildTimelineUI();
    layout();

    if (renderMode) return { duration: timeline.duration, width: state.width, height: state.height };

    if (reducedMotion) {
      $("controls").hidden = true;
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
      $("hint").hidden = false;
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

  const ready = init();
  ready.catch((err) => {
    console.error(err);
    monthEl.textContent = "Daten konnten nicht geladen werden.";
  });
  return { ready, renderFrame };
}
